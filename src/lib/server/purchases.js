// Buying TRUgac and Kingdom Pro memberships (Gherkin file 14).
//
// Dollars come in through a card payment provider. Each purchase or plan change is written down as
// 'pending' first; TRUgv is minted, or the plan starts, only once the provider confirms the payment
// (completePurchase / completeMembershipOrder). paymentProvider(env) says which provider is connected:
// none in production until one is set up, and a 'test' provider for local use and the spec, which
// confirms at once and is refused on Vercel.
import { postTransaction, ownerWalletId, systemWalletId, LedgerError } from './ledger.js';
import { CAPS, DAILY_GRANT_TRUGV, TRUGV_PER_CENT, CREDITS_MODE_DAILY_USD, PLANS, PLAN_PERIOD_DAYS, formatUsd } from '../units.js';

/** Which card payment provider takes payments, or null when none is connected */
export function paymentProvider(/** @type {Record<string, string | undefined>} */ env) {
	if (env.PAYMENTS_TEST_MODE === 'true' && !process.env.VERCEL) return { name: 'test' };
	return null;
}

export const NO_PROVIDER = 'Card payments aren’t connected yet, so nothing can be bought right now';

/** True when the member is in credits mode: no verified ID, or trading isn't open in their state */
export const inCreditsMode = (/** @type {{idVerified?: boolean, tradingOpen?: boolean}} */ a) => !(a.idVerified && a.tradingOpen);

/** Read a typed dollar amount ("25", "12.50", "2,500") as whole cents; null if it isn't a positive amount */
export function parseUsd(text) {
	const s = String(text ?? '').replace(/[$,\s]/g, '');
	if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
	const [d, c = ''] = s.split('.');
	const cents = BigInt(d) * 100n + BigInt(c.padEnd(2, '0') || '0');
	return cents > 0n ? cents : null;
}

/** TRUgv a dollar amount buys: $1 = 500 TRUgv */
export const trugvForCents = (/** @type {bigint} */ cents) => BigInt(cents) * TRUGV_PER_CENT;

/** TRUgv still under the TRUg supply cap */
export async function trugRemaining(db) {
	const mint = await systemWalletId(db, 'mint', 'TRUG');
	const bal = BigInt((await db.query(`select amount from balances where wallet_id = $1`, [mint])).rows[0]?.amount ?? 0);
	const left = CAPS.TRUG + bal; // the mint's balance goes negative as TRUgv is issued
	return left > 0n ? left : 0n;
}

/**
 * Mint up to `want` TRUgv into the member's TRUg wallet, stopping at the supply cap.
 * Returns what was minted (0n once the cap is reached); `within(q, amount)` runs in the same transaction.
 */
async function mintToMember(db, { accountId, want, type, memo, idempotencyKey, within }) {
	const mint = await systemWalletId(db, 'mint', 'TRUG');
	const main = await ownerWalletId(db, 'person', accountId, 'main', 'TRUG');
	for (let tries = 0; tries < 3; tries++) {
		const left = await trugRemaining(db);
		const amount = want < left ? want : left;
		const w = within && ((q) => within(q, amount));
		if (amount <= 0n) {
			if (w) await db.transaction(w);
			return { amount: 0n, duplicate: false };
		}
		try {
			const res = await postTransaction(db, { type, actorId: accountId, memo, idempotencyKey, entries: [{ walletId: mint, amount: -amount }, { walletId: main, amount }], within: w });
			return { amount, duplicate: res.duplicate };
		} catch (e) {
			if (!(e instanceof LedgerError && e.code === 'cap_exceeded')) throw e; // someone else minted first: look again
		}
	}
	throw new LedgerError('cap_exceeded', 'The TRUg supply cap was reached');
}

// ── TRUgac ──

/** Dollars of TRUgac this member has bought today (UTC) */
export async function usdBoughtToday(db, accountId) {
	const r = await db.query(`select coalesce(sum(usd_cents), 0) as c from trugac_purchases where account_id = $1 and status = 'paid' and paid_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`, [accountId]);
	return Number(r.rows[0].c) / 100;
}

/** What the Buy TRUgac window needs: the daily limit in credits mode (else null) and what's left of it */
export async function buyLimits(db, account) {
	if (!inCreditsMode(account)) return { dailyUsd: null, leftUsd: null };
	const used = await usdBoughtToday(db, account.id);
	return { dailyUsd: CREDITS_MODE_DAILY_USD, leftUsd: Math.max(0, CREDITS_MODE_DAILY_USD - used) };
}

/**
 * Write down a TRUgac purchase before the member pays.
 * account: { id, idVerified, tradingOpen }; usdCents: bigint; provider: the payment provider's name
 */
export async function startPurchase(db, { account, usdCents, provider }) {
	const cents = BigInt(usdCents);
	if (cents <= 0n) throw new LedgerError('bad_amount', 'Enter an amount to continue');
	const { dailyUsd, leftUsd } = await buyLimits(db, account);
	if (dailyUsd != null && Number(cents) / 100 > leftUsd + 1e-9) {
		throw new LedgerError('daily_limit', `⚠ Daily limit is ${formatUsd(dailyUsd)} — ${formatUsd(leftUsd)} left today`);
	}
	if ((await trugRemaining(db)) <= 0n) throw new LedgerError('cap_reached', '⚠ TRUgv supply cap reached — no more can be minted');
	const r = await db.query(`insert into trugac_purchases (account_id, usd_cents, provider) values ($1, $2, $3) returning id`, [account.id, cents.toString(), provider]);
	return { id: r.rows[0].id, usdCents: cents, trugv: trugvForCents(cents) };
}

/**
 * The provider confirmed the payment: mint the TRUgv (up to the cap) and mark the purchase paid.
 * Safe to call twice for the same purchase. Returns { trugv } minted.
 */
export async function completePurchase(db, { purchaseId, providerRef = null }) {
	const p = (await db.query(`select id, account_id, usd_cents, status, trugv_minted from trugac_purchases where id = $1`, [purchaseId])).rows[0];
	if (!p) throw new LedgerError('no_purchase', 'That purchase was not found');
	if (p.status === 'paid') return { trugv: BigInt(p.trugv_minted), duplicate: true };
	if (p.status !== 'pending') throw new LedgerError('purchase_failed', 'That purchase did not go through');
	const cents = BigInt(p.usd_cents);
	const usd = Number(cents) / 100;
	const res = await mintToMember(db, {
		accountId: p.account_id, want: trugvForCents(cents), type: 'trugac_purchase',
		memo: `Purchased with ${formatUsd(usd)} USD`, idempotencyKey: `trugac:${p.id}`,
		within: async (q, minted) => {
			const u = await q.query(`update trugac_purchases set status = 'paid', paid_at = now(), provider_ref = coalesce($2, provider_ref), trugv_minted = $3 where id = $1 and status = 'pending' returning id`, [p.id, providerRef, String(minted)]);
			if (!u.rows.length) throw new LedgerError('purchase_done', 'That purchase was already completed');
		}
	}).catch(async (e) => {
		if (e instanceof LedgerError && e.code === 'purchase_done') {
			const again = (await db.query(`select trugv_minted from trugac_purchases where id = $1`, [p.id])).rows[0];
			return { amount: BigInt(again.trugv_minted), duplicate: true };
		}
		throw e;
	});
	return { trugv: res.amount, duplicate: res.duplicate };
}

/** A payment the provider turned down */
export async function failPurchase(db, { purchaseId }) {
	await db.query(`update trugac_purchases set status = 'failed' where id = $1 and status = 'pending'`, [purchaseId]);
}

// ── Memberships ──

const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

/** The member's paid plan as it stands today, or null on Kingdom Free */
export async function membershipFor(db, accountId) {
	const r = (await db.query(
		`select plan, started_on::text, period_end::text, cancelled_at, current_date::text as today from memberships where account_id = $1`, [accountId])).rows[0];
	if (!r) return null;
	const active = r.period_end >= r.today;
	return {
		plan: r.plan, label: PLANS[r.plan].label, startedOn: r.started_on, periodEnd: r.period_end,
		cancelled: r.cancelled_at != null, active,
		daysLeft: active ? Math.max(0, PLAN_PERIOD_DAYS - dayDiff(r.today, r.started_on)) : 0
	};
}

/**
 * What changing to `plan` settles for the days left of the current period:
 * upgrading credits the difference in daily rates, switching down pays the old rate.
 */
export function planChangeCredit(current, plan) {
	if (!current || !current.active || current.daysLeft <= 0 || current.plan === plan) return null;
	const from = DAILY_GRANT_TRUGV[current.plan], to = DAILY_GRANT_TRUGV[plan];
	const days = BigInt(current.daysLeft);
	return to > from
		? { type: 'upgrade', days: current.daysLeft, trugv: (to - from) * days }
		: { type: 'downgrade', days: current.daysLeft, trugv: from * days };
}

/** Write down a plan purchase (subscribe, upgrade or switch) before the member pays */
export async function startMembershipOrder(db, { accountId, plan, provider }) {
	if (!['basic', 'pro'].includes(plan)) throw new LedgerError('bad_plan', 'Choose Kingdom Pro or Kingdom Pro+');
	const current = await membershipFor(db, accountId);
	if (current?.active && current.plan === plan && !current.cancelled) throw new LedgerError('same_plan', `You're already on ${PLANS[plan].label}`);
	if (current?.active && current.plan === plan && current.cancelled) throw new LedgerError('same_plan', 'Reactivate your subscription instead');
	const r = await db.query(`insert into membership_orders (account_id, plan, usd_cents, provider) values ($1, $2, $3, $4) returning id`, [accountId, plan, PLANS[plan].usdCents, provider]);
	return { id: r.rows[0].id, plan, usdCents: PLANS[plan].usdCents };
}

/**
 * The provider confirmed the plan's first payment: settle the old plan's days left, then start the new
 * plan's period today. Returns { plan, credit } (credit is null when nothing was settled).
 */
export async function completeMembershipOrder(db, { orderId, providerRef = null }) {
	const o = (await db.query(`select id, account_id, plan, status from membership_orders where id = $1`, [orderId])).rows[0];
	if (!o) throw new LedgerError('no_order', 'That order was not found');
	if (o.status === 'paid') return { plan: o.plan, credit: null, duplicate: true };
	const current = await membershipFor(db, o.account_id);
	const credit = planChangeCredit(current, o.plan);
	const start = async (q) => {
		const u = await q.query(`update membership_orders set status = 'paid', paid_at = now(), provider_ref = coalesce($2, provider_ref) where id = $1 and status = 'pending' returning id`, [o.id, providerRef]);
		if (!u.rows.length) throw new LedgerError('order_done', 'That order was already completed');
		await q.query(
			`insert into memberships (account_id, plan, started_on, period_end, provider, provider_ref)
			 select $1, $2, current_date, current_date + $3::int, provider, provider_ref from membership_orders where id = $4
			 on conflict (account_id) do update set plan = excluded.plan, started_on = excluded.started_on, period_end = excluded.period_end,
			   cancelled_at = null, provider = excluded.provider, provider_ref = excluded.provider_ref, updated_at = now()`,
			[o.account_id, o.plan, PLAN_PERIOD_DAYS, o.id]);
		await q.query(`update accounts set plan = $2 where id = $1`, [o.account_id, o.plan]);
	};
	try {
		if (credit) {
			const memo = credit.type === 'upgrade'
				? `Upgrade credit: ${credit.days} remaining days of ${PLANS[o.plan].label}`
				: `${PLANS[current.plan].label} paid out for ${credit.days} remaining days`;
			const res = await mintToMember(db, { accountId: o.account_id, want: credit.trugv, type: 'plan_change_credit', memo, idempotencyKey: `plan:${o.id}`, within: start });
			return { plan: o.plan, credit: { ...credit, trugv: res.amount } };
		}
		await db.transaction(start);
		return { plan: o.plan, credit: null };
	} catch (e) {
		if (e instanceof LedgerError && e.code === 'order_done') return { plan: o.plan, credit: null, duplicate: true };
		throw e;
	}
}

/** Cancel: the plan keeps its access until the period ends, then the member is on Kingdom Free */
export async function cancelMembership(db, accountId) {
	const r = await db.query(`update memberships set cancelled_at = now(), updated_at = now() where account_id = $1 and cancelled_at is null and period_end >= current_date returning period_end::text`, [accountId]);
	if (!r.rows.length) throw new LedgerError('no_plan', 'There is no active plan to cancel');
	return { periodEnd: r.rows[0].period_end };
}

/** Undo a cancel before the period ends */
export async function reactivateMembership(db, accountId) {
	const r = await db.query(`update memberships set cancelled_at = null, updated_at = now() where account_id = $1 and cancelled_at is not null and period_end >= current_date returning period_end::text`, [accountId]);
	if (!r.rows.length) throw new LedgerError('no_plan', 'There is no cancelled plan to reactivate');
	return { periodEnd: r.rows[0].period_end };
}

/** "Dec 31" for a yyyy-mm-dd date */
export const shortDate = (/** @type {string} */ ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// ── Daily grants ──

const MAX_BACKPAY_DAYS = 30;

/**
 * Pay every day since the last grant, each at the rate of the plan that covered it: a paid plan's rate up
 * to its period's end, Kingdom Free's after. Grants stop at the TRUg supply cap. Also keeps accounts.plan
 * in step with the plan that covers today.
 */
export async function payDailyGrants(db, accountId) {
	const acct = (await db.query(
		`select a.plan, a.grants_paid_through::text as through, current_date::text as today, m.plan as mplan, m.period_end::text as period_end
		 from accounts a left join memberships m on m.account_id = a.id where a.id = $1 and a.deleted_at is null`, [accountId])).rows[0];
	if (!acct) return null;
	const gap = acct.through == null ? 1 : dayDiff(acct.today, acct.through);
	const days = Math.min(gap, MAX_BACKPAY_DAYS);
	if (days <= 0) return null;
	// The days being paid run from today - days + 1 through today; those up to period_end were on the paid plan
	let paidDays = 0;
	if (acct.mplan && acct.period_end) paidDays = Math.max(0, Math.min(days, days - dayDiff(acct.today, acct.period_end)));
	const freeDays = days - paidDays;
	// A plan given without a payment (no membership row, e.g. set by staff) pays its own rate and is left as it is
	const freeRate = acct.mplan ? DAILY_GRANT_TRUGV.free : DAILY_GRANT_TRUGV[acct.plan] ?? DAILY_GRANT_TRUGV.free;
	const want = (acct.mplan ? DAILY_GRANT_TRUGV[acct.mplan] : 0n) * BigInt(paidDays) + freeRate * BigInt(freeDays);
	const planToday = !acct.mplan ? acct.plan : acct.period_end >= acct.today ? acct.mplan : 'free';
	const res = await mintToMember(db, {
		accountId, want, type: 'daily_grant', memo: days === 1 ? 'Daily grant' : `Daily grants for ${days} days`,
		idempotencyKey: `grant:${accountId}:${acct.today}`,
		within: async (q) => { await q.query(`update accounts set grants_paid_through = current_date, plan = $2 where id = $1`, [accountId, planToday]); }
	});
	return res.duplicate || res.amount === 0n ? null : { days, amount: res.amount };
}
