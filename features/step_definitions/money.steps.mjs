// Sending, loving and church or business wallets (files 03, 09, 10, 13 and parts of 29)
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { send, withdrawFromOrg, moneyMessage, amountMessage } from '../../src/lib/server/money.js';
import { createPost, lovePost } from '../../src/lib/server/posts.js';
import { setOrgRole } from '../../src/lib/server/accounts.js';
import { historyFor, ownerWalletId, verifyHashChain, postTransaction, systemWalletId } from '../../src/lib/server/ledger.js';
import { parseEntry, CAPS, TRUGV_PER_TRUGAC, TRUGV_PER_TRUG, TRUTYS_PER_TRUTYU, TRUTYU_PER_TRUT, TRUCYS_PER_TRUC, TRUGV_PER_USD } from '../../src/lib/units.js';
import { coins, TOKEN_BY_UNIT } from '../support/world.mjs';

const ENTRY_UNITS = ['TRUgv', 'TRUtyu', 'TRUcys']; // what the wallet's amount box takes
const me = (w) => ({ type: 'person', id: w.me.id });
const unquote = (s) => String(s).trim().replace(/^"|"$/g, '');

/** Turn the words in a step into a stored amount, the way the wallet screen does */
function readAmount(unit, text) {
	const token = TOKEN_BY_UNIT[unit];
	if (ENTRY_UNITS.includes(unit)) return { token, amount: parseEntry(token, String(text).replace(/,/g, '')) };
	return { token, amount: coins(unit, text) };
}

async function recipientHandle(world, who) {
	const name = unquote(who);
	const owner = await world.owner(name);
	if (owner.type === 'person') return { owner, handle: [...world.people.values()].find((p) => p.id === owner.id).handle };
	return { owner, handle: world.orgs.get(name).handle };
}

/** Send like the wallet's Send button: read the amount, then ask the server */
async function sendLikeTheWallet(world, { unit, text, to, from }) {
	const { token, amount } = readAmount(unit, text);
	const { owner, handle } = await recipientHandle(world, to);
	world.acted = true;
	// A scenario that never says what I have assumes I can afford the send
	if (!world.balanceSet && !from && amount != null && (await world.balance(me(world), token)) < amount) await world.setBalance(me(world), token, amount);
	world.sent = { token, amount, to: owner, toBefore: await world.balance(owner, token), meBefore: await world.balance(from || me(world), token), from: from || me(world) };
	if (amount == null) { world.result = null; world.error = { code: 'bad_amount' }; world.message = amountMessage(token); return; }
	await world.attempt(() => send(world._db, { actorId: world.me.id, from, toHandle: handle, token, amount }));
	if (world.error) world.message = moneyMessage(world.error, token);
}

// ── File 13: units, caps and the dollar rate ──
const PER = { 'TRUgac→TRUgv': TRUGV_PER_TRUGAC, 'TRUg→TRUgv': TRUGV_PER_TRUG, 'TRUt→TRUtyu': TRUTYU_PER_TRUT, 'TRUtyu→TRUtys': TRUTYS_PER_TRUTYU, 'TRUc→TRUcys': TRUCYS_PER_TRUC };
Then(/^1 (TRU\w+) equals ([\d,]+) (TRU\w+)$/, function (coin, n, unit) {
	assert.equal(PER[`${coin}→${unit}`], BigInt(n.replace(/,/g, '')));
});

const CAP_WORDS = { '21 trillion': 21n * 10n ** 12n, '21 quadrillion': 21n * 10n ** 15n, '21 million': 21n * 10n ** 6n };
const STORED_PER_COIN = { TRUG: TRUGV_PER_TRUG, TRUT: TRUTYU_PER_TRUT * TRUTYS_PER_TRUTYU, TRUC: TRUCYS_PER_TRUC };
Then(/^no more than (21 \w+) (TRUg|TRUt|TRUc) can ever exist$/, async function (words, coin) {
	const token = TOKEN_BY_UNIT[coin];
	assert.equal(CAPS[token], CAP_WORDS[words] * STORED_PER_COIN[token]);
	// and the ledger refuses to issue one unit past it
	const db = await this.db();
	const mint = await systemWalletId(db, 'mint', token);
	const wallet = await ownerWalletId(db, 'person', this.me.id, 'main', token);
	const issued = token === 'TRUC' ? 7_000_000n * TRUCYS_PER_TRUC : 0n;
	await assert.rejects(postTransaction(db, { type: 'test_issue', entries: [{ walletId: mint, amount: -(CAPS[token] - issued + 1n) }, { walletId: wallet, amount: CAPS[token] - issued + 1n }] }), (e) => e.code === 'cap_exceeded');
});

Then('$1 buys {int} TRUgv', function (n) { assert.equal(TRUGV_PER_USD, BigInt(n)); });
Then(/^1 TRUgac costs \$([\d,]+)$/, function (usd) { assert.equal(TRUGV_PER_TRUGAC / TRUGV_PER_USD, BigInt(usd.replace(/,/g, ''))); });

// ── Sending ──
When(/^I send "?([\d,.]+)"? (TRUgv|TRUtyu|TRUcys|TRUt|TRUc) to (?!that comment$)(?!\w+'s (?:comment|reply)$)(?!the Jubilee Supply in the exchange$)(.+)$/, async function (n, unit, to) {
	await sendLikeTheWallet(this, { unit, text: n, to, from: this.paying || undefined });
	if (this.error) throw this.error instanceof Error ? this.error : new Error(this.message);
});

When(/^I try to send ([\d,.]+) (TRUgv|TRUtyu|TRUcys)$/, async function (n, unit) {
	await sendLikeTheWallet(this, { unit, text: n, to: 'Marcus' });
});

When(/^a request to send ([\d,]+) TRUgv reaches the server, even from a modified app$/, async function (n) {
	await sendLikeTheWallet(this, { unit: 'TRUgv', text: n, to: 'Marcus' });
});

Then(/^I have ([\d,]+) TRUgv and (\w+) has ([\d,]+) more$/, async function (mine, who, more) {
	assert.equal(await this.balance(me(this), 'TRUG'), BigInt(mine.replace(/,/g, '')));
	const them = await this.owner(who);
	assert.equal((await this.balance(them, 'TRUG')) - this.sent.toBefore, BigInt(more.replace(/,/g, '')));
});

Then('the transfer is recorded on the chain', async function () {
	const tx = (await this._db.query(`select seq, hash, prev_hash from ledger_tx where id = $1`, [this.result.tx.id])).rows[0];
	assert.ok(tx.hash && tx.prev_hash, 'the transaction carries its hash and the one before it');
	assert.equal((await verifyHashChain(this._db)).ok, true);
});

Then(/^exactly ([\d.]+) TRUt arrives, with no rounding$/, async function (n) {
	assert.equal((await this.balance(this.sent.to, 'TRUT')) - this.sent.toBefore, coins('TRUt', n));
});

Then("the amount isn't accepted", async function () {
	assert.ok(this.error, 'the send was refused');
	assert.equal(await this.balance(me(this), this.sent.token), this.sent.meBefore);
});
Then('only whole TRUcys can be sent', function () { assert.equal(this.message, 'Only whole TRUcys can be sent'); });

Then(/^the church's wallet receives ([\d,]+) TRUgv$/, async function (n) {
	assert.equal((await this.balance(this.sent.to, 'TRUG')) - this.sent.toBefore, BigInt(n.replace(/,/g, '')));
});

Given(/^I'm paying from the "([^"]+)" wallet$/, async function (name) {
	const o = await this.giveRole(name, this.me, 'admin');
	this.paying = { type: o.kind, id: o.id };
});
When(/^I try to send to "([^"]+)"$/, async function (name) {
	await sendLikeTheWallet(this, { unit: 'TRUgv', text: '1', to: `"${name}"`, from: this.paying });
});

Then('the server refuses it', function () { assert.ok(this.error, 'the server refused'); });
Then('no balance changes', async function () {
	assert.equal(await this.balance(this.sent.from, this.sent.token), this.sent.meBefore);
	assert.equal(await this.balance(this.sent.to, this.sent.token), this.sent.toBefore);
});

// ── File 03: loves ──
async function postBy(world, name) {
	const author = await world.person(name);
	return createPost(world._db || (await world.db()), { actorId: author.id, type: 'post', content: `A post by ${author.name}` });
}
When(/^I send a love of ([\d,]+) TRUgv to (\w+)'s post$/, async function (n, who) {
	const amount = BigInt(n.replace(/,/g, ''));
	if ((await this.balance(me(this), 'TRUG')) < amount) await this.setBalance(me(this), 'TRUG', amount);
	const post = await postBy(this, who);
	const author = await this.owner(who);
	this.sent = { token: 'TRUG', amount, to: author, toBefore: await this.balance(author, 'TRUG'), meBefore: await this.balance(me(this), 'TRUG'), from: me(this) };
	await lovePost(this._db, { actorId: this.me.id, postId: post.id, amount });
});
Then(/^([\d,]+) TRUgv moves from my wallet to (\w+)'s wallet$/, async function (n, who) {
	const amount = BigInt(n.replace(/,/g, ''));
	assert.equal(await this.balance(me(this), 'TRUG'), this.sent.meBefore - amount);
	assert.equal(await this.balance(await this.owner(who), 'TRUG'), this.sent.toBefore + amount);
});
Then(/^my wallet history says "(.+)"$/, async function (text) {
	const h = await historyFor(this._db, [await ownerWalletId(this._db, 'person', this.me.id, 'main', 'TRUG')], 20);
	assert.ok(h.some((r) => r.memo === text), `history: ${h.map((r) => r.memo).join(' | ')}`);
});

When('I try to love my own post', async function () {
	if (!this.balanceSet) await this.setBalance(me(this), 'TRUG', 100n);
	const post = await createPost(this._db, { actorId: this.me.id, content: 'My own post' });
	const have = await this.balance(me(this), 'TRUG');
	this.sent = { token: 'TRUG', to: me(this), toBefore: have, meBefore: have, from: me(this) };
	await this.attempt(() => lovePost(this._db, { actorId: this.me.id, postId: post.id, amount: 5n }));
});
When(/^I try to send a love of ([\d,]+) TRUgv$/, async function (n) {
	if (!this.balanceSet) await this.setBalance(me(this), 'TRUG', 10n); // today's daily grant
	const post = await postBy(this, 'Marcus');
	const author = await this.owner('Marcus');
	this.sent = { token: 'TRUG', to: author, toBefore: await this.balance(author, 'TRUG'), meBefore: await this.balance(me(this), 'TRUG'), from: me(this) };
	await this.attempt(() => lovePost(this._db, { actorId: this.me.id, postId: post.id, amount: BigInt(n.replace(/,/g, '')) }));
	if (this.error) this.message = moneyMessage(this.error, 'TRUG');
});
Then('nothing is sent', async function () {
	assert.ok(this.error, 'the love was refused');
	assert.equal(await this.balance(me(this), 'TRUG'), this.sent.meBefore);
	assert.equal(await this.balance(this.sent.to, 'TRUG'), this.sent.toBefore);
	assert.equal((await this._db.query(`select count(*)::int as n from loves`)).rows[0].n, 0);
});

// ── Files 09 and 10: admins, treasurers, moderators and members ──
Given(/^I am (?:an? )?(admin|treasurer|moderator|member) of "([^"]+)"$/, async function (role, name) {
	// After a claim on a listed church is decided (file 09), this checks the role instead of giving it
	if (this.claimOrg?.name === name && this.acted) {
		const { rows } = await this._db.query(`select role from org_roles where org_id = $1 and account_id = $2`, [this.claimOrg.id, this.me.id]);
		return assert.ok(rows.some((r) => r.role === role), `I am ${role} of ${name}`);
	}
	const o = await this.giveRole(name, this.me, role);
	this.myOrg = o;
	if ((await this.balance({ type: o.kind, id: o.id }, 'TRUG')) === 0n) await this.setBalance({ type: o.kind, id: o.id }, 'TRUG', 1000n);
});
// Before anything happens this sets the balance; after an action it checks it
Given(/^the (church|business) wallet holds ([\d,]+) TRUgv$/, async function (_k, n) {
	const org = { type: this.myOrg.kind, id: this.myOrg.id }, want = BigInt(n.replace(/,/g, ''));
	if (this.acted || this.sent) return assert.equal(await this.balance(org, 'TRUG'), want);
	await this.setBalance(org, 'TRUG', want);
});
async function orgWithdraw(world, amount) {
	const org = { type: world.myOrg.kind, id: world.myOrg.id };
	world.sent = { token: 'TRUG', amount, from: org, to: me(world), meBefore: await world.balance(org, 'TRUG'), toBefore: await world.balance(me(world), 'TRUG') };
	await world.attempt(() => withdrawFromOrg(world._db, { actorId: world.me.id, orgId: world.myOrg.id, token: 'TRUG', amount }));
}
When(/^I withdraw ([\d,]+) TRUgv (?:to my wallet|from the (?:church|business) wallet to myself)$/, async function (n) {
	await orgWithdraw(this, BigInt(n.replace(/,/g, '')));
	if (this.error) throw this.error;
});
When('I try to withdraw from the church wallet', async function () { await orgWithdraw(this, 100n); });
Then('the withdrawal goes through', function () { assert.ok(this.result?.tx, this.message); });
Then(/^I receive ([\d,]+) TRUgv$/, async function (n) {
	assert.equal(await this.balance(me(this), 'TRUG'), this.sent.toBefore + BigInt(n.replace(/,/g, '')));
});
Then(/^the (?:church|business)'s history shows "(.+)"$/, async function (text) {
	const h = await historyFor(this._db, [await ownerWalletId(this._db, this.myOrg.kind, this.myOrg.id, 'main', 'TRUG')], 20);
	assert.ok(h.some((r) => r.memo === text), `history: ${h.map((r) => r.memo).join(' | ')}`);
});
When(/^I send ([\d,]+) TRUgv from the (?:church|business) wallet to (\w+)$/, async function (n, who) {
	await sendLikeTheWallet(this, { unit: 'TRUgv', text: n, to: who, from: { type: this.myOrg.kind, id: this.myOrg.id } });
	if (this.error) throw this.error;
});
Then(/^(\w+) receives ([\d,]+) TRUgv$/, async function (who, n) {
	assert.equal((await this.balance(await this.owner(who), 'TRUG')) - this.sent.toBefore, BigInt(n.replace(/,/g, '')));
});
Then(/^I can't add or remove team members(?: or change roles)?$/, async function () {
	const other = await this.person('Marcus');
	await assert.rejects(setOrgRole(this._db, { byId: this.me.id, orgId: this.myOrg.id, accountId: other.id, role: 'moderator' }), (e) => e.code === 'forbidden');
	await assert.rejects(setOrgRole(this._db, { byId: this.me.id, orgId: this.myOrg.id, accountId: this.myOrg.adminId, role: 'admin', remove: true }), (e) => e.code === 'forbidden');
});
