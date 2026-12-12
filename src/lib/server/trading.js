// Credits mode and trading by state (Gherkin file 17).
//
// Trading (selling for dollars, the Market and the Chain) is on only for members whose ID is verified
// and comes from a US state an admin has switched on. Everyone else is in credits mode: they can buy
// TRUgac (up to $2,000 a day), love, boost, give, send to members and earn TRUt, but nothing can be
// sold, cashed out or traded.
//
// accounts.trading_open keeps the answer for each member, so every request reads it with the session.
// It is worked out again when the member verifies their ID and when an admin switches their state.
import { LedgerError } from './ledger.js';
import { hasStaffRole } from './accounts.js';
import { COUNTRIES, REGIONS_BY_COUNTRY, countryName, regionName } from '#lib/places.js';
import { CREDITS_MODE_DAILY_USD } from '../units.js';

/** The ID check standing in for a licensed provider (Stripe Identity, Persona) until one is connected */
export const PROTOTYPE_PROVIDER = 'prototype';

const US_STATES = REGIONS_BY_COUNTRY.US;

/** "Montana", "Montana and Hawaii", "Montana, Hawaii and Texas" */
export function joinList(names) {
	if (names.length <= 1) return names[0] ?? '';
	return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The states where trading is on, in the order they were switched on */
export async function openStates(q) {
	const { rows } = await q.query(`select region, opened_at from trading_states order by opened_at, region`);
	return rows.map((r) => ({ region: r.region, name: regionName('US', r.region), openedAt: r.opened_at }));
}

/** How the open states read in a sentence: "Montana and Hawaii", or "no states yet" */
export const statesText = (states) => joinList(states.map((s) => s.name)) || 'no states yet';

/**
 * Whether a member can trade, and if not, why: they haven't verified their ID ('unverified'), their
 * state isn't open ('state') or their ID is from outside the US ('country'). `where` names the place.
 * @returns {Promise<{on: boolean, reason: null | 'unverified' | 'state' | 'country', where: string | null}>}
 */
export async function tradingAccess(q, accountId) {
	const r = (await q.query(`select id_verified, trading_open, id_country, id_region from accounts where id = $1`, [accountId])).rows[0];
	return accessOf(r);
}
function accessOf(r) {
	if (!r?.id_verified) return { on: false, reason: 'unverified', where: null };
	const where = r.id_country && r.id_country !== 'US' ? countryName(r.id_country) : r.id_region ? regionName('US', r.id_region) : 'your state';
	if (r.trading_open) return { on: true, reason: null, where };
	return { on: false, reason: r.id_country && r.id_country !== 'US' ? 'country' : 'state', where };
}

/** What credits mode lets a member do, and how trading opens for them (the prototype's words) */
export function creditsMessage(access, states) {
	const can = `buy TRUgac (up to $${Number(CREDITS_MODE_DAILY_USD).toLocaleString('en-US')} a day), love, boost, give, send to members and earn TRUt`;
	if (access.reason === 'unverified') {
		return `You can ${can}. Selling for dollars, the Market and the Chain open once you verify your ID, in states that allow it (now ${statesText(states)}).`;
	}
	const why = access.reason === 'country' ? `Trading isn't offered in ${access.where} yet` : `Trading isn't open in ${access.where} yet`;
	return `${why}, so your tokens work as in-app credits: ${can}. They can't be sold, cashed out or traded.`;
}

/** What a page closed by credits mode says in place of itself: "Verify your ID to see the Market" */
export function closedHeading(feature, access) {
	return access.reason === 'unverified' ? `Verify your ID to see the ${feature}` : `The ${feature} isn't available in ${access.where} yet`;
}

/** Everything a page needs to show a member where they stand */
export async function accessView(q, accountId) {
	const access = await tradingAccess(q, accountId);
	const states = await openStates(q);
	return { ...access, states: states.map((s) => s.name), regions: states.map((s) => s.region), statesText: statesText(states), message: access.on ? null : creditsMessage(access, states) };
}

// ── The ID check ──

/**
 * Record the result of an ID check. Only the result is kept: verified, legal name, country, state,
 * when and which provider. There is no ID number to keep: the check never asks for one.
 * With a real provider, `country` and `region` come from the document the provider read, never from the form.
 */
export async function verifyId(db, { accountId, legalName, country, region, adult, provider = PROTOTYPE_PROVIDER }) {
	const name = String(legalName ?? '').trim().replace(/\s+/g, ' ');
	if (name.length < 2) throw new LedgerError('legal_name', 'Enter your legal name as it is on your ID');
	if (name.length > 120) throw new LedgerError('legal_name', 'That name is too long');
	const c = String(country ?? '').trim().toUpperCase();
	if (!COUNTRIES.some(([code]) => code === c)) throw new LedgerError('country', 'Choose the country on your ID');
	let r = String(region ?? '').trim();
	if (c === 'US') {
		r = r.toUpperCase();
		if (!US_STATES.some(([abbr]) => abbr === r)) throw new LedgerError('region', 'Choose the state on your ID');
	} else {
		const list = REGIONS_BY_COUNTRY[c];
		if (list && r && !list.some(([abbr]) => abbr === r)) throw new LedgerError('region', 'Choose the region on your ID');
		r = r.slice(0, 80);
	}
	if (adult !== true) throw new LedgerError('adult', "Confirm you're 18 or older and this is the address on your ID");
	await db.transaction(async (q) => {
		await q.query(
			`update accounts set id_verified = true, id_legal_name = $2, id_country = $3, id_region = $4,
			   id_verified_at = now(), id_provider = $5,
			   trading_open = ($3 = 'US' and exists (select 1 from trading_states where region = $4))
			 where id = $1`,
			[accountId, name, c, r || null, provider]);
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, 'verify_id', $2)`,
			[accountId, JSON.stringify({ country: c, region: r || null, provider })]);
	});
	return tradingAccess(db, accountId);
}

/**
 * A licensed provider's result (Stripe Identity, Persona). The provider scanned the ID, so the country,
 * state and legal name come from the document; anything the member typed is ignored.
 */
export async function recordProviderResult(db, { accountId, provider, document }) {
	if (!provider || provider === PROTOTYPE_PROVIDER) throw new LedgerError('provider', 'A provider result needs the provider’s name');
	return verifyId(db, { accountId, legalName: document.legalName, country: document.country, region: document.region, adult: document.adult === true, provider });
}

/** What the member sees once their ID is verified */
export function verifiedMessage(access) {
	return access.on ? `✅ ID verified · Trading opens for ${access.where}` : `✅ ID verified · 🔒 Credits mode — trading isn't available in ${access.where} yet`;
}

/** The ID check result kept for a member (for their account page) */
export async function idCheckFor(q, accountId) {
	const r = (await q.query(
		`select id_verified, id_legal_name, id_country, id_region, id_verified_at, id_provider from accounts where id = $1`, [accountId])).rows[0];
	if (!r?.id_verified) return null;
	return { legalName: r.id_legal_name, country: r.id_country, region: r.id_region, at: r.id_verified_at, provider: r.id_provider };
}

// ── Admin → Trading by state ──

/** Switch trading on or off in a US state. Only Kingdom Connect admins can. */
export async function setStateOpen(db, { byId, region, open }) {
	if (!(await hasStaffRole(db, byId, 'admin'))) throw new LedgerError('not_admin', 'Only Kingdom Connect admins can switch states');
	const r = String(region ?? '').toUpperCase();
	if (!US_STATES.some(([abbr]) => abbr === r)) throw new LedgerError('region', 'Choose a US state');
	await db.transaction(async (q) => {
		if (open) await q.query(`insert into trading_states (region, opened_by) values ($1, $2) on conflict (region) do nothing`, [r, byId]);
		else await q.query(`delete from trading_states where region = $1`, [r]);
		// Members verified in that state change at once, so even a screen already open is refused
		await q.query(`update accounts set trading_open = (id_verified and $2::boolean) where id_country = 'US' and id_region = $1`, [r, !!open]);
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, $2, $3)`,
			[byId, open ? 'trading_state_on' : 'trading_state_off', JSON.stringify({ region: r })]);
	});
	return open ? `✅ Trading is on in ${regionName('US', r)}` : `Trading is off in ${regionName('US', r)}`;
}

/** Every US state, with whether trading is on there (for the admin screen) */
export async function stateBoard(q) {
	const open = new Map((await openStates(q)).map((s) => [s.region, s]));
	return US_STATES.map(([region, name]) => ({ region, name, on: open.has(region), openedAt: open.get(region)?.openedAt ?? null }));
}
