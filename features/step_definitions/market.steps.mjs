// File 16: the peer Market — prices from the last trade, sell orders and buy orders held in escrow,
// swaps, dollar listings paid outside the app, whole-TRUcys settling and credits mode.
// The main flows are driven on /market; the rest call the same server functions the page uses.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { LedgerError, systemWalletId } from '../../src/lib/server/ledger.js';
import { buyListing, cancelOrder, confirmPayment, placeBuy, placeSell, sellIntoBuy, usdPrices, OPENING_USD } from '../../src/lib/server/market.js';
import { payDailyGrants } from '../../src/lib/server/purchases.js';
import { TRUTYS_PER_TRUTYU } from '../../src/lib/units.js';

const TOKEN = { TRUgv: 'TRUG', TRUtyu: 'TRUT', TRUcys: 'TRUC' };
const SCALE = { TRUG: 1n, TRUT: TRUTYS_PER_TRUTYU, TRUC: 1n };
const num = (s) => BigInt(String(s).replace(/,/g, ''));

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
/** A member who can trade, as the Market's functions expect them */
async function trader(world, who = world.me) {
	await payDailyGrants(await world.db(), who.id); // today's grant lands on the first visit; pay it now so balances hold still
	await (await world.db()).query(`update accounts set id_verified = true, trading_open = true, id_country = 'US', id_region = 'CA' where id = $1`, [who.id]);
	return { id: who.id, idVerified: true, tradingOpen: true };
}
async function account(world, who = world.me) {
	const r = (await (await world.db()).query(`select id_verified, trading_open from accounts where id = $1`, [who.id])).rows[0];
	return { id: who.id, idVerified: r.id_verified, tradingOpen: r.trading_open };
}
const person = (who) => ({ type: 'person', id: who.id });
/** Whole units in someone's wallet */
const have = async (world, who, token) => (await world.balance(person(who), token)) / SCALE[token];
const give = async (world, who, token, whole) => world.setBalance(person(who), token, whole * SCALE[token]);
const escrowHolds = async (world, token) => {
	const id = await systemWalletId(world._db, 'market_escrow', token);
	return BigInt((await world._db.query(`select amount from balances where wallet_id = $1`, [id])).rows[0].amount) / SCALE[token];
};
const ordersOf = async (world, who, side) => (await world._db.query(
	`select id, status, remaining::text, escrow::text, pay_in from market_orders where account_id = $1 and side = $2 order by created_at`, [who.id, side])).rows;
async function attempt(world, fn) {
	try {
		world.result = await fn();
		world.message = world.result.message;
		world.error = null;
	} catch (e) {
		if (!(e instanceof LedgerError)) throw e;
		world.error = e;
		world.message = e.message;
	}
}

/** Open the Market on a token and fill in the Sell or Buy sheet */
async function placeOnPage(world, side, { token, qty, payIn, price }) {
	const page = await openAs(world, `/market?t=${token}`);
	await page.getByRole('button', { name: side === 'sell' ? '+ Sell order' : '+ Buy order' }).click();
	const sheet = page.getByRole('dialog');
	await sheet.getByLabel(side === 'sell' ? /Amount to sell/ : /You want/).fill(String(qty));
	await sheet.getByRole('radiogroup').getByRole('radio', { name: { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys', USD: 'USD' }[payIn], exact: true }).click();
	await sheet.getByLabel(/Price per/).fill(String(price));
	await sheet.getByRole('button', { name: side === 'sell' ? 'Place sell order' : 'Place buy order' }).click();
	await page.locator('p.ok[role=status], [role=dialog] p.bad[role=alert]').first().waitFor();
	return page;
}
async function waitForMessage(page) {
	await page.locator('p.ok[role=status], p.bad[role=alert]').first().waitFor();
}

Given('my ID is verified in a state where trading is open', async function () {
	await trader(this);
});

// ── Prices ──

Given('TRUtyu has never traded', async function () {
	const r = (await (await this.db()).query(`select count(*)::int as n from market_trades where token = 'TRUT'`)).rows[0];
	assert.equal(r.n, 0);
});
Then('its price is its opening price', async function () {
	assert.equal((await usdPrices(this._db)).TRUT, OPENING_USD.TRUT);
	const page = await openAs(this, '/market?t=TRUT');
	assert.equal(await page.locator('[data-price-of="TRUtyu"]').getAttribute('data-price'), '1');
	await page.locator('[data-price-of="TRUtyu"]').getByText('$1.00').waitFor();
});

/** Someone sells to someone else outside the test member's wallet, the way the Market would */
async function tradeBetweenOthers(world, { qty, payIn, price }) {
	const marcus = await world.person('Marcus');
	const rachel = await world.person('Rachel');
	const seller = await trader(world, marcus);
	const buyer = await trader(world, rachel);
	await give(world, marcus, 'TRUT', qty);
	const listed = await placeSell(world._db, { account: seller, token: 'TRUT', payIn, price, qty });
	if (payIn !== 'USD') await give(world, rachel, payIn, 100_000n);
	const bought = await buyListing(world._db, { account: buyer, orderId: listed.orderId });
	if (payIn === 'USD') await confirmPayment(world._db, { account: seller, tradeId: bought.tradeId });
}
When(/^someone sells TRUtyu for \$([\d.]+) each$/, async function (price) {
	await tradeBetweenOthers(this, { qty: 100n, payIn: 'USD', price });
});
When(/^someone sells (\d+) TRUtyu for (\d+) TRUgv while TRUgv is worth \$([\d.]+)$/, async function (qty, trugv, usd) {
	assert.equal((await usdPrices(await this.db())).TRUG, usd);
	await tradeBetweenOthers(this, { qty: BigInt(qty), payIn: 'TRUG', price: String(Number(trugv) / Number(qty)) });
});
Then(/^(TRUtyu|TRUgv|TRUcys)'s price becomes \$([\d.]+)$/, async function (unit, usd) {
	assert.equal((await usdPrices(this._db))[TOKEN[unit]], usd);
	const page = await openAs(this, `/market?t=${TOKEN[unit]}`);
	assert.equal(await page.locator(`[data-price-of="${unit}"]`).getAttribute('data-price'), usd);
});

When("I press and drag along a token's price chart", async function () {
	for (const price of ['0.5', '0.8', '0.6']) await tradeBetweenOthers(this, { qty: 10n, payIn: 'USD', price });
	const page = await openAs(this, '/market?t=TRUT');
	const box = await page.locator('[data-chart]').boundingBox();
	const at = (f) => box.x + box.width * f;
	await page.mouse.move(at(0.01), box.y + box.height / 2);
	await page.mouse.down();
	await page.locator('[data-scrub]').waitFor();
	this.scrubs = [await page.locator('[data-scrub]').getAttribute('data-scrub-px')];
	this.lines = [await page.locator('[data-scrub-line]').getAttribute('x1')];
	await page.mouse.move(at(0.34), box.y + box.height / 2, { steps: 6 });
	this.scrubs.push(await page.locator('[data-scrub]').getAttribute('data-scrub-px'));
	this.lines.push(await page.locator('[data-scrub-line]').getAttribute('x1'));
});
Then('a line follows my finger and shows the price of the nearest trade', async function () {
	assert.deepEqual(this.scrubs, ['0.5', '0.8'], 'the first trade, then the second as the finger moves');
	assert.ok(Number(this.lines[1]) > Number(this.lines[0]), 'the line moved with the finger');
	await this._page.mouse.up();
	await this._page.locator('[data-scrub]').waitFor({ state: 'detached' });
});

// ── Sell orders ──

When(/^I list (\d+) TRUtyu for sale at \$([\d.]+) each$/, async function (qty, price) {
	this.before = { mine: await have(this, this.me, 'TRUT'), escrow: await escrowHolds(this, 'TRUT') };
	await placeOnPage(this, 'sell', { token: 'TRUT', qty, payIn: 'USD', price });
	await this._page.getByText('Sell order placed').waitFor();
});
Then(/^(\d+) TRUtyu leave my wallet into escrow$/, async function (qty) {
	assert.equal(this.before.mine - await have(this, this.me, 'TRUT'), BigInt(qty));
	assert.equal(await escrowHolds(this, 'TRUT') - this.before.escrow, BigInt(qty));
});
Then('my listing shows in the order book', async function () {
	const row = this._page.locator('[data-side="sell"][data-qty="500"]');
	await row.getByRole('button', { name: 'Cancel listing' }).waitFor();
	await row.getByText('$0.02').waitFor();
});

When(/^I try to list (\d+) (TRUcys|TRUtyu|TRUgv)$/, async function (qty, unit) {
	await placeOnPage(this, 'sell', { token: TOKEN[unit], qty, payIn: unit === 'TRUgv' ? 'TRUT' : 'USD', price: '1' });
	assert.equal((await ordersOf(this, this.me, 'sell')).length, 0, 'nothing was listed');
});

Given(/^I listed (\d+) TRUtyu for sale$/, async function (qty) {
	await give(this, this.me, 'TRUT', 1000n);
	this.listing = await placeSell(this._db, { account: await account(this), token: 'TRUT', payIn: 'USD', price: '0.02', qty: BigInt(qty) });
	this.before = { mine: await have(this, this.me, 'TRUT') };
});
When('I cancel the listing', async function () {
	const page = await openAs(this, '/market?t=TRUT');
	await page.locator(`[data-order="${this.listing.orderId}"]`).getByRole('button', { name: 'Cancel listing' }).click();
	await waitForMessage(page);
});
Then(/^the (\d+) TRUtyu return to my wallet$/, async function (qty) {
	assert.equal(await have(this, this.me, 'TRUT') - this.before.mine, BigInt(qty));
	assert.equal((await ordersOf(this, this.me, 'sell'))[0].status, 'cancelled');
});

Given(/^someone is waiting to buy (\d+) TRUtyu at \$([\d.]+)$/, async function (qty, price) {
	this.rachel = await this.person('Rachel');
	await placeBuy(await this.db(), { account: await trader(this, this.rachel), token: 'TRUT', payIn: 'USD', price, qty: BigInt(qty) });
});
When(/^I list (\d+) TRUtyu at \$([\d.]+)$/, async function (qty, price) {
	await give(this, this.me, 'TRUT', 1000n);
	await attempt(this, async () => placeSell(this._db, { account: await account(this), token: 'TRUT', payIn: 'USD', price, qty: BigInt(qty) }));
	assert.equal(this.error, null);
});
Then(/^(\d+) sell to them straight away$/, async function (qty) {
	const t = (await this._db.query(`select qty::text, status, buyer_id from market_trades where seller_id = $1`, [this.me.id])).rows;
	assert.deepEqual(t, [{ qty: String(qty), status: 'awaiting_payment', buyer_id: this.rachel.id }]);
	const theirs = (await ordersOf(this, this.rachel, 'buy'))[0];
	assert.equal(theirs.status, 'filled');
});
Then(/^(\d+) remain listed$/, async function (qty) {
	const mine = (await ordersOf(this, this.me, 'sell')).filter((o) => o.status === 'active');
	assert.deepEqual(mine.map((o) => o.remaining), [String(qty)]);
	assert.equal(await have(this, this.me, 'TRUT'), 500n, 'all 500 left my wallet: 200 held for the buyer, 300 listed');
});

// ── Swaps ──

Given(/^Marcus lists ([\d,]+) TRUtyu priced at ([\d,]+) TRUgv in total$/, async function (qty, total) {
	const marcus = await this.person('Marcus');
	await give(this, marcus, 'TRUT', num(qty));
	this.listing = await placeSell(this._db, { account: await trader(this, marcus), token: 'TRUT', payIn: 'TRUG', price: String(Number(num(total)) / Number(num(qty))), qty: num(qty) });
});
When('I buy his listing', async function () {
	await give(this, this.me, 'TRUG', 1000n);
	this.before = { trut: await have(this, this.me, 'TRUT'), sellerTrug: await have(this, await this.person('Marcus'), 'TRUG') };
	const page = await openAs(this, '/market?t=TRUT');
	await page.locator(`[data-order="${this.listing.orderId}"]`).getByRole('button').click();
	await page.getByRole('dialog').getByRole('button', { name: 'Swap' }).click();
	await waitForMessage(page);
});
Then(/^([\d,]+) TRUtyu arrive in my wallet$/, async function (qty) {
	assert.equal(await have(this, this.me, 'TRUT') - this.before.trut, num(qty));
	assert.equal(await have(this, this.me, 'TRUG'), 500n);
	assert.equal(await have(this, await this.person('Marcus'), 'TRUG') - this.before.sellerTrug, 500n);
});

Given("a listing is worth less than 1 whole unit of what it's priced in", async function () {
	const marcus = await this.person('Marcus');
	await give(this, marcus, 'TRUT', 1n);
	this.listing = await placeSell(await this.db(), { account: await trader(this, marcus), token: 'TRUT', payIn: 'TRUG', price: '0.4', qty: 1n });
	assert.ok(this.listing.orderId);
});
When('I try to buy it', async function () {
	await give(this, this.me, 'TRUG', 100n);
	await attempt(this, async () => buyListing(this._db, { account: await account(this), orderId: this.listing.orderId }));
	assert.equal(await have(this, this.me, 'TRUG'), 100n);
});

// ── Dollar listings ──

Given(/^Marcus lists ([\d,]+) TRUtyu for \$([\d.]+)$/, async function (qty, usd) {
	this.marcus = await this.person('Marcus');
	await give(this, this.marcus, 'TRUT', num(qty));
	this.listing = await placeSell(await this.db(), { account: await trader(this, this.marcus), token: 'TRUT', payIn: 'USD', price: String(Number(usd) / Number(num(qty))), qty: num(qty) });
});
When('I pay him outside the app and mark the payment sent', async function () {
	this.before = { trut: await have(this, this.me, 'TRUT') };
	const page = await openAs(this, '/market?t=TRUT');
	await page.locator(`[data-order="${this.listing.orderId}"]`).getByRole('button').click();
	const sheet = page.getByRole('dialog');
	await sheet.getByText('$20.00').first().waitFor();
	await sheet.getByRole('button', { name: "I've paid — mark payment sent" }).click();
	await waitForMessage(page);
	assert.equal(await have(this, this.me, 'TRUT'), this.before.trut, 'nothing is released yet');
});
When('Marcus confirms the payment arrived', async function () {
	const t = (await this._db.query(`select id from market_trades where seller_id = $1 and status = 'payment_sent'`, [this.marcus.id])).rows[0];
	assert.ok(t, 'the trade waits for Marcus');
	const page = await openAs(this, '/market?t=TRUT', this.marcus);
	await page.locator('[data-dollar-trade="payment_sent"]').getByRole('button', { name: 'Confirm payment received' }).click();
	await page.getByText('Payment confirmed — tokens released to the buyer').waitFor();
});
Then(/^the ([\d,]+) TRUtyu are released to me$/, async function (qty) {
	assert.equal(await have(this, this.me, 'TRUT') - this.before.trut, num(qty));
	assert.equal(await escrowHolds(this, 'TRUT'), 0n);
});

// ── Buy orders ──

When(/^I place an order to buy ([\d,]+) TRUtyu at (\d+) TRUgv each$/, async function (qty, price) {
	if (await have(this, this.me, 'TRUG') < num(qty) * BigInt(price)) await give(this, this.me, 'TRUG', 10_000n);
	this.before = { trug: await have(this, this.me, 'TRUG'), trut: await have(this, this.me, 'TRUT'), sellerTrug: this.marcus ? await have(this, this.marcus, 'TRUG') : 0n };
	await placeOnPage(this, 'buy', { token: 'TRUT', qty: num(qty), payIn: 'TRUG', price });
});
Then(/^([\d,]+) TRUgv are held in escrow until it fills or I cancel$/, async function (n) {
	const [o] = await ordersOf(this, this.me, 'buy');
	assert.deepEqual({ status: o.status, escrow: o.escrow, payIn: o.pay_in }, { status: 'active', escrow: String(num(n)), payIn: 'TRUG' });
	assert.equal(this.before.trug - await have(this, this.me, 'TRUG'), num(n));
	assert.equal(await escrowHolds(this, 'TRUG'), num(n));
});

Given(/^a sell order for ([\d,]+) TRUtyu at (\d+) TRUgv each is waiting$/, async function (qty, price) {
	this.marcus = await this.person('Marcus');
	await give(this, this.marcus, 'TRUT', num(qty));
	this.listing = await placeSell(await this.db(), { account: await trader(this, this.marcus), token: 'TRUT', payIn: 'TRUG', price, qty: num(qty) });
});
Then('the waiting sell order fills whole', async function () {
	assert.equal((await ordersOf(this, this.marcus, 'sell'))[0].status, 'filled');
	assert.equal(await have(this, this.marcus, 'TRUG') - this.before.sellerTrug, 2000n);
	assert.equal(await have(this, this.me, 'TRUT') - this.before.trut, 1000n);
	await this._page.getByText('✓ Bought 1000 TRUtyu instantly · buy order placed for the rest').waitFor();
});
Then(/^my order stays open for the other ([\d,]+)$/, async function (qty) {
	const [o] = await ordersOf(this, this.me, 'buy');
	assert.deepEqual({ status: o.status, remaining: o.remaining, escrow: o.escrow }, { status: 'active', remaining: String(num(qty)), escrow: String(num(qty) * 2n) });
});

Given(/^Rachel wants to buy ([\d,]+) TRUtyu at (\d+) TRUgv each$/, async function (qty, price) {
	this.rachel = await this.person('Rachel');
	await give(this, this.rachel, 'TRUG', num(qty) * BigInt(price));
	this.bid = await placeBuy(await this.db(), { account: await trader(this, this.rachel), token: 'TRUT', payIn: 'TRUG', price, qty: num(qty) });
});
When(/^I sell her (\d+) TRUtyu$/, async function (qty) {
	await give(this, this.me, 'TRUT', 1000n);
	this.before = { trug: await have(this, this.me, 'TRUG') };
	const page = await openAs(this, '/market?t=TRUT');
	await page.locator(`[data-order="${this.bid.orderId}"]`).getByRole('button').click();
	const sheet = page.getByRole('dialog');
	await sheet.getByLabel(/Amount to sell/).fill(String(qty));
	await sheet.getByRole('button', { name: 'Sell', exact: true }).click();
	await waitForMessage(page);
});
Then(/^her order stays open for the other ([\d,]+)$/, async function (qty) {
	const [o] = await ordersOf(this, this.rachel, 'buy');
	assert.deepEqual({ status: o.status, remaining: o.remaining }, { status: 'active', remaining: String(num(qty)) });
	assert.equal(await have(this, this.rachel, 'TRUT'), 500n);
	assert.equal(await have(this, this.me, 'TRUG') - this.before.trug, 1000n);
});

Given('I have an open buy order', async function () {
	await give(this, this.me, 'TRUG', 1000n);
	this.bid = await placeBuy(this._db, { account: await account(this), token: 'TRUT', payIn: 'TRUG', price: '2', qty: 100n });
	assert.equal(await have(this, this.me, 'TRUG'), 800n);
});
When('I cancel it', async function () {
	if (this.cancelIt) return this.cancelIt.call(this); // a boost (file 18)
	const page = await openAs(this, '/market?t=TRUT');
	await page.locator(`[data-order="${this.bid.orderId}"]`).getByRole('button', { name: 'Cancel buy order' }).click();
	await waitForMessage(page);
});
Then('the escrowed payment comes back', async function () {
	assert.equal(await have(this, this.me, 'TRUG'), 1000n);
	assert.equal(await escrowHolds(this, 'TRUG'), 0n);
});

When('I place a buy order whose total is less than one unit', async function () {
	await give(this, this.me, 'TRUG', 100n);
	await attempt(this, async () => placeBuy(this._db, { account: await account(this), token: 'TRUT', payIn: 'TRUG', price: '0.4', qty: 1n }));
});

// ── Whole TRUcys ──

Given(/^a buy order pays ([\d.]+) TRUcys per TRUtyu$/, async function (price) {
	this.rachel = await this.person('Rachel');
	await give(this, this.rachel, 'TRUC', 100n);
	this.bid = await placeBuy(await this.db(), { account: await trader(this, this.rachel), token: 'TRUT', payIn: 'TRUC', price, qty: 100n });
	assert.equal(this.bid.escrow, 40n);
});
Given('I have plenty of TRUtyu', async function () {
	await give(this, this.me, 'TRUT', 1000n);
});
Given(/^I have only (\d+) TRUtyu$/, async function (n) {
	await give(this, this.me, 'TRUT', BigInt(n));
});
When(/^I (?:try to )?sell (\d+) TRUtyu into it(?:, worth [\d.]+ TRUcys)?$/, async function (qty) {
	this.before = { trut: await have(this, this.me, 'TRUT'), truc: await have(this, this.me, 'TRUC') };
	await attempt(this, async () => sellIntoBuy(this._db, { account: await account(this), orderId: this.bid.orderId, qty: BigInt(qty) }));
});
Then(/^I sell (\d+) TRUtyu instead and receive exactly (\d+) TRUcys$/, async function (sold, got) {
	assert.equal(this.before.trut - await have(this, this.me, 'TRUT'), BigInt(sold));
	assert.equal(await have(this, this.me, 'TRUC') - this.before.truc, BigInt(got));
});
Then(/^I sell (\d+) TRUtyu for exactly (\d+) TRUcys and keep the rest$/, async function (sold, got) {
	assert.equal(await have(this, this.me, 'TRUT'), this.before.trut - BigInt(sold));
	assert.equal(await have(this, this.me, 'TRUC') - this.before.truc, BigInt(got));
	assert.ok(await have(this, this.me, 'TRUT') > 0n, 'some TRUtyu are kept');
});

Given(/^TRUtyu is offered at ([\d.]+) TRUcys each$/, async function (price) {
	const marcus = await this.person('Marcus');
	await give(this, marcus, 'TRUT', 1000n);
	await placeSell(await this.db(), { account: await trader(this, marcus), token: 'TRUT', payIn: 'TRUC', price, qty: 1000n });
	this.offer = price;
});
When(/^I place an order to buy (\d+) TRUtyu paid in TRUcys, worth [\d.]+ TRUcys$/, async function (qty) {
	await give(this, this.me, 'TRUC', 100n);
	await attempt(this, async () => placeBuy(this._db, { account: await account(this), token: 'TRUT', payIn: 'TRUC', price: this.offer, qty: BigInt(qty) }));
	assert.equal(this.error, null);
});
Then(/^I pay (\d+) TRUcys and my order is for (\d+) TRUtyu$/, async function (pay, qty) {
	assert.equal(100n - await have(this, this.me, 'TRUC'), BigInt(pay));
	const [o] = await ordersOf(this, this.me, 'buy');
	assert.deepEqual({ remaining: o.remaining, escrow: o.escrow }, { remaining: String(qty), escrow: String(pay) });
});

// ── Credits mode ──

Given("I haven't verified my ID", async function () {
	await (await this.db()).query(`update accounts set id_verified = false, trading_open = false, id_country = null, id_region = null where id = $1`, [this.me.id]);
	await openAs(this, '/wallet'); // the wallet's credits-mode card says what I can do (file 17)
	this.acted = false;
});
Given('my verified ID is from Texas', async function () {
	await (await this.db()).query(`update accounts set id_verified = true, trading_open = false, id_country = 'US', id_region = 'TX' where id = $1`, [this.me.id]);
	await openAs(this, '/wallet');
	this.acted = false;
});
When('I try to list, buy or place a buy order', async function () {
	const marcus = await this.person('Marcus');
	await give(this, marcus, 'TRUT', 10n);
	const listing = await placeSell(this._db, { account: await trader(this, marcus), token: 'TRUT', payIn: 'TRUG', price: '2', qty: 10n });
	await give(this, this.me, 'TRUT', 100n);
	await give(this, this.me, 'TRUG', 100n);
	const me = await account(this);
	const messages = [];
	for (const fn of [
		() => placeSell(this._db, { account: me, token: 'TRUT', payIn: 'USD', price: '1', qty: 10n }),
		() => buyListing(this._db, { account: me, orderId: listing.orderId }),
		() => placeBuy(this._db, { account: me, token: 'TRUT', payIn: 'TRUG', price: '2', qty: 5n })
	]) {
		await attempt(this, fn);
		assert.ok(this.error, 'the action was refused');
		messages.push(this.message);
	}
	assert.equal(new Set(messages).size, 1, 'every action gives the same reason');
	assert.equal(await have(this, this.me, 'TRUT'), 100n);
	assert.equal(await have(this, this.me, 'TRUG'), 100n);
	// In credits mode the Market itself is replaced by a note that says so (file 17)
	const page = await openAs(this, '/market?t=TRUT');
	await page.locator('[data-trading-closed]').waitFor();
	assert.equal(await page.getByRole('button', { name: '+ Sell order' }).count(), 0, 'nothing can be placed from the Market');
});
