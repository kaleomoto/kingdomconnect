// One search across people, churches, businesses, store items and posts (file 12), nearest first:
// the member's own city, then the rest of their state, then their country, then everywhere else.
// With a place typed in "Near", results are sorted by distance from that place instead, and a state or
// country lists only what is inside it.
import { blockedKeys } from './safety.js';
import { SEARCH_TEXT } from '#lib/search-text.js';
import { contains, distanceFrom, distanceKm, formatDistance, nearnessTier, placeLabel, pointOf, resolvePlace, unitFor } from '#lib/geo.js';

export { SEARCH_TEXT };

export const KINDS = ['people', 'churches', 'businesses', 'items', 'posts'];
const PER_KIND = 25;

/** A LIKE pattern matching the text anywhere, with % and _ taken literally */
const like = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const photoUrl = (id, v) => (v > 0 ? `/photo/${id}?v=${v}` : null);

async function candidates(db, { q, only, viewerId }) {
	const want = (k) => !only || only === k;
	const pat = q ? like(q) : null;
	const textOr = (cols) => (pat ? `and (${cols.map((c) => `${c} ilike $1`).join(' or ')})` : '');
	const params = pat ? [pat] : [];
	const cap = pat ? 200 : 500;
	const jobs = [];
	if (want('people')) jobs.push(db.query(
		`select 'people' as kind, a.id, a.display_name as title, h.handle, a.city, a.region, a.country, a.photo_version, null::text as extra
		 from accounts a join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where a.deleted_at is null and a.id <> $${params.length + 1} ${textOr(['a.display_name', 'h.handle'])} limit ${cap}`, [...params, viewerId]));
	for (const [k, kind] of [['churches', 'church'], ['businesses', 'business']]) if (want(k)) jobs.push(db.query(
		`select '${k}' as kind, o.id, o.name as title, h.handle, o.city, o.region, o.country, 0 as photo_version, o.category as extra
		 from organizations o join handles h on h.owner_type = '${kind}' and h.owner_id = o.id
		 where o.kind = '${kind}' and o.deleted_at is null ${textOr(['o.name', 'h.handle', "coalesce(o.description, '')", "coalesce(o.category, '')"])} limit ${cap}`, params));
	if (want('items') && pat) jobs.push(db.query(
		`select 'items' as kind, i.id, i.name as title, h.handle, o.city, o.region, o.country, 0 as photo_version, o.name as extra, o.id as owner_id
		 from store_items i join organizations o on o.id = i.org_id and o.deleted_at is null
		 join handles h on h.owner_type = 'business' and h.owner_id = o.id
		 where i.deleted_at is null ${textOr(['i.name', 'i.description'])} limit ${cap}`, params));
	if (want('posts') && pat) jobs.push(db.query(
		`select 'posts' as kind, p.id, p.content as title, h.handle, coalesce(a.city, o.city) as city, coalesce(a.region, o.region) as region,
		        coalesce(a.country, o.country) as country, 0 as photo_version, coalesce(a.display_name, o.name) as extra,
		        p.author_type, p.author_id as owner_id
		 from posts p
		 left join accounts a on p.author_type = 'person' and a.id = p.author_id and a.deleted_at is null
		 left join organizations o on p.author_type <> 'person' and o.id = p.author_id and o.deleted_at is null
		 left join handles h on h.owner_type = p.author_type and h.owner_id = p.author_id
		 where p.deleted_at is null and coalesce(a.display_name, o.name) is not null ${textOr(['p.content'])}
		 order by p.created_at desc limit ${cap}`, params));
	return (await Promise.all(jobs)).flatMap((r) => r.rows);
}

function present(r) {
	const place = placeLabel(r.city, r.region, r.country);
	switch (r.kind) {
		case 'people': return { title: r.title, sub: `@${r.handle}`, href: `/u/${r.handle}`, photo: photoUrl(r.id, r.photo_version), icon: '👤', place };
		case 'churches': return { title: r.title, sub: `@${r.handle}`, href: `/org/${r.handle}`, icon: '⛪', place };
		case 'businesses': return { title: r.title, sub: r.extra || `@${r.handle}`, href: `/org/${r.handle}`, icon: '🏢', place };
		case 'items': return { title: r.title, sub: `at ${r.extra}`, href: `/org/${r.handle}?tab=store`, icon: '🛍️', place };
		default: return { title: r.title.length > 140 ? `${r.title.slice(0, 140)}…` : r.title, sub: r.extra, href: `/p/${r.id}`, icon: '📝', place };
	}
}

/** Whose account a result belongs to, for leaving out what the viewer blocked */
const ownerKey = (r) => {
	if (r.kind === 'people') return `person:${r.id}`;
	if (r.kind === 'churches') return `church:${r.id}`;
	if (r.kind === 'businesses' || r.kind === 'items') return `business:${r.owner_id ?? r.id}`;
	return `${r.author_type}:${r.owner_id}`;
};

/**
 * Search for the member viewerId.
 * q: words to match (empty: what's near the viewer). near: a place to measure from instead of the viewer.
 * only: one of KINDS. Returns { q, near, only, place, viewerPlace, needsLocation, groups: [{ kind, results }], total }.
 */
export async function search(db, { viewerId, q = '', near = '', only = '' }) {
	q = String(q || '').trim().slice(0, 100);
	near = String(near || '').trim().slice(0, 100);
	only = KINDS.includes(only) ? only : '';
	const me = (await db.query(`select city, region, country from accounts where id = $1`, [viewerId])).rows[0] ?? {};
	const viewer = me.country ? { city: me.city, region: me.region, country: me.country } : null;
	const viewerPoint = viewer ? pointOf(viewer) : null;
	const out = { q, near, only, place: null, placeError: null, viewerPlace: viewer ? placeLabel(viewer.city, viewer.region, viewer.country) : null, needsLocation: !viewer?.city || !viewer?.region, groups: [], total: 0 };

	let place = null;
	if (near) {
		place = resolvePlace(near);
		if (!place) { out.placeError = SEARCH_TEXT.noPlace; return out; }
		out.place = { label: place.label, kind: place.kind, approx: place.approx };
	}
	// Without words or a place, search shows what is near the viewer (or asks for their location)
	if (!q && !place && !viewer) return out;

	const blocked = await blockedKeys(db, viewerId);
	let rows = (await candidates(db, { q, only, viewerId })).filter((r) => !blocked.has(ownerKey(r)));
	const unit = unitFor(place?.country || viewer?.country);

	if (place) {
		if (place.kind === 'region' || place.kind === 'country') rows = rows.filter((r) => contains(place, r));
		rows = rows.map((r) => {
			const d = distanceFrom(place, r);
			return { ...r, km: d ? d.km : Infinity, distance: d ? formatDistance(d, unit) : '' };
		}).sort((a, b) => a.km - b.km || a.title.localeCompare(b.title));
	} else {
		rows = rows.map((r) => {
			const tier = nearnessTier(viewer, r);
			const p = viewerPoint && pointOf(r);
			const d = p ? (tier === 0 ? { km: 0, here: true } : { km: distanceKm(viewerPoint, p), approx: !!(p.approx || viewerPoint.approx) }) : null;
			return { ...r, tier, km: d ? d.km : Infinity, distance: d ? formatDistance(d, unit) : '' };
		});
		if (!q) rows = rows.filter((r) => r.tier <= 1); // "Near You": my city and the rest of my state
		rows.sort((a, b) => a.tier - b.tier || a.km - b.km || a.title.localeCompare(b.title));
	}

	for (const kind of KINDS) {
		const list = rows.filter((r) => r.kind === kind).slice(0, only ? 100 : PER_KIND);
		if (list.length) out.groups.push({ kind, results: list.map((r) => ({ id: r.id, kind, tier: r.tier ?? null, distance: r.distance, ...present(r) })) });
	}
	out.total = out.groups.reduce((n, g) => n + g.results.length, 0);
	return out;
}

// ── The Chain: finding a wallet by its address, in any form ──

/** The base address from "k7q2…", "TRUg-k7q2…", "TRUt-…" or "TRUc-…", or null if it isn't one */
export function baseAddress(text) {
	const a = String(text || '').trim().replace(/^TRU[gtc]-/i, '').toLowerCase();
	return /^[a-z0-9]{17}$/.test(a) ? a : null;
}
export const PREFIXES = [['TRUg', 'TRUgv'], ['TRUt', 'TRUtyu'], ['TRUc', 'TRUcys']];

/** The member or page that owns a wallet address: { type, id, name, handle, address } or null */
export async function walletOwner(db, text) {
	const address = baseAddress(text);
	if (!address) return null;
	const { rows } = await db.query(
		`select 'person' as type, a.id, a.display_name as name, h.handle, a.wallet_address as address, a.photo_version
		 from accounts a left join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where a.wallet_address = $1 and a.deleted_at is null
		 union all
		 select o.kind, o.id, o.name, h.handle, o.wallet_address, 0
		 from organizations o left join handles h on h.owner_type = o.kind and h.owner_id = o.id
		 where o.wallet_address = $1 and o.deleted_at is null
		 union all
		 select 'cold', c.id, case when c.system_kind = 'jubilee_supply' then 'Jubilee Supply' else 'Wallet ' || c.address end, null, c.address, 0
		 from cold_wallets c where c.address = $1`, [address]);
	const r = rows[0];
	return r ? { type: r.type, id: r.id, name: r.name, handle: r.handle, address: r.address, photo: r.type === 'person' ? photoUrl(r.id, r.photo_version) : null } : null;
}
