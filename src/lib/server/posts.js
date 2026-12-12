// Posts, the home feed and TRUgv loves (Gherkin file 03), with their comments and @tags (file 04).
import { randomUUID } from 'node:crypto';
import { textIsClean, blockedWordsInAll, filterMessage } from '../wordfilter.js';
import { LedgerError, ownerWalletId, postTransaction, systemWalletId } from './ledger.js';
import { POST_TYPES, PHOTO_MAX, PHOTO_TOO_BIG, defaultSort, FEED_TABS, filtersFor } from '../feed-rules.js';
import { commentsFor } from './comments.js';
import { resolveTags, notifyTags } from './tags.js';
import { checkEvent, checkProject, insertEvent, insertProject, detailsFor } from './events.js';
import { photoUrl } from './profiles.js';
import { couplePostName } from '../marriage.js';
import { adsFor, spaceAds, rememberSlots, sabbathFor, SABBATH_BOOST } from './ads.js';
import { nowMs } from './clock.js';

export { POST_TYPES };
export const LOVE_AMOUNTS = [1n, 5n, 10n, 25n];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PostError extends Error {
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

// ── Making posts ──

/** What a photo is, from its first bytes; null for anything that isn't a JPEG, PNG, WebP or GIF */
export function photoType(bytes) {
	const b = bytes;
	if (!b || b.length < 12) return null;
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
	if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
	if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
	if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
	return null;
}

/** Can this person speak for a church or business page? Admins and moderators can. */
async function speaksFor(q, actorId, orgId, roles = ['admin', 'moderator']) {
	const { rows } = await q.query(`select 1 from org_roles where org_id = $1 and account_id = $2 and role = any($3::text[])`, [orgId, actorId, roles]);
	return rows.length > 0;
}

/**
 * Make a post. `as` posts for a church or business page the person helps run. A photo must be under
 * 4 MB. A boost sets `budget` TRUgv aside in the Ad Budget Escrow, bidding `bid` TRUgv per view.
 */
export async function createPost(db, { actorId, as = null, couple = false, type = 'post', content, photo = null, boost = null, event = null, project = null }) {
	content = String(content || '').trim();
	if (!POST_TYPES.includes(type)) throw new PostError('type', 'Pick a post type');
	// Events and projects also carry a title, a date or a goal (file 05); every post needs a description
	const ev = type === 'event' ? checkEvent(event) : null;
	const pr = type === 'project' ? checkProject(project) : null;
	if (!content) throw new PostError('empty', ev ? 'Describe your event' : pr ? 'Describe your project' : 'Write something first');
	if (content.length > 5000) throw new PostError('long', 'Posts can be up to 5,000 characters');
	if (!textIsClean(content)) throw new PostError('filtered', filterMessage(blockedWordsInAll(content)));
	const author = as ? { type: as.type, id: as.id } : { type: 'person', id: actorId };
	if (author.type !== 'person') {
		if (!['church', 'business'].includes(author.type) || !(await speaksFor(db, actorId, author.id))) throw new PostError('forbidden', 'Only the page’s admins and moderators can post for it');
	}
	// A post from the marriage (file 08) is signed by both spouses but stays the poster's own
	let marriageId = null;
	if (couple) {
		if (author.type !== 'person') throw new PostError('couple', 'Only you can post from your marriage');
		marriageId = (await db.query(
			`select m.id from marriage_spouses s join marriages m on m.id = s.marriage_id and m.status = 'linked' where s.account_id = $1`,
			[actorId])).rows[0]?.id;
		if (!marriageId) throw new PostError('couple', 'You’re not linked to a spouse anymore');
	}
	let mime = null;
	if (photo && photo.length) {
		if (photo.length >= PHOTO_MAX) throw new PostError('photo_size', PHOTO_TOO_BIG);
		mime = photoType(photo);
		if (!mime) throw new PostError('photo_type', 'Photos can be JPEG, PNG, WebP or GIF');
	}
	if (boost) {
		const { budget, bid } = boost;
		if (typeof budget !== 'bigint' || budget <= 0n) throw new PostError('boost', 'Enter a boost budget above zero');
		if (typeof bid !== 'bigint' || bid <= 0n) throw new PostError('boost', 'Enter how much to pay per view');
		if (bid > budget) throw new PostError('boost', 'The price per view can’t be more than the budget');
		if (bid > 10_000n) throw new PostError('boost', 'The most you can bid is 10,000 TRUgv per view');
		if ((await sabbathFor(db, actorId)).active) throw new PostError('sabbath', SABBATH_BOOST);
	}

	const id = randomUUID();
	const insert = async (q) => {
		const { rows } = await q.query(
			`insert into posts (id, author_type, author_id, actor_id, type, content, marriage_id) values ($1, $2, $3, $4, $5, $6, $7) returning id, created_at`,
			[id, author.type, author.id, actorId, type, content, marriageId]);
		if (mime) await q.query(`insert into post_photos (post_id, mime, image) values ($1, $2, $3)`, [id, mime, photo]);
		if (ev) await insertEvent(q, id, ev);
		if (pr) await insertProject(q, id, pr);
		await notifyTags(q, { text: content, actor: author, actorId, where: 'a post', postId: id });
		return rows[0];
	};
	if (!boost) return db.transaction(insert);

	// The budget leaves the author's wallet into the Ad Budget Escrow in the same step as the post is made
	let post;
	await postTransaction(db, {
		type: 'boost', actorId, memo: `👁 Boosted post · ${boost.bid.toLocaleString('en-US')} per view`, ref: { type: 'post', id },
		entries: [
			{ walletId: await ownerWalletId(db, author.type, author.id, 'main', 'TRUG'), amount: -boost.budget },
			{ walletId: await systemWalletId(db, 'ad_budget_escrow', 'TRUG'), amount: boost.budget }
		],
		within: async (q, tx) => {
			post = await insert(q);
			await q.query(
				`insert into post_boosts (post_id, payer_type, payer_id, budget, bid, ledger_tx, created_by) values ($1, $2, $3, $4, $5, $6, $7)`,
				[id, author.type, author.id, boost.budget.toString(), boost.bid.toString(), tx.id, actorId]);
		}
	});
	return post;
}

async function postFor(q, postId) {
	if (!UUID.test(String(postId))) return null;
	return (await q.query(`select id, type, author_type, author_id, actor_id from posts where id = $1 and deleted_at is null`, [postId])).rows[0] ?? null;
}
/** Members delete only their own posts; a page's posts are its admins' to delete */
async function ownsPost(q, post, actorId) {
	return post.author_type === 'person' ? post.author_id === actorId : speaksFor(q, actorId, post.author_id, ['admin']);
}

/** Delete a post (it's kept, hidden, for the record). Any boost budget not yet spent goes back. */
export async function deletePost(db, { postId, actorId }) {
	const post = await postFor(db, postId);
	if (!post) throw new PostError('missing', 'That post is gone');
	if (!(await ownsPost(db, post, actorId))) throw new PostError('forbidden', 'You can only delete your own posts');
	const hide = (q) => q.query(`update posts set deleted_at = now() where id = $1 and deleted_at is null`, [postId]);
	// Every boost and campaign on it gives back what's left, to whoever paid
	const funds = [
		...(await db.query(`select 'post_boosts' as tbl, id, payer_type, payer_id, (budget - spent - refunded) as left from post_boosts where post_id = $1 and budget - spent - refunded > 0`, [postId])).rows,
		...(await db.query(`select 'ad_campaigns' as tbl, id, payer_type, payer_id, (budget - spent - refunded) as left from ad_campaigns where post_id = $1 and status = 'active'`, [postId])).rows
	];
	if (!funds.length) return db.transaction(hide);
	const escrow = await systemWalletId(db, 'ad_budget_escrow', 'TRUG');
	for (const [i, f] of funds.entries()) {
		const left = BigInt(f.left);
		const done = async (q) => {
			if (f.tbl === 'ad_campaigns') await q.query(`update ad_campaigns set refunded = refunded + $2, status = 'cancelled', closed_at = now() where id = $1`, [f.id, left.toString()]);
			else await q.query(`update post_boosts set refunded = refunded + $2 where id = $1`, [f.id, left.toString()]);
			if (i === funds.length - 1) await hide(q);
		};
		if (left <= 0n) { await db.transaction(done); continue; }
		await postTransaction(db, {
			type: 'boost_refund', actorId, memo: '↩ Boost refund — post deleted', ref: { type: 'post', id: postId },
			entries: [{ walletId: escrow, amount: -left }, { walletId: await ownerWalletId(db, f.payer_type, f.payer_id, 'main', 'TRUG'), amount: left }],
			within: done
		});
	}
}

/** The poster, or an admin of the page that posted it, marks a need fulfilled (or not) */
export async function markFulfilled(db, { postId, actorId, on = true }) {
	const post = await postFor(db, postId);
	if (!post) throw new PostError('missing', 'That post is gone');
	if (post.type !== 'need') throw new PostError('not_need', 'Only needs can be marked fulfilled');
	if (!(await ownsPost(db, post, actorId))) throw new PostError('forbidden', 'Only the person who posted this need can mark it fulfilled');
	await db.query(
		`update posts set fulfilled_at = case when $2 then coalesce(fulfilled_at, now()) end, fulfilled_by = case when $2 then $3::uuid end where id = $1`,
		[postId, !!on, actorId]);
}

/** Views count people, not looks: once per person per post, and never the poster's own */
export async function recordViews(db, { viewerId, postIds }) {
	const ids = [...new Set((postIds || []).map(String))].filter((id) => UUID.test(id)).slice(0, 100);
	if (!ids.length) return 0;
	const { rows } = await db.query(
		`insert into post_views (post_id, viewer_id)
		 select p.id, $1 from posts p
		 where p.id = any($2::uuid[]) and p.deleted_at is null and not (p.author_type = 'person' and p.author_id = $1)
		 on conflict do nothing returning post_id`, [viewerId, ids]);
	return rows.length;
}

export async function photoOf(db, postId) {
	if (!UUID.test(String(postId))) return null;
	const r = (await db.query(`select ph.mime, ph.image from post_photos ph join posts p on p.id = ph.post_id and p.deleted_at is null where ph.post_id = $1`, [postId])).rows[0];
	return r ? { mime: r.mime, bytes: new Uint8Array(r.image) } : null;
}

// ── Ranking: loves count people, not money ──

export const LOVE_RULES = { pointsPerPerson: 1000, ageSteps: [[1, 0.1], [7, 0.3], [30, 0.6]], verifiedFloor: 0.8, inactiveWeight: 0.25 };

/** How much one person's love counts: new accounts little, verified ones near full, inactive ones a quarter */
export function loverWeight({ createdAt, verified, active }, now = Date.now()) {
	const days = Math.max(0, (now - new Date(createdAt).getTime()) / 86400000);
	let w = 1;
	for (const [under, weight] of LOVE_RULES.ageSteps) if (days < under) { w = weight; break; }
	if (verified) w = Math.max(w, LOVE_RULES.verifiedFloor);
	return w * (active ? 1 : LOVE_RULES.inactiveWeight);
}

/**
 * A post's love score from the people who loved it (each once, however much they sent). Loves from one
 * circle (a church, or else a city) count less each: the 2nd ÷√2, the 3rd ÷√3, and so on.
 */
export function loveScore(lovers, now = Date.now()) {
	const circles = new Map();
	for (const l of lovers) {
		const list = circles.get(l.circle) ?? [];
		list.push(loverWeight(l, now));
		circles.set(l.circle, list);
	}
	let score = 0;
	for (const ws of circles.values()) ws.sort((a, b) => b - a).forEach((w, i) => { score += w / Math.sqrt(i + 1); });
	return score;
}

/** The Top score: love points, then a lift while a boost has budget left, and a little for events and projects */
export function topScore({ score, boostBid = 0n, boostLeft = 0n, type }) {
	const lovePoints = score * LOVE_RULES.pointsPerPerson;
	const boost = boostLeft > 0n && boostBid > 0n ? 1000 * Math.log2(1 + Number(boostBid)) * (0.5 + Math.min(1, score / 5)) : 0;
	return lovePoints + boost + (type === 'project' ? 200 : 0) + (type === 'event' ? 150 : 0);
}

/** Love scores for some posts, read from who loved them */
export async function loveScores(db, postIds, now = Date.now()) {
	const scores = new Map(postIds.map((id) => [id, 0]));
	if (!postIds.length) return scores;
	const { rows } = await db.query(
		`select l.post_id, a.created_at, a.id_verified, a.plan, a.city, a.region, a.country,
		        (select cm.org_id from church_members cm where cm.account_id = a.id order by cm.position limit 1) as church,
		        (exists (select 1 from supports s where s.target_type = 'person' and s.target_id = a.id)
		         or exists (select 1 from offers_needs o where o.owner_type = 'person' and o.owner_id = a.id)
		         or exists (select 1 from posts p2 where p2.author_type = 'person' and p2.author_id = a.id and p2.deleted_at is null)) as active
		 from (select distinct l.post_id, l.account_id from loves l join posts p on p.id = l.post_id
		       where l.post_id = any($1::uuid[]) and l.amount > 0 and not (p.author_type = 'person' and p.author_id = l.account_id)) l
		 join accounts a on a.id = l.account_id and a.deleted_at is null`, [postIds]);
	const byPost = new Map();
	for (const r of rows) {
		const place = r.city ? `place:${r.city.toLowerCase()}|${(r.region || '').toLowerCase()}|${(r.country || 'US').toLowerCase()}` : 'unknown';
		const lover = { createdAt: r.created_at, verified: r.id_verified || r.plan !== 'free', active: r.active, circle: r.church ? `church:${r.church}` : place };
		byPost.set(r.post_id, [...(byPost.get(r.post_id) ?? []), lover]);
	}
	for (const [id, lovers] of byPost) scores.set(id, loveScore(lovers, now));
	return scores;
}

// ── Reading posts ──

const SELECT = `
	select p.id, p.type, p.content, p.created_at, p.author_type, p.author_id, p.fulfilled_at,
	       coalesce(a.display_name, o.name) as author_name, h.handle as author_handle, a.photo_version,
	       (select coalesce(sum(l.amount), 0) from loves l where l.post_id = p.id)::text as loved,
	       (select count(*) from loves l where l.post_id = p.id)::int as love_count,
	       (select coalesce(sum(l.amount), 0) from loves l where l.post_id = p.id and l.account_id = $1)::text as my_love,
	       (select count(*) from post_views v where v.post_id = p.id)::int as views,
	       exists (select 1 from post_photos ph where ph.post_id = p.id) as has_photo,
	       b.bid::text as boost_bid, b.left_total::text as boost_left, b.budget::text as boost_budget,
	       (p.author_type <> 'person' and exists (select 1 from org_roles r where r.org_id = p.author_id and r.account_id = $1 and r.role = 'admin')) as i_admin,
	       mg.id as marriage_id, mg.husband_id, mh.display_name as husband_name, mh.photo_version as husband_pv, hh.handle as husband_handle,
	       mg.wife_id, mw.display_name as wife_name, mw.photo_version as wife_pv, hw.handle as wife_handle
	from posts p
	left join accounts a on p.author_type = 'person' and a.id = p.author_id and a.deleted_at is null
	left join organizations o on p.author_type <> 'person' and o.id = p.author_id and o.deleted_at is null
	left join handles h on h.owner_type = p.author_type and h.owner_id = p.author_id
	left join lateral (
		select max(bb.bid) filter (where bb.budget - bb.spent - bb.refunded > 0) as bid,
		       sum(bb.budget - bb.spent - bb.refunded) as left_total, sum(bb.budget) as budget
		from post_boosts bb where bb.post_id = p.id) b on true
	left join marriages mg on mg.id = p.marriage_id and mg.status = 'linked'
	left join accounts mh on mh.id = mg.husband_id and mh.deleted_at is null
	left join accounts mw on mw.id = mg.wife_id and mw.deleted_at is null
	left join handles hh on hh.owner_type = 'person' and hh.owner_id = mg.husband_id
	left join handles hw on hw.owner_type = 'person' and hw.owner_id = mg.wife_id
	where p.deleted_at is null and p.group_id is null and coalesce(a.id, o.id) is not null`;
// The feed leaves out accounts I've blocked (files 02, 23)
const NOT_BLOCKED = `not exists (select 1 from blocks bl where bl.blocker_id = $1 and bl.blocked_type = p.author_type and bl.blocked_id = p.author_id)`;

function shape(r, viewerId) {
	const own = r.author_type === 'person' ? r.author_id === viewerId : r.i_admin;
	const left = r.boost_left ? BigInt(r.boost_left) : 0n;
	return {
		id: r.id, type: r.type, content: r.content, at: new Date(r.created_at).toISOString(),
		authorType: r.author_type, authorId: r.author_id, authorName: r.author_name, authorHandle: r.author_handle,
		authorPhoto: r.photo_version > 0 ? `/photo/${r.author_id}?v=${r.photo_version}` : null,
		loved: r.loved, loveCount: r.love_count, myLove: r.my_love, views: r.views,
		photo: r.has_photo ? `/post-photo/${r.id}` : null,
		fulfilled: !!r.fulfilled_at, fulfilledAt: r.fulfilled_at ? new Date(r.fulfilled_at).toISOString() : null,
		boosted: left > 0n,
		boost: own && r.boost_budget ? { budget: r.boost_budget, bid: r.boost_bid, left: left.toString() } : null,
		mine: r.author_type === 'person' && r.author_id === viewerId, // you can't love your own post
		canDelete: !!own, canFulfill: !!own && r.type === 'need',
		couple: coupleOf(r),
		_bid: r.boost_bid ? BigInt(r.boost_bid) : 0n, _left: left
	};
}
const strip = ({ _bid, _left, ...p }) => p;

/** A post from a marriage: both spouses, husband first, signed "Marcus & Rachel T." */
function coupleOf(r) {
	if (!r.marriage_id || !r.husband_name || !r.wife_name) return null;
	const husband = { id: r.husband_id, name: r.husband_name, handle: r.husband_handle, photo: photoUrl(r.husband_id, r.husband_pv) };
	const wife = { id: r.wife_id, name: r.wife_name, handle: r.wife_handle, photo: photoUrl(r.wife_id, r.wife_pv) };
	return { name: couplePostName(husband, wife), husband, wife };
}

/** Posts newest first: one author's (a profile), one post, or everyone's */
export async function listFeed(db, { viewerId, limit = 50, authorId = null, postId = null, postIds = null }) {
	const where = [], params = [viewerId || null, limit];
	// A profile shows its own posts and the posts from its marriage, whichever spouse wrote them
	if (authorId) { params.push(authorId); where.push(`(p.author_id = $${params.length} or $${params.length} in (mg.husband_id, mg.wife_id))`); }
	if (postId) { params.push(postId); where.push(`p.id = $${params.length}`); }
	if (postIds) { params.push(postIds.filter((id) => UUID.test(String(id)))); where.push(`p.id = any($${params.length}::uuid[])`); }
	if (!authorId && !postId) where.push(NOT_BLOCKED);
	const { rows } = await db.query(`${SELECT} ${where.map((w) => `and ${w}`).join(' ')} order by p.created_at desc limit $2`, params);
	return withComments(db, rows.map((r) => strip(shape(r, viewerId))), viewerId);
}

/** One post as the feed shows it, or null if it doesn't exist (any more) */
export async function getPost(db, { postId, viewerId }) {
	if (!UUID.test(String(postId))) return null;
	return (await listFeed(db, { viewerId, limit: 1, postId }))[0] ?? null;
}

/** Why an open need or offer fits me, in the prototype's words; null if it doesn't */
export function matchReason(post, me, author) {
	const text = post.content.toLowerCase();
	const lower = (xs) => (xs || []).map((x) => x.toLowerCase());
	if (post.type === 'need') {
		const hit = lower(me.offers).find((o) => text.includes(o) || lower(author?.needs).includes(o));
		return hit ? `You could help · you offer ${hit}` : null;
	}
	if (post.type === 'offer') {
		const hit = lower(me.needs).find((n) => text.includes(n) || lower(author?.offers).includes(n));
		return hit ? `Matches your need · ${hit}` : null;
	}
	return null;
}

const TAB_WHERE = {
	foryou: () => null,
	supporting: () => `exists (select 1 from supports s where s.supporter_id = $1 and s.target_type = p.author_type and s.target_id = p.author_id)`,
	supporters: () => `p.author_type = 'person' and exists (select 1 from supports s where s.supporter_id = p.author_id and s.target_type = 'person' and s.target_id = $1)`,
	church: () => `((p.author_type = 'person' and exists (select 1 from church_members m1 join church_members m2 on m2.org_id = m1.org_id where m1.account_id = $1 and m2.account_id = p.author_id))
	               or (p.author_type = 'church' and exists (select 1 from church_members m where m.account_id = $1 and m.org_id = p.author_id)))`,
	needs: () => `p.type in ('need', 'offer') and p.fulfilled_at is null and not (p.author_type = 'person' and p.author_id = $1)`
};
// `filter` is one of filtersFor(tab)'s ids by the time it gets here (feed() checks), so it's safe in the text
const FILTER_WHERE = (filter) => (filter === 'fulfilled' ? `p.fulfilled_at is not null` : filter && filter !== 'all' ? `p.type = '${filter}'` : null);
const CANDIDATES = 300;

/**
 * The home feed: one tab ("For you", Supporting, Supporters, My church, Nearby, Needs & offers), sorted
 * by Top or Latest, filtered to one kind of post. Returns the posts and, when it has one, a note.
 */
export async function feed(db, { viewerId, tab = 'foryou', sort = null, filter = 'all', limit = 50, now = Date.now() }) {
	if (!FEED_TABS.some((t) => t.id === tab)) tab = 'foryou';
	if (!['top', 'latest'].includes(sort)) sort = defaultSort(tab);
	if (!filtersFor(tab).some((f) => f.id === filter)) filter = 'all';
	const base = [NOT_BLOCKED, FILTER_WHERE(filter)].filter(Boolean);
	const run = async (where, extra = []) => (await db.query(
		`${SELECT} ${[...base, ...where].map((w) => `and ${w}`).join(' ')} order by p.created_at desc limit $2`, [viewerId, CANDIDATES, ...extra])).rows;

	let rows, note = null;
	if (tab === 'nearby') {
		// People and pages in my city; when my city is quiet, my state
		const me = (await db.query(`select city, region, country from accounts where id = $1`, [viewerId])).rows[0] ?? {};
		const notMe = `not (p.author_type = 'person' and p.author_id = $1)`;
		const place = `coalesce(a.country, o.country) = $3 and lower(coalesce(a.region, o.region)) = lower($4)`;
		if (!me.city || !me.country) {
			rows = [];
			note = 'Add where you live to your profile to see posts from nearby.';
		} else {
			rows = await run([notMe, place, `lower(coalesce(a.city, o.city)) = lower($5)`], [me.country, me.region ?? '', me.city]);
			if (!rows.length && me.region) {
				rows = await run([notMe, place], [me.country, me.region]);
				if (rows.length) note = `Nothing from ${me.city} yet — showing ${me.region}.`;
			}
		}
	} else {
		rows = await run([TAB_WHERE[tab]()].filter(Boolean));
	}
	let posts = rows.map((r) => shape(r, viewerId));

	if (tab === 'needs') {
		const lists = await listsOf(db, [{ type: 'person', id: viewerId }, ...posts.map((p) => ({ type: p.authorType, id: p.authorId }))]);
		const me = lists.get(`person:${viewerId}`) ?? { offers: [], needs: [] };
		if (!me.offers.length && !me.needs.length) {
			note = 'Add what you offer and need in Match, and this tab shows the needs and offers that fit you.';
		} else {
			posts = posts.map((p) => ({ ...p, match: matchReason(p, me, lists.get(`${p.authorType}:${p.authorId}`)) })).filter((p) => p.match);
		}
	}
	// During the viewer's Sabbath, boosts give no extra placement and nothing is an ad (file 18)
	const sabbath = await sabbathFor(db, viewerId, nowMs());
	if (sort === 'top') {
		const scores = await loveScores(db, posts.map((p) => p.id), now);
		const scored = posts.map((p) => ({ p, s: topScore({ score: scores.get(p.id) ?? 0, boostBid: sabbath.active ? 0n : p._bid, boostLeft: sabbath.active ? 0n : p._left, type: p.type }) }));
		scored.sort((x, y) => y.s - x.s || (x.p.at < y.p.at ? 1 : -1));
		posts = scored.map((x) => x.p);
	}
	posts = posts.slice(0, limit);
	// Ads are spread out: at least 4 regular posts between two; those that don't fit go last and aren't paid
	const ads = await adsFor(db, viewerId, posts, nowMs());
	const spread = spaceAds(posts, (p) => ads.has(p.id));
	posts = spread.posts.map((p) => (spread.spaced.has(p) ? { ...p, ad: ads.get(p.id) } : spread.unspaced.has(p) ? { ...p, adUnspaced: true } : p));
	await rememberSlots(db, viewerId, posts.filter((p) => p.ad).map((p) => p.id), nowMs());
	return { tab, sort, filter, note, sabbath: sabbath.active ? { end: new Date(sabbath.end).toISOString() } : null, posts: await withComments(db, posts.map(strip), viewerId) };
}

/**
 * Each post with its comments, and `tags`: who the @tags in the post and its comments point at for this
 * reader (the current owner of each .tru name; unknown, deleted and blocked accounts stay plain text)
 */
async function withComments(db, posts, viewerId) {
	if (!posts.length) return posts;
	const comments = await commentsFor(db, posts.map((p) => p.id), viewerId);
	const details = await detailsFor(db, posts.filter((p) => p.type === 'event' || p.type === 'project').map((p) => p.id), viewerId);
	const texts = (c) => [c.body, ...c.replies.map((r) => r.body)];
	return Promise.all(posts.map(async (p) => {
		const list = comments.get(p.id) ?? [];
		return { ...p, ...(details.get(p.id) ?? {}), comments: list, commentCount: list.reduce((n, c) => n + 1 + c.replies.length, 0), tags: await resolveTags(db, [p.content, ...list.flatMap(texts)], viewerId) };
	}));
}

async function listsOf(db, owners) {
	const map = new Map();
	const ids = [...new Set(owners.map((o) => o.id))];
	if (!ids.length) return map;
	const { rows } = await db.query(`select owner_type, owner_id, kind, item from offers_needs where owner_id = any($1::uuid[])`, [ids]);
	for (const r of rows) {
		const k = `${r.owner_type}:${r.owner_id}`;
		const l = map.get(k) ?? { offers: [], needs: [] };
		(r.kind === 'offer' ? l.offers : l.needs).push(r.item);
		map.set(k, l);
	}
	return map;
}

// ── Loves ──

/** Love a post with TRUgv: it moves from your wallet to the author's (a person's, church's or business's) */
export async function lovePost(db, { actorId, postId, amount, idempotencyKey = null }) {
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Pick an amount');
	const post = (await db.query(
		`select p.author_id, p.author_type, coalesce(a.display_name, o.name) as author_name from posts p
		 left join accounts a on p.author_type = 'person' and a.id = p.author_id
		 left join organizations o on p.author_type in ('church', 'business') and o.id = p.author_id
		 where p.id = $1 and p.deleted_at is null`, [postId])).rows[0];
	if (!post) throw new PostError('missing', 'That post is gone');
	if (post.author_type === 'person' && post.author_id === actorId) throw new PostError('own', "You can't love your own post");
	const from = await ownerWalletId(db, 'person', actorId, 'main', 'TRUG');
	const to = await ownerWalletId(db, post.author_type, post.author_id, 'main', 'TRUG');
	return postTransaction(db, {
		type: 'love', actorId, memo: `💛 Loved ${post.author_name}'s post`, ref: { type: 'post', id: postId }, idempotencyKey,
		entries: [{ walletId: from, amount: -amount }, { walletId: to, amount }],
		within: async (q, tx) => {
			await q.query(`insert into loves (post_id, account_id, amount, ledger_tx) values ($1, $2, $3, $4)`, [postId, actorId, amount.toString(), tx.id]);
			// Sending a love makes you a supporter of the post's author (file 02)
			await q.query(`insert into supports (supporter_id, target_type, target_id) values ($1, $2, $3) on conflict do nothing`, [actorId, post.author_type, post.author_id]);
		}
	});
}
