// Buying TRUgac and memberships (file 14): dollar amounts, confirming a payment once, the credits-mode
// limit, plan changes, cancelling, and daily grants at the plan that covered each day
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp } from '../src/lib/server/accounts.js';
import { balancesFor } from '../src/lib/server/ledger.js';
import {
	parseUsd, trugvForCents, startPurchase, completePurchase, failPurchase, paymentProvider, buyLimits,
	startMembershipOrder, completeMembershipOrder, membershipFor, planChangeCredit, cancelMembership, reactivateMembership,
	payDailyGrants, shortDate
} from '../src/lib/server/purchases.js';

let db, n = 0;
const person = async (name, { verified = true } = {}) => {
	const handle = `p${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	await db.query(`update accounts set id_verified = $2, trading_open = $2, grants_paid_through = current_date where id = $1`, [accountId, verified]);
	return { id: accountId, idVerified: verified, tradingOpen: verified };
};
const bal = async (p) => BigInt((await balancesFor(db, 'person', p.id)).TRUG.main.amount);
const buy = async (p, usd) => { const x = await startPurchase(db, { account: p, usdCents: parseUsd(usd), provider: 'test' }); return completePurchase(db, { purchaseId: x.id }); };

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('dollar amounts read as cents and buy 500 TRUgv a dollar', () => {
	assert.deepEqual(['25', '$2,500', '12.5', '0.01', '0', 'abc', '1.234'].map(parseUsd), [2500n, 250000n, 1250n, 1n, null, null, null]);
	assert.equal(trugvForCents(2500n), 12_500n);
	assert.equal(trugvForCents(1n), 5n);
});

test('the test provider only runs off Vercel, and only when asked for', () => {
	assert.equal(paymentProvider({}), null);
	assert.deepEqual(paymentProvider({ PAYMENTS_TEST_MODE: 'true' }), process.env.VERCEL ? null : { name: 'test' });
});

test('a purchase mints only once, however often the provider confirms it', async () => {
	const p = await person('Buyer');
	const x = await startPurchase(db, { account: p, usdCents: 2500n, provider: 'test' });
	assert.equal(await bal(p), 0n, 'nothing until the payment is confirmed');
	assert.equal((await completePurchase(db, { purchaseId: x.id })).trugv, 12_500n);
	assert.equal((await completePurchase(db, { purchaseId: x.id })).duplicate, true);
	assert.equal(await bal(p), 12_500n);
	const y = await startPurchase(db, { account: p, usdCents: 100n, provider: 'test' });
	await failPurchase(db, { purchaseId: y.id });
	await assert.rejects(completePurchase(db, { purchaseId: y.id }), /did not go through/);
});

test('credits mode stops at $2,000 a day; verified members have no daily limit', async () => {
	const c = await person('Credits', { verified: false });
	await buy(c, '1500');
	assert.deepEqual(await buyLimits(db, c), { dailyUsd: 2000, leftUsd: 500 });
	await assert.rejects(startPurchase(db, { account: c, usdCents: 60000n, provider: 'test' }), /Daily limit is \$2,000 — \$500 left today/);
	await buy(c, '500');
	assert.equal((await buyLimits(db, c)).leftUsd, 0);
	const v = await person('Verified');
	await buy(v, '5000');
	assert.deepEqual(await buyLimits(db, v), { dailyUsd: null, leftUsd: null });
});

test('upgrading credits the rate difference and switching down pays out the old rate, for the days left', async () => {
	assert.deepEqual(planChangeCredit({ plan: 'basic', active: true, daysLeft: 20 }, 'pro'), { type: 'upgrade', days: 20, trugv: 5_100n });
	assert.deepEqual(planChangeCredit({ plan: 'pro', active: true, daysLeft: 20 }, 'basic'), { type: 'downgrade', days: 20, trugv: 8_500n });
	assert.equal(planChangeCredit(null, 'pro'), null);

	const p = await person('Planner');
	const o = await startMembershipOrder(db, { accountId: p.id, plan: 'basic', provider: 'test' });
	assert.equal(o.usdCents, 1000);
	assert.equal(await membershipFor(db, p.id), null, 'no plan until paid');
	await completeMembershipOrder(db, { orderId: o.id });
	const m = await membershipFor(db, p.id);
	assert.equal(m.plan, 'basic');
	assert.equal(m.daysLeft, 30);
	await assert.rejects(startMembershipOrder(db, { accountId: p.id, plan: 'basic', provider: 'test' }), /already on Kingdom Pro/);

	await db.query(`update memberships set started_on = current_date - 10 where account_id = $1`, [p.id]);
	const before = await bal(p);
	const up = await completeMembershipOrder(db, { orderId: (await startMembershipOrder(db, { accountId: p.id, plan: 'pro', provider: 'test' })).id });
	assert.equal(up.credit.trugv, 5_100n);
	assert.equal(await bal(p) - before, 5_100n);
	assert.equal((await db.query(`select plan from accounts where id = $1`, [p.id])).rows[0].plan, 'pro');
});

test('a cancelled plan keeps access until its period ends, and can be reactivated before then', async () => {
	const p = await person('Canceller');
	await completeMembershipOrder(db, { orderId: (await startMembershipOrder(db, { accountId: p.id, plan: 'basic', provider: 'test' })).id });
	const { periodEnd } = await cancelMembership(db, p.id);
	assert.equal((await membershipFor(db, p.id)).cancelled, true);
	assert.equal((await membershipFor(db, p.id)).active, true);
	await assert.rejects(cancelMembership(db, p.id), /no active plan/);
	await reactivateMembership(db, p.id);
	assert.equal((await membershipFor(db, p.id)).cancelled, false);
	assert.match(shortDate(periodEnd), /^[A-Z][a-z]{2} \d{1,2}$/);
	assert.equal(shortDate('2026-12-31'), 'Dec 31');
});

test('each missed day pays the rate of the plan that covered it', async () => {
	const p = await person('Granted');
	// Kingdom Pro ended 2 days ago; the last grant was 5 days ago: 3 days at 170, then 2 at 10
	await db.query(`insert into memberships (account_id, plan, started_on, period_end, provider) values ($1, 'basic', current_date - 32, current_date - 2, 'test')`, [p.id]);
	await db.query(`update accounts set plan = 'basic', grants_paid_through = current_date - 5 where id = $1`, [p.id]);
	const g = await payDailyGrants(db, p.id);
	assert.deepEqual(g, { days: 5, amount: 3n * 170n + 2n * 10n });
	assert.equal((await db.query(`select plan from accounts where id = $1`, [p.id])).rows[0].plan, 'free');
	assert.equal(await payDailyGrants(db, p.id), null, 'once a day');
});
