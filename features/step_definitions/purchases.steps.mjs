// File 14: buying TRUgac and Kingdom Pro memberships — the Buy TRUgac window, the credits-mode daily limit,
// the three plans, daily grants for every day (at the plan that covered it), plan changes and cancelling.
// Purchases go through the test payment provider (PAYMENTS_TEST_MODE in fake-providers.mjs), which
// confirms at once; the TRUgv is still minted only by completePurchase, as a real provider's confirmation would.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { ownerWalletId, postTransaction, systemWalletId } from '../../src/lib/server/ledger.js';
import { completePurchase, payDailyGrants, startPurchase, trugRemaining } from '../../src/lib/server/purchases.js';
import { CAPS, DAILY_GRANT_TRUGV, PLANS, TRUGV_PER_USD, formatTrugac } from '../../src/lib/units.js';

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const me = (w) => ({ type: 'person', id: w.me.id });
const num = (s) => BigInt(String(s).replace(/,/g, ''));
const PLAN_ID = { 'Kingdom Free': 'free', 'Kingdom Pro': 'basic', 'Kingdom Pro+': 'pro' };

/** Outside the credits-mode rule, the member has a verified ID in a state where trading is open */
async function settleMode(world) {
	await world.db();
	const open = !world.creditsMode;
	await world._db.query(`update accounts set id_verified = $2, trading_open = $2 where id = $1`, [world.me.id, open]);
}

async function mintedSoFar(world) {
	const mint = await systemWalletId(world._db, 'mint', 'TRUG');
	return -BigInt((await world._db.query(`select amount from balances where wallet_id = $1`, [mint])).rows[0].amount);
}

/** Issue TRUgv to someone else until only `left` remain under the cap (my own grant for today paid first) */
async function leaveUnderCap(world, left) {
	await world.db();
	await payDailyGrants(world._db, world.me.id);
	const sink = await world.person('Pastor Admin', 'orgfounder');
	const want = (await trugRemaining(world._db)) - left;
	if (want <= 0n) return;
	const mint = await systemWalletId(world._db, 'mint', 'TRUG');
	const wallet = await ownerWalletId(world._db, 'person', sink.id, 'main', 'TRUG');
	await postTransaction(world._db, { type: 'test_setup', memo: 'Test setup', entries: [{ walletId: mint, amount: -want }, { walletId: wallet, amount: want }] });
}

async function openBuy(world) {
	await settleMode(world);
	const page = await openAs(world, '/wallet');
	world.before = await world.balance(me(world), 'TRUG');
	world.mintedBefore = await mintedSoFar(world);
	await page.getByRole('button', { name: 'Buy TRUgac', exact: true }).click();
	await page.getByRole('dialog', { name: 'Buy TRUgac' }).waitFor();
	return page;
}

async function buyInWindow(world, usd) {
	const page = await openBuy(world);
	const dialog = page.getByRole('dialog', { name: 'Buy TRUgac' });
	await dialog.getByLabel('Custom USD amount').fill(String(usd));
	await dialog.locator('button.go').click();
	await page.locator('p.toast[role=status], [role=dialog] [role=alert]').first().waitFor();
	return page;
}

// ── Buying TRUgac ──

When(/^I buy \$([\d,.]+) of TRUgac$/, async function (usd) {
	await buyInWindow(this, String(usd).replace(/,/g, ''));
});

Then(/^I receive ([\d,]+) TRUgv, which is ([\d.]+) TRUgac$/, async function (trugv, trugac) {
	const want = num(trugv);
	assert.equal(await this.balance(me(this), 'TRUG') - this.before, want);
	assert.equal(formatTrugac(want), String(trugac));
	await this._page.getByText(`✅ Bought ${trugac} TRUgac`).waitFor();
});

When('I open "Buy TRUgac"', async function () {
	await openBuy(this);
});

Then(/^I can pick (.+)$/, async function (list) {
	const want = String(list).split(/,\s+|\s+or\s+/).map((s) => s.trim()).filter(Boolean);
	const got = await this._page.getByRole('group', { name: 'Quick amounts' }).getByRole('button').allInnerTexts();
	assert.deepEqual(got.map((s) => s.trim()), want);
});

Then('my history shows {string}', async function (text) {
	if (!(await this._page.locator('[data-tx]').count())) await this._page.goto(new URL('/wallet', this._page.url()).href);
	await this._page.locator('[data-tx]').filter({ hasText: text }).first().waitFor();
});

Then("the new TRUgv counts toward TRUg's total ever minted", async function () {
	const bought = (await this.balance(me(this), 'TRUG')) - this.before;
	assert.ok(bought > 0n);
	assert.equal(await mintedSoFar(this) - this.mintedBefore, bought);
	const row = (await this._db.query(`select t.type, t.memo from ledger_tx t order by seq desc limit 1`)).rows[0];
	assert.deepEqual(row, { type: 'trugac_purchase', memo: 'Purchased with $25 USD' });
});

Given(/^only ([\d,]+) TRUgv remain under the TRUg supply cap$/, async function (left) {
	await leaveUnderCap(this, num(left));
	assert.equal(await trugRemaining(this._db), num(left));
});

Then(/^only ([\d,]+) TRUgv are minted to me$/, async function (n) {
	assert.equal(await this.balance(me(this), 'TRUG') - this.before, num(n));
	assert.equal(await trugRemaining(this._db), 0n);
	const p = (await this._db.query(`select usd_cents, trugv_minted, status from trugac_purchases where account_id = $1`, [this.me.id])).rows[0];
	assert.deepEqual({ cents: Number(p.usd_cents), minted: String(p.trugv_minted), status: p.status }, { cents: 500, minted: String(num(n)), status: 'paid' });
});

// ── Credits mode ──

Given('I am in credits mode', async function () {
	this.creditsMode = true;
	await settleMode(this);
});

Then('I see how much of my $2,000 daily limit is left', async function () {
	const note = this._page.locator('[data-daily-limit]');
	assert.equal(await note.getAttribute('data-daily-limit'), '2000');
	const text = await note.innerText();
	assert.match(text, /up to \$2,000 of TRUgac a day · \$2,000 left today/);
});

Then("quick amounts above $2,000 aren't offered", async function () {
	const got = (await this._page.getByRole('group', { name: 'Quick amounts' }).getByRole('button').allInnerTexts()).map((s) => Number(s.replace(/[$,]/g, '')));
	assert.ok(got.length > 0 && got.every((u) => u <= 2000), got.join(' '));
	assert.deepEqual(got, [1, 5, 25, 100, 500]);
});

Given(/^I bought \$([\d,]+) of TRUgac today$/, async function (usd) {
	await settleMode(this);
	const account = { id: this.me.id, idVerified: !this.creditsMode, tradingOpen: !this.creditsMode };
	const p = await startPurchase(this._db, { account, usdCents: num(usd) * 100n, provider: 'test' });
	await completePurchase(this._db, { purchaseId: p.id, providerRef: `test_${p.id}` });
});

When(/^I try to buy \$([\d,]+) more$/, async function (usd) {
	this.purchasesBefore = Number((await this._db.query(`select count(*) from trugac_purchases where account_id = $1`, [this.me.id])).rows[0].count);
	await buyInWindow(this, String(usd).replace(/,/g, ''));
});

Then('nothing is bought', async function () {
	assert.equal(await this.balance(me(this), 'TRUG'), this.before);
	const n = Number((await this._db.query(`select count(*) from trugac_purchases where account_id = $1`, [this.me.id])).rows[0].count);
	assert.equal(n, this.purchasesBefore);
});

// ── The plans ──

Then(/^"([^"]+)" costs (.+) and grants (\d+) TRUgv a day$/, async function (label, price, daily) {
	const id = PLAN_ID[label];
	assert.equal(DAILY_GRANT_TRUGV[id], BigInt(daily));
	assert.equal(PLANS[id].price, price);
	if (!this._page || !this._page.url().includes('/membership')) await openAs(this, '/membership');
	const card = this._page.getByRole('article', { name: label, exact: true });
	assert.equal((await card.locator('[data-price]').innerText()).trim(), price);
	assert.equal((await card.locator('[data-grant]').innerText()).trim(), `${daily} TRUgv/day`);
});

Then(/^"([^"]+)" includes (.+)$/, async function (label, perks) {
	if (!this._page || !this._page.url().includes('/membership')) await openAs(this, '/membership');
	const text = (await this._page.getByRole('article', { name: label, exact: true }).innerText()).toLowerCase();
	const items = String(perks).split(/,\s*|\s+and\s+/).map((s) => s.trim().replace(/^an? /, '').replace(/ the /, ' ').toLowerCase());
	for (const item of items) assert.ok(text.includes(item), `${label} lists “${item}”`);
});

// ── Daily grants ──

/** Put me on a plan: started `ago` days back, ending `endsIn` days from today (negative: already ended) */
async function setMembership(world, plan, { ago = 5, endsIn = null, cancelled = false, periodEnd = null } = {}) {
	await world.db();
	const upsert = (start, end) => `insert into memberships (account_id, plan, started_on, period_end, cancelled_at, provider)
		 values ($1, $2, ${start}, ${end}, ${cancelled ? 'now()' : 'null'}, 'test')
		 on conflict (account_id) do update set plan = excluded.plan, started_on = excluded.started_on, period_end = excluded.period_end, cancelled_at = excluded.cancelled_at`;
	if (periodEnd) await world._db.query(upsert('$3::date - 30', '$3::date'), [world.me.id, plan, periodEnd]);
	else await world._db.query(upsert('current_date - $3::int', 'current_date + $4::int'), [world.me.id, plan, ago, endsIn ?? 30 - ago]);
	await world._db.query(`update accounts set plan = $2 where id = $1`, [world.me.id, plan]);
}
const lastPaid = (world, daysAgo) => world._db.query(`update accounts set grants_paid_through = current_date - $2::int where id = $1`, [world.me.id, daysAgo]);

Given('I am on Kingdom Pro', async function () {
	await setMembership(this, 'basic', { ago: 5 });
});

Given(/^I last opened the app (\d+) days ago$/, async function (n) {
	await lastPaid(this, Number(n));
});

When('I open the app', async function () {
	this.before = await this.balance(me(this), 'TRUG');
	await openAs(this, '/feed');
});

Then(/^I receive (\d+) days of grants at (\d+) TRUgv a day$/, async function (days, rate) {
	assert.equal(await this.balance(me(this), 'TRUG') - this.before, BigInt(days) * BigInt(rate));
	const t = (await this._db.query(`select memo from ledger_tx where type = 'daily_grant' order by seq desc limit 1`)).rows[0];
	assert.equal(t.memo, `Daily grants for ${days} days`);
});

Given(/^my Kingdom Pro was cancelled and its period ended (\d+) days ago$/, async function (n) {
	await setMembership(this, 'basic', { ago: 30 + Number(n), endsIn: -Number(n), cancelled: true });
	await lastPaid(this, Number(n));
});

Then(/^those (\d+) days pay (\d+) TRUgv each$/, async function (days, rate) {
	assert.equal(await this.balance(me(this), 'TRUG') - this.before, BigInt(days) * BigInt(rate));
	const plan = (await this._db.query(`select plan from accounts where id = $1`, [this.me.id])).rows[0].plan;
	assert.equal(plan, 'free', 'the plan has ended, so the member is on Kingdom Free');
});

Given('the TRUg supply cap is reached', async function () {
	await leaveUnderCap(this, 0n);
	assert.equal(await mintedSoFar(this), CAPS.TRUG);
});

Then('no more daily TRUgv is granted', async function () {
	await lastPaid(this, 3);
	const before = await this.balance(me(this), 'TRUG');
	assert.equal(await payDailyGrants(this._db, this.me.id), null);
	assert.equal(await this.balance(me(this), 'TRUG'), before);
	const through = (await this._db.query(`select grants_paid_through = current_date as ok from accounts where id = $1`, [this.me.id])).rows[0].ok;
	assert.ok(through, 'the days are counted as settled');
});

// ── Changing plans ──

Given(/^I started (Kingdom Pro\+?) (\d+) days ago$/, async function (label, n) {
	await setMembership(this, PLAN_ID[label], { ago: Number(n) });
});

async function changePlan(world, button) {
	const page = await openAs(world, '/membership');
	world.before = await world.balance(me(world), 'TRUG');
	await page.getByLabel(/I agree/).check();
	const b = page.getByRole('button', { name: button });
	world.buttonText = await b.innerText();
	await b.click();
	await page.locator('.panel [role=status], .panel [role=alert]').first().waitFor();
}
When('I upgrade to Kingdom Pro+', async function () { await changePlan(this, /Upgrade to Kingdom Pro\+/); });
When('I switch to Kingdom Pro', async function () { await changePlan(this, /Switch to Kingdom Pro/); });

Then(/^I am credited \((\d+) − (\d+)\) × (\d+) = ([\d,]+) TRUgv for the remaining days$/, async function (to, from, days, total) {
	assert.equal((BigInt(to) - BigInt(from)) * BigInt(days), num(total));
	assert.equal(await this.balance(me(this), 'TRUG') - this.before, num(total));
	assert.match(this.buttonText, new RegExp(`\\+${total} TRUgv credit for ${days} remaining days`));
	assert.equal((await this._db.query(`select plan from memberships where account_id = $1`, [this.me.id])).rows[0].plan, 'pro');
});

Then(/^I am paid (\d+) × (\d+) = ([\d,]+) TRUgv for the remaining days$/, async function (rate, days, total) {
	assert.equal(BigInt(rate) * BigInt(days), num(total));
	assert.equal(await this.balance(me(this), 'TRUG') - this.before, num(total));
	assert.match(this.buttonText, new RegExp(`\\+${total} TRUgv paid out for ${days} remaining days`));
	assert.equal((await this._db.query(`select plan from memberships where account_id = $1`, [this.me.id])).rows[0].plan, 'basic');
});

// ── Cancelling ──

Given(/^I am on Kingdom Pro renewing on Dec 31$/, async function () {
	await this.db();
	const { d } = (await this._db.query(`select (case when make_date(extract(year from current_date)::int, 12, 31) >= current_date then make_date(extract(year from current_date)::int, 12, 31) else make_date(extract(year from current_date)::int + 1, 12, 31) end)::text as d`)).rows[0];
	await setMembership(this, 'basic', { periodEnd: d });
});

Given('I cancelled Kingdom Pro', async function () {
	await setMembership(this, 'basic', { ago: 5, cancelled: true });
});

When(/^I tap "((?:Cancel — keeps access until|Reactivate Subscription)[^"]*)"$/, async function (name) {
	const page = this._page && this._page.url().includes('/membership') ? this._page : await openAs(this, '/membership');
	await page.getByRole('button', { name, exact: true }).click();
	await page.locator('.panel [role=status], .panel [role=alert]').first().waitFor();
});

Then('my plan shows {string}', async function (text) {
	await this._page.locator('[data-membership]').getByText(text, { exact: true }).waitFor();
});

// ── Renewal terms (California's automatic renewal law) ──

When('I look at the {string} button', async function (name) {
	const page = await openAs(this, '/membership');
	this.button = page.getByRole('button', { name, exact: true });
	await this.button.waitFor();
});

Then("next to it I see the price, that it's billed monthly, that it renews automatically until I cancel, and where to cancel", async function () {
	const card = this._page.locator('article').filter({ has: this.button });
	const terms = await card.locator('[data-renewal-terms]').innerText();
	assert.match(terms, /\$10\/month/);
	assert.match(terms, /billed monthly/i);
	assert.match(terms, /renews automatically .*until you cancel/i);
	assert.match(terms, /Me → Kingdom Membership/);
});

Given("I haven't ticked the box agreeing to automatic renewal", async function () {
	const page = await openAs(this, '/membership');
	assert.equal(await page.getByLabel(/I agree/).isChecked(), false);
});

Then("the subscribe, upgrade and switch buttons don't work", async function () {
	const disabled = async (name) => {
		const b = this._page.getByRole('button', { name });
		assert.ok(await b.count() > 0, `${name} is shown`);
		for (const one of await b.all()) assert.equal(await one.isDisabled(), true, `${name} waits for the box`);
	};
	await disabled(/^Subscribe — /);
	// The server refuses too, whatever the page sends
	const status = await this._page.evaluate(async () => {
		const body = new FormData(); body.set('plan', 'basic');
		const r = await fetch('/membership?/subscribe', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
		return (await r.json()).status;
	});
	assert.equal(status, 400);
	assert.equal((await this._db.query(`select count(*) from memberships where account_id = $1`, [this.me.id])).rows[0].count, 0);
	await setMembership(this, 'basic', { ago: 5 });
	await openAs(this, '/membership');
	await disabled(/^Upgrade to Kingdom Pro\+/);
	await setMembership(this, 'pro', { ago: 5 });
	await openAs(this, '/membership');
	await disabled(/^Switch to Kingdom Pro/);
});

When('I subscribe', async function () {
	const page = await openAs(this, '/membership');
	await page.getByLabel(/I agree/).check();
	await page.getByRole('button', { name: 'Subscribe — $10/month', exact: true }).click();
	await page.locator('.panel [role=status], .panel [role=alert]').first().waitFor();
});

Then('I get a confirmation repeating the price, renewal terms and how to cancel', async function () {
	const text = await this._page.locator('.panel [role=status]').innerText();
	assert.match(text, /\$10\/month/);
	assert.match(text, /billed monthly/i);
	assert.match(text, /renews automatically .*until you cancel/i);
	assert.match(text, /Me → Kingdom Membership/);
});
