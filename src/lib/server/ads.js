// Boosts, paid views, targeted campaigns and the Sabbath (Gherkin file 18).
//
// A boost is a budget plus a bid per view, held in the Ad Budget Escrow. A view is paid once a boosted
// post has stayed on someone's screen for 2 seconds (the browser watches; see src/lib/ad-attention.js):
// the charge goes to the Jubilee Supply, which pays ID-verified viewers 50% of it, rounded up, into their
// earned TRUgv. Advertisers' records show only the charge, never who viewed.
import { postTransaction, systemWalletId, ownerWalletId, canSpendFrom, LedgerError } from './ledger.js';
import { pointFor } from '#lib/geo.js';
import { sabbathWindow, SABBATH_BOOST } from '#lib/sabbath.js';
import { nowMs, sabbathClock } from './clock.js';

export const MAX_BID = 10_000n;
export const DEFAULT_BID = 4n;
export const VIEWER_SHARE_PCT = 50n;
export const DAILY_EARN_CAP = 10_000n;
export const HOURLY_PAID_MAX = 60;
export const AD_GAP = 4; // regular posts between two ads
export const VIEW_MS = 2000; // on screen this long, half of it at least, before a view is paid
/** What pauses a viewer's ad earnings for review (the prototype's checks) */
export const AD_CHECKS = { dayMax: 200, paceSample: 20, paceSteadyCv: 0.15, idleAds: 50, idleHours: 24, hoursMax: 18, misuseDays: 30 };
export { SABBATH_BOOST };

const n = (v) => BigInt(v).toLocaleString('en-US');
const whole = (v) => { const s = String(v ?? '').replace(/[,\s]/g, ''); return /^-?\d+$/.test(s) ? BigInt(s) : null; };

/** The bid actually used: at least 1 TRUgv per view, at most 10,000 */
export function clampBid(entered) {
	const b = typeof entered === 'bigint' ? entered : whole(entered) ?? 1n;
	return b < 1n ? 1n : b > MAX_BID ? MAX_BID : b;
}
/** What the Jubilee Supply pays a verified viewer for a view charged at `charge`: 50%, rounded up */
export const viewerEarns = (charge) => (charge > 0n ? (charge * VIEWER_SHARE_PCT + 99n) / 100n : 0n);
/** What a bid costs advertisers per 1,000 views, in dollars ($1 = 500 TRUgv) */
export const usdPer1000 = (bid) => Number(bid) * 2;

export class AdError extends LedgerError {}

// ── Where members are, and the Sabbath ──

/** A member's point on the map, from their profile's place */
async function placeOf(q, accountId) {
	const r = (await q.query(`select city, region, country from accounts where id = $1`, [accountId])).rows[0];
	return pointFor(r ?? {});
}
/** This week's Sabbath where a member lives: { active, start, end } */
export async function sabbathFor(q, accountId, now = nowMs()) {
	return sabbathWindow(sabbathClock(now), await placeOf(q, accountId));
}

// ── Boosts ──

/** A post's boosts with budget left, one per bid (same bids from different payers added up), highest first */
export async function boostTiers(q, postId) {
	const { rows } = await q.query(
		`select bid::text, sum(budget - spent - refunded)::text as left, count(*)::int as boosts
		 from post_boosts where post_id = $1 and budget - spent - refunded > 0 group by bid order by bid::numeric desc`, [postId]);
	return rows.map((r) => ({ bid: r.bid, left: r.left, boosts: r.boosts }));
}

/** Where a new bid runs among a post's boosts, as the boost message ends */
export function placementNote(tiers, bid) {
	if (!tiers.length) return '';
	const b = BigInt(bid);
	if (tiers.some((t) => BigInt(t.bid) === b)) return ` · added to the ${n(b)}/view boost`;
	const higher = tiers.filter((t) => BigInt(t.bid) > b).map((t) => BigInt(t.bid));
	if (!higher.length) return ' · runs first (highest bid)';
	const next = higher.reduce((a, c) => (c < a ? c : a));
	return ` · runs after the ${n(next)}/view boost`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function postRow(q, postId) {
	if (!UUID.test(String(postId))) return null;
	return (await q.query(`select id, author_type, author_id, content, deleted_at from posts where id = $1`, [postId])).rows[0] ?? null;
}
/** Who pays: the member, or a page they're an admin or treasurer of */
async function payerFor(q, actorId, payer) {
	const p = payer && payer.type !== 'person' ? payer : { type: 'person', id: actorId };
	const wallet = await ownerWalletId(q, p.type, p.id, 'main', 'TRUG');
	if (!(await canSpendFrom(q, actorId, wallet))) throw new AdError('forbidden', 'You can’t pay from that wallet');
	return { ...p, wallet };
}

/**
 * Boost a post: `budget` TRUgv into the Ad Budget Escrow, bidding `bid` per view. Anyone can boost any post.
 * During the Sabbath where the member lives, boosts wait until sundown.
 */
export async function boostPost(db, { actorId, postId, budget, bid, payer = null, now = nowMs() }) {
	const post = await postRow(db, postId);
	if (!post || post.deleted_at) throw new AdError('missing', 'That post is gone');
	if ((await sabbathFor(db, actorId, now)).active) throw new AdError('sabbath', SABBATH_BOOST);
	const b = clampBid(bid);
	const amount = typeof budget === 'bigint' ? budget : whole(budget);
	if (!amount || amount <= 0n) throw new AdError('budget', '⚠ Enter a boost budget');
	if (amount < b) throw new AdError('budget', '⚠ The budget has to cover at least one view at your bid');
	const who = await payerFor(db, actorId, payer);
	const note = placementNote(await boostTiers(db, postId), b);
	await postTransaction(db, {
		type: 'boost', actorId, memo: `👁 Boosted post · ${n(b)} per view`, ref: { type: 'post', id: postId },
		entries: [{ walletId: who.wallet, amount: -amount }, { walletId: await systemWalletId(db, 'ad_budget_escrow', 'TRUG'), amount }],
		within: async (q, tx) => {
			// The same payer adding to the same bid tops that boost up
			const same = (await q.query(
				`select id from post_boosts where post_id = $1 and payer_type = $2 and payer_id = $3 and bid = $4 and budget - spent - refunded > 0 limit 1`,
				[postId, who.type, who.id, b.toString()])).rows[0];
			if (same) await q.query(`update post_boosts set budget = budget + $2 where id = $1`, [same.id, amount.toString()]);
			else await q.query(
				`insert into post_boosts (post_id, payer_type, payer_id, budget, bid, ledger_tx, created_by) values ($1, $2, $3, $4, $5, $6, $7)`,
				[postId, who.type, who.id, amount.toString(), b.toString(), tx.id, actorId]);
		}
	});
	return { bid: b, note, message: `👁 Boosted with ${n(amount)} TRUgv at ${n(b)} per view${note}` };
}

/** Cancel a post's boosts that the member paid for (or one bid of them): what's left goes back to whoever paid */
export async function cancelBoost(db, { actorId, postId, bid = null }) {
	const rows = (await db.query(
		`select id, payer_type, payer_id, bid, (budget - spent - refunded) as left from post_boosts
		 where post_id = $1 and budget - spent - refunded > 0 ${bid != null ? 'and bid = $2' : ''}`,
		bid != null ? [postId, String(bid)] : [postId])).rows;
	const mine = [];
	for (const r of rows) if (await canSpendFrom(db, actorId, await ownerWalletId(db, r.payer_type, r.payer_id, 'main', 'TRUG'))) mine.push(r);
	if (!mine.length) throw new AdError('none', 'You have no boost to cancel on this post');
	const escrow = await systemWalletId(db, 'ad_budget_escrow', 'TRUG');
	let total = 0n;
	for (const r of mine) {
		const left = BigInt(r.left);
		await postTransaction(db, {
			type: 'boost_refund', actorId, memo: '↩ Boost cancelled', ref: { type: 'post', id: postId },
			entries: [{ walletId: escrow, amount: -left }, { walletId: await ownerWalletId(db, r.payer_type, r.payer_id, 'main', 'TRUG'), amount: left }],
			within: (q) => q.query(`update post_boosts set refunded = refunded + $2 where id = $1`, [r.id, left.toString()])
		});
		total += left;
	}
	return { refunded: total, message: bid != null ? `↩ ${n(BigInt(bid))}/view boost cancelled · ${n(total)} TRUgv refunded` : `↩ ${n(total)} TRUgv refunded!` };
}

// ── Campaigns ──

const cityKey = (c) => `${String(c.city || '').toLowerCase()}|${String(c.region || '').toUpperCase()}|${String(c.country || 'US').toUpperCase()}`;

/** The cities members live in, with how many live in each, most first */
export async function memberCities(q, { limit = 200 } = {}) {
	const { rows } = await q.query(
		`select min(city) as city, upper(coalesce(region, '')) as region, upper(coalesce(country, 'US')) as country, count(*)::int as members
		 from accounts where deleted_at is null and coalesce(city, '') <> ''
		 group by lower(city), upper(coalesce(region, '')), upper(coalesce(country, 'US')) order by members desc, city limit $1`, [limit]);
	return rows.map((r) => ({ city: r.city, region: r.region || null, country: r.country, members: r.members, key: cityKey(r) }));
}
/** The needs and offers members list, with how many list each */
export async function memberLists(q) {
	const { rows } = await q.query(
		`select kind, item, count(*)::int as members from offers_needs where owner_type = 'person' group by kind, item order by members desc, item`);
	return { needs: rows.filter((r) => r.kind === 'need'), offers: rows.filter((r) => r.kind === 'offer') };
}

/** Who a campaign's targeting matches: members in those cities (any) who list one of those needs or offers */
export async function audienceOf(q, { cities = [], needs = [], offers = [], exclude = [] }) {
	const { rows } = await q.query(
		`select a.id from accounts a
		 where a.deleted_at is null and not (a.id = any($4::uuid[]))
		   and (jsonb_array_length($1::jsonb) = 0 or exists (
		         select 1 from jsonb_array_elements($1::jsonb) c
		         where lower(a.city) = lower(c->>'city') and upper(coalesce(a.region, '')) = upper(coalesce(c->>'region', ''))
		           and upper(coalesce(a.country, 'US')) = upper(coalesce(c->>'country', 'US'))))
		   and ((cardinality($2::text[]) = 0 and cardinality($3::text[]) = 0) or exists (
		         select 1 from offers_needs o where o.owner_type = 'person' and o.owner_id = a.id
		           and ((o.kind = 'need' and o.item = any($2::text[])) or (o.kind = 'offer' and o.item = any($3::text[])))))
		 order by a.created_at`,
		[JSON.stringify(cities.map((c) => ({ city: c.city, region: c.region || null, country: c.country || 'US' }))), needs, offers, exclude]);
	return rows.map((r) => r.id);
}
async function campaignExclusions(q, post, payer, actorId) {
	const ex = new Set([actorId]);
	if (post.author_type === 'person') ex.add(post.author_id);
	if (payer.type === 'person') ex.add(payer.id);
	return [...ex];
}

/** Launch a campaign for a post: the budget goes into the Ad Budget Escrow */
export async function launchCampaign(db, { actorId, postId, cities = [], needs = [], offers = [], budget, bid = 1n, payer = null, now = nowMs() }) {
	const post = await postRow(db, postId);
	if (!post || post.deleted_at) throw new AdError('missing', 'That post is gone');
	if ((await sabbathFor(db, actorId, now)).active) throw new AdError('sabbath', SABBATH_BOOST);
	const b = clampBid(bid);
	const amount = typeof budget === 'bigint' ? budget : whole(budget);
	if (!amount || amount <= 0n) throw new AdError('budget', '⚠ Enter a campaign budget');
	if (amount < b) throw new AdError('budget', '⚠ The budget has to cover at least one view at your bid');
	const who = await payerFor(db, actorId, payer);
	const audience = await audienceOf(db, { cities, needs, offers, exclude: await campaignExclusions(db, post, who, actorId) });
	if (!audience.length) throw new AdError('audience', 'No members match yet — pick more cities, needs or offers');
	let id;
	await postTransaction(db, {
		type: 'campaign', actorId, memo: `🎯 Targeted campaign · ${n(b)} per view`, ref: { type: 'post', id: postId },
		entries: [{ walletId: who.wallet, amount: -amount }, { walletId: await systemWalletId(db, 'ad_budget_escrow', 'TRUG'), amount }],
		within: async (q, tx) => {
			id = (await q.query(
				`insert into ad_campaigns (post_id, payer_type, payer_id, created_by, cities, needs, offers, audience, budget, bid, ledger_tx)
				 values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11) returning id`,
				[postId, who.type, who.id, actorId, JSON.stringify(cities), needs, offers, audience.length, amount.toString(), b.toString(), tx.id])).rows[0].id;
		}
	});
	const views = amount / b;
	return { id, audience: audience.length, message: `🎯 Campaign launched — up to ${n(views < BigInt(audience.length) ? views : BigInt(audience.length))} targeted views at ${n(b)} each` };
}

/** Close a campaign and give back what's left to whoever paid */
async function closeCampaign(db, c, { status, actorId = null, memo }) {
	const left = BigInt(c.budget) - BigInt(c.spent) - BigInt(c.refunded);
	const close = (q) => q.query(`update ad_campaigns set status = $2, refunded = refunded + $3, closed_at = now() where id = $1 and status = 'active'`, [c.id, status, (left > 0n ? left : 0n).toString()]);
	if (left <= 0n) { await db.transaction(close); return 0n; }
	await postTransaction(db, {
		type: 'campaign_refund', actorId, memo, ref: { type: 'post', id: c.post_id },
		entries: [{ walletId: await systemWalletId(db, 'ad_budget_escrow', 'TRUG'), amount: -left }, { walletId: await ownerWalletId(db, c.payer_type, c.payer_id, 'main', 'TRUG'), amount: left }],
		within: close
	});
	return left;
}
const campaignRow = async (q, id) => !UUID.test(String(id)) ? null : (await q.query(`select * from ad_campaigns where id = $1`, [id])).rows[0] ?? null;

/** Cancel an active campaign: what's left of its budget comes back */
export async function cancelCampaign(db, { actorId, campaignId }) {
	const c = await campaignRow(db, campaignId);
	if (!c || c.status !== 'active') throw new AdError('missing', 'That campaign isn’t running');
	if (!(await canSpendFrom(db, actorId, await ownerWalletId(db, c.payer_type, c.payer_id, 'main', 'TRUG')))) throw new AdError('forbidden', 'Only whoever paid for a campaign can stop it');
	const left = await closeCampaign(db, c, { status: 'cancelled', actorId, memo: '↩ Campaign stopped' });
	return { refunded: left, message: left > 0n ? `↩ ${n(left)} TRUgv refunded` : 'Campaign stopped' };
}

/** People in a campaign's audience it hasn't reached yet */
async function unreached(q, c) {
	const post = await postRow(q, c.post_id);
	const audience = await audienceOf(q, { cities: c.cities, needs: c.needs, offers: c.offers, exclude: await campaignExclusions(q, post, { type: c.payer_type, id: c.payer_id }, c.created_by) });
	const reached = new Set((await q.query(`select viewer_id from ad_views where campaign_id = $1`, [c.id])).rows.map((r) => r.viewer_id));
	return audience.filter((id) => !reached.has(id));
}
/** A campaign completes once everyone in its audience is reached or its budget can't pay another view */
export async function settleCampaign(db, campaignId) {
	const c = await campaignRow(db, campaignId);
	if (!c || c.status !== 'active') return null;
	const left = BigInt(c.budget) - BigInt(c.spent) - BigInt(c.refunded);
	if (left > 0n && (await unreached(db, c)).length) return null;
	await closeCampaign(db, c, { status: 'completed', memo: '↩ Campaign complete — unspent budget returned' });
	return 'completed';
}

// ── Paid views ──

/** Is this ad the viewer's own: their post, their boost, or a page's where they're an admin or treasurer? */
async function ownAd(q, viewerId, post, payer) {
	if (post.author_type === 'person' && post.author_id === viewerId) return true;
	if (payer.type === 'person' && payer.id === viewerId) return true;
	const orgs = [post.author_type !== 'person' ? post.author_id : null, payer.type !== 'person' ? payer.id : null].filter(Boolean);
	if (!orgs.length) return false;
	return (await q.query(`select 1 from org_roles where account_id = $1 and org_id = any($2::uuid[]) and role in ('admin', 'treasurer')`, [viewerId, orgs])).rows.length > 0;
}

/** Ad earnings are paused while a review is open, and off after confirmed misuse until a set date */
export async function adPause(q, accountId, now = nowMs()) {
	const r = (await q.query(
		`select a.ad_earnings_blocked_until as until, exists (select 1 from ad_reviews v where v.account_id = a.id and v.status = 'open') as open
		 from accounts a where a.id = $1`, [accountId])).rows[0];
	if (r?.open) return 'review';
	if (r?.until && new Date(r.until).getTime() > now) return 'blocked';
	return null;
}

/** The start of the member's day, in their time zone (UTC when it isn't set) */
async function dayStart(q, accountId, now) {
	const tz = (await q.query(`select time_zone from accounts where id = $1`, [accountId])).rows[0]?.time_zone;
	const zone = tz && tz !== 'auto' ? tz : 'UTC';
	try {
		return (await q.query(`select (date_trunc('day', $1::timestamptz at time zone $2) at time zone $2) as d`, [new Date(now).toISOString(), zone])).rows[0].d;
	} catch {
		return (await q.query(`select date_trunc('day', $1::timestamptz at time zone 'UTC') at time zone 'UTC' as d`, [new Date(now).toISOString()])).rows[0].d;
	}
}
/** What a member has earned from ads today */
export async function earnedToday(q, accountId, now = nowMs()) {
	const start = await dayStart(q, accountId, now);
	return BigInt((await q.query(`select coalesce(sum(earned), 0)::text as s from ad_views where viewer_id = $1 and created_at >= $2 and created_at <= $3`,
		[accountId, start, new Date(now).toISOString()])).rows[0].s);
}

const titleOf = (post) => {
	const t = String(post.content || '').replace(/\s+/g, ' ').trim();
	return t.length > 48 ? `${t.slice(0, 47)}…` : t;
};
async function payerName(q, payer) {
	if (payer.type === 'person') return (await q.query(`select display_name from accounts where id = $1`, [payer.id])).rows[0]?.display_name ?? 'A member';
	return (await q.query(`select name from organizations where id = $1`, [payer.id])).rows[0]?.name ?? 'A page';
}

/**
 * A view the browser saw get real attention (2 seconds, at least half the ad on screen). Charges the
 * advertiser at most once per person per ad, and pays a verified viewer their share from the Jubilee Supply.
 * @returns {Promise<{charged: boolean, reason?: string, charge?: bigint, earned?: bigint, source?: 'campaign'|'boost'}>}
 */
export async function recordAdView(db, { viewerId, postId, now = nowMs() }) {
	const post = await postRow(db, postId);
	if (!post || post.deleted_at) return { charged: false, reason: 'missing' };
	const at = new Date(now).toISOString();
	// Only ads the feed placed among regular posts are paid
	const slot = (await db.query(`select 1 from ad_slots where viewer_id = $1 and post_id = $2 and shown_at > $3::timestamptz - interval '1 day'`, [viewerId, postId, at])).rows[0];
	if (!slot) return { charged: false, reason: 'not_placed' };
	if ((await sabbathFor(db, viewerId, now)).active) return { charged: false, reason: 'sabbath' };
	if (await adPause(db, viewerId, now)) return { charged: false, reason: 'paused' };
	const hour = (await db.query(`select count(*)::int as c from ad_views where viewer_id = $1 and created_at > $2::timestamptz - interval '1 hour' and created_at <= $2::timestamptz`, [viewerId, at])).rows[0].c;
	if (hour >= HOURLY_PAID_MAX) return { charged: false, reason: 'hour_cap' };

	// A campaign that includes the viewer pays first, once per campaign; otherwise the highest boost, once per post
	let source = null;
	const campaigns = (await db.query(
		`select * from ad_campaigns c where post_id = $1 and status = 'active' and budget - spent - refunded > 0
		 and not exists (select 1 from ad_views v where v.campaign_id = c.id and v.viewer_id = $2) order by bid desc, created_at`, [postId, viewerId])).rows;
	for (const c of campaigns) {
		const payer = { type: c.payer_type, id: c.payer_id };
		if (await ownAd(db, viewerId, post, payer)) continue;
		if (!(await unreached(db, c)).includes(viewerId)) continue;
		source = { kind: 'campaign', row: c, payer, left: BigInt(c.budget) - BigInt(c.spent) - BigInt(c.refunded), bid: BigInt(c.bid) };
		break;
	}
	if (!source) {
		if ((await db.query(`select 1 from ad_views where viewer_id = $1 and post_id = $2 and boost_id is not null`, [viewerId, postId])).rows.length) return { charged: false, reason: 'already' };
		const boosts = (await db.query(
			`select id, payer_type, payer_id, bid, (budget - spent - refunded) as left from post_boosts
			 where post_id = $1 and budget - spent - refunded > 0 order by bid desc, created_at`, [postId])).rows;
		for (const b of boosts) {
			const payer = { type: b.payer_type, id: b.payer_id };
			if (await ownAd(db, viewerId, post, payer)) return { charged: false, reason: 'own' };
			source = { kind: 'boost', row: b, payer, left: BigInt(b.left), bid: BigInt(b.bid) };
			break;
		}
	}
	if (!source) return { charged: false, reason: 'no_ad' };

	const charge = source.left < source.bid ? source.left : source.bid;
	const verified = (await db.query(`select id_verified from accounts where id = $1`, [viewerId])).rows[0]?.id_verified;
	const room = DAILY_EARN_CAP - await earnedToday(db, viewerId, now);
	const share = verified ? viewerEarns(charge) : 0n;
	const earned = share < room ? share : room > 0n ? room : 0n;
	const escrow = await systemWalletId(db, 'ad_budget_escrow', 'TRUG');
	const jubilee = await systemWalletId(db, 'jubilee_supply', 'TRUG');
	const entries = [{ walletId: escrow, amount: -charge }];
	if (charge - earned > 0n) entries.push({ walletId: jubilee, amount: charge - earned });
	if (earned > 0n) entries.push({ walletId: await ownerWalletId(db, 'person', viewerId, 'earned', 'TRUG'), amount: earned });
	const name = await payerName(db, source.payer);
	try {
		await postTransaction(db, {
			type: 'ad_earnings', actorId: null,
			// Only the viewer's history shows this line; the advertiser's shows the charge to the Jubilee Supply
			memo: earned > 0n ? `📺 Ad reward from the Jubilee Supply · ${name}'s ad · “${titleOf(post)}”` : `📺 Ad view charged to the Jubilee Supply · ${name}'s ad`,
			ref: { type: 'post', id: postId }, entries,
			within: async (q, tx) => {
				const table = source.kind === 'campaign' ? 'ad_campaigns' : 'post_boosts';
				const upd = await q.query(`update ${table} set spent = spent + $2 where id = $1 and budget - spent - refunded >= $2 returning id`, [source.row.id, charge.toString()]);
				if (!upd.rows.length) throw new AdError('spent', 'That budget was just used up');
				await q.query(
					`insert into ad_views (viewer_id, post_id, boost_id, campaign_id, charge, earned, ledger_tx, created_at) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
					[viewerId, postId, source.kind === 'boost' ? source.row.id : null, source.kind === 'campaign' ? source.row.id : null, charge.toString(), earned.toString(), tx.id, at]);
			}
		});
	} catch (e) {
		if (/unique|duplicate/i.test(String(e?.message))) return { charged: false, reason: 'already' };
		if (e instanceof AdError) return { charged: false, reason: e.code };
		throw e;
	}
	if (source.kind === 'campaign') await settleCampaign(db, source.row.id);
	await runAdChecks(db, viewerId, now);
	return { charged: true, charge, earned, source: source.kind, reason: verified ? (earned < share ? 'daily_cap' : undefined) : 'unverified' };
}

/** What an advertiser sees of the charges on their ads: amounts paid to the Jubilee Supply, never who viewed */
export async function adChargesFor(q, payer) {
	const { rows } = await q.query(
		`select v.created_at, v.charge::text, v.post_id, case when v.campaign_id is null then 'boost' else 'campaign' end as source
		 from ad_views v left join post_boosts b on b.id = v.boost_id left join ad_campaigns c on c.id = v.campaign_id
		 where coalesce(b.payer_type, c.payer_type) = $1 and coalesce(b.payer_id, c.payer_id) = $2 order by v.created_at desc`, [payer.type, payer.id]);
	return rows.map((r) => ({ at: r.created_at, charge: r.charge, postId: r.post_id, source: r.source, to: 'Jubilee Supply' }));
}

// ── Ad checks ──

/** Reasons a viewer's recent paid views look like farming (the prototype's checks), or none */
export function farmingReasons(paidTimes, engagedTimes, now) {
	const C = AD_CHECKS, out = [];
	const day = paidTimes.filter((t) => t > now - 86_400_000);
	if (day.length > C.dayMax) out.push(`${day.length} paid ads in the last 24 hours (more than ${C.dayMax})`);
	const last = paidTimes.slice(-C.paceSample);
	if (last.length >= C.paceSample) {
		const gaps = last.slice(1).map((t, i) => t - last[i]);
		const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
		const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length);
		if (mean > 0 && mean < 10 * 60_000 && sd / mean < C.paceSteadyCv) out.push(`the last ${last.length} paid ads came at an almost identical pace, about every ${(mean / 1000).toFixed(1)} seconds`);
	}
	if (day.length >= C.idleAds && !engagedTimes.some((t) => t > now - C.idleHours * 3_600_000)) out.push(`${day.length} paid ads in 24 hours without loving, commenting on or opening anything`);
	const hours = new Set(day.map((t) => Math.floor(t / 3_600_000)));
	if (hours.size >= C.hoursMax) out.push(`paid ads in ${hours.size} different hours of the last 24`);
	return out;
}

/** After a paid view: check the viewer's pattern, and pause their earnings for review if it looks like farming */
export async function runAdChecks(db, accountId, now = nowMs()) {
	const at = new Date(now).toISOString();
	const paid = (await db.query(`select created_at from ad_views where viewer_id = $1 and created_at > $2::timestamptz - interval '2 days' and created_at <= $2::timestamptz order by created_at`, [accountId, at]))
		.rows.map((r) => new Date(r.created_at).getTime());
	const engaged = (await db.query(
		`select created_at from loves where account_id = $1 and created_at > $2::timestamptz - interval '1 day'
		 union all select created_at from comments where actor_id = $1 and created_at > $2::timestamptz - interval '1 day'
		 union all select created_at from event_rsvps where account_id = $1 and created_at > $2::timestamptz - interval '1 day'
		 union all select viewed_at from post_views where viewer_id = $1 and viewed_at > $2::timestamptz - interval '1 day'
		   and not exists (select 1 from ad_slots s where s.viewer_id = $1 and s.post_id = post_views.post_id)`, [accountId, at]))
		.rows.map((r) => new Date(r.created_at).getTime());
	const reasons = farmingReasons(paid, engaged, now);
	if (!reasons.length) return null;
	const day = paid.filter((t) => t > now - 86_400_000).length;
	const r = await db.query(
		`insert into ad_reviews (account_id, reasons, paid_day, engaged_day, opened_at) values ($1, $2, $3, $4, $5)
		 on conflict (account_id) where status = 'open' do nothing returning id`, [accountId, JSON.stringify(reasons), day, engaged.length, at]);
	return r.rows[0]?.id ?? null;
}

async function earnedBalance(q, accountId) {
	const w = await ownerWalletId(q, 'person', accountId, 'earned', 'TRUG');
	return { wallet: w, amount: BigInt((await q.query(`select amount from balances where wallet_id = $1`, [w])).rows[0]?.amount ?? 0) };
}

/** The Ad checks queue for admins */
export async function adReviews(q, { status = 'open' } = {}) {
	const { rows } = await q.query(
		`select v.*, a.display_name as name from ad_reviews v join accounts a on a.id = v.account_id
		 where ${status === 'open' ? `v.status = 'open'` : `v.status <> 'open'`} order by v.opened_at desc`);
	const out = [];
	for (const r of rows) {
		out.push({
			id: r.id, accountId: r.account_id, name: r.name, status: r.status, reasons: r.reasons, paidDay: r.paid_day, engagedDay: r.engaged_day,
			openedAt: r.opened_at, returned: String(r.returned), blockedUntil: r.blocked_until, earned: (await earnedBalance(q, r.account_id)).amount.toString()
		});
	}
	return out;
}
export const openAdReviewCount = async (q) => (await q.query(`select count(*)::int as c from ad_reviews where status = 'open'`)).rows[0].c;

async function openReview(q, reviewId) {
	const r = (await q.query(`select * from ad_reviews where id = $1`, [reviewId])).rows[0];
	if (!r || r.status !== 'open') throw new AdError('missing', 'That case is already resolved');
	return r;
}
/** "Looks fine — resume earnings" */
export async function clearAdReview(db, { adminId, reviewId }) {
	await openReview(db, reviewId);
	await db.transaction(async (q) => {
		await q.query(`update ad_reviews set status = 'cleared', resolved_by = $2, resolved_at = now() where id = $1`, [reviewId, adminId]);
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, 'ad_review_cleared', $2)`, [adminId, JSON.stringify({ reviewId })]);
	});
	return 'Cleared — ad earnings resumed';
}
/** Misuse: everything earned from ads and not yet deposited returns to the Jubilee Supply, and earnings stay off */
export async function confirmAdMisuse(db, { adminId, reviewId, now = nowMs() }) {
	const r = await openReview(db, reviewId);
	const until = new Date(now + AD_CHECKS.misuseDays * 86_400_000).toISOString();
	const { wallet, amount } = await earnedBalance(db, r.account_id);
	const resolve = async (q) => {
		await q.query(`update ad_reviews set status = 'misuse', resolved_by = $2, resolved_at = now(), returned = $3, blocked_until = $4 where id = $1`, [reviewId, adminId, amount.toString(), until]);
		await q.query(`update accounts set ad_earnings_blocked_until = $2 where id = $1`, [r.account_id, until]);
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, 'ad_review_misuse', $2)`, [adminId, JSON.stringify({ reviewId, returned: amount.toString() })]);
	};
	if (amount > 0n) {
		await postTransaction(db, {
			type: 'ad_misuse_return', actorId: adminId, memo: '↩ Ad earnings returned to the Jubilee Supply after review',
			entries: [{ walletId: wallet, amount: -amount }, { walletId: await systemWalletId(db, 'jubilee_supply', 'TRUG'), amount }], within: resolve
		});
	} else await db.transaction(resolve);
	return `Misuse confirmed — ${n(amount)} TRUgv returned to the Jubilee Supply, ad earnings off until ${new Date(until).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

// ── The feed ──

/**
 * Space a feed's ads out: at least AD_GAP regular posts between two ads, ads never moved earlier. Ads
 * that don't fit go at the end as ordinary posts, and aren't paid.
 * @template T @param {T[]} posts @param {(p: T) => boolean} isAd
 * @returns {{ posts: T[], spaced: Set<T>, unspaced: Set<T> }}
 */
export function spaceAds(posts, isAd) {
	const ads = posts.filter(isAd), regular = posts.filter((p) => !isAd(p));
	const at = new Map(posts.map((p, i) => [p, i]));
	const out = [], spaced = new Set(), unspaced = new Set();
	let a = 0, r = 0, gap = AD_GAP - 1;
	while (a < ads.length || r < regular.length) {
		const ad = ads[a], reg = regular[r];
		const adFirst = ad && (!reg || at.get(ad) < at.get(reg));
		if (ad && adFirst && gap >= AD_GAP) { out.push(ad); spaced.add(ad); a++; gap = 0; }
		else if (reg) { out.push(reg); r++; gap++; }
		else { out.push(ad); unspaced.add(ad); a++; }
	}
	return { posts: out, spaced, unspaced };
}

/**
 * Which of a viewer's feed posts are ads for them now: a boost with budget left, or a running campaign whose
 * audience includes them (not yet reached). Nothing is an ad during the viewer's Sabbath, nor their own.
 */
export async function adsFor(db, viewerId, posts, now = nowMs()) {
	const ids = posts.map((p) => p.id);
	const out = new Map();
	if (!ids.length || (await sabbathFor(db, viewerId, now)).active) return out;
	const boosted = (await db.query(
		`select post_id, payer_type, payer_id from post_boosts where post_id = any($1::uuid[]) and budget - spent - refunded > 0`, [ids])).rows;
	const camps = (await db.query(`select * from ad_campaigns where post_id = any($1::uuid[]) and status = 'active'`, [ids])).rows;
	for (const p of posts) {
		const post = { author_type: p.authorType, author_id: p.authorId };
		for (const b of boosted.filter((x) => x.post_id === p.id)) {
			if (!(await ownAd(db, viewerId, post, { type: b.payer_type, id: b.payer_id }))) { out.set(p.id, 'boost'); break; }
		}
		for (const c of camps.filter((x) => x.post_id === p.id)) {
			if (await ownAd(db, viewerId, post, { type: c.payer_type, id: c.payer_id })) continue;
			if ((await unreached(db, c)).includes(viewerId)) { out.set(p.id, 'campaign'); break; }
		}
	}
	return out;
}

/** Remember where the feed placed a viewer's ads, so their views can be paid */
export async function rememberSlots(db, viewerId, postIds, now = nowMs()) {
	if (!postIds.length) return;
	await db.query(
		`insert into ad_slots (viewer_id, post_id, shown_at) select $1, unnest($2::uuid[]), $3
		 on conflict (viewer_id, post_id) do update set shown_at = excluded.shown_at`, [viewerId, postIds, new Date(now).toISOString()]);
}

/** For a post's Boost window: its boost tiers, paid views and campaigns */
export async function boostInfo(q, postId, viewerId) {
	const tiers = await boostTiers(q, postId);
	const paid = (await q.query(`select count(*)::int as c from ad_views where post_id = $1`, [postId])).rows[0].c;
	const camps = (await q.query(
		`select c.id, c.status, c.cities, c.needs, c.offers, c.audience, c.bid::text, (c.budget - c.spent - c.refunded)::text as left, c.payer_type, c.payer_id,
		        (select count(*) from ad_views v where v.campaign_id = c.id)::int as reached
		 from ad_campaigns c where c.post_id = $1 order by c.created_at desc limit 3`, [postId])).rows;
	const mineTiers = [];
	for (const t of (await q.query(`select distinct bid::text, payer_type, payer_id from post_boosts where post_id = $1 and budget - spent - refunded > 0`, [postId])).rows) {
		if (await canSpendFrom(q, viewerId, await ownerWalletId(q, t.payer_type, t.payer_id, 'main', 'TRUG'))) mineTiers.push(t.bid);
	}
	const campaigns = [];
	for (const c of camps) {
		const canCancel = c.status === 'active' && await canSpendFrom(q, viewerId, await ownerWalletId(q, c.payer_type, c.payer_id, 'main', 'TRUG'));
		campaigns.push({ id: c.id, status: c.status, targeting: targetingLabel(c), audience: c.audience, reached: c.reached, bid: c.bid, left: c.left, canCancel });
	}
	return { tiers: tiers.map((t) => ({ ...t, mine: mineTiers.includes(t.bid) })), paidViews: paid, campaigns };
}

/** "📍 Honolulu, HI +1 · needs rides to appointments" */
export function targetingLabel(c) {
	const list = (xs, k = 2) => (xs.length <= k ? xs.join(', ') : `${xs.slice(0, k).join(', ')} +${xs.length - k}`);
	const cities = (c.cities || []).map((x) => [x.city, x.region].filter(Boolean).join(', '));
	const parts = [cities.length ? `📍 ${list(cities, 1)}` : '📍 Everywhere'];
	if ((c.needs || []).length) parts.push(`needs ${list(c.needs)}`);
	if ((c.offers || []).length) parts.push(`offers ${list(c.offers)}`);
	return parts.join(' · ');
}
