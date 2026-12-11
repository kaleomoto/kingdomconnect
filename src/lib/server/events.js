// Events, RSVPs, the calendar and community projects (Gherkin file 05)
import { LedgerError, ownerWalletId, postTransaction, canSpendFrom } from './ledger.js';
import { textIsClean, blockedWordsInAll, filterMessage } from '../wordfilter.js';
import { isIsoDay, GOAL_CURRENCIES, GIVE_UNITS, UNIT_TOKEN, backingMemo, projectTotals } from '../projects.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class EventError extends Error {
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

const text = (v, max) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
function clean(...parts) {
	const all = parts.filter(Boolean).join(' ');
	if (all && !textIsClean(all)) throw new EventError('filtered', filterMessage(blockedWordsInAll(all)));
}

// ── Making events and projects (called by createPost, inside its transaction) ──

/** An event needs a title, a date and a start time. `dateText` keeps an older, typed date as it was. */
export function checkEvent(e) {
	const ev = {
		title: text(e?.title, 120), day: text(e?.date, 10), dateText: text(e?.dateText, 80),
		start: text(e?.start, 20), end: text(e?.end, 20), venue: text(e?.venue, 120), address: text(e?.address, 200),
		capacity: e?.capacity == null || e.capacity === '' ? null : Number(String(e.capacity).replace(/,/g, ''))
	};
	if (!ev.title) throw new EventError('title', 'Give your event a title');
	if (ev.day && !isIsoDay(ev.day)) throw new EventError('date', 'Pick a date for your event');
	if (!ev.day && !ev.dateText) throw new EventError('date', 'Pick a date for your event');
	if (!ev.start) throw new EventError('start', 'Add a start time');
	if (ev.capacity != null && !(Number.isInteger(ev.capacity) && ev.capacity > 0)) throw new EventError('capacity', 'Capacity must be a whole number above zero');
	clean(ev.title, ev.venue, ev.address);
	return ev;
}

/** A project needs a title and a whole-number goal in one currency */
export function checkProject(p) {
	const pr = { title: text(p?.title, 120), goal: String(p?.goal ?? '').replace(/[,\s]/g, ''), currency: String(p?.currency || 'TRUgv') };
	if (!pr.title) throw new EventError('title', 'Give your project a title');
	if (!/^\d+$/.test(pr.goal) || BigInt(pr.goal) <= 0n) throw new EventError('goal', 'Set a funding goal above zero');
	if (!GOAL_CURRENCIES.includes(pr.currency)) throw new EventError('currency', 'Pick the goal’s currency');
	clean(pr.title);
	return pr;
}

export async function insertEvent(q, postId, ev) {
	await q.query(
		`insert into post_events (post_id, title, day, date_text, start_time, end_time, venue, address, capacity) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
		[postId, ev.title, ev.day, ev.day ? null : ev.dateText, ev.start, ev.end, ev.venue, ev.address, ev.capacity]);
}
export async function insertProject(q, postId, pr) {
	await q.query(`insert into post_projects (post_id, title, goal, currency) values ($1, $2, $3, $4)`, [postId, pr.title, pr.goal, pr.currency]);
}

// ── Who runs a post ──

async function speaksFor(q, actorId, orgId, roles = ['admin', 'moderator']) {
	const { rows } = await q.query(`select 1 from org_roles where org_id = $1 and account_id = $2 and role = any($3::text[])`, [orgId, actorId, roles]);
	return rows.length > 0;
}
async function postOf(q, postId, type) {
	if (!UUID.test(String(postId))) return null;
	const { rows } = await q.query(
		`select p.id, p.type, p.author_type, p.author_id, coalesce(a.display_name, o.name) as author_name from posts p
		 left join accounts a on p.author_type = 'person' and a.id = p.author_id
		 left join organizations o on p.author_type <> 'person' and o.id = p.author_id
		 where p.id = $1 and p.deleted_at is null and p.type = $2`, [postId, type]);
	return rows[0] ?? null;
}
const runs = (q, post, actorId) => (post.author_type === 'person' ? post.author_id === actorId : speaksFor(q, actorId, post.author_id, ['admin']));

// ── RSVPs ──

/** RSVP to an event: once per person, and not once it's full. Returns { going, count }. */
export async function rsvp(db, { actorId, postId }) {
	const post = await postOf(db, postId, 'event');
	if (!post) throw new EventError('missing', 'That event is gone');
	return db.transaction(async (q) => {
		// Lock the event so two last-minute RSVPs can't both take the last spot
		const ev = (await q.query(`select capacity from post_events where post_id = $1 for update`, [postId])).rows[0];
		const count = async () => (await q.query(`select count(*)::int as n from event_rsvps where post_id = $1`, [postId])).rows[0].n;
		const already = (await q.query(`select 1 from event_rsvps where post_id = $1 and account_id = $2`, [postId, actorId])).rows.length > 0;
		if (already) return { going: true, count: await count(), already: true };
		if (ev.capacity != null && (await count()) >= ev.capacity) throw new EventError('full', '🔒 This event is full');
		await q.query(`insert into event_rsvps (post_id, account_id) values ($1, $2)`, [postId, actorId]);
		return { going: true, count: await count(), already: false };
	});
}

/** The event's poster (or the page's admins) decides whether everyone can see who's going */
export async function setRsvpList(db, { actorId, postId, isPublic }) {
	const post = await postOf(db, postId, 'event');
	if (!post) throw new EventError('missing', 'That event is gone');
	if (!(await runs(db, post, actorId))) throw new EventError('forbidden', 'Only the event’s host can change who sees the RSVP list');
	await db.query(`update post_events set rsvp_public = $2 where post_id = $1`, [postId, !!isPublic]);
	return !!isPublic;
}

// ── Backing projects ──

/** The project with what's been given in each unit */
export async function projectOf(db, postId) {
	const post = await postOf(db, postId, 'project');
	if (!post) return null;
	const pr = (await db.query(`select title, goal::text, currency from post_projects where post_id = $1`, [postId])).rows[0];
	const raised = { trugv: 0n, trutyu: 0n, trucys: 0n, usd: 0n };
	for (const r of (await db.query(`select unit, sum(amount)::text as n from project_backings where post_id = $1 group by unit`, [postId])).rows) raised[r.unit] = BigInt(r.n);
	const backers = (await db.query(`select count(distinct (backer_type, backer_id))::int as n from project_backings where post_id = $1`, [postId])).rows[0].n;
	return { post, title: pr.title, goal: pr.goal, currency: pr.currency, raised, backers, totals: projectTotals({ goal: pr.goal, currency: pr.currency, raised }) };
}

/**
 * Back a project with TRUcoin: it goes straight from the paying wallet (mine, or a church's or
 * business's I'm admin or treasurer of) to the owner's wallet, recorded on the ledger as project funding.
 * `amount` is in the unit's stored form (TRUgv, TRUtys, TRUcys).
 */
export async function backProject(db, { actorId, from = null, postId, unit, amount, idempotencyKey = null }) {
	if (!GIVE_UNITS.includes(unit)) throw new EventError('unit', 'Pick what to give with');
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Enter an amount above zero');
	const project = await projectOf(db, postId);
	if (!project) throw new EventError('missing', 'That project is gone');
	const { post } = project;
	const payer = from && from.type !== 'person' ? from : { type: 'person', id: actorId };
	if (payer.type === post.author_type && payer.id === post.author_id) {
		throw new EventError('own_wallet', payer.type === 'person'
			? 'You can’t back your own project'
			: `You're spending from ${post.author_name}'s own wallet — switch wallets in the header to back this project.`);
	}
	const token = UNIT_TOKEN[unit];
	const fromWallet = await ownerWalletId(db, payer.type, payer.id, 'main', token);
	if (!(await canSpendFrom(db, actorId, fromWallet))) throw new LedgerError('forbidden', 'Only admins and treasurers can spend from this wallet');
	const toWallet = await ownerWalletId(db, post.author_type, post.author_id, 'main', token);
	await postTransaction(db, {
		type: 'project_backing', actorId, memo: backingMemo(project.title), ref: { type: 'post', id: postId }, idempotencyKey,
		entries: [{ walletId: fromWallet, amount: -amount }, { walletId: toWallet, amount }],
		within: async (q, tx) => {
			await q.query(
				`insert into project_backings (post_id, backer_type, backer_id, actor_id, unit, amount, ledger_tx) values ($1, $2, $3, $4, $5, $6, $7)`,
				[postId, payer.type, payer.id, actorId, unit, amount.toString(), tx.id]);
		}
	});
	return { unit, amount, title: project.title };
}

/** A dollar pledge to a USD project, paid outside the app; it counts at $1 = 500 TRUgv */
export async function pledgeProject(db, { actorId, postId, dollars }) {
	if (typeof dollars !== 'bigint' || dollars <= 0n) throw new EventError('amount', 'Enter a dollar amount above zero');
	const project = await projectOf(db, postId);
	if (!project) throw new EventError('missing', 'That project is gone');
	if (project.currency !== 'USD') throw new EventError('not_usd', 'Only projects with a dollar goal take dollar pledges');
	if (project.post.author_type === 'person' && project.post.author_id === actorId) throw new EventError('own', 'You can’t back your own project');
	await db.query(`insert into project_backings (post_id, backer_type, backer_id, actor_id, unit, amount) values ($1, 'person', $2, $2, 'usd', $3)`,
		[postId, actorId, dollars.toString()]);
	return { dollars, title: project.title };
}

/** My dollar pledges, for my wallet history (they never touched the ledger) */
export async function pledgesFor(db, accountId, limit = 50) {
	const { rows } = await db.query(
		`select b.id, b.amount::text, b.created_at, pr.title from project_backings b join post_projects pr on pr.post_id = b.post_id
		 where b.unit = 'usd' and b.backer_type = 'person' and b.backer_id = $1 order by b.created_at desc limit $2`, [accountId, limit]);
	return rows.map((r) => ({ id: r.id, dollars: r.amount, title: r.title, at: new Date(r.created_at).toISOString() }));
}

// ── Reading: an event's and a project's details for the cards ──

/** For each post id that's an event or project, what its card shows to this viewer */
export async function detailsFor(db, postIds, viewerId) {
	const out = new Map();
	if (!postIds.length) return out;
	const evs = (await db.query(
		`select e.*, to_char(e.day, 'YYYY-MM-DD') as iso_day, p.author_type, p.author_id,
		        (select count(*)::int from event_rsvps r where r.post_id = e.post_id) as rsvp_count,
		        exists (select 1 from event_rsvps r where r.post_id = e.post_id and r.account_id = $2) as going
		 from post_events e join posts p on p.id = e.post_id where e.post_id = any($1::uuid[])`, [postIds, viewerId])).rows;
	for (const e of evs) {
		const host = e.author_type === 'person' ? e.author_id === viewerId : await speaksFor(db, viewerId, e.author_id, ['admin']);
		const attendees = (e.rsvp_public || host) && e.rsvp_count > 0
			? (await db.query(
				`select a.id, a.display_name as name, h.handle from event_rsvps r join accounts a on a.id = r.account_id and a.deleted_at is null
				 left join handles h on h.owner_type = 'person' and h.owner_id = a.id where r.post_id = $1 order by r.created_at`, [e.post_id])).rows
			: null;
		out.set(e.post_id, {
			event: {
				title: e.title, date: e.iso_day ?? e.date_text, start: e.start_time, end: e.end_time, venue: e.venue, address: e.address,
				capacity: e.capacity, rsvpCount: e.rsvp_count, going: e.going, full: e.capacity != null && e.rsvp_count >= e.capacity,
				rsvpPublic: e.rsvp_public, host, attendees
			}
		});
	}
	const prs = (await db.query(`select post_id from post_projects where post_id = any($1::uuid[])`, [postIds])).rows;
	for (const { post_id } of prs) {
		const p = await projectOf(db, post_id);
		if (!p) continue;
		const t = p.totals;
		out.set(post_id, {
			project: {
				title: p.title, goal: p.goal, currency: p.currency, backers: p.backers,
				raised: Object.fromEntries(Object.entries(p.raised).map(([k, v]) => [k, v.toString()])),
				goalBase: t.goalBase.toString(), raisedBase: t.raisedBase.toString(), remainingBase: t.remainingBase.toString(),
				pct: t.pct, funded: t.funded, also: t.also.map((a) => ({ unit: a.unit, amount: a.amount.toString() }))
			}
		});
	}
	return out;
}

// ── The calendar ──

/** Events with a date between two days (inclusive), earliest first: [{ postId, day }] */
export async function eventsBetween(db, { from, to, viewerId }) {
	const { rows } = await db.query(
		`select e.post_id, to_char(e.day, 'YYYY-MM-DD') as day from post_events e join posts p on p.id = e.post_id and p.deleted_at is null
		 where e.day between $1::date and $2::date
		   and not exists (select 1 from blocks bl where bl.blocker_id = $3 and bl.blocked_type = p.author_type and bl.blocked_id = p.author_id)
		 order by e.day, e.start_time, p.created_at`, [from, to, viewerId]);
	return rows.map((r) => ({ postId: r.post_id, day: r.day }));
}
