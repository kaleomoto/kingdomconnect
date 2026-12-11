// File 13: the wallet page — coin colors, the currency key, wallet addresses and sending to one, the
// people I deal with most, Send buttons on profiles, depositing earned TRUgv and the statement.
// (Units, caps and sending itself are in money.steps.mjs.)
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { COIN_COLORS, CURRENCY_KEY, unitName } from '../../src/lib/units.js';
import { ownerWalletId, postTransaction, systemWalletId } from '../../src/lib/server/ledger.js';
import { send } from '../../src/lib/server/money.js';
import { openDirect, sendMessage } from '../../src/lib/server/messages.js';
import { createPost, lovePost } from '../../src/lib/server/posts.js';

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const me = (w) => ({ type: 'person', id: w.me.id });
const ADDRESS = /^[a-z0-9]{17}$/;
const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
async function setAddress(world, who, address) {
	await world._db.query(`update accounts set wallet_address = $2 where id = $1`, [who.id, address]);
}

// ── Colors, the currency key and unit names ──

Then('TRUg is shown in magenta, TRUt in cyan and TRUc in yellow', async function () {
	const page = await openAs(this, '/wallet');
	for (const [token, name] of [['TRUG', 'magenta'], ['TRUT', 'cyan'], ['TRUC', 'yellow']]) {
		const card = page.locator(`[data-bal="${token}"]`);
		assert.equal(await card.getAttribute('data-coin-color'), name);
		assert.equal(await card.locator('.wl').evaluate((el) => getComputedStyle(el).color), rgb(COIN_COLORS[token].light), `${token} is ${name}`);
		assert.equal(await card.locator('svg.coin circle').getAttribute('fill'), COIN_COLORS[token].color);
	}
});

When('I open my wallet', async function () {
	await openAs(this, '/wallet');
});
Then('a currency key sheet explains TRUgac, TRUgv, TRUtyu, TRUtys, TRUcys and TRUcyu', async function () {
	const page = this._page;
	const sheet = page.getByRole('region', { name: 'Currency key' });
	await sheet.waitFor();
	assert.deepEqual(await sheet.locator('[data-unit]').evaluateAll((els) => els.map((e) => e.dataset.unit)), ['TRUgac', 'TRUgv', 'TRUtyu', 'TRUtys', 'TRUcys', 'TRUcyu']);
	for (const u of CURRENCY_KEY) {
		const row = sheet.locator(`[data-unit="${u.sym}"]`);
		assert.match(await row.innerText(), new RegExp(`${u.full}[\\s\\S]*1 ${u.sym} = ${u.value.replace(/\./g, '\\.')}`));
	}
	// Each coin's circulation against its cap
	for (const t of ['TRUG', 'TRUT', 'TRUC']) await sheet.locator(`[data-circulation="${t}"]`).getByText('% circulating').waitFor();
});

Then('the unit for the key {string} is shown as {string}, never {string}', async function (key, right, wrong) {
	assert.equal(unitName(key), right);
	assert.equal(unitName(wrong), right, 'any spelling of the key gives the proper capitals');
	// And on screen: a wallet with TRUcys in it never shows the shouting form
	await this.setBalance(me(this), 'TRUC', 40n);
	const page = await openAs(this, '/wallet');
	const text = await page.locator('main').innerText();
	assert.ok(text.includes(right), `the wallet shows ${right}`);
	assert.ok(!text.includes(wrong), `the wallet never shows ${wrong}`);
});

// ── Wallet addresses ──

Then('I see one wallet address of 17 lowercase letters and numbers', async function () {
	const shown = this._page.locator('[data-wallet-address]');
	assert.equal(await shown.count(), 1);
	const address = (await shown.innerText()).trim();
	assert.match(address, ADDRESS);
	const stored = (await this._db.query(`select wallet_address from accounts where id = $1`, [this.me.id])).rows[0].wallet_address;
	assert.equal(address, stored);
});

Given('my wallet address is {string}', async function (address) {
	await setAddress(this, this.me, address);
});
Then(/^my (TRUg|TRUt|TRUc) address for outside apps is "([^"]+)"$/, async function (coin, form) {
	const page = this._page?.url().endsWith('/wallet') ? this._page : await openAs(this, '/wallet');
	assert.equal((await page.locator(`[data-address-for="${coin}"]`).innerText()).trim(), form);
});

When('someone sends me TRUg, TRUt or TRUc to {string}', async function (address) {
	await setAddress(this, this.me, address);
	const marcus = await this.person('Marcus');
	const db = this._db;
	this.before = { TRUG: await this.balance(me(this), 'TRUG'), TRUT: await this.balance(me(this), 'TRUT'), TRUC: await this.balance(me(this), 'TRUC') };
	for (const t of ['TRUG', 'TRUT', 'TRUC']) await this.setBalance({ type: 'person', id: marcus.id }, t, 10_000_000n);
	// TRUt and TRUc go through the server; TRUg is typed into Marcus's Send form
	await send(db, { actorId: marcus.id, toHandle: address, token: 'TRUT', amount: 2_500_000n });
	await send(db, { actorId: marcus.id, toHandle: address, token: 'TRUC', amount: 30n });
	const page = await openAs(this, '/wallet', marcus);
	await page.getByRole('button', { name: 'Send TRUg' }).click();
	const form = page.locator('form#send');
	await form.getByLabel('To', { exact: true }).fill(address);
	await form.getByLabel(/^Amount/).fill('25');
	await form.getByRole('button', { name: 'Send', exact: true }).click();
	await page.getByRole('status').filter({ hasText: `✓ Sent 25 TRUgv to ${address}` }).waitFor();
	// A prefixed address takes only its own coin
	await assert.rejects(send(db, { actorId: marcus.id, toHandle: `TRUg-${address}`, token: 'TRUC', amount: 1n }), (e) => e.code === 'wrong_prefix');
	await send(db, { actorId: marcus.id, toHandle: `TRUc-${address}`, token: 'TRUC', amount: 1n });
	this.received = { TRUG: 25n, TRUT: 2_500_000n, TRUC: 31n };
});
Then('it arrives in my wallet', async function () {
	for (const t of ['TRUG', 'TRUT', 'TRUC']) assert.equal(await this.balance(me(this), t), this.before[t] + this.received[t], t);
});

// ── Who comes first when sending ──

Given('I messaged Rachel today and sent DeShawn TRUgv yesterday', async function () {
	const db = this._db ?? (await this.db());
	const [rachel, deshawn, priya] = [await this.person('Rachel'), await this.person('DeShawn'), await this.person('Priya')];
	// An older conversation, so the order is shown by when, not by who exists
	const old = await openDirect(db, { meId: this.me.id, type: 'person', id: priya.id });
	await sendMessage(db, { chatId: old, senderId: this.me.id, body: 'See you Sunday!' });
	await db.query(`update messages set sent_at = now() - interval '3 days' where sender_id = $1`, [this.me.id]);
	await this.setBalance(me(this), 'TRUG', 500n);
	await send(db, { actorId: this.me.id, toHandle: deshawn.handle, token: 'TRUG', amount: 20n });
	// The ledger only grows, so "yesterday" is shown by the send coming before today's message
	const chat = await openDirect(db, { meId: this.me.id, type: 'person', id: rachel.id });
	await sendMessage(db, { chatId: chat, senderId: this.me.id, body: 'Thanks for the casserole!' });
	this.expectedTop = [rachel, deshawn];
	this.alsoListed = priya;
});
When('I open Send', async function () {
	await openAs(this, '/wallet#send');
	await this._page.getByRole('heading', { name: 'Send TRUg' }).waitFor();
});
Then('Rachel and DeShawn are at the top of the list', async function () {
	const handles = await this._page.locator('[data-recipient]').evaluateAll((els) => els.map((e) => e.dataset.recipient));
	assert.deepEqual(handles.slice(0, 2), this.expectedTop.map((p) => p.handle));
	assert.equal(handles[2], this.alsoListed.handle);
	// Picking one fills in To
	await this._page.locator(`[data-recipient="${this.expectedTop[0].handle}"]`).click();
	assert.equal(await this._page.locator('form#send').getByLabel('To', { exact: true }).inputValue(), `@${this.expectedTop[0].handle}.tru`);
});
Then('each person shows their name and {string}', async function (_form) {
	for (const p of [...this.expectedTop, this.alsoListed]) {
		const text = await this._page.locator(`[data-recipient="${p.handle}"]`).innerText();
		assert.match(text, new RegExp(`${p.name}[\\s\\S]*@${p.handle}\\.tru`));
	}
});

When('I choose "Send money" then TRUt on Marcus\'s profile', async function () {
	this.them = await this.person('Marcus');
	const page = await openAs(this, `/u/${this.them.handle}`);
	await page.getByRole('button', { name: 'Send money' }).click();
	await page.getByRole('link', { name: 'Send TRUt' }).click();
	await page.waitForURL(/\/wallet\?/);
});
Then('the Send TRUt window opens with Marcus filled in', async function () {
	const page = this._page;
	const form = page.getByRole('form', { name: 'Send TRUt' });
	await form.waitFor();
	assert.equal(await form.getByLabel('To', { exact: true }).inputValue(), `@${this.them.handle}.tru`);
	assert.equal(await form.getByRole('radio', { name: 'TRUtyu' }).getAttribute('aria-checked'), 'true');
});

// ── Earned TRUgv ──

Given('ads have paid me {int} earned TRUgv', async function (n) {
	const db = await this.db();
	await postTransaction(db, {
		type: 'ad_earnings', memo: 'Ad earnings',
		entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUG'), amount: -BigInt(n) }, { walletId: await ownerWalletId(db, 'person', this.me.id, 'earned', 'TRUG'), amount: BigInt(n) }]
	});
	this.earned = BigInt(n);
});
When('I deposit my earned TRUgv', async function () {
	const page = await openAs(this, '/wallet');
	this.before = await this.balance(me(this), 'TRUG');
	await page.getByRole('button', { name: 'Deposit to my TRUg wallet' }).click();
	await page.getByRole('status').filter({ hasText: `✓ Deposited ${this.earned} TRUgv into your TRUg wallet` }).waitFor();
});
Then(/^([\d,]+) TRUgv moves into my TRUg wallet, where I can send it and love with it$/, async function (n) {
	const amount = BigInt(n.replace(/,/g, ''));
	assert.equal(await this.balance(me(this), 'TRUG', 'earned'), 0n);
	assert.equal(await this.balance(me(this), 'TRUG'), this.before + amount);
	// Spend all of it: send some, love with the rest
	await this.setBalance(me(this), 'TRUG', amount);
	const marcus = await this.person('Marcus');
	await send(this._db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: 200n });
	const post = await createPost(this._db, { actorId: marcus.id, content: 'Grateful for this community.' });
	await lovePost(this._db, { actorId: this.me.id, postId: post.id ?? post, amount: 100n });
	assert.equal(await this.balance(me(this), 'TRUG'), 0n);
	// Nothing left to deposit
	await this._page.reload();
	assert.equal(await this._page.getByRole('button', { name: 'Deposit to my TRUg wallet' }).count(), 0);
});

// ── The statement ──

When('I print or download my statement', async function () {
	const db = await this.db();
	const [marcus, rachel] = [await this.person('Marcus'), await this.person('Rachel')];
	await this.setBalance(me(this), 'TRUG', 300n);
	await send(db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: 120n, memo: 'For the youth trip' });
	await this.setBalance({ type: 'person', id: rachel.id }, 'TRUT', 5_000_000n);
	await send(db, { actorId: rachel.id, toHandle: this.me.handle, token: 'TRUT', amount: 1_500_000n });
	const page = await openAs(this, '/wallet');
	await page.getByRole('link', { name: /Print statement/ }).click();
	await page.waitForURL('**/wallet/statement');
	await page.locator('[data-statement]').waitFor();
	const res = await page.request.get('/wallet/statement.csv');
	assert.equal(res.status(), 200);
	assert.match(res.headers()['content-disposition'], /attachment; filename="kingdom-connect-statement-\d{4}-\d{2}-\d{2}\.csv"/);
	this.csv = await res.text();
});
Then('it lists every transaction in my wallet history with dates and amounts', async function () {
	const { rows } = await this._db.query(
		`select count(*)::int as n from ledger_entries e join wallets w on w.id = e.wallet_id where w.owner_type = 'person' and w.owner_id = $1`, [this.me.id]);
	const n = rows[0].n;
	assert.ok(n >= 4, `several transactions (${n})`);
	const page = this._page;
	const shown = page.locator('[data-statement-row]');
	assert.equal(await shown.count(), n);
	for (const r of await shown.all()) {
		assert.match(await r.locator('[data-date]').getAttribute('data-date'), /^\d{4}-\d{2}-\d{2}$/);
		assert.match(await r.locator('[data-amount]').innerText(), /^[+-][\d,.]+ TRU(gv|tyu|cys)$/);
	}
	await page.locator('[data-statement-row]').filter({ hasText: 'For the youth trip' }).filter({ hasText: '-120 TRUgv' }).waitFor();
	await page.locator('[data-statement-row]').filter({ hasText: 'Received' }).filter({ hasText: '+1.5 TRUtyu' }).waitFor();
	const lines = this.csv.trim().split('\r\n');
	assert.equal(lines[0], '"Date","Time (UTC)","Description","Counterparty","Direction","Amount","Unit"');
	assert.equal(lines.length - 1, n);
	assert.ok(lines.some((l) => l.includes('"For the youth trip"') || (l.includes('For the youth trip') && l.includes('"-120","TRUgv"'))), 'the send is in the CSV');
});
