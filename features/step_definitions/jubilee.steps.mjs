// File 15: the Jubilee Supply exchange (TRUtyu → TRUcys) and separate, password-protected wallets.
// The exchange and the wallet sheets are driven on the wallet page; the rules underneath (hashes, the cap,
// who may spend) are checked against the database and the server functions.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { APP_URL } from '../support/world.mjs';
import { canSpendFrom, historyFor, mainWalletId, ownerWalletId, postTransaction, systemWalletId, verifyHashChain, LedgerError } from '../../src/lib/server/ledger.js';
import { send } from '../../src/lib/server/money.js';
import { connectWallet, exchangeTrutyu, exportWallet, fundWallet, systemWalletKey, trucRemaining } from '../../src/lib/server/jubilee.js';
import { payDailyGrants } from '../../src/lib/server/purchases.js';
import { CAPS, TRUTYS_PER_TRUTYU } from '../../src/lib/units.js';

const PASSWORD = 'savings123';
const me = (w) => ({ type: 'person', id: w.me.id });
const num = (s) => BigInt(String(s).replace(/,/g, ''));
const trutyu = (n) => BigInt(n) * TRUTYS_PER_TRUTYU;

async function openAs(world, path, who = world.me, extra = []) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }, ...extra]);
	world.acted = true;
	return world.open(path);
}
const balanceOf = async (db, walletId) => BigInt((await db.query(`select amount from balances where wallet_id = $1`, [walletId])).rows[0]?.amount ?? 0);
const jubileeTrut = async (db) => balanceOf(db, await systemWalletId(db, 'jubilee_supply', 'TRUT'));
const coldBalance = async (db, coldId, token) => balanceOf(db, await mainWalletId(db, 'cold', coldId, token));

/** Leave exactly `left` TRUcys under the TRUc cap, by issuing the rest to someone else */
async function leaveUnderTrucCap(world, left) {
	const db = await world.db();
	const want = (await trucRemaining(db)) - left;
	if (want <= 0n) return;
	const sink = await world.person('Pastor Admin', 'orgfounder');
	await postTransaction(db, {
		type: 'test_setup', memo: 'Test setup',
		entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUC'), amount: -want }, { walletId: await ownerWalletId(db, 'person', sink.id, 'main', 'TRUC'), amount: want }]
	});
}

/** Put coins straight into a cold wallet (from the Mint, or the Jubilee Supply for TRUc) */
async function fillCold(world, coldId, token, amount) {
	const db = await world.db();
	const source = await systemWalletId(db, token === 'TRUC' ? 'jubilee_supply' : 'mint', token);
	await postTransaction(db, { type: 'test_setup', memo: 'Test setup', entries: [{ walletId: source, amount: -amount }, { walletId: await mainWalletId(db, 'cold', coldId, token), amount }] });
}

/** A wallet exported and connected on the server, as if done in the sheets earlier */
async function connectedWallet(world) {
	const db = await world.db();
	await payDailyGrants(db, world.me.id); // today's grant lands on the first visit; pay it now so balances hold still
	const w = await exportWallet(db, { accountId: world.me.id, password: PASSWORD, confirm: PASSWORD });
	await connectWallet(db, { accountId: world.me.id, key: w.key, password: PASSWORD });
	world.cold = w;
	return w;
}

// ── The exchange ──

async function openExchange(world, extra = []) {
	const page = await openAs(world, '/wallet', world.me, extra);
	await page.getByRole('button', { name: '🏦 Exchange' }).click();
	const sheet = page.getByRole('dialog', { name: '🏦 Convert TRUtyu → TRUcys' });
	await sheet.waitFor();
	return sheet;
}
async function exchangeOnPage(world, n, extra = []) {
	const db = await world.db();
	world.before = { trutys: await world.balance(me(world), 'TRUT'), trucys: await world.balance(me(world), 'TRUC'), jubilee: await jubileeTrut(db) };
	const sheet = await openExchange(world, extra);
	await sheet.getByLabel('TRUtyu to send to Jubilee Supply').fill(String(n));
	await sheet.getByRole('checkbox', { name: /I understand my TRUtyu will be permanently sent/ }).check();
	await sheet.getByRole('button', { name: '🏦 Send to Jubilee Supply & Mint TRUcys' }).click();
	await world._page.locator('p.toast[role=status]').filter({ hasText: 'TRUcys minted' }).waitFor();
}

When(/^I send (\d+) TRUtyu to the Jubilee Supply in the exchange$/, async function (n) {
	await exchangeOnPage(this, n);
});
Then(/^I have (\d+) TRUtyu and (\d+) more TRUcys$/, async function (left, more) {
	assert.equal(await this.balance(me(this), 'TRUT'), trutyu(left));
	assert.equal(await this.balance(me(this), 'TRUC') - this.before.trucys, BigInt(more));
});
Then(/^the Jubilee Supply holds (\d+) more TRUtyu$/, async function (n) {
	assert.equal(await jubileeTrut(this._db) - this.before.jubilee, trutyu(n));
});
Then('my history shows {string} and {string}', async function (a, b) {
	const page = await openAs(this, '/wallet');
	const hist = page.locator('.hist');
	await hist.getByText(a).first().waitFor();
	await hist.getByText(b).first().waitFor();
});
Then('the exchange is recorded on the chain', async function () {
	const db = this._db;
	const tx = (await db.query(`select id, hash, prev_hash from ledger_tx where type = 'jubilee_exchange' order by seq desc limit 1`)).rows[0];
	assert.ok(tx?.hash && tx.prev_hash, 'the exchange carries its hash and the one before it');
	const ex = (await db.query(`select tx_id, trucys, chain_issued_at from jubilee_exchanges where account_id = $1`, [this.me.id])).rows;
	assert.equal(ex.length, 1);
	assert.equal(ex[0].tx_id, tx.id);
	assert.equal(ex[0].chain_issued_at, null, 'waiting for the stewards to issue it on BNB Smart Chain');
	assert.equal((await verifyHashChain(db)).ok, true);
});

Given("I'm paying from a church wallet in the header", async function () {
	const church = await this.giveRole('Grace Church', this.me, 'admin');
	await this.setBalance({ type: 'church', id: church.id }, 'TRUT', trutyu(1000));
	await this.setBalance(me(this), 'TRUT', trutyu(1000));
	this.payingChurch = church;
});
When('I exchange TRUtyu for TRUcys', async function () {
	if (!this.payingChurch) { // on its own (file 21): a plain exchange from my wallet
		if (await this.balance(me(this), 'TRUT') < trutyu(250)) await this.setBalance(me(this), 'TRUT', trutyu(1000));
		return exchangeOnPage(this, 250);
	}
	this.payingChurchBefore = { trut: await this.balance({ type: 'church', id: this.payingChurch.id }, 'TRUT'), truc: await this.balance({ type: 'church', id: this.payingChurch.id }, 'TRUC') };
	await exchangeOnPage(this, 250, [{ name: 'kc_as', value: `church:${this.payingChurch.id}`, url: APP_URL }]);
	assert.equal(await this._page.locator('#acting-as').inputValue(), `church:${this.payingChurch.id}`, 'still paying as the church in the header');
});
Then('the TRUtyu comes from my personal wallet and the TRUcys goes back to it', async function () {
	assert.equal(this.before.trutys - await this.balance(me(this), 'TRUT'), trutyu(250));
	assert.equal(await this.balance(me(this), 'TRUC') - this.before.trucys, 250n);
	assert.equal(await this.balance({ type: 'church', id: this.payingChurch.id }, 'TRUT'), this.payingChurchBefore.trut);
	assert.equal(await this.balance({ type: 'church', id: this.payingChurch.id }, 'TRUC'), this.payingChurchBefore.truc);
});

When('I open the exchange', async function () {
	await openExchange(this);
});
Then('I see "TRUc SUPPLY — 21M CAP" with how much has been minted', async function () {
	const supply = this._page.locator('[data-truc-supply]');
	await supply.getByText('TRUc SUPPLY — 21M CAP').waitFor();
	const minted = CAPS.TRUC - await trucRemaining(this._db);
	assert.ok(minted >= 7_000_000n * 1_000_000_000_000n, 'at least the genesis 7,000,000 TRUc');
	await supply.getByText(`${minted} / ${CAPS.TRUC} TRUcys minted`).waitFor();
});

When(/^I enter (\d+) TRUtyu$/, async function (n) {
	const sheet = await openExchange(this);
	await sheet.getByLabel('TRUtyu to send to Jubilee Supply').fill(String(n));
});

Given(/^only (\d+) TRUcys remain under the 21 million TRUc cap$/, async function (left) {
	await leaveUnderTrucCap(this, BigInt(left));
	assert.equal(await trucRemaining(this._db), BigInt(left));
});
When(/^I exchange (\d+) TRUtyu$/, async function (n) {
	if (await this.balance(me(this), 'TRUT') < trutyu(n)) await this.setBalance(me(this), 'TRUT', trutyu(Number(n) + 100));
	await exchangeOnPage(this, n);
});
Then(/^only (\d+) TRUcys are minted and only (\d+) TRUtyu are taken$/, async function (minted, taken) {
	assert.equal(await this.balance(me(this), 'TRUC') - this.before.trucys, BigInt(minted));
	assert.equal(this.before.trutys - await this.balance(me(this), 'TRUT'), trutyu(taken));
	assert.equal(await trucRemaining(this._db), 0n);
});

Given('the 21 million TRUc cap has been reached', async function () {
	await leaveUnderTrucCap(this, 0n);
});
When('I try to exchange TRUtyu', async function () {
	await this.setBalance(me(this), 'TRUT', trutyu(100));
	const before = await this.balance(me(this), 'TRUT');
	await assert.rejects(exchangeTrutyu(this._db, { accountId: this.me.id, trutyu: 10n }), (e) => e instanceof LedgerError && e.message === '⚠ TRUcys supply cap reached — no more can be minted');
	assert.equal(await this.balance(me(this), 'TRUT'), before);
	const sheet = await openExchange(this);
	assert.equal(await sheet.getByRole('button', { name: 'Supply Cap Reached' }).isDisabled(), true);
});

// ── Exporting and connecting separate wallets ──

async function openExportPassword(world) {
	const page = await openAs(world, '/wallet');
	await page.locator('[data-connected-wallets]').getByRole('button', { name: 'Export Wallet' }).click();
	const sheet = page.getByRole('dialog', { name: 'Export Wallet' });
	await sheet.getByText('⚠ Keep your private key secret').waitFor();
	await sheet.getByRole('button', { name: 'Generate Private Key' }).click();
	return sheet;
}
async function setPassword(sheet, password, confirm) {
	await sheet.getByLabel(/Set a password/).fill(password);
	await sheet.getByLabel('Confirm password').fill(confirm);
	await sheet.getByRole('button', { name: 'Export Wallet' }).click();
}

When(/^I choose "Export Wallet" and set a password of at least 6 characters$/, async function () {
	const sheet = await openExportPassword(this);
	await setPassword(sheet, PASSWORD, PASSWORD);
	this.exportedKey = (await this._page.locator('[data-private-key]').textContent()).trim();
});
Then('I get a private key to copy', async function () {
	assert.match(this.exportedKey, /^[A-Za-z0-9]{64}$/);
	await this._page.getByRole('dialog', { name: 'Wallet Exported' }).getByRole('button', { name: 'Copy to clipboard' }).waitFor();
});
Then('the new wallet starts with a zero balance', async function () {
	const hash = createHash('sha256').update(this.exportedKey).digest('hex');
	const w = (await this._db.query(`select id from cold_wallets where key_hash = $1`, [hash])).rows[0];
	assert.ok(w, 'the wallet was made');
	for (const t of ['TRUG', 'TRUT', 'TRUC']) assert.equal(await coldBalance(this._db, w.id, t), 0n);
});

When('I set the password {string} and confirm it with {string}', async function (password, confirm) {
	const sheet = await openExportPassword(this);
	await setPassword(sheet, password, confirm);
	await sheet.locator('[role=alert]').waitFor();
});

When('I export a wallet with a password', async function () {
	this.cold = await exportWallet(await this.db(), { accountId: this.me.id, password: PASSWORD, confirm: PASSWORD });
});
Then('only a hash of the password is kept', async function () {
	const row = (await this._db.query(`select * from cold_wallets where id = $1`, [this.cold.id])).rows[0];
	const stored = JSON.stringify(row);
	assert.ok(!stored.includes(PASSWORD), 'the password as typed is nowhere in the row');
	assert.ok(!stored.includes(this.cold.key), 'nor is the private key');
	assert.notEqual(row.password_hash, PASSWORD);
	assert.equal(row.key_hash, createHash('sha256').update(this.cold.key).digest('hex'));
});

Given('I exported a wallet earlier', async function () {
	await payDailyGrants(await this.db(), this.me.id);
	this.cold = await exportWallet(await this.db(), { accountId: this.me.id, password: PASSWORD, confirm: PASSWORD });
	await fillCold(this, this.cold.id, 'TRUG', 700n);
	await fillCold(this, this.cold.id, 'TRUT', trutyu(3));
	await fillCold(this, this.cold.id, 'TRUC', 9n);
});
async function connectOnPage(world, key, password) {
	const page = await openAs(world, '/wallet');
	await page.locator('[data-connected-wallets]').getByRole('button', { name: '🔗 Connect Wallet' }).click();
	const sheet = page.getByRole('dialog', { name: '🔗 Connect Wallet' });
	await sheet.getByLabel('Private key').fill(key);
	await sheet.getByLabel('Password').fill(password);
	await sheet.getByRole('button', { name: 'Connect Wallet' }).click();
	await sheet.locator('[role=status], [role=alert]').first().waitFor();
	return sheet;
}
When('I connect it with its private key and password', async function () {
	this.myTrugBefore = await this.balance(me(this), 'TRUG');
	await connectOnPage(this, this.cold.key, PASSWORD);
});
Then('I can view and use its TRUg, TRUt and TRUc balances without merging them into my own', async function () {
	const page = this._page;
	await page.getByRole('button', { name: 'View Wallets' }).click();
	const card = page.locator(`[data-cold="${this.cold.address}"]`);
	await card.waitFor();
	assert.equal((await card.locator('[data-cold-bal="TRUG"]').textContent()).trim(), '700');
	assert.equal((await card.locator('[data-cold-bal="TRUT"]').textContent()).trim(), '3.000000');
	assert.equal((await card.locator('[data-cold-bal="TRUC"]').textContent()).trim(), '9');
	assert.equal(await this.balance(me(this), 'TRUG'), this.myTrugBefore, 'my own balance is unchanged');
	for (const t of ['TRUG', 'TRUT', 'TRUC']) assert.equal(await canSpendFrom(this._db, this.me.id, await mainWalletId(this._db, 'cold', this.cold.id, t)), true);
});

When(/^I try to connect a wallet with (a key that doesn't exist|the wrong password)$/, async function (problem) {
	const db = await this.db();
	const w = await exportWallet(db, { accountId: this.me.id, password: PASSWORD, confirm: PASSWORD });
	const key = problem.startsWith('a key') ? 'Z'.repeat(64) : w.key;
	await connectOnPage(this, key, problem.startsWith('a key') ? PASSWORD : 'not-the-password');
});

When('I enter a correct private key with the wrong capitalization', async function () {
	const db = await this.db();
	this.cold = await exportWallet(db, { accountId: this.me.id, password: PASSWORD, confirm: PASSWORD });
	const flipped = [...this.cold.key].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('');
	assert.notEqual(flipped, this.cold.key, 'the key has letters to flip');
	await this.attempt(() => connectWallet(db, { accountId: this.me.id, key: flipped, password: PASSWORD }));
});
Then("the wallet isn't found", async function () {
	assert.equal(this.error?.message, 'Private key not found. Make sure you exported this wallet first.');
	assert.equal((await this._db.query(`select 1 from cold_wallet_connections where account_id = $1`, [this.me.id])).rows.length, 0);
});

// ── Funding, sending and sending everything home ──

Given('I connected a wallet', async function () {
	await connectedWallet(this);
	await this.setBalance(me(this), 'TRUG', 5000n);
});
When(/^I fund it with ([\d,]+) TRUgv from my main wallet$/, async function (n) {
	this.coldBefore = await coldBalance(this._db, this.cold.id, 'TRUG');
	const page = await openAs(this, '/wallet');
	const card = page.locator(`[data-cold="${this.cold.address}"]`);
	await card.getByRole('button', { name: 'Fund', exact: true }).click();
	const form = card.getByRole('form', { name: /^Fund / });
	await form.getByRole('radio', { name: 'TRUgv' }).click();
	await form.getByLabel(/Amount/).fill(String(n).replace(/,/g, ''));
	await form.getByRole('button', { name: /^Fund / }).click();
	await card.locator('p.ok[role=status]').waitFor();
});
Then(/^the connected wallet holds ([\d,]+) more TRUgv$/, async function (n) {
	assert.equal(await coldBalance(this._db, this.cold.id, 'TRUG') - this.coldBefore, num(n));
	assert.equal(await this.balance(me(this), 'TRUG'), 5000n - num(n));
});

Given(/^my connected wallet holds ([\d,]+) TRUgv$/, async function (n) {
	await connectedWallet(this);
	await this.setBalance(me(this), 'TRUG', num(n));
	await fundWallet(this._db, { accountId: this.me.id, coldId: this.cold.id, token: 'TRUG', amount: num(n) });
	assert.equal(await coldBalance(this._db, this.cold.id, 'TRUG'), num(n));
});
When(/^I send (\d+) TRUgv from it to (\w+)$/, async function (n, name) {
	const them = await this.person(name);
	this.them = them;
	this.theirBefore = await this.balance({ type: 'person', id: them.id }, 'TRUG');
	this.myBefore = await this.balance(me(this), 'TRUG');
	const page = await openAs(this, '/wallet');
	await page.locator(`[data-cold="${this.cold.address}"]`).getByRole('button', { name: 'Send', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: /Send/ });
	assert.equal(await sheet.getByRole('radio', { name: /🔐/ }).getAttribute('aria-checked'), 'true', 'sending from the connected wallet');
	await sheet.getByLabel('To', { exact: true }).fill(`@${them.handle}.tru`);
	await sheet.getByLabel(/^Amount/).fill(String(n));
	await sheet.getByRole('button', { name: /^Send/ }).last().click();
	await sheet.locator('p.dok[role=status]').waitFor();
});
Then(/^(\w+) receives (\d+) TRUgv from that wallet's address$/, async function (name, n) {
	const them = await this.person(name);
	assert.equal(await this.balance({ type: 'person', id: them.id }, 'TRUG') - this.theirBefore, BigInt(n));
	assert.equal(await this.balance(me(this), 'TRUG'), this.myBefore, 'my own wallet paid nothing');
	const wallet = await ownerWalletId(this._db, 'person', them.id, 'main', 'TRUG');
	const [row] = await historyFor(this._db, [wallet], 1);
	assert.equal(row.counterparty, `Wallet ${this.cold.address}`);
	assert.equal(row.counterpartyHandle ?? null, null, 'not my name or handle');
});

When("I send all of a connected wallet's balances to my main wallet", async function () {
	await connectedWallet(this);
	this.held = { TRUG: 1234n, TRUT: trutyu(5) + 250_000n, TRUC: 42n };
	for (const [t, a] of Object.entries(this.held)) await fillCold(this, this.cold.id, t, a);
	this.mine = {};
	for (const t of ['TRUG', 'TRUT', 'TRUC']) this.mine[t] = await this.balance(me(this), t);
	const page = await openAs(this, '/wallet');
	const card = page.locator(`[data-cold="${this.cold.address}"]`);
	await card.getByRole('button', { name: 'Send all to My Wallet' }).click();
	await card.locator('p.ok[role=status]').waitFor();
});
Then('its TRUgv, TRUt and TRUc all move into my main wallet', async function () {
	for (const t of ['TRUG', 'TRUT', 'TRUC']) {
		assert.equal(await coldBalance(this._db, this.cold.id, t), 0n, `${t} left the wallet`);
		assert.equal(await this.balance(me(this), t) - this.mine[t], this.held[t], `${t} arrived`);
	}
});

When('a connected wallet sends or receives', async function () {
	await connectedWallet(this);
	await this.setBalance(me(this), 'TRUG', 500n);
	await fundWallet(this._db, { accountId: this.me.id, coldId: this.cold.id, token: 'TRUG', amount: 300n });
	const marcus = await this.person('Marcus');
	this.result = await send(this._db, { actorId: this.me.id, from: { type: 'cold', id: this.cold.id }, toHandle: marcus.handle, token: 'TRUG', amount: 100n });
});
Then('the chain shows a short address made from the wallet, never its private key', async function () {
	assert.match(this.cold.address, /^[a-z0-9]{17}$/);
	const marcus = await this.person('Marcus');
	// The Chain is open only to members verified in a state where trading is on (file 17)
	await this._db.query(`update accounts set id_verified = true, trading_open = true, id_country = 'US', id_region = 'MT' where id = $1`, [marcus.id]);
	const page = await openAs(this, `/chain?q=TRUg-${this.cold.address}`, marcus);
	await page.locator('[data-wallet-owner]').filter({ hasText: `Wallet ${this.cold.address}` }).waitFor();
	assert.ok(!(await page.content()).includes(this.cold.key), 'the key is not on the page');
	const tx = (await this._db.query(`select row_to_json(t)::text as j from ledger_tx t where id = $1`, [this.result.tx.id])).rows[0];
	assert.ok(!tx.j.includes(this.cold.key), 'the key is not in the transaction');
});

// ── Only connected wallets, and the Jubilee Supply ──

Given("the Jubilee Supply exists but I haven't connected it", async function () {
	this.jubileeKey = await systemWalletKey(await this.db(), { password: PASSWORD });
	await connectedWallet(this); // one wallet I have connected, for comparison
});
When(/^I open my wallets or a Send window's "SEND FROM" choices$/, async function () {
	const page = await openAs(this, '/wallet');
	await page.getByRole('button', { name: 'Send TRUg' }).click();
	this.sendFrom = await page.getByRole('radiogroup', { name: 'Send from' }).getByRole('radio').allTextContents();
	this.listed = await page.locator('[data-connected-wallets] article').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
});
Then(/^I only see "My Wallet" and wallets I've connected$/, async function () {
	const name = `Wallet ${this.cold.address.slice(0, 6)}…`;
	assert.deepEqual(this.sendFrom.map((s) => s.trim()), ['My Wallet', `🔐 ${name}`]);
	assert.deepEqual(this.listed, [name]);
});
Then("the Jubilee Supply isn't offered", async function () {
	assert.ok(!this.sendFrom.some((s) => s.includes('Jubilee')));
	assert.ok(!this.listed.some((s) => s.includes('Jubilee')));
});

Given("I haven't connected the Jubilee Supply", async function () {
	this.jubileeKey = await systemWalletKey(await this.db(), { password: PASSWORD });
	const jubilee = (await this._db.query(`select id from cold_wallets where system_kind = 'jubilee_supply'`)).rows[0];
	await assert.rejects(send(this._db, { actorId: this.me.id, from: { type: 'cold', id: jubilee.id }, toHandle: this.me.handle, token: 'TRUC', amount: 1n }),
		(e) => e.message === 'Connect this wallet with its private key and password first');
});

When("I connect a wallet with the Jubilee Supply's private key and password", async function () {
	this.jubileeKey = await systemWalletKey(await this.db(), { password: PASSWORD });
	const sheet = await connectOnPage(this, this.jubileeKey, PASSWORD);
	await sheet.getByText('Wallet Connected!').waitFor();
});
Then('"Jubilee Supply" appears among my connected wallets', async function () {
	const page = await openAs(this, '/wallet');
	await page.locator('[data-connected-wallets]').getByRole('article', { name: 'Jubilee Supply' }).waitFor();
});
Then('I can send from it', async function () {
	const db = this._db;
	const jubilee = (await db.query(`select id from cold_wallets where system_kind = 'jubilee_supply'`)).rows[0];
	const marcus = await this.person('Marcus');
	const before = await balanceOf(db, await systemWalletId(db, 'jubilee_supply', 'TRUC'));
	await send(db, { actorId: this.me.id, from: { type: 'cold', id: jubilee.id }, toHandle: marcus.handle, token: 'TRUC', amount: 5n });
	assert.equal(before - await balanceOf(db, await systemWalletId(db, 'jubilee_supply', 'TRUC')), 5n, 'paid from the Jubilee Supply itself');
	assert.equal(await this.balance({ type: 'person', id: marcus.id }, 'TRUC'), 5n);
});

Then('the "Storefront Escrow" wallet can\'t be connected or exported by anyone', async function () {
	const db = await this.db();
	await assert.rejects(systemWalletKey(db, { kind: 'storefront_escrow', password: PASSWORD }), /never can/);
	await assert.rejects(db.query(`insert into cold_wallets (key_hash, password_hash, system_kind) values ($1, 'x', 'storefront_escrow')`, ['a'.repeat(64)]), 'the database refuses it too');
	for (const t of ['TRUG', 'TRUT', 'TRUC']) {
		const escrow = await systemWalletId(db, 'storefront_escrow', t).catch(() => null);
		if (escrow) assert.equal(await canSpendFrom(db, this.me.id, escrow), false);
	}
});
