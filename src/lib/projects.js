// Events and projects (Gherkin file 05): the rules the server and the screens share.
import { TRUGV_PER_USD, TRUGV_PER_TRUGAC, TRUTYS_PER_TRUTYU, groupDigits } from './units.js';

// ── Events ──

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDay = (s) => ISO_DAY.test(String(s || '')) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** "2026-12-11" → "Fri, Dec 11, 2026"; anything else (an older, typed date) shows exactly as typed */
export function eventDate(s) {
	if (!s) return '';
	if (!isIsoDay(s)) return s;
	return new Date(`${s}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export const RSVP_PUBLIC = '🌐 RSVP list is now public';
export const RSVP_PRIVATE = '🔒 RSVP list is now private';
export const GOING = "✅ You're going!";

// ── Projects ──

export const GOAL_CURRENCIES = ['TRUgv', 'TRUgac', 'TRUtyu', 'TRUcys', 'USD'];
/** What a supporter can give with: TRUcoin from a wallet, and for a dollar goal a dollar pledge */
export const GIVE_UNITS = ['trugv', 'trutyu', 'trucys'];
export const UNIT_TOKEN = { trugv: 'TRUG', trutyu: 'TRUT', trucys: 'TRUC' };
export const UNIT_LABEL = { trugv: 'TRUgv', trutyu: 'TRUtyu', trucys: 'TRUcys', usd: 'USD $' };
export const unitName = (u) => (u === 'usd' ? 'USD' : UNIT_LABEL[u]);
export const giveChoices = (currency) => [...(currency === 'USD' ? ['usd'] : []), ...GIVE_UNITS];

/** The composer's line under the goal: what counts toward a goal in this currency */
export function countsLine(currency) {
	const also = 'TRUtyu and TRUcys show as “also given.”';
	const lead = `Supporters can give TRUgv, TRUtyu or TRUcys${currency === 'USD' ? ', or pledge dollars paid outside the app' : ''}. `;
	const rule = {
		TRUtyu: 'TRUtyu count toward this goal; other gifts show as “also given.”',
		TRUcys: 'TRUcys count toward this goal; other gifts show as “also given.”',
		USD: `Dollars and TRUgv count toward this goal ($1 = ${TRUGV_PER_USD} TRUgv); ${also}`,
		TRUgac: `TRUgv count toward this goal (1 TRUgac = 1,000,000 TRUgv); ${also}`,
		TRUgv: `TRUgv count toward this goal; ${also}`
	}[currency];
	return lead + rule;
}

/** "🚀 Goal: 2,500 TRUgv" or "🚀 Goal: $2,500" */
export const goalPreview = (goal, currency) => `🚀 Goal: ${currency === 'USD' ? `$${groupDigits(BigInt(goal))}` : `${groupDigits(BigInt(goal))} ${currency}`}`;

/**
 * An amount in a goal's counting unit, as people read it. TRUgv-family goals count in TRUgv (dollars at
 * $1 = 500 TRUgv, TRUgac at 1,000,000 TRUgv); TRUtyu goals in TRUtys; TRUcys goals in TRUcys.
 */
export function formatIn(base, currency) {
	const v = BigInt(base);
	const frac = (rem, per, places) => (rem > 0n ? '.' + rem.toString().padStart(places, '0').replace(/0+$/, '') : '');
	if (currency === 'USD') {
		const cents = (v * 100n) / TRUGV_PER_USD;
		return `$${groupDigits(cents / 100n)}${cents % 100n > 0n ? '.' + (cents % 100n).toString().padStart(2, '0') : ''}`;
	}
	if (currency === 'TRUgac') return groupDigits(v / TRUGV_PER_TRUGAC) + frac(v % TRUGV_PER_TRUGAC, TRUGV_PER_TRUGAC, 6);
	if (currency === 'TRUtyu') return groupDigits(v / TRUTYS_PER_TRUTYU) + frac(v % TRUTYS_PER_TRUTYU, TRUTYS_PER_TRUTYU, 6);
	return groupDigits(v);
}
/** The unit word after an amount: "" for dollars (the $ says it) */
export const unitAfter = (currency) => (currency === 'USD' ? '' : ` ${currency}`);

/** A gift's amount in its own unit: 1000000000 TRUtys → "1,000" (TRUtyu) */
export function giftText(unit, amount) {
	const v = BigInt(amount);
	if (unit === 'trutyu') return formatIn(v, 'TRUtyu');
	if (unit === 'usd') return `$${groupDigits(v)}`;
	return groupDigits(v);
}

/**
 * Where a project stands. `raised` holds what was given in each unit (TRUgv, TRUtys, TRUcys, dollars).
 * Returns the goal and raised amount in the goal's counting unit, the percentage (to one decimal),
 * whether it's funded, and what was "also given" in units that don't count toward this goal.
 */
export function projectTotals({ goal, currency, raised = {} }) {
	const r = { trugv: BigInt(raised.trugv ?? 0), trutyu: BigInt(raised.trutyu ?? 0), trucys: BigInt(raised.trucys ?? 0), usd: BigInt(raised.usd ?? 0) };
	const g = BigInt(goal);
	let goalBase, raisedBase, counts;
	if (currency === 'TRUtyu') { goalBase = g * TRUTYS_PER_TRUTYU; raisedBase = r.trutyu; counts = ['trutyu']; }
	else if (currency === 'TRUcys') { goalBase = g; raisedBase = r.trucys; counts = ['trucys']; }
	else {
		goalBase = g * (currency === 'USD' ? TRUGV_PER_USD : currency === 'TRUgac' ? TRUGV_PER_TRUGAC : 1n);
		raisedBase = r.trugv + r.usd * TRUGV_PER_USD;
		counts = ['trugv'];
	}
	const pct = goalBase > 0n ? Math.min(100, Number((raisedBase * 1000n) / goalBase) / 10) : 0;
	return {
		currency, goalBase, raisedBase, pct,
		funded: goalBase > 0n && raisedBase >= goalBase,
		remainingBase: goalBase > raisedBase ? goalBase - raisedBase : 0n,
		also: GIVE_UNITS.filter((u) => !counts.includes(u) && r[u] > 0n).map((u) => ({ unit: u, amount: r[u] }))
	};
}
export const alsoGiven = (also) => (also.length ? `Also given: ${also.map((a) => `${giftText(a.unit, a.amount)} ${UNIT_LABEL[a.unit]}`).join(' · ')}` : '');

/** How much of a gift counts toward the goal, in the goal's counting unit; null when it doesn't count */
export function countsAs(unit, amount, currency) {
	const v = BigInt(amount);
	if (unit === 'usd') return v * TRUGV_PER_USD;
	if (unit === 'trugv') return ['TRUtyu', 'TRUcys'].includes(currency) ? null : v;
	if (unit === 'trutyu') return currency === 'TRUtyu' ? v : null;
	if (unit === 'trucys') return currency === 'TRUcys' ? v : null;
	return null;
}

/** The Back sheet's line under the amount (`amount` in the unit's stored form) */
export function countsHint(unit, amount, currency, owner) {
	const c = countsAs(unit, amount, currency);
	if (c == null) return `${unitName(unit)} don't count toward a ${currency} goal — your gift shows on the project as “also given” and still goes to ${owner}.`;
	if (currency === 'USD') return `Counts as ${formatIn(c, 'USD')} toward the goal ($1 = ${TRUGV_PER_USD} TRUgv)`;
	if (currency === 'TRUgac') return `Counts as ${formatIn(c, 'TRUgac')} TRUgac toward the goal`;
	return 'Counts toward the goal';
}

export const backedMessage = (unit, amount) => `🚀 Backed with ${giftText(unit, amount)} ${UNIT_LABEL[unit]}!`;
export const pledgedMessage = (dollars) => `✅ Marked as paid — $${groupDigits(BigInt(dollars))} USD pledged (counts as ${groupDigits(BigInt(dollars) * TRUGV_PER_USD)} TRUgv)!`;
export const pledgeNote = (dollars, title) => `🚀 Pledged $${groupDigits(BigInt(dollars))} USD to ${title} (external payment · counts as ${groupDigits(BigInt(dollars) * TRUGV_PER_USD)} TRUgv)`;
export const backingMemo = (title) => `🚀 Project backing: ${title}`;
