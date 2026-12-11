// File 10: business pages and storefronts. Creating a business, adding items, seeing the storefront, the
// wallet tab and buying with TRUgv run in a real browser; the order steps after a purchase (escrow,
// disputes, dollar orders) are checked on the server.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { grantStaffRole, setOrgRole } from '../../src/lib/server/accounts.js';
import { systemWalletId } from '../../src/lib/server/ledger.js';
import { withdrawFromOrg } from '../../src/lib/server/money.js';
import {
	STORE_TEXT, acceptDelivery, addItem, buyItem, confirmPayment, createBusiness, deleteItem, disputeOrder, markPaid, releaseExpired,
	resolveDispute, storeItems, updateItem
} from '../../src/lib/server/storefronts.js';

const BIZ = 'Kaino Boat Repair';
// A 1×1 PNG, for the item's photo
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const bizUrl = (o, tab) => `/org/${o.handle}${tab ? `?tab=${tab}` : ''}`;
const prices = (p) => ({ USD: null, TRUG: null, TRUT: null, TRUC: null, ...p });

async function biz(world) { return (world.biz ??= await world.org(BIZ)); }
/** The item, made by the business's admin if it isn't for sale yet */
async function item(world, name = 'Hull cleaning', { usd = null, trug = 40000n, stock = 5 } = {}) {
	const o = await biz(world);
	if (world.item?.name === name) return world.item;
	const r = await addItem(world._db, { actorId: o.adminId, orgId: o.id, name, prices: prices({ USD: usd, TRUG: trug }), stock });
	return (world.item = { id: r.id, name });
}
async function walletBal(world, walletId) {
	return BigInt((await world._db.query(`select amount from balances where wallet_id = $1`, [walletId])).rows[0].amount);
}
/** My, the escrow's and the business's TRUgv right now */
async function money(world) {
	const o = await biz(world);
	return {
		me: await world.balance({ type: 'person', id: world.me.id }, 'TRUG'),
		escrow: await walletBal(world, await systemWalletId(world._db, 'storefront_escrow', 'TRUG')),
		biz: await world.balance({ type: 'business', id: o.id }, 'TRUG')
	};
}
async function orderStatus(world) {
	return (await world._db.query(`select status from store_orders where id = $1`, [world.order])).rows[0]?.status;
}
async function buy(world, { qty = 1, currency = 'TRUG', from } = {}) {
	const it = await item(world);
	world.before = await money(world);
	const r = await world.attempt(() => buyItem(world._db, { actorId: world.me.id, from, itemId: it.id, qty, currency }));
	if (r) { world.order = r.orderId; world.message = r.message; }
	return r;
}
async function bought(world) {
	if ((await world.balance({ type: 'person', id: world.me.id }, 'TRUG')) < 40000n) await world.setBalance({ type: 'person', id: world.me.id }, 'TRUG', 100000n);
	await buy(world);
	assert.equal(world.error, null, world.message);
	world.afterBuy = await money(world);
}
/** Run a server step and keep what it said, the way the page shows it */
async function say(world, fn) {
	const r = await world.attempt(fn);
	if (r?.message) world.message = r.message;
	assert.equal(world.error, null, world.message);
	return r;
}

// ── Creating a business ──

When(/^I create the business "([^"]+)" with a category, username, website and address in ([^,]+), (\w\w)$/, async function (name, city, region) {
	const page = await openAs(this, '/business/new');
	await page.getByLabel('Business name').fill(name);
	await page.getByLabel('Business username').fill('kainoboats');
	await page.getByLabel('Category').selectOption('Trades & Home Services');
	await page.getByLabel('Website (optional)').fill('kainoboats.com');
	await page.getByLabel('Address (optional)').fill('1 Kewalo Basin');
	await page.getByLabel('Country').selectOption('US');
	await page.getByLabel('State or region').selectOption(region);
	await page.getByLabel('City').fill(city);
	await page.getByLabel('Description').fill('Hull cleaning, repairs and haul-outs.');
	await page.getByText('@kainoboats.tru is available').waitFor();
	await page.getByRole('button', { name: 'Create Business Page' }).click();
	await page.waitForURL(/\/org\/kainoboats/);
	this.biz = { name, handle: 'kainoboats', city, region };
});
Then('the business page exists with me as its admin', async function () {
	const page = this._page;
	await page.locator(`[data-business="${this.biz.name}"]`).waitFor();
	await page.locator('[data-my-role="admin"]').waitFor();
	await page.getByText(`${this.biz.city}, ${this.biz.region}`).first().waitFor();
	const { rows } = await this._db.query(
		`select o.kind, o.category, o.website, o.address, r.role from organizations o join handles h on h.owner_id = o.id and h.handle = $1
		 join org_roles r on r.org_id = o.id and r.account_id = $2`, [this.biz.handle, this.me.id]);
	assert.deepEqual(rows.map((r) => [r.kind, r.role]), [['business', 'admin']]);
	assert.equal(rows[0].category, 'Trades & Home Services');
	assert.equal(rows[0].website, 'kainoboats.com');
	assert.equal(rows[0].address, '1 Kewalo Basin');
});
Then('no claim or verification step is needed', async function () {
	const page = this._page;
	await page.locator('[data-created]').waitFor();
	assert.equal(await page.getByText(/claim/i).count(), 0, 'nothing to claim');
	const r = (await this._db.query(`select o.claimed, (select count(*)::int from church_claims c where c.org_id = o.id) as claims
		from organizations o join handles h on h.owner_id = o.id and h.handle = $1`, [this.biz.handle])).rows[0];
	assert.equal(r.claimed, true);
	assert.equal(r.claims, 0);
	// The storefront is open for business straight away
	await page.locator('[data-tab="store"]').click();
	await page.getByText('+ Add an item').waitFor();
});

When('I give the business a username another account uses', async function () {
	const marcus = await this.person('Marcus');
	await this.attempt(() => createBusiness(this._db, { creatorId: this.me.id, name: BIZ, handle: marcus.handle, category: 'Automotive', city: 'Honolulu', region: 'HI', country: 'US' }));
});
Then("the business can't be created", async function () {
	assert.equal(this.error?.code, 'handle', this.message);
	assert.match(this.message, /already taken/);
	assert.equal((await this._db.query(`select count(*)::int as n from organizations where name = $1`, [BIZ])).rows[0].n, 0);
});

// ── Roles ──

Then(/^I can add or remove team members$/, async function () {
	const marcus = await this.person('Marcus');
	await setOrgRole(this._db, { byId: this.me.id, orgId: this.myOrg.id, accountId: marcus.id, role: 'moderator' });
	await setOrgRole(this._db, { byId: this.me.id, orgId: this.myOrg.id, accountId: marcus.id, role: 'moderator', remove: true });
	const page = await openAs(this, bizUrl(this.myOrg, 'team'));
	await page.getByRole('button', { name: 'Add to team' }).waitFor();
});
Then(/^I (can|can't) move the business wallet's funds$/, async function (can) {
	const go = withdrawFromOrg(this._db, { actorId: this.me.id, orgId: this.myOrg.id, token: 'TRUG', amount: 1n });
	if (can === 'can') assert.ok((await go).tx); else await assert.rejects(go, { message: 'Business wallet balances are visible to admins and treasurers only.' });
});
When(/^I open the business's Wallet tab$/, async function () {
	const page = await openAs(this, bizUrl(this.myOrg, 'wallet'));
	await page.locator('[data-wallet-locked]').waitFor();
	assert.equal(await page.locator('[data-business-balances]').count(), 0, 'no balances shown');
});

// ── Store items ──

When(/^I add the item "([^"]+)" priced at \$(\d+) or ([\d,]+) TRUgv, with (\d+) in stock and a photo$/, async function (name, usd, trug, stock) {
	const page = await openAs(this, bizUrl(this.myOrg, 'store'));
	await page.getByText('+ Add an item').click();
	const f = page.locator('details.add form');
	await f.getByLabel('Name').fill(name);
	await f.getByLabel('Price in USD ($)').fill(String(usd));
	await f.getByLabel('Price in TRUgv').fill(trug);
	await f.getByLabel(/^Stock/).fill(String(stock));
	await f.getByLabel('Photo').setInputFiles({ name: 'hull.png', mimeType: 'image/png', buffer: PNG });
	await f.getByRole('button', { name: 'Add to storefront' }).click();
	await page.getByText(`✓ "${name}" added to storefront!`).waitFor();
	this.added = { name, usd, trug, stock };
});
Then(/^"([^"]+)" shows in the storefront with both prices and its stock$/, async function (name) {
	// Seen by another member, not just the admin who added it
	const page = await openAs(this, bizUrl(this.myOrg, 'store'), await this.person('Marcus'));
	const card = page.locator(`[data-store-item="${name}"]`);
	await card.locator('[data-price="USD"]', { hasText: `$${this.added.usd}.00` }).waitFor();
	await card.locator('[data-price="TRUG"]', { hasText: `${this.added.trug} TRUgv` }).waitFor();
	await card.locator(`[data-stock="${this.added.stock}"]`, { hasText: `${this.added.stock} in stock` }).waitFor();
	const img = card.locator('img[data-item-photo]');
	await img.waitFor();
	await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await img.elementHandle());
});

When('I add an item without a stock number', async function () {
	const o = await this.giveRole(BIZ, this.me, 'admin');
	this.myOrg = o;
	this.biz = o;
	const r = await addItem(this._db, { actorId: this.me.id, orgId: o.id, name: 'Dock advice', prices: prices({ TRUG: 1n }), stock: '' });
	this.item = { id: r.id, name: 'Dock advice' };
});
Then('it never runs out', async function () {
	await this.setBalance({ type: 'person', id: this.me.id }, 'TRUG', 5000n);
	for (let i = 0; i < 3; i++) {
		const r = await this.attempt(() => buyItem(this._db, { actorId: this.me.id, itemId: this.item.id, qty: 1000, currency: 'TRUG' }));
		assert.ok(r, this.message);
	}
	const [it] = await storeItems(this._db, this.biz.id);
	assert.equal(it.stock, null);
	const page = await openAs(this, bizUrl(this.biz, 'store'));
	await page.locator('[data-store-item="Dock advice"] [data-stock="unlimited"]', { hasText: 'Unlimited' }).waitFor();
	await page.getByRole('button', { name: 'Buy' }).waitFor();
});

When("I change an item's price and then delete it", async function () {
	const o = await this.giveRole(BIZ, this.me, 'admin');
	this.biz = o;
	const r = await addItem(this._db, { actorId: this.me.id, orgId: o.id, name: 'Bottom paint', prices: prices({ TRUG: 900n }), stock: 3 });
	this.seen = [];
	const page = await openAs(this, bizUrl(o, 'store'));
	const card = page.locator('[data-store-item="Bottom paint"]');
	await card.locator('[data-price="TRUG"]', { hasText: '900 TRUgv' }).waitFor();
	// Change the price on the page
	await card.getByText('Edit').click();
	await card.getByLabel('Price in TRUgv').fill('1200');
	await card.getByRole('button', { name: 'Save changes' }).click();
	await card.locator('[data-price="TRUG"]', { hasText: '1,200 TRUgv' }).waitFor();
	this.seen.push('price');
	// Then delete it
	await card.getByRole('button', { name: 'Delete item' }).click();
	await page.getByText(STORE_TEXT.removed).waitFor();
	this.removedId = r.id;
});
Then('the storefront reflects each change', async function () {
	assert.deepEqual(this.seen, ['price']);
	const page = await openAs(this, bizUrl(this.biz, 'store'), await this.person('Marcus'));
	await page.locator('[data-storefront]').waitFor();
	assert.equal(await page.locator('[data-store-item="Bottom paint"]').count(), 0);
	assert.equal((await storeItems(this._db, this.biz.id)).length, 0);
	// Its record stays for past orders, and it can't be changed or bought any more
	await assert.rejects(updateItem(this._db, { actorId: this.me.id, itemId: this.removedId, name: 'Bottom paint', prices: prices({ TRUG: 5n }) }), { code: 'no_item' });
	await assert.rejects(deleteItem(this._db, { actorId: this.me.id, itemId: this.removedId }), { code: 'no_item' });
});

// ── TRUcoin purchases and escrow ──

Given(/^"([^"]+)" sells "([^"]+)" for ([\d,]+) TRUgv with (\d+) in stock$/, async function (bizName, name, trug, stock) {
	assert.equal(bizName, BIZ);
	await item(this, name, { trug: BigInt(trug.replace(/,/g, '')), stock: Number(stock) });
});
When(/^I buy 1 "([^"]+)" with TRUgv$/, async function (name) {
	const o = await biz(this);
	const page = await openAs(this, bizUrl(o, 'store'));
	this.before = await money(this); // after the page opens and pays today's grant
	const card = page.locator(`[data-store-item="${name}"]`);
	await card.getByLabel(`Pay for ${name} with`).selectOption('TRUG');
	await card.getByLabel(`How many ${name}`).fill('1');
	await card.getByRole('button', { name: 'Buy' }).click();
	await page.locator('[data-my-orders] [data-order-status="escrowed"]').waitFor();
	this.order = (await this._db.query(`select id from store_orders where buyer_id = $1 order by created_at desc limit 1`, [this.me.id])).rows[0].id;
});
Then(/^([\d,]+) TRUgv leaves my wallet into Storefront Escrow, not the business$/, async function (n) {
	const amount = BigInt(n.replace(/,/g, '')), now = await money(this);
	assert.equal(this.before.me - now.me, amount, 'out of my wallet');
	assert.equal(now.escrow - this.before.escrow, amount, 'into Storefront Escrow');
	assert.equal(now.biz, this.before.biz, 'the business has nothing yet');
	assert.equal(await orderStatus(this), 'escrowed');
});
Then(/^the stock drops to (\d+)$/, async function (n) {
	const { rows } = await this._db.query(`select stock from store_items where id = $1`, [this.item.id]);
	assert.equal(rows[0].stock, Number(n));
	await this._page.locator(`[data-store-item="${this.item.name}"] [data-stock="${n}"]`).waitFor();
});

Given(/^I bought "([^"]+)" and it's in escrow$/, async function (_name) { await bought(this); });
Given('I bought an item and never accepted or disputed it', async function () { await bought(this); });
When('I accept delivery', async function () {
	await say(this, () => acceptDelivery(this._db, { actorId: this.me.id, orderId: this.order }));
});
Then(/^the ([\d,]+) TRUgv moves from escrow to the business wallet$/, async function (n) {
	const amount = BigInt(n.replace(/,/g, '')), now = await money(this);
	assert.equal(this.afterBuy.escrow - now.escrow, amount, 'out of escrow');
	assert.equal(now.biz - this.afterBuy.biz, amount, 'into the business wallet');
	assert.equal(await orderStatus(this), 'released');
	// Accepting twice moves nothing more
	await assert.rejects(acceptDelivery(this._db, { actorId: this.me.id, orderId: this.order }), { code: 'state' });
});
When('I dispute the order with a reason', async function () {
	await say(this, () => disputeOrder(this._db, { actorId: this.me.id, orderId: this.order, reason: 'The hull still has barnacles.' }));
});
Then('the money stays in escrow', async function () {
	const now = await money(this);
	assert.equal(now.escrow, this.afterBuy.escrow);
	assert.equal(now.biz, this.afterBuy.biz);
	assert.equal(await orderStatus(this), 'disputed');
	// Nothing can release it but a Kingdom Connect admin
	await assert.rejects(acceptDelivery(this._db, { actorId: this.me.id, orderId: this.order }), { code: 'state' });
	assert.deepEqual(await releaseExpired(this._db, Date.now() + 30 * 86_400_000), { released: 0 });
});
Given('an order is disputed', async function () {
	await bought(this);
	await disputeOrder(this._db, { actorId: this.me.id, orderId: this.order, reason: 'It never arrived.' });
});
When(/^a Kingdom Connect admin chooses to (release to seller|refund the buyer)$/, async function (choice) {
	const admin = await this.person('KC Admin', 'kcadmin');
	await grantStaffRole(this._db, { accountId: admin.id, role: 'admin' });
	// A member who isn't on staff can't settle it
	await assert.rejects(resolveDispute(this._db, { adminId: this.me.id, orderId: this.order, resolution: 'refund' }), { code: 'forbidden' });
	await say(this, () => resolveDispute(this._db, { adminId: admin.id, orderId: this.order, resolution: choice === 'release to seller' ? 'release' : 'refund' }));
});
Then(/^the escrowed money goes to (the seller|the buyer)$/, async function (who) {
	const now = await money(this);
	assert.equal(this.afterBuy.escrow - now.escrow, 40000n, 'out of escrow');
	if (who === 'the seller') {
		assert.equal(now.biz - this.afterBuy.biz, 40000n);
		assert.equal(await orderStatus(this), 'released');
	} else {
		assert.equal(now.me - this.afterBuy.me, 40000n);
		assert.equal(now.biz, this.afterBuy.biz);
		assert.equal(await orderStatus(this), 'refunded');
	}
});
When('7 days pass', async function () {
	// A day short changes nothing; a minute past 7 days, the daily job releases it
	assert.deepEqual(await releaseExpired(this._db, Date.now() + 6 * 86_400_000), { released: 0 });
	this.released = await releaseExpired(this._db, Date.now() + 7 * 86_400_000 + 60_000);
});
Then('the money is released to the seller', async function () {
	assert.deepEqual(this.released, { released: 1 });
	const now = await money(this);
	assert.equal(now.biz - this.afterBuy.biz, 40000n);
	assert.equal(this.afterBuy.escrow - now.escrow, 40000n);
	assert.equal(await orderStatus(this), 'released');
	assert.deepEqual(await releaseExpired(this._db, Date.now() + 8 * 86_400_000), { released: 0 }, 'released once');
});

When(/^I try to buy (\d+) "([^"]+)"$/, async function (n, _name) {
	await buy(this, { qty: Number(n) });
	assert.equal((await this._db.query(`select stock from store_items where id = $1`, [this.item.id])).rows[0].stock, 5, 'stock unchanged');
});
When(/^I try to pay for "([^"]+)" with (TRUgv|TRUtyu|TRUcys)$/, async function (_name, unit) {
	await buy(this, { currency: { TRUgv: 'TRUG', TRUtyu: 'TRUT', TRUcys: 'TRUC' }[unit] });
});
When('I try to buy from its storefront', async function () {
	await buy(this, { from: this.paying });
	assert.equal((await money(this)).biz, this.before.biz);
});

// ── Dollar orders ──

Given(/^"([^"]+)" is also priced at \$(\d+)$/, async function (name, usd) {
	await item(this, name, { usd: BigInt(usd) * 100n });
	const [it] = await storeItems(this._db, this.biz.id);
	assert.equal(it.prices.USD, String(BigInt(usd) * 100n));
	assert.equal(it.prices.TRUG, '40000');
});
When(/^I buy 1 with USD$/, async function () {
	await buy(this, { currency: 'USD' });
	assert.equal(this.error, null, this.message);
	assert.equal(await orderStatus(this), 'awaiting_usd_payment');
	assert.deepEqual(await money(this), this.before, 'no TRUcoin moves for a dollar order');
});
When('I mark the order as paid', async function () {
	await say(this, () => markPaid(this._db, { actorId: this.me.id, orderId: this.order }));
	assert.equal(await orderStatus(this), 'pending_seller_confirmation');
});
When('the seller confirms the payment arrived', async function () {
	// The buyer can't confirm their own payment
	await assert.rejects(confirmPayment(this._db, { actorId: this.me.id, orderId: this.order }), { code: 'forbidden' });
	await say(this, () => confirmPayment(this._db, { actorId: this.biz.adminId, orderId: this.order }));
	assert.equal(await orderStatus(this), 'awaiting_delivery');
});
Then('the order is complete', async function () {
	assert.equal(await orderStatus(this), 'complete');
	assert.equal(this.message, STORE_TEXT.completed);
	assert.equal((await this._db.query(`select stock from store_items where id = $1`, [this.item.id])).rows[0].stock, 4);
});
