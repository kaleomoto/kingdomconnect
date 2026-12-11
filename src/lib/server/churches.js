// Church pages (Gherkin file 09): joining and leaving, the page's tabs, claims, live streams and weekly
// services, donations, and Kingdom Connect admins deleting and restoring pages.
import { textIsClean, blockedWordsInAll, filterMessage } from '../wordfilter.js';
import { CHURCH_MAX } from '../profile-rules.js';
import { zoneOf } from '../time-zones.js';
import { hasStaffRole } from './accounts.js';
import { LedgerError, balancesFor, canSpendFrom, createOwnerWallets, historyFor, ownerWalletId, postTransaction } from './ledger.js';
import { sendNotice } from './messages.js';
import { photoUrl, supportersOf } from './profiles.js';
import { orgOnly } from './money.js';

export class ChurchError extends Error {
	constructor(code, message) { super(message); this.code = code; }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKENS = ['TRUG', 'TRUT', 'TRUC'];
const UNIT = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys' };
export const LIVE_HOURS = 4;
export const CHURCH_TEXT = {
	joined: (name) => `Joined ${name}`,
	left: (name) => `Left ${name}`,
	tooMany: `You can belong to up to ${CHURCH_MAX} churches`,
	claimSent: '🙏 Claim submitted — Kingdom Connect Admin will review it.',
	claimPending: 'You already have a pending claim for this church.',
	live: (name) => `🔴 ${name} is live`,
	liveEnded: '⏹ Live ended',
	ownWallet: "You're spending from this church's own wallet — switch wallets to donate",
	insufficient: 'Insufficient church funds',
	walletHeader: 'Church Wallet — only admins and treasurers can see balances and withdraw funds.'
};

async function churchRow(q, orgId, { deleted = false } = {}) {
	if (!UUID.test(String(orgId))) return null;
	return (await q.query(
		`select o.*, h.handle from organizations o left join handles h on h.owner_type = o.kind and h.owner_id = o.id
		 where o.id = $1 and o.kind = 'church' ${deleted ? '' : 'and o.deleted_at is null'}`, [orgId])).rows[0] ?? null;
}
async function mustChurch(q, orgId, opts) {
	const c = await churchRow(q, orgId, opts);
	if (!c) throw new ChurchError('missing', 'That church wasn’t found');
	return c;
}
export async function rolesIn(q, orgId, accountId) {
	return (await q.query(`select role from org_roles where org_id = $1 and account_id = $2`, [orgId, accountId])).rows.map((r) => r.role);
}
async function mustStaff(q, adminId) {
	if (!(await hasStaffRole(q, adminId, 'admin'))) throw new ChurchError('forbidden', 'Only Kingdom Connect admins can do that');
}

// ── Members ──

/** Join a church: it's added to the end of my profile's list, up to 10 */
export async function joinChurch(db, { meId, orgId }) {
	const c = await mustChurch(db, orgId);
	return db.transaction(async (q) => {
		const mine = (await q.query(`select org_id, position from church_members where account_id = $1`, [meId])).rows;
		if (mine.some((r) => r.org_id === c.id)) return { message: `You’re already a member of ${c.name}` };
		if (mine.length >= CHURCH_MAX) throw new ChurchError('too_many', CHURCH_TEXT.tooMany);
		const next = Math.max(0, ...mine.map((r) => r.position)) + 1;
		// Positions stay 1–10 with no gaps, so the next one is free
		await q.query(`insert into church_members (account_id, org_id, position) values ($1, $2, $3)`, [meId, c.id, next]);
		return { message: CHURCH_TEXT.joined(c.name) };
	});
}

/** Leave a church; the churches after it move up a place */
export async function leaveChurch(db, { meId, orgId }) {
	const c = await mustChurch(db, orgId, { deleted: true });
	return db.transaction(async (q) => {
		const mine = (await q.query(`select org_id from church_members where account_id = $1 order by position`, [meId])).rows.map((r) => r.org_id);
		if (!mine.includes(c.id)) return { message: `You’re not a member of ${c.name}` };
		await q.query(`delete from church_members where account_id = $1`, [meId]);
		let i = 0;
		for (const id of mine.filter((id) => id !== c.id)) await q.query(`insert into church_members (account_id, org_id, position) values ($1, $2, $3)`, [meId, id, ++i]);
		return { message: CHURCH_TEXT.left(c.name) };
	});
}

// ── Live streams and weekly services ──

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The weekday (0 = Sunday) and minutes after midnight at a moment, in a time zone */
export function dayAndMinutes(ms, tz) {
	const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'UTC', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
	const get = (t) => parts.find((p) => p.type === t)?.value;
	return { day: DAYS.indexOf(get('weekday')), minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}
/** The church's own time zone, from its place */
export const churchZone = (c) => zoneOf({ region: c.region, country: c.country }) || 'UTC';
export const clock = (m) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;

/**
 * Is the church live at this moment? A stream an admin started counts for 4 hours; otherwise a weekly
 * service that's on now in the church's own time zone. { live, manual, name, streamUrl, later, tz }
 */
export function liveStatus(church, services, now = Date.now()) {
	const tz = churchZone(church);
	const started = church.live_started_at ? new Date(church.live_started_at).getTime() : null;
	if (started && now - started < LIVE_HOURS * 3600_000) return { live: true, manual: true, name: 'Live now', streamUrl: church.stream_url || '', tz };
	const { day, minutes } = dayAndMinutes(now, tz);
	const on = services.find((s) => s.day === day && minutes >= s.startsAt && minutes < s.endsAt);
	if (on) return { live: true, manual: false, name: on.name, streamUrl: church.stream_url || '', tz };
	return { live: false, tz, later: services.filter((s) => s.day === day && s.startsAt > minutes).sort((a, b) => a.startsAt - b.startsAt) };
}

export async function servicesOf(q, orgId) {
	return (await q.query(`select id, day, starts_at, ends_at, name from church_services where org_id = $1 order by day, starts_at`, [orgId])).rows
		.map((r) => ({ id: r.id, day: r.day, startsAt: r.starts_at, endsAt: r.ends_at, name: r.name, label: `${DAYS[r.day]} ${clock(r.starts_at)}–${clock(r.ends_at)}` }));
}

async function mustRun(q, orgId, actorId, roles = ['admin']) {
	const mine = await rolesIn(q, orgId, actorId);
	if (!mine.some((r) => roles.includes(r))) throw new ChurchError('forbidden', roles.includes('moderator') ? 'Only the church’s admins and moderators can do that' : 'Only the church’s admins can do that');
}

/** Add a weekly service, e.g. Sunday 9:00–10:30 AM, in the church's own time */
export async function addService(db, { actorId, orgId, day, startsAt, endsAt, name }) {
	await mustChurch(db, orgId);
	await mustRun(db, orgId, actorId, ['admin', 'moderator']);
	const [d, s, e] = [Number(day), Number(startsAt), Number(endsAt)];
	if (!(d >= 0 && d <= 6) || !(s >= 0 && s < 1440) || !(e > s && e <= 1440)) throw new ChurchError('time', 'Pick a day and a start time before the end time');
	name = String(name || 'Service').trim().slice(0, 60) || 'Service';
	if (!textIsClean(name)) throw new ChurchError('filtered', filterMessage(blockedWordsInAll(name)));
	await db.query(`insert into church_services (org_id, day, starts_at, ends_at, name) values ($1, $2, $3, $4, $5)`, [orgId, d, s, e, name]);
}
export async function removeService(db, { actorId, orgId, serviceId }) {
	await mustRun(db, orgId, actorId, ['admin', 'moderator']);
	await db.query(`delete from church_services where id = $1 and org_id = $2`, [serviceId, orgId]);
}

/** An admin or moderator goes live with a stream link; members and supporters are told */
export async function goLive(db, { actorId, orgId, streamUrl }) {
	const c = await mustChurch(db, orgId);
	await mustRun(db, orgId, actorId, ['admin', 'moderator']);
	let url = String(streamUrl || '').trim();
	if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
	if (url && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) throw new ChurchError('url', 'Enter the stream’s link, like youtube.com/live/…');
	return db.transaction(async (q) => {
		await q.query(`update organizations set live_started_at = now(), stream_url = coalesce($2, stream_url) where id = $1`, [orgId, url || null]);
		await q.query(
			`insert into notifications (recipient_id, kind, actor_type, actor_id, text)
			 select distinct p.id, 'live', 'church', $1::uuid, 'is live now' from (
			   select account_id as id from church_members where org_id = $1
			   union select supporter_id from supports where target_type = 'church' and target_id = $1) p
			 where p.id <> $2
			   and not exists (select 1 from blocks b where b.blocker_id = p.id and b.blocked_type = 'church' and b.blocked_id = $1)`,
			[orgId, actorId]);
		return { message: CHURCH_TEXT.live(c.name) };
	});
}
export async function endLive(db, { actorId, orgId }) {
	await mustChurch(db, orgId);
	await mustRun(db, orgId, actorId, ['admin', 'moderator']);
	await db.query(`update organizations set live_started_at = null where id = $1`, [orgId]);
	return { message: CHURCH_TEXT.liveEnded };
}

// ── Offers and needs ──

/** The church's own lists, edited by its admins and moderators in one step */
export async function saveChurchItems(db, { actorId, orgId, offers = [], needs = [] }) {
	await mustChurch(db, orgId);
	await mustRun(db, orgId, actorId, ['admin', 'moderator']);
	const clean = (list) => [...new Set(list.map((s) => String(s).trim().replace(/\s+/g, ' ')).filter(Boolean))];
	const [o, n] = [clean(offers), clean(needs)];
	for (const item of [...o, ...n]) {
		if (item.length < 2 || item.length > 40) throw new ChurchError('item', 'Each offer or need is 2 to 40 characters');
		if (!textIsClean(item)) throw new ChurchError('filtered', filterMessage(blockedWordsInAll(item)));
	}
	await db.transaction(async (q) => {
		await q.query(`delete from offers_needs where owner_type = 'church' and owner_id = $1`, [orgId]);
		for (const [kind, list] of [['offer', o], ['need', n]]) {
			for (const item of list) await q.query(`insert into offers_needs (owner_type, owner_id, kind, item) values ('church', $1, $2, $3)`, [orgId, kind, item]);
		}
	});
	return { message: '✓ Offers and needs saved' };
}

/** Offers or needs on the page: the church's own, then its members', each with who lists it, most listed first */
async function gathered(q, orgId) {
	const { rows } = await q.query(
		`select o.kind, o.item, o.owner_type, a.display_name as name from offers_needs o
		 left join accounts a on o.owner_type = 'person' and a.id = o.owner_id
		 where (o.owner_type = 'church' and o.owner_id = $1)
		    or (o.owner_type = 'person' and o.owner_id in (select account_id from church_members where org_id = $1))`, [orgId]);
	const out = { offers: new Map(), needs: new Map(), own: { offers: [], needs: [] } };
	for (const r of rows) {
		const list = r.kind === 'offer' ? out.offers : out.needs;
		const k = r.item.toLowerCase();
		if (!list.has(k)) list.set(k, { item: r.item, church: false, members: [] });
		if (r.owner_type === 'church') { list.get(k).church = true; out.own[r.kind === 'offer' ? 'offers' : 'needs'].push(r.item); }
		else list.get(k).members.push(r.name);
	}
	const order = (m) => [...m.values()].sort((a, b) => Number(b.church) - Number(a.church) || b.members.length - a.members.length || a.item.localeCompare(b.item));
	return { offers: order(out.offers), needs: order(out.needs), own: out.own };
}

// ── The page ──

/** Everything the church page shows to this viewer */
export async function churchPage(db, { orgId, viewerId, now = Date.now() }) {
	const c = await churchRow(db, orgId, { deleted: true });
	if (!c) return null;
	const roles = await rolesIn(db, orgId, viewerId);
	const isStaff = await hasStaffRole(db, viewerId, 'admin');
	const [members, items, supporters, services, claims, posts] = await Promise.all([
		db.query(
			`select a.id, a.display_name as name, h.handle, a.photo_version,
			        array(select r.role from org_roles r where r.org_id = $1 and r.account_id = a.id order by r.role) as roles
			 from church_members m join accounts a on a.id = m.account_id and a.deleted_at is null
			 left join handles h on h.owner_type = 'person' and h.owner_id = a.id
			 where m.org_id = $1 order by m.joined_at`, [orgId]).then((r) => r.rows),
		gathered(db, orgId),
		supportersOf(db, 'church', orgId),
		servicesOf(db, orgId),
		db.query(`select status, deny_reason from church_claims where org_id = $1 and account_id = $2 order by created_at desc limit 1`, [orgId, viewerId]).then((r) => r.rows[0]),
		db.query(`select count(*)::int as n from posts where author_type = 'church' and author_id = $1 and deleted_at is null and group_id is null`, [orgId]).then((r) => r.rows[0].n)
	]);
	const team = (await db.query(
		`select r.account_id as id, a.display_name as name, h.handle, r.role from org_roles r join accounts a on a.id = r.account_id
		 left join handles h on h.owner_type = 'person' and h.owner_id = a.id where r.org_id = $1 order by r.role, a.display_name`, [orgId])).rows;
	const canMoney = roles.includes('admin') || roles.includes('treasurer');
	let wallet = null;
	if (canMoney) {
		const b = await balancesFor(db, 'church', orgId);
		const ids = await Promise.all(TOKENS.map((t) => ownerWalletId(db, 'church', orgId, 'main', t)));
		wallet = { balances: Object.fromEntries(TOKENS.map((t) => [t, b[t]?.main?.amount ?? '0'])), history: await historyFor(db, ids, 30) };
	}
	return {
		id: c.id, name: c.name, handle: c.handle, city: c.city, region: c.region, country: c.country, website: c.website,
		claimed: c.claimed, deleted: !!c.deleted_at, deletedReason: c.deleted_reason,
		roles, isAdmin: roles.includes('admin'), isModerator: roles.includes('moderator'), isTreasurer: roles.includes('treasurer'), isStaff,
		canManageTeam: roles.includes('admin'), canEdit: roles.includes('admin') || roles.includes('moderator'), canMoney,
		isMember: members.some((m) => m.id === viewerId),
		members: members.map((m) => ({ id: m.id, name: m.name, handle: m.handle, photo: photoUrl(m.id, m.photo_version), roles: m.roles })),
		team, offers: items.offers, needs: items.needs, own: items.own,
		supporters, services, live: liveStatus(c, services, now),
		claim: claims ? { status: claims.status, reason: claims.deny_reason } : null,
		counts: { feed: posts, members: members.length, offers: items.offers.length, needs: items.needs.length, supporters: supporters.length },
		wallet
	};
}

/** Testimonies that @tag the church */
export async function testimoniesFor(db, handle) {
	if (!handle) return [];
	return (await db.query(
		`select p.id from posts p where p.type = 'testimony' and p.deleted_at is null and p.group_id is null and p.content ilike $1
		 order by p.created_at desc limit 20`, [`%@${handle}.tru%`])).rows.map((r) => r.id);
}

// ── Claims ──

/** Ask to become the admin of a church Kingdom Connect listed; an admin reviews it */
export async function claimChurch(db, { meId, orgId, website }) {
	const c = await mustChurch(db, orgId);
	if (c.claimed) throw new ChurchError('claimed', 'This church already has admins');
	const site = String(website || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
	if (!/^[^\s/]+\.[^\s]{2,}/.test(site)) throw new ChurchError('website', 'Enter the church’s website so we can check it');
	try {
		await db.query(`insert into church_claims (org_id, account_id, website) values ($1, $2, $3)`, [orgId, meId, site]);
	} catch (e) {
		if (e.code === '23505') throw new ChurchError('pending', CHURCH_TEXT.claimPending);
		throw e;
	}
	return { message: CHURCH_TEXT.claimSent };
}

/** A Kingdom Connect admin approves (the claimer becomes an admin) or denies a claim */
export async function decideClaim(db, { adminId, claimId, approve, reason = '' }) {
	await mustStaff(db, adminId);
	const claim = (await db.query(`select * from church_claims where id = $1 and status = 'pending'`, [claimId])).rows[0];
	if (!claim) throw new ChurchError('missing', 'That claim was already decided');
	const c = await mustChurch(db, claim.org_id);
	await db.transaction(async (q) => {
		await q.query(`update church_claims set status = $2, deny_reason = $3, decided_at = now(), decided_by = $4 where id = $1`,
			[claimId, approve ? 'approved' : 'denied', approve ? null : String(reason).trim() || null, adminId]);
		if (approve) {
			await q.query(`update organizations set claimed = true, website = coalesce(website, $2) where id = $1`, [c.id, claim.website]);
			await q.query(`insert into org_roles (org_id, account_id, role) values ($1, $2, 'admin') on conflict do nothing`, [c.id, claim.account_id]);
			// Other pending claims on the same church can't win now
			await q.query(`update church_claims set status = 'denied', deny_reason = 'Another claim was approved', decided_at = now(), decided_by = $2 where org_id = $1 and status = 'pending'`, [c.id, adminId]);
		}
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, $2, $3)`, [adminId, approve ? 'approve_church_claim' : 'deny_church_claim', JSON.stringify({ claimId, orgId: c.id })]);
	});
	const why = String(reason).trim();
	await sendNotice(db, {
		toId: claim.account_id,
		body: approve ? `✅ Your claim on "${c.name}" was approved! You're now an admin.` : `✗ Your claim on "${c.name}" was denied.${why ? ` Reason: ${why}` : ''}`
	});
	return { message: approve ? 'Claim approved' : 'Claim denied.' };
}

// ── Donations ──

/** Give straight to a church's wallet, from my wallet or one I'm paying from */
export async function donate(db, { actorId, from = { type: 'person', id: actorId }, orgId, token, amount, note = '' }) {
	const c = await mustChurch(db, orgId);
	if (from.type === 'church' && from.id === c.id) throw new ChurchError('own_wallet', CHURCH_TEXT.ownWallet);
	if (!TOKENS.includes(token)) throw new LedgerError('bad_token', 'Pick TRUgv, TRUtyu or TRUcys');
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Enter an amount above zero');
	const memo = String(note || '').trim().slice(0, 140);
	if (memo && !textIsClean(memo)) throw new LedgerError('filtered', "Please reword your note — Kingdom Connect doesn't allow profanity or slurs.");
	const fromWallet = await ownerWalletId(db, from.type, from.id, 'main', token);
	if (!(await canSpendFrom(db, actorId, fromWallet))) throw new LedgerError('forbidden', from.type === 'person' ? "You can't spend from that wallet" : orgOnly(from.type));
	try {
		return await postTransaction(db, {
			type: 'donation', actorId, memo: memo || `Donation to ${c.name}`, ref: { type: 'church', id: c.id },
			entries: [{ walletId: fromWallet, amount: -amount }, { walletId: await ownerWalletId(db, 'church', c.id, 'main', token), amount }]
		});
	} catch (e) {
		if (e instanceof LedgerError && e.code === 'insufficient_funds') throw new LedgerError('insufficient_funds', `Not enough ${UNIT[token]} in ${from.type === 'person' ? 'your wallet' : 'that wallet'}`);
		throw e;
	}
}

// ── Deleting and restoring ──

/**
 * A Kingdom Connect admin deletes a church page: its balances move to one of its admins, it leaves search,
 * and its admins are told how to petition for recovery.
 */
export async function deleteChurch(db, { adminId, orgId, reason, fundsToId }) {
	await mustStaff(db, adminId);
	const c = await mustChurch(db, orgId);
	const why = String(reason || '').trim();
	if (!why) throw new ChurchError('reason', 'Give a reason for deleting the church');
	const admins = (await db.query(`select r.account_id as id, a.display_name as name from org_roles r join accounts a on a.id = r.account_id where r.org_id = $1 and r.role = 'admin'`, [orgId])).rows;
	const to = admins.find((a) => a.id === fundsToId);
	if (admins.length && !to) throw new ChurchError('funds', 'Choose one of the church’s admins to receive its funds');
	const b = await balancesFor(db, 'church', orgId);
	for (const t of TOKENS) {
		const amount = BigInt(b[t]?.main?.amount ?? 0);
		if (amount <= 0n || !to) continue;
		await postTransaction(db, {
			type: 'church_closed', actorId: adminId, memo: `Funds from deleted church ${c.name}`, ref: { type: 'church', id: c.id },
			entries: [{ walletId: await ownerWalletId(db, 'church', orgId, 'main', t), amount: -amount }, { walletId: await ownerWalletId(db, 'person', to.id, 'main', t), amount }]
		});
	}
	await db.transaction(async (q) => {
		await q.query(`update organizations set deleted_at = now(), deleted_reason = $2, deleted_by = $3, live_started_at = null where id = $1`, [orgId, why, adminId]);
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, 'delete_church', $2)`, [adminId, JSON.stringify({ orgId, reason: why, fundsToId: to?.id ?? null })]);
	});
	for (const a of admins) {
		await sendNotice(db, {
			toId: a.id,
			body: `⚠ Kingdom Connect deleted the church page "${c.name}". Reason: ${why}.${to ? ` Its wallet balance went to ${to.name}.` : ''} If you think this was a mistake, petition for recovery on the church page: /org/${c.handle}`
		});
	}
	return { message: `"${c.name}" deleted` };
}

/** One of a deleted church's admins asks Kingdom Connect to bring it back */
export async function petitionRecovery(db, { meId, orgId, message }) {
	const c = await churchRow(db, orgId, { deleted: true });
	if (!c?.deleted_at) throw new ChurchError('not_deleted', 'That church page isn’t deleted');
	if (!(await rolesIn(db, orgId, meId)).includes('admin')) throw new ChurchError('forbidden', 'Only the church’s admins can petition for recovery');
	const text = String(message || '').trim().slice(0, 1000);
	if (!text) throw new ChurchError('message', 'Tell Kingdom Connect why the page should come back');
	if (!textIsClean(text)) throw new ChurchError('filtered', filterMessage(blockedWordsInAll(text)));
	try {
		await db.query(`insert into church_petitions (org_id, account_id, message) values ($1, $2, $3)`, [orgId, meId, text]);
	} catch (e) {
		if (e.code === '23505') throw new ChurchError('pending', 'You already have a pending petition for this church.');
		throw e;
	}
	const staff = (await db.query(`select account_id from staff_roles where role = 'admin'`)).rows;
	for (const s of staff) await sendNotice(db, { toId: s.account_id, body: `🙏 New petition to recover "${c.name}". Review it in Admin › Churches.` });
	return { message: '🙏 Petition sent — Kingdom Connect Admin will review it.' };
}

async function restore(q, orgId, adminId) {
	await q.query(`update organizations set deleted_at = null, deleted_reason = null, deleted_by = null where id = $1`, [orgId]);
	await q.query(`insert into audit_log (actor_id, action, detail) values ($1, 'restore_church', $2)`, [adminId, JSON.stringify({ orgId })]);
}

/** A Kingdom Connect admin approves (the page comes back) or denies a petition; the petitioner is told */
export async function decidePetition(db, { adminId, petitionId, approve }) {
	await mustStaff(db, adminId);
	const p = (await db.query(`select * from church_petitions where id = $1 and status = 'pending'`, [petitionId])).rows[0];
	if (!p) throw new ChurchError('missing', 'That petition was already decided');
	const c = await churchRow(db, p.org_id, { deleted: true });
	await db.transaction(async (q) => {
		await q.query(`update church_petitions set status = $2, decided_at = now(), decided_by = $3 where id = $1`, [petitionId, approve ? 'approved' : 'denied', adminId]);
		if (approve) await restore(q, p.org_id, adminId);
	});
	await sendNotice(db, {
		toId: p.account_id,
		body: approve ? `✅ Your petition to recover "${c.name}" was approved. The page is back.` : `✗ Your petition to recover "${c.name}" was denied.`
	});
	return { message: approve ? `"${c.name}" restored!` : 'Petition denied.' };
}

/** A Kingdom Connect admin brings a deleted church back without a petition */
export async function restoreChurch(db, { adminId, orgId }) {
	await mustStaff(db, adminId);
	const c = await churchRow(db, orgId, { deleted: true });
	if (!c?.deleted_at) throw new ChurchError('not_deleted', 'That church page isn’t deleted');
	await db.transaction(async (q) => {
		await restore(q, orgId, adminId);
		await q.query(`update church_petitions set status = 'approved', decided_at = now(), decided_by = $2 where org_id = $1 and status = 'pending'`, [orgId, adminId]);
	});
	return { message: `"${c.name}" restored!` };
}

/** What Kingdom Connect admins review: pending claims and petitions, and deleted churches */
export async function churchReviewQueue(db) {
	const [claims, petitions, deleted] = await Promise.all([
		db.query(
			`select c.id, c.website, c.created_at, o.name as church, h.handle, a.display_name as name from church_claims c
			 join organizations o on o.id = c.org_id join accounts a on a.id = c.account_id
			 left join handles h on h.owner_type = 'church' and h.owner_id = o.id where c.status = 'pending' order by c.created_at`).then((r) => r.rows),
		db.query(
			`select p.id, p.message, p.created_at, o.name as church, a.display_name as name from church_petitions p
			 join organizations o on o.id = p.org_id join accounts a on a.id = p.account_id where p.status = 'pending' order by p.created_at`).then((r) => r.rows),
		db.query(`select o.id, o.name, o.deleted_reason, o.deleted_at from organizations o where o.kind = 'church' and o.deleted_at is not null order by o.deleted_at desc limit 50`).then((r) => r.rows)
	]);
	return { claims, petitions, deleted };
}

/** A church Kingdom Connect lists before anyone claims it: no admins yet */
export async function listChurch(db, { name, handle, city = null, region = null, country = null }) {
	return db.transaction(async (q) => {
		const id = (await q.query(`insert into organizations (kind, name, claimed, city, region, country) values ('church', $1, false, $2, $3, $4) returning id`, [name, city, region, country])).rows[0].id;
		await q.query(`insert into handles (handle, owner_type, owner_id) values ($1, 'church', $2)`, [handle, id]);
		await createOwnerWallets(q, 'church', id);
		return id;
	});
}
