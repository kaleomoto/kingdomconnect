// Profiles, Supporters and Supporting (Gherkin file 02) and profile setup after joining (file 01).
import { blockedWordsInAll, filterMessage, textIsClean, usernameIsClean } from '../wordfilter.js';
import { slugifyHandle, handleIsWellFormed } from '../units.js';
import { CHURCH_MAX, JOB_MAX, PIN_MAX, clampBio, cleanWebsite } from '../profile-rules.js';
import { validZone, zoneOf } from '../time-zones.js';
import { AccountError, checkProfile, createOrganization, resolveHandle } from './accounts.js';
import { checkLocation, setOrgLocation } from './match.js';

export class ProfileError extends Error {
	constructor(code, message, field = null) {
		super(message);
		this.code = code;
		this.field = field;
	}
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = ['person', 'church', 'business'];
const LISTS = ['supporting', 'supporters'];
const keyOf = (type, id) => `${type}:${id}`;

/** Where a member's photo is served, or null when they haven't added one */
export const photoUrl = (accountId, version) => (version > 0 ? `/photo/${accountId}?v=${version}` : null);

// ── Reading a profile ──

/** Everything a profile page shows about a person, or null when the .tru name isn't a person's */
export async function profileByHandle(db, handle, viewerId = null) {
	const who = await resolveHandle(db, handle);
	if (!who || who.ownerType !== 'person') return null;
	const id = who.ownerId;
	const a = (await db.query(
		`select display_name, bio, job_title, website, city, region, country, time_zone, photo_version from accounts where id = $1`, [id])).rows[0];
	const n = (await db.query(
		`select (select count(*) from posts where author_type = 'person' and author_id = $1 and deleted_at is null and group_id is null)::int as posts,
		        (select count(*) from loves l join posts p on p.id = l.post_id where p.author_type = 'person' and p.author_id = $1 and p.deleted_at is null)::int as loves,
		        exists (select 1 from supports where supporter_id = $2 and target_type = 'person' and target_id = $1) as i_support`,
		[id, viewerId])).rows[0];
	const [supporters, supporting, churches] = await Promise.all([supportersOf(db, 'person', id), supportingOf(db, id), churchesOf(db, id)]);
	return {
		id, handle: who.handle, name: a.display_name, bio: a.bio, jobTitle: a.job_title, website: a.website,
		city: a.city, region: a.region, country: a.country, timeZone: a.time_zone,
		zone: zoneOf({ timeZone: a.time_zone, region: a.region, country: a.country }),
		photo: photoUrl(id, a.photo_version), churches,
		counts: { posts: n.posts, supporters: supporters.length, supporting: supporting.length, loves: n.loves },
		iSupport: n.i_support, isOwn: viewerId === id
	};
}

/** The churches a member belongs to, primary first */
export async function churchesOf(db, accountId) {
	const { rows } = await db.query(
		`select o.id, o.name, h.handle, o.city, o.region, o.country from church_members m
		 join organizations o on o.id = m.org_id and o.deleted_at is null and o.kind = 'church'
		 left join handles h on h.owner_type = 'church' and h.owner_id = o.id
		 where m.account_id = $1 order by m.position`, [accountId]);
	return rows.map((r) => ({ id: r.id, name: r.name, handle: r.handle, city: r.city, region: r.region, country: r.country }));
}

/** A church's members, with their photos (for the church page's member list) */
export async function churchMembers(db, orgId) {
	const { rows } = await db.query(
		`select a.id, a.display_name, h.handle, a.photo_version from church_members m
		 join accounts a on a.id = m.account_id and a.deleted_at is null
		 left join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where m.org_id = $1 order by m.joined_at`, [orgId]);
	return rows.map((r) => ({ id: r.id, name: r.display_name, handle: r.handle, photo: photoUrl(r.id, r.photo_version) }));
}

// ── Supporters and Supporting ──

const entry = (r) => ({ type: r.type, id: r.id, name: r.name, handle: r.handle, city: r.city, region: r.region, country: r.country, photo: r.type === 'person' ? photoUrl(r.id, r.photo_version) : null });

/** Everyone who supports a person, church or business. All supporters are people. */
export async function supportersOf(db, targetType, targetId) {
	const { rows } = await db.query(
		`select 'person' as type, a.id, a.display_name as name, h.handle, a.city, a.region, a.country, a.photo_version
		 from supports s join accounts a on a.id = s.supporter_id and a.deleted_at is null
		 left join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where s.target_type = $1 and s.target_id = $2`, [targetType, targetId]);
	return rows.map(entry);
}

/** Everyone a member supports: people, churches and businesses. Read from the same rows as Supporters. */
export async function supportingOf(db, accountId) {
	const { rows } = await db.query(
		`select s.target_type as type, s.target_id as id, coalesce(a.display_name, o.name) as name, h.handle,
		        coalesce(a.city, o.city) as city, coalesce(a.region, o.region) as region, coalesce(a.country, o.country) as country, a.photo_version
		 from supports s
		 left join accounts a on s.target_type = 'person' and a.id = s.target_id and a.deleted_at is null
		 left join organizations o on s.target_type <> 'person' and o.id = s.target_id and o.kind = s.target_type and o.deleted_at is null
		 left join handles h on h.owner_type = s.target_type and h.owner_id = s.target_id
		 where s.supporter_id = $1 and coalesce(a.id, o.id) is not null`, [accountId]);
	return rows.map(entry);
}

/** Inside a love's transaction: the person who loved now supports the author */
export async function addSupport(q, supporterId, targetType, targetId) {
	if (targetType === 'person' && targetId === supporterId) return;
	await q.query(`insert into supports (supporter_id, target_type, target_id) values ($1, $2, $3) on conflict do nothing`, [supporterId, targetType, targetId]);
}

/** Only the supporter can stop supporting. Their pin for that account goes too, and so does the other side's pin of them. */
export async function stopSupporting(db, { supporterId, targetType, targetId }) {
	if (!TYPES.includes(targetType) || !UUID.test(String(targetId))) throw new ProfileError('bad_target', 'Pick someone you support');
	return db.transaction(async (q) => {
		const gone = await q.query(`delete from supports where supporter_id = $1 and target_type = $2 and target_id = $3 returning 1`, [supporterId, targetType, targetId]);
		if (!gone.rows.length) throw new ProfileError('not_supporting', "You aren't supporting them");
		await dropPin(q, supporterId, 'supporting', targetType, targetId);
		if (targetType === 'person') await dropPin(q, targetId, 'supporters', 'person', supporterId);
	});
}

async function entriesFor(q, accountId, list) {
	return list === 'supporting' ? supportingOf(q, accountId) : supportersOf(q, 'person', accountId);
}
async function pinKeys(q, accountId, list) {
	const { rows } = await q.query(`select pinned_type, pinned_id from support_pins where account_id = $1 and list = $2 order by slot`, [accountId, list]);
	return rows.map((r) => keyOf(r.pinned_type, r.pinned_id));
}
async function writePins(q, accountId, list, keys) {
	await q.query(`delete from support_pins where account_id = $1 and list = $2`, [accountId, list]);
	for (const [i, k] of keys.entries()) {
		const [type, id] = k.split(':');
		await q.query(`insert into support_pins (account_id, list, slot, pinned_type, pinned_id) values ($1, $2, $3, $4, $5)`, [accountId, list, i + 1, type, id]);
	}
}
async function dropPin(q, accountId, list, type, id) {
	const keys = await pinKeys(q, accountId, list);
	const k = keyOf(type, id);
	if (keys.includes(k)) await writePins(q, accountId, list, keys.filter((x) => x !== k));
}

/** A member's Supporting or Supporters list: the featured ones in slot order, then everyone else by name */
export async function supportList(db, accountId, list) {
	if (!LISTS.includes(list)) throw new ProfileError('bad_list', 'Unknown list');
	const entries = await entriesFor(db, accountId, list);
	const byKey = new Map(entries.map((e) => [keyOf(e.type, e.id), e]));
	const pinned = (await pinKeys(db, accountId, list)).filter((k) => byKey.has(k)).map((k, i) => ({ ...byKey.get(k), slot: i + 1 }));
	const isPinned = new Set(pinned.map((e) => keyOf(e.type, e.id)));
	const rest = entries.filter((e) => !isPinned.has(keyOf(e.type, e.id))).sort((x, y) => x.name.localeCompare(y.name));
	return { pinned, rest, total: entries.length };
}

/** Pin an account into a numbered slot. The ones at that slot and after move down one. Up to 100. */
export async function pinAt(db, { accountId, list, type, id, slot }) {
	if (!LISTS.includes(list)) throw new ProfileError('bad_list', 'Unknown list');
	if (!TYPES.includes(type) || !UUID.test(String(id))) throw new ProfileError('bad_target', 'Pick someone on your list');
	return db.transaction(async (q) => {
		const live = new Set((await entriesFor(q, accountId, list)).map((e) => keyOf(e.type, e.id)));
		const k = keyOf(type, id);
		if (!live.has(k)) throw new ProfileError('not_listed', list === 'supporting' ? "You don't support them" : "They aren't one of your supporters");
		const keys = (await pinKeys(q, accountId, list)).filter((x) => live.has(x));
		const others = keys.filter((x) => x !== k);
		if (!keys.includes(k) && others.length >= PIN_MAX) throw new ProfileError('full', `Featured is full — unpin someone to make room (max ${PIN_MAX}).`);
		const at = Math.max(1, Math.min(Math.trunc(Number(slot)) || 1, others.length + 1));
		others.splice(at - 1, 0, k);
		await writePins(q, accountId, list, others);
		return at;
	});
}

export async function unpin(db, { accountId, list, type, id }) {
	if (!LISTS.includes(list)) throw new ProfileError('bad_list', 'Unknown list');
	return db.transaction((q) => dropPin(q, accountId, list, type, id));
}

// ── Editing ──

/** Bio, job title and website, cleaned. Throws when one has a filtered word. */
export function checkAbout({ bio, jobTitle, website }) {
	const b = clampBio(bio).trim();
	const job = String(jobTitle ?? '').trim();
	if ([...job].length > JOB_MAX) throw new ProfileError('job', `Keep your job title to ${JOB_MAX} characters`, 'jobTitle');
	const web = cleanWebsite(website);
	if (web === null) throw new ProfileError('website', 'Enter a web address like yoursite.com', 'website');
	const hits = blockedWordsInAll(b, job, web);
	if (hits.length) throw new ProfileError('filtered', filterMessage(hits), 'about');
	return { bio: b, jobTitle: job, website: web };
}

export function checkZone(tz) {
	const t = String(tz ?? 'auto').trim() || 'auto';
	if (t === 'auto') return 'auto';
	if (!validZone(t)) throw new ProfileError('time_zone', 'Pick a time zone', 'timeZone');
	return t;
}

/** A location, or null when the city is left empty */
function optionalPlace({ city, region, country }) {
	if (!String(city ?? '').trim()) return null;
	return checkLocation({ city, region, country });
}

const churchIdList = (ids) => [...new Set((Array.isArray(ids) ? ids : [ids]).map((x) => String(x ?? '').trim()).filter((x) => UUID.test(x)))];

/** Set the churches a member belongs to, in order (the first is their primary church). Up to 10. */
export async function setChurches(q, accountId, ids) {
	const list = churchIdList(ids);
	if (list.length > CHURCH_MAX) throw new ProfileError('churches', `You can list up to ${CHURCH_MAX} churches`, 'churches');
	const found = list.length ? (await q.query(`select id from organizations where id = any($1::uuid[]) and kind = 'church' and deleted_at is null`, [list])).rows.map((r) => r.id) : [];
	const ok = list.filter((id) => found.includes(id));
	const since = new Map((await q.query(`select org_id, joined_at from church_members where account_id = $1`, [accountId])).rows.map((r) => [r.org_id, r.joined_at]));
	await q.query(`delete from church_members where account_id = $1`, [accountId]);
	for (const [i, id] of ok.entries()) {
		await q.query(`insert into church_members (account_id, org_id, position, joined_at) values ($1, $2, $3, coalesce($4::timestamptz, now()))`, [accountId, id, i + 1, since.get(id) ?? null]);
	}
	return ok;
}

/** Save the Edit profile form. The .tru name changes only if no one else has it. */
export async function updateProfile(db, accountId, input) {
	const { name, handle } = checkProfile({ name: input.name, handle: input.handle });
	const about = checkAbout(input);
	const place = optionalPlace(input);
	const timeZone = checkZone(input.timeZone);
	const churchIds = churchIdList(input.churchIds);
	if (churchIds.length > CHURCH_MAX) throw new ProfileError('churches', `You can list up to ${CHURCH_MAX} churches`, 'churches');
	try {
		return await db.transaction(async (q) => {
			const was = (await q.query(`select handle from handles where owner_type = 'person' and owner_id = $1`, [accountId])).rows[0]?.handle;
			if (was !== handle) {
				if ((await q.query(`select 1 from handles where handle = $1`, [handle])).rows.length) throw new AccountError('handle', `@${handle}.tru is already taken`, 'handle');
				await q.query(`update handles set handle = $1 where owner_type = 'person' and owner_id = $2`, [handle, accountId]);
				await q.query(`insert into audit_log (actor_id, action, detail) values ($1, 'change_handle', $2)`, [accountId, JSON.stringify({ from: was, to: handle })]);
			}
			await q.query(
				`update accounts set display_name = $2, bio = $3, job_title = $4, website = $5, city = $6, region = $7, country = $8, time_zone = $9 where id = $1`,
				[accountId, name, about.bio, about.jobTitle, about.website, place?.city ?? null, place?.region ?? null, place?.country ?? null, timeZone]);
			await setChurches(q, accountId, churchIds);
			return { handle };
		});
	} catch (e) {
		if (e?.code === '23505') throw new AccountError('handle', `@${handle}.tru is already taken`, 'handle');
		throw e;
	}
}

// ── Setting up a profile after joining (file 01) ──

/** "Enter Community": saves the details and the churches chosen (a page made during setup is one of them). Blocked while anything has a filtered word. */
export async function finishSetup(db, accountId, input) {
	const about = checkAbout(input);
	const place = optionalPlace(input);
	const chosen = churchIdList(input.churchIds);
	return db.transaction(async (q) => {
		await q.query(`update accounts set bio = $2, job_title = $3, website = $4 where id = $1`, [accountId, about.bio, about.jobTitle, about.website]);
		if (place) await q.query(`update accounts set city = $2, region = $3, country = $4 where id = $1`, [accountId, place.city, place.region, place.country]);
		return setChurches(q, accountId, chosen);
	});
}

/** "Skip for now": keeps whichever of the bio, job title and website are clean, and drops the rest */
export async function skipSetup(db, accountId, input) {
	const keep = (v) => (textIsClean(v) ? v : '');
	const bio = keep(clampBio(input.bio).trim());
	const job = keep(String(input.jobTitle ?? '').trim().slice(0, JOB_MAX));
	const web = keep(cleanWebsite(input.website) ?? '');
	await db.query(`update accounts set bio = $2, job_title = $3, website = $4 where id = $1`, [accountId, bio, job, web]);
}

// ── Churches: finding one, or making its page ──

export async function searchChurches(db, text, limit = 8) {
	const t = String(text ?? '').trim().slice(0, 60).replace(/[\\%_]/g, '\\$&');
	const { rows } = await db.query(
		`select o.id, o.name, h.handle, o.city, o.region, o.country from organizations o
		 left join handles h on h.owner_type = 'church' and h.owner_id = o.id
		 where o.kind = 'church' and o.deleted_at is null and ($1 = '' or o.name ilike '%' || $1 || '%' or h.handle ilike $1 || '%')
		 order by o.name limit $2`, [t, limit]);
	return rows.map((r) => ({ id: r.id, name: r.name, handle: r.handle, city: r.city, region: r.region, country: r.country }));
}

async function freeChurchHandle(db, name) {
	let base = slugifyHandle(name).slice(0, 16);
	if (base.length < 3) base = (base + 'church').slice(0, 16);
	for (let i = 1; i < 50; i++) {
		const h = i === 1 ? base : `${base}${i}`;
		if (!handleIsWellFormed(h) || !usernameIsClean(h)) continue;
		if (!(await db.query(`select 1 from handles where handle = $1`, [h])).rows.length) return h;
	}
	throw new ProfileError('handle', 'Pick a different name for the church');
}

export const CHURCH_PAGES_PER_DAY = 3;

/** Make a church page while setting up or editing a profile. The maker becomes its admin and a member. */
export async function createChurchPage(db, { creatorId, name, city, region, country }) {
	name = String(name ?? '').trim().replace(/\s+/g, ' ');
	if (name.length < 2 || name.length > 80) throw new ProfileError('church_name', 'Enter the church’s name', 'churchName');
	if (!textIsClean(name)) throw new ProfileError('filtered', filterMessage(blockedWordsInAll(name)), 'churchName');
	const place = checkLocation({ city, region, country });
	// Keeps one account from flooding the church list
	const recent = (await db.query(
		`select count(*)::int as n from organizations o join org_roles r on r.org_id = o.id and r.role = 'admin'
		 where r.account_id = $1 and o.kind = 'church' and o.created_at > now() - interval '1 day'`, [creatorId])).rows[0].n;
	if (recent >= CHURCH_PAGES_PER_DAY) throw new ProfileError('too_many', `You can make up to ${CHURCH_PAGES_PER_DAY} church pages a day`, 'churchName');
	const handle = await freeChurchHandle(db, name);
	const id = await createOrganization(db, { kind: 'church', name, handle, creatorId });
	await setOrgLocation(db, id, place);
	await db.transaction(async (q) => {
		const n = (await q.query(`select coalesce(max(position), 0)::int as n from church_members where account_id = $1`, [creatorId])).rows[0].n;
		if (n < CHURCH_MAX) await q.query(`insert into church_members (account_id, org_id, position) values ($1, $2, $3) on conflict do nothing`, [creatorId, id, n + 1]);
	});
	return { id, name, handle, ...place };
}

// ── Photos ──
export const PHOTO_MAX_BYTES = 300 * 1024;

/** Width and height from a JPEG's frame header, or null when it isn't a JPEG */
export function jpegSize(b) {
	if (!b || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
	let i = 2;
	while (i + 9 < b.length) {
		if (b[i] !== 0xff) return null;
		const m = b[i + 1];
		if (m === 0xff) { i += 1; continue; }
		if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { i += 2; continue; }
		const len = (b[i + 2] << 8) | b[i + 3];
		if (len < 2) return null;
		if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
		i += 2 + len;
	}
	return null;
}

/** Save a profile photo. The browser crops it to a centered square first; the server only takes square JPEGs. */
export async function setPhoto(db, accountId, bytes) {
	const b = bytes instanceof Uint8Array ? bytes : null;
	if (!b || !b.length) throw new ProfileError('photo', 'Choose a photo');
	if (b.length > PHOTO_MAX_BYTES) throw new ProfileError('photo', 'That photo is too large — try a smaller one');
	const size = jpegSize(b);
	if (!size || size.width !== size.height || size.width < 64 || size.width > 1024) throw new ProfileError('photo', 'That photo couldn’t be used — try another');
	await db.transaction(async (q) => {
		await q.query(`insert into profile_photos (account_id, image) values ($1, $2) on conflict (account_id) do update set image = excluded.image, updated_at = now()`, [accountId, b]);
		await q.query(`update accounts set photo_version = photo_version + 1 where id = $1`, [accountId]);
	});
	return size;
}

export async function removePhoto(db, accountId) {
	await db.transaction(async (q) => {
		await q.query(`delete from profile_photos where account_id = $1`, [accountId]);
		await q.query(`update accounts set photo_version = 0 where id = $1`, [accountId]);
	});
}

export async function photoBytes(db, accountId) {
	if (!UUID.test(String(accountId))) return null;
	const r = (await db.query(`select p.image from profile_photos p join accounts a on a.id = p.account_id and a.deleted_at is null where p.account_id = $1`, [accountId])).rows[0];
	return r ? new Uint8Array(r.image) : null;
}
