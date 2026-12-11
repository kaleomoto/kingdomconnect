// MatchConnect (Gherkin file 06): what people offer and need, scored against each other, grouped by place.
import { MATCH_CATEGORIES } from '../match-data.js';
import { COUNTRIES, REGIONS_BY_COUNTRY, countryName, regionName } from '../places.js';
import { textIsClean } from '../wordfilter.js';
import { isBlockedItem } from '../match-rules.js';

export class MatchError extends Error {
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
export { isBlockedItem };

// ── The shared list: the prototype's categories plus items members added ──
export async function catalog(db) {
	const custom = (await db.query(`select item, category from match_items order by item`)).rows;
	return MATCH_CATEGORIES.map((c) => ({
		...c,
		items: [...c.items.filter((i) => !isBlockedItem(i)), ...custom.filter((x) => x.category === c.id && !c.items.some((i) => norm(i) === x.item)).map((x) => x.item)]
	}));
}

/** item (lower case) → category id, for scoring */
export function categoryIndex(categories) {
	const index = new Map();
	for (const c of categories) for (const i of c.items) index.set(norm(i), c.id);
	return index;
}

// ── Scoring (file 06) ──
/** One offer against one need: same item 3, same category 1, the same uncategorized custom item 2, else 0 */
export function pairScore(offer, need, index) {
	const o = norm(offer), n = norm(need);
	const oc = index.get(o), nc = index.get(n);
	if (!oc || !nc) return o === n ? 2 : 0;
	if (o === n) return 3;
	return oc === nc ? 1 : 0;
}

/** A person's score adds both directions: their offers that meet my needs, and their needs my offers meet */
export function scoreFor(me, them, index) {
	const best = (item, others, dir) => Math.max(0, ...others.map((x) => (dir === 'offer' ? pairScore(item, x, index) : pairScore(x, item, index))));
	const matchedOffers = them.offers.filter((o) => best(o, me.needs, 'offer') > 0);
	const matchedNeeds = them.needs.filter((n) => best(n, me.offers, 'need') > 0);
	const score = matchedOffers.reduce((a, o) => a + best(o, me.needs, 'offer'), 0) + matchedNeeds.reduce((a, n) => a + best(n, me.offers, 'need'), 0);
	return { score, matchedOffers, matchedNeeds };
}

// ── Reading and changing what someone offers and needs ──
async function listsFor(db, ownerType, ownerId) {
	const rows = (await db.query(`select kind, item from offers_needs where owner_type = $1 and owner_id = $2 order by created_at, item`, [ownerType, ownerId])).rows;
	return { offers: rows.filter((r) => r.kind === 'offer').map((r) => r.item), needs: rows.filter((r) => r.kind === 'need').map((r) => r.item) };
}
export const offersAndNeeds = listsFor;

/** Who may change a page's offers and needs: its admins and moderators (file 03, 09, 10) */
async function canEditOwner(db, actorId, owner) {
	if (owner.type === 'person') return owner.id === actorId;
	const { rows } = await db.query(`select 1 from org_roles where org_id = $1 and account_id = $2 and role in ('admin', 'moderator')`, [owner.id, actorId]);
	return rows.length > 0;
}

/** Replace an owner's offers (or needs) with items from the shared list */
export async function setItems(db, { actorId, owner = { type: 'person', id: actorId }, kind, items }) {
	if (!['offer', 'need'].includes(kind)) throw new MatchError('bad_kind', 'Pick offers or needs');
	if (!(await canEditOwner(db, actorId, owner))) throw new MatchError('forbidden', 'Only the page’s admins and moderators can change its offers and needs');
	const index = categoryIndex(await catalog(db));
	const chosen = [...new Set((items || []).map(norm).filter(Boolean))];
	if (chosen.length > 40) throw new MatchError('too_many', 'Pick up to 40');
	for (const i of chosen) {
		if (isBlockedItem(i)) throw new MatchError('blocked', `“${i}” can’t be offered or requested on Kingdom Connect`);
		if (!index.has(i)) throw new MatchError('unknown', `“${i}” isn’t on the list. Add it as your own item under a category.`);
	}
	// keep the list's own spelling ("ESL lessons"), not the lower-case key
	const label = new Map(MATCH_CATEGORIES.flatMap((c) => c.items.map((i) => [norm(i), i])));
	await db.transaction(async (q) => {
		await q.query(`delete from offers_needs where owner_type = $1 and owner_id = $2 and kind = $3`, [owner.type, owner.id, kind]);
		for (const i of chosen) await q.query(`insert into offers_needs (owner_type, owner_id, kind, item) values ($1, $2, $3, $4)`, [owner.type, owner.id, kind, label.get(i) || i]);
	});
	return listsFor(db, owner.type, owner.id);
}

/** Add an item that isn't listed, under a category; everyone sees it there from then on */
export async function addCustomItem(db, { actorId, owner = { type: 'person', id: actorId }, kind, item, category }) {
	const t = norm(item);
	if (t.length < 2 || t.length > 40) throw new MatchError('length', 'Use 2 to 40 letters');
	if (isBlockedItem(t)) throw new MatchError('blocked', `“${t}” can’t be offered or requested on Kingdom Connect`);
	if (!textIsClean(t)) throw new MatchError('filtered', 'Please reword that — Kingdom Connect doesn’t allow profanity or slurs.');
	if (!MATCH_CATEGORIES.some((c) => c.id === category)) throw new MatchError('category', 'Pick a category for it');
	if (!(await canEditOwner(db, actorId, owner))) throw new MatchError('forbidden', 'Only the page’s admins and moderators can change its offers and needs');
	if (!categoryIndex(await catalog(db)).has(t)) await db.query(`insert into match_items (item, category, added_by) values ($1, $2, $3) on conflict (item) do nothing`, [t, category, actorId]);
	const current = await listsFor(db, owner.type, owner.id);
	const list = kind === 'offer' ? current.offers : current.needs;
	return setItems(db, { actorId, owner, kind, items: [...list, t] });
}

// ── Where someone is, and which groups they allow ──
export function checkLocation({ city, region, country }) {
	city = String(city || '').trim(); region = String(region || '').trim(); country = String(country || '').trim().toUpperCase();
	if (!COUNTRIES.some(([c]) => c === country)) throw new MatchError('country', 'Pick your country');
	const regions = REGIONS_BY_COUNTRY[country];
	if (regions && !regions.some(([abbr]) => abbr === region)) throw new MatchError('region', 'Pick your state or region');
	if (!regions && region.length > 80) throw new MatchError('region', 'Use up to 80 letters');
	if (!city || city.length > 80) throw new MatchError('city', 'Enter your city');
	if (!textIsClean(city, region)) throw new MatchError('filtered', 'Please reword that — Kingdom Connect doesn’t allow profanity or slurs.');
	return { city, region: region || null, country };
}
export async function setLocation(db, accountId, place) {
	const p = checkLocation(place);
	await db.query(`update accounts set city = $2, region = $3, country = $4 where id = $1`, [accountId, p.city, p.region, p.country]);
	return p;
}
export async function setOrgLocation(db, orgId, place) {
	const p = checkLocation(place);
	await db.query(`update organizations set city = $2, region = $3, country = $4 where id = $1`, [orgId, p.city, p.region, p.country]);
	return p;
}

export const GROUP_KEYS = ['city', 'region', 'country', 'app_wide'];
async function settingsFor(db, accountId) {
	const r = (await db.query(`select city, region, country, app_wide from match_settings where account_id = $1`, [accountId])).rows[0];
	return r || { city: true, region: true, country: true, app_wide: true };
}
const CHURCH_KEY = /^church:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
/** Turn a group on or off: city, region, country, app_wide, or church:<id> for one of my churches */
export async function setGroupAllowed(db, accountId, key, on) {
	const church = CHURCH_KEY.exec(String(key));
	if (church) {
		const member = (await db.query(`select 1 from church_members where account_id = $1 and org_id = $2`, [accountId, church[1]])).rows.length > 0;
		if (!member) throw new MatchError('bad_group', 'You can only change groups for churches on your profile');
		await db.query(
			`insert into match_church_settings (account_id, org_id, allowed) values ($1, $2, $3)
			 on conflict (account_id, org_id) do update set allowed = excluded.allowed, updated_at = now()`, [accountId, church[1], !!on]);
		return settingsFor(db, accountId);
	}
	if (!GROUP_KEYS.includes(key)) throw new MatchError('bad_group', 'Unknown group');
	await db.query(
		`insert into match_settings (account_id, ${key}) values ($1, $2) on conflict (account_id) do update set ${key} = excluded.${key}, updated_at = now()`,
		[accountId, !!on]
	);
	return settingsFor(db, accountId);
}

// ── The MatchConnect page ──
const APP_WIDE_LIMIT = 20;
const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * Everything the Match page shows for one member: their own offers and needs, the pages they help run,
 * and a group for their city, state/region, country and the whole app, best matches first.
 * Someone is shown in a group only when both of you allow that group.
 */
export async function matchPage(db, viewerId) {
	const categories = await catalog(db);
	const index = categoryIndex(categories);
	const me = (await db.query(
		`select a.id, a.display_name as name, a.city, a.region, a.country, h.handle from accounts a join handles h on h.owner_type = 'person' and h.owner_id = a.id where a.id = $1`,
		[viewerId]
	)).rows[0];
	const mine = await listsFor(db, 'person', viewerId);
	const settings = await settingsFor(db, viewerId);

	const all = (await db.query(
		`select o.owner_type, o.owner_id, o.kind, o.item from offers_needs o
		 left join accounts a on o.owner_type = 'person' and a.id = o.owner_id
		 left join organizations g on o.owner_type <> 'person' and g.id = o.owner_id
		 where (a.id is not null and a.deleted_at is null) or (g.id is not null and g.deleted_at is null)`
	)).rows;
	const people = (await db.query(
		`select a.id, a.display_name as name, a.city, a.region, a.country, h.handle, coalesce(s.city, true) as allow_city, coalesce(s.region, true) as allow_region,
		        coalesce(s.country, true) as allow_country, coalesce(s.app_wide, true) as allow_app_wide
		 from accounts a join handles h on h.owner_type = 'person' and h.owner_id = a.id left join match_settings s on s.account_id = a.id
		 where a.deleted_at is null and a.id <> $1`,
		[viewerId]
	)).rows;
	const orgs = (await db.query(
		`select g.id, g.kind, g.name, g.city, g.region, g.country, h.handle,
		        exists (select 1 from org_roles r where r.org_id = g.id and r.account_id = $1 and r.role in ('admin', 'moderator', 'treasurer')) as mine
		 from organizations g join handles h on h.owner_type = g.kind and h.owner_id = g.id where g.deleted_at is null`,
		[viewerId]
	)).rows;

	const listOf = (type, id) => {
		const rows = all.filter((r) => r.owner_type === type && r.owner_id === id);
		return { offers: rows.filter((r) => r.kind === 'offer').map((r) => r.item), needs: rows.filter((r) => r.kind === 'need').map((r) => r.item) };
	};
	const card = (base, type) => {
		const lists = listOf(type, base.id);
		return { id: base.id, kind: type, name: base.name, handle: base.handle, city: base.city, region: base.region, country: base.country, ...lists, ...scoreFor(mine, lists, index), allow: base, mine: !!base.mine };
	};
	const peopleCards = people.map((p) => card(p, 'person'));
	const orgCards = orgs.map((o) => card(o, o.kind));
	// Pages join matching once they list offers or needs; ones you help run always show at the top
	// Accounts I've blocked never show in my matches (files 06, 23)
	const blocked = new Set((await db.query(`select blocked_type, blocked_id from blocks where blocker_id = $1`, [viewerId])).rows.map((r) => `${r.blocked_type}:${r.blocked_id}`));
	const pool = [...peopleCards.filter((p) => p.offers.length + p.needs.length > 0), ...orgCards.filter((o) => o.offers.length + o.needs.length > 0)].filter((c) => !blocked.has(`${c.kind}:${c.id}`));
	const byScore = (a, b) => b.score - a.score || a.name.localeCompare(b.name);
	const allows = (c, key) => c.kind !== 'person' || c.allow[`allow_${key}`];
	const strip = ({ allow, ...c }) => c;

	const groups = [];
	// One group per church on my profile: its other members who also allow it, people only
	const churchRows = (await db.query(
		`select m.org_id, o.name, coalesce(s.allowed, true) as on from church_members m join organizations o on o.id = m.org_id and o.deleted_at is null
		 left join match_church_settings s on s.account_id = m.account_id and s.org_id = m.org_id
		 where m.account_id = $1 order by m.position`, [viewerId])).rows;
	if (churchRows.length) {
		const fellows = (await db.query(
			`select m.org_id, m.account_id from church_members m left join match_church_settings s on s.account_id = m.account_id and s.org_id = m.org_id
			 where m.org_id = any($1::uuid[]) and m.account_id <> $2 and coalesce(s.allowed, true)`, [churchRows.map((c) => c.org_id), viewerId])).rows;
		for (const c of churchRows) {
			const ids = new Set(fellows.filter((f) => f.org_id === c.org_id).map((f) => f.account_id));
			groups.push({
				key: `church:${c.org_id}`, kind: 'church', title: c.name, subtitle: 'Allow connections within your church', on: c.on,
				members: peopleCards.filter((p) => ids.has(p.id) && !blocked.has(`person:${p.id}`))
			});
		}
	}
	if (me.city && me.region && me.country) groups.push({
		key: 'city', title: `City: ${me.city}`, subtitle: 'Allow connections within your city', on: settings.city,
		members: pool.filter((c) => allows(c, 'city') && same(c.city, me.city) && same(c.region, me.region) && same(c.country, me.country))
	});
	if (me.region && me.country) groups.push({
		key: 'region', title: `Region: ${regionName(me.country, me.region)}`, subtitle: 'Allow connections across your state/province', on: settings.region,
		members: pool.filter((c) => allows(c, 'region') && same(c.region, me.region) && same(c.country, me.country))
	});
	if (me.country) groups.push({
		key: 'country', title: `Country: ${countryName(me.country)}`, subtitle: 'Allow connections across your country', on: settings.country,
		members: pool.filter((c) => allows(c, 'country') && same(c.country, me.country))
	});
	groups.push({
		key: 'app_wide', title: 'App Wide', subtitle: 'Allow connections across Kingdom Connect', on: settings.app_wide,
		members: pool.filter((c) => allows(c, 'app_wide') && c.score > 0).sort(byScore).slice(0, APP_WIDE_LIMIT)
	});
	for (const g of groups) g.members = g.on ? g.members.sort(byScore).map(strip) : [];

	// A married couple with couple Connect on: their cards' CONNECT messages them both (file 08), unless
	// I've blocked either of them
	const shown = [...new Set(groups.flatMap((g) => g.members.filter((c) => c.kind === 'person').map((c) => c.id)))];
	if (shown.length) {
		const couples = (await db.query(
			`select s.account_id, h.display_name as husband, w.display_name as wife from marriage_spouses s
			 join marriages m on m.id = s.marriage_id and m.status = 'linked' and m.couple_connect
			 join accounts h on h.id = m.husband_id join accounts w on w.id = m.wife_id
			 where s.account_id = any($1::uuid[]) and $2 not in (m.husband_id, m.wife_id)
			   and not exists (select 1 from blocks b where b.blocker_id = $2 and b.blocked_type = 'person' and b.blocked_id in (m.husband_id, m.wife_id))`,
			[shown, viewerId])).rows;
		const first = (n) => String(n || '').trim().split(/\s+/)[0];
		const names = new Map(couples.map((r) => [r.account_id, `${first(r.husband)} and ${first(r.wife)}`]));
		for (const g of groups) for (const c of g.members) if (c.kind === 'person' && names.has(c.id)) c.couple = names.get(c.id);
	}

	return {
		me: { ...me, ...mine, settings, hasPlace: !!me.country },
		yours: orgCards.filter((o) => o.mine).sort(byScore).map(strip),
		groups,
		categories
	};
}
