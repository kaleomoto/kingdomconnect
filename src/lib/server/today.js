// Prayer requests and the Today row (Gherkin file 11). A prayer request (5 to 280 characters, with or
// without the member's name) shows for 24 hours. The Today row at the top of Home holds, in order:
// churches streaming live, my churches' services later today, my prayer requests, today's events, and
// other people's prayer requests.
import { textIsClean, blockedWordsInAll, filterMessage } from '../wordfilter.js';
import { zoneOf } from '../time-zones.js';
import { clock, liveStatus, servicesOf, LIVE_HOURS } from './churches.js';
import { photoUrl } from './profiles.js';
import { notify } from './tags.js';

export class PrayerError extends Error {
	/** @param {string} code @param {string} message */
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

export const PRAYER_HOURS = 24;
export const PRAYER_MIN = 5;
export const PRAYER_MAX = 280;
export const PRAYER_TEXT = {
	shared: '🙏 Shared for 24 hours',
	removed: 'Prayer request removed',
	tooShort: `A prayer request needs at least ${PRAYER_MIN} characters`,
	tooLong: `A prayer request can be up to ${PRAYER_MAX} characters`
};
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'They';
const fresh = (now) => new Date(now - PRAYER_HOURS * 3600_000).toISOString();

export function checkPrayer(text) {
	const t = String(text ?? '').trim();
	if (t.length < PRAYER_MIN) throw new PrayerError('too_short', PRAYER_TEXT.tooShort);
	if (t.length > PRAYER_MAX) throw new PrayerError('too_long', PRAYER_TEXT.tooLong);
	if (!textIsClean(t)) throw new PrayerError('filtered', filterMessage(blockedWordsInAll(t)));
	return t;
}

export async function sharePrayer(db, { authorId, text, anonymous = false }) {
	const body = checkPrayer(text);
	const { rows } = await db.query(`insert into prayer_requests (author_id, body, anonymous) values ($1, $2, $3) returning id`, [authorId, body, !!anonymous]);
	return { id: rows[0].id, message: PRAYER_TEXT.shared };
}

async function liveRequest(q, id, now) {
	const r = (await q.query(
		`select p.*, a.display_name from prayer_requests p join accounts a on a.id = p.author_id
		 where p.id = $1 and p.removed_at is null and p.created_at > $2`, [id, fresh(now)])).rows[0];
	if (!r) throw new PrayerError('gone', 'That prayer request has ended');
	return r;
}

/** I prayed for someone's request. They see who prayed (anonymous requests too: only the author sees). */
export async function prayFor(db, { actorId, requestId, now = Date.now() }) {
	const r = await liveRequest(db, requestId, now);
	if (r.author_id === actorId) throw new PrayerError('own', 'This is your own prayer request');
	const { rows } = await db.query(`insert into prayers (request_id, account_id) values ($1, $2) on conflict do nothing returning request_id`, [requestId, actorId]);
	if (rows.length) await notify(db, { recipientId: r.author_id, kind: 'prayer', actor: { type: 'person', id: actorId }, text: 'prayed for your request', snippet: r.body });
	return { message: r.anonymous ? '🙏 Prayed' : `🙏 Prayed — ${firstName(r.display_name)} will see you prayed` };
}

export async function removePrayer(db, { actorId, requestId }) {
	const { rows } = await db.query(`update prayer_requests set removed_at = now() where id = $1 and author_id = $2 and removed_at is null returning id`, [requestId, actorId]);
	if (!rows.length) throw new PrayerError('forbidden', 'Only its author can remove this prayer request');
	return { message: PRAYER_TEXT.removed };
}

/** The viewer's own time zone (chosen, or from their place), for "today" */
async function viewerZone(db, viewerId) {
	const a = (await db.query(`select time_zone, region, country from accounts where id = $1`, [viewerId])).rows[0];
	return (a && zoneOf({ timeZone: a.time_zone, region: a.region, country: a.country })) || 'UTC';
}
const dateIn = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

/**
 * The Today row for a viewer, first to last:
 *   live churches · my services later today · my prayer requests · today's events · other people's prayers
 * Live churches I belong to or support come first; others' prayers from my churches and the people I
 * support come before the rest. Nothing from anyone I blocked.
 */
export async function todayRow(db, { viewerId, now = Date.now() }) {
	const blocked = (await db.query(`select blocked_type, blocked_id from blocks where blocker_id = $1`, [viewerId])).rows;
	const isBlocked = (type, id) => blocked.some((b) => b.blocked_type === type && b.blocked_id === id);
	const items = [];

	// Churches that might be live or have a service today: a recent manual stream, or any weekly service
	const churches = (await db.query(
		`select o.id, o.name, o.city, o.region, o.country, o.stream_url, o.live_started_at, h.handle,
		        exists (select 1 from church_members m where m.org_id = o.id and m.account_id = $1)
		          or exists (select 1 from org_roles r where r.org_id = o.id and r.account_id = $1) as mine,
		        exists (select 1 from loves l join posts p on p.id = l.post_id where l.account_id = $1 and p.author_type = 'church' and p.author_id = o.id) as supporting
		 from organizations o join handles h on h.owner_type = 'church' and h.owner_id = o.id
		 where o.kind = 'church' and o.deleted_at is null
		   and (o.live_started_at > $2 or exists (select 1 from church_services s where s.org_id = o.id))`,
		[viewerId, new Date(now - LIVE_HOURS * 3600_000).toISOString()])).rows.filter((c) => !isBlocked('church', c.id));
	const withStatus = [];
	for (const c of churches) withStatus.push({ c, st: liveStatus(c, await servicesOf(db, c.id), now) });
	const rank = (c) => (c.mine ? 2 : 0) + (c.supporting ? 1 : 0);
	for (const { c, st } of withStatus.filter((x) => x.st.live).sort((a, b) => rank(b.c) - rank(a.c) || a.c.name.localeCompare(b.c.name))) {
		items.push({ id: `live_${c.id}`, kind: 'live', title: c.name, label: c.name, handle: c.handle, subtitle: st.manual ? 'Live now' : st.name, streamUrl: st.streamUrl || null, city: c.city });
	}
	for (const { c, st } of withStatus.filter((x) => !x.st.live && x.c.mine && x.st.later?.length)) {
		const s = st.later[0];
		items.push({ id: `svc_${c.id}_${s.startsAt}`, kind: 'service', title: c.name, label: clock(s.startsAt), handle: c.handle, subtitle: `${s.name} · later today at ${clock(s.startsAt)}` });
	}

	const prayers = (await db.query(
		`select p.id, p.author_id, p.body, p.anonymous, p.created_at, a.display_name, a.photo_version, h.handle,
		        (select count(*)::int from prayers x where x.request_id = p.id) as praying,
		        exists (select 1 from prayers x where x.request_id = p.id and x.account_id = $1) as i_prayed,
		        (select array_agg(pa.display_name order by x.created_at) from prayers x join accounts pa on pa.id = x.account_id where x.request_id = p.id) as prayed_by,
		        exists (select 1 from church_members m1 join church_members m2 on m2.org_id = m1.org_id where m1.account_id = $1 and m2.account_id = p.author_id) as same_church,
		        exists (select 1 from loves l join posts lp on lp.id = l.post_id where l.account_id = $1 and lp.author_type = 'person' and lp.author_id = p.author_id) as supporting
		 from prayer_requests p join accounts a on a.id = p.author_id and a.deleted_at is null
		 left join handles h on h.owner_type = 'person' and h.owner_id = p.author_id
		 where p.removed_at is null and p.created_at > $2
		 order by p.created_at desc`, [viewerId, fresh(now)])).rows.filter((p) => !isBlocked('person', p.author_id));
	const prayerItem = (p, mine) => ({
		id: p.id, kind: 'prayer', mine, anonymous: p.anonymous, body: p.body, praying: p.praying, iPrayed: p.i_prayed,
		// Only the author sees who prayed
		prayedBy: mine ? p.prayed_by || [] : [],
		label: mine ? 'Your prayer' : p.anonymous ? 'Anonymous' : firstName(p.display_name),
		title: mine ? 'Your prayer request' : p.anonymous ? 'Anonymous member' : p.display_name,
		author: mine || p.anonymous ? null : { name: p.display_name, handle: p.handle, photo: photoUrl(p.author_id, p.photo_version) },
		endsAt: new Date(new Date(p.created_at).getTime() + PRAYER_HOURS * 3600_000).toISOString(), createdAt: p.created_at
	});
	for (const p of prayers.filter((p) => p.author_id === viewerId)) items.push(prayerItem(p, true));

	const today = dateIn(now, await viewerZone(db, viewerId));
	const events = (await db.query(
		`select p.id, p.author_type, p.author_id, e.title, e.start_time, e.end_time, e.venue
		 from post_events e join posts p on p.id = e.post_id and p.deleted_at is null
		 where e.day = $1::date order by e.start_time`, [today])).rows.filter((e) => !isBlocked(e.author_type, e.author_id));
	for (const e of events) {
		items.push({ id: `ev_${e.id}`, kind: 'event', postId: e.id, title: e.title, label: e.start_time || 'Today', subtitle: [e.end_time ? `${e.start_time}–${e.end_time}` : e.start_time, e.venue].filter(Boolean).join(' · ') });
	}

	const others = prayers.filter((p) => p.author_id !== viewerId);
	const closeness = (p) => (p.same_church ? 2 : 0) + (p.supporting ? 1 : 0);
	others.sort((a, b) => Number(a.i_prayed) - Number(b.i_prayed) || closeness(b) - closeness(a) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
	for (const p of others) items.push(prayerItem(p, false));
	return items;
}
