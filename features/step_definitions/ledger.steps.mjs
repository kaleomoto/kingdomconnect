// File 30: the double-entry ledger
import { When, Then, Given } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { send } from '../../src/lib/server/money.js';
import { createPost, lovePost } from '../../src/lib/server/posts.js';
import { postTransaction, ownerWalletId, systemWalletId, canSpendFrom, balancesFor, verifyHashChain, SYSTEM_WALLETS } from '../../src/lib/server/ledger.js';
import { runNightlyChecks, withdrawalsPaused } from '../../src/lib/server/checks.js';
import { requestWithdrawal } from '../../src/lib/server/chain/bridge.js';
import { CAPS, ENTRY_UNIT, parseEntry, TRUGV_PER_TRUGAC, TRUCYS_PER_TRUC, JUBILEE_GENESIS_TRUC } from '../../src/lib/units.js';
import { TOKEN_BY_UNIT } from '../support/world.mjs';

const num = (s) => BigInt(String(s).replace(/,/g, ''));
const SYSTEM = { 'Jubilee Supply': 'jubilee_supply', 'Storefront Escrow': 'storefront_escrow', 'Ad Budget Escrow': 'ad_budget_escrow', Mint: 'mint', Bridge: 'bridge' };
// File 16's Market holds sell orders' tokens and buy orders' payments in escrow, in a system wallet of its own
const LATER_SYSTEM = { 'Market Escrow': 'market_escrow' };
const walletsOf = async (db, type, id) => (await db.query(`select kind, token from wallets where owner_type = $1 and owner_id = $2 order by kind, token`, [type, id])).rows.map((r) => `${r.kind}:${r.token}`);

// ── Wallets ──
Then(/^(each member|each church|each business|each group|Kingdom Connect) has (.+)$/, async function (who, _wallets) {
	const db = await this.db();
	if (who === 'each group') return 'pending'; // groups aren't built in the SvelteKit app yet
	if (who === 'Kingdom Connect') {
		const kinds = (await db.query(`select distinct kind from wallets where owner_type = 'system'`)).rows.map((r) => r.kind).sort();
		assert.deepEqual(kinds, [...Object.values(SYSTEM), ...Object.values(LATER_SYSTEM)].sort());
		return;
	}
	if (who === 'each member') return assert.deepEqual(await walletsOf(db, 'person', this.me.id), ['earned:TRUG', 'main:TRUC', 'main:TRUG', 'main:TRUT']);
	const o = await this.org(who === 'each church' ? 'Grace Community Church' : 'Kaino Boat Repair');
	assert.deepEqual(await walletsOf(db, o.kind, o.id), ['main:TRUC', 'main:TRUG', 'main:TRUT']);
});

Then(/^the ledger has the "([^"]+)" system wallet, which (.+)$/, async function (name, purpose) {
	const db = await this.db();
	const kind = SYSTEM[name];
	assert.ok(kind, `unknown system wallet ${name}`);
	// each holds the tokens it needs: Ad Budget Escrow holds TRUgv, the Bridge holds TRUc, the rest all three
	const need = { ad_budget_escrow: ['TRUG'], bridge: ['TRUC'] }[kind] || ['TRUG', 'TRUT', 'TRUC'];
	assert.deepEqual(SYSTEM_WALLETS[kind], need);
	for (const token of need) assert.ok(await systemWalletId(db, kind, token), `${name} ${token}`);
	if (/starts with 7,000,000 TRUc/.test(purpose)) {
		const genesis = (await db.query(`select e.amount from ledger_tx t join ledger_entries e on e.tx_seq = t.seq where t.idempotency_key = 'genesis:jubilee-supply' and e.wallet_id = $1`, [await systemWalletId(db, 'jubilee_supply', 'TRUC')])).rows[0];
		assert.equal(BigInt(genesis.amount), JUBILEE_GENESIS_TRUC);
	}
});

// ── What an action writes ──
When(/^I love (\w+)'s post with ([\d,]+) TRUgv$/, async function (who, n) {
	const db = await this.db();
	const author = await this.person(who);
	await this.setBalance({ type: 'person', id: this.me.id }, 'TRUG', 100n);
	const post = await createPost(db, { actorId: author.id, content: `Thank you all — ${author.name}` });
	this.acted = true;
	this.result = await lovePost(db, { actorId: this.me.id, postId: post.id, amount: num(n) });
});
async function walletFor(world, words) {
	const db = world._db;
	const m = words.match(/^(my|(\w+)'s) (TRUg|TRUt|TRUc) wallet$/);
	if (m) {
		const owner = m[1] === 'my' ? { type: 'person', id: world.me.id } : await world.owner(m[2]);
		return ownerWalletId(db, owner.type, owner.id, 'main', TOKEN_BY_UNIT[m[3]]);
	}
	if (SYSTEM[words]) return { system: SYSTEM[words] };
	return null;
}
Then(/^the ledger (takes|puts) ([\d,]+) (TRUgv|TRUtyu) (?:out of|into) (.+)$/, async function (dir, n, unit, words) {
	const target = await walletFor(this, words.trim());
	if (!target) return 'pending';
	const walletId = typeof target === 'string' ? target : await systemWalletId(this._db, target.system, TOKEN_BY_UNIT[unit]);
	const entries = (await this._db.query(`select wallet_id, amount from ledger_entries e join ledger_tx t on t.seq = e.tx_seq where t.id = $1`, [this.result.tx.id])).rows;
	const e = entries.find((r) => r.wallet_id === walletId);
	assert.ok(e, `no entry for ${words}`);
	assert.equal(BigInt(e.amount), (dir === 'takes' ? -1n : 1n) * parseEntry(TOKEN_BY_UNIT[unit], n.replace(/,/g, '')));
});
// "And puts <amount> into <to>" in the outline
Then(/^puts ([\d,]+) (TRUgv|TRUtyu) into (.+)$/, async function (n, unit, words) {
	const target = await walletFor(this, words.trim());
	if (!target) return 'pending';
	const walletId = typeof target === 'string' ? target : await systemWalletId(this._db, target.system, TOKEN_BY_UNIT[unit]);
	const entries = (await this._db.query(`select wallet_id, amount from ledger_entries e join ledger_tx t on t.seq = e.tx_seq where t.id = $1`, [this.result.tx.id])).rows;
	assert.equal(BigInt(entries.find((r) => r.wallet_id === walletId)?.amount ?? 0), parseEntry(TOKEN_BY_UNIT[unit], n.replace(/,/g, '')));
});

When("the server tries to write a transaction whose entries don't add up to zero", async function () {
	const db = await this.db();
	const mine = await ownerWalletId(db, 'person', this.me.id, 'main', 'TRUG');
	const mint = await systemWalletId(db, 'mint', 'TRUG');
	this.before = (await db.query(`select count(*)::int as n from ledger_tx`)).rows[0].n;
	// Balanced on the way in, then one extra entry slipped in underneath the server's own checks
	await this.attempt(() => postTransaction(db, {
		type: 'test_unbalanced', memo: 'unbalanced', entries: [{ walletId: mint, amount: -5n }, { walletId: mine, amount: 5n }],
		within: async (q, tx) => { await q.query(`insert into ledger_entries (tx_seq, wallet_id, token, amount) values ($1, $2, 'TRUG', 1)`, [tx.seq, mine]); }
	}));
});
Then('the database refuses the whole transaction', async function () {
	assert.ok(this.error, 'the transaction was refused');
	assert.equal((await this._db.query(`select count(*)::int as n from ledger_tx`)).rows[0].n, this.before);
	assert.equal(BigInt((await balancesFor(this._db, 'person', this.me.id)).TRUG.main.amount), 0n);
});

// ── Units ──
const STORED = { TRUg: 'TRUgv', TRUt: 'TRUtys', TRUc: 'TRUcys' };
Then(/^(TRUg|TRUt|TRUc) amounts are stored as whole numbers of (TRUgv|TRUtys|TRUcys)$/, async function (coin, unit) {
	assert.equal(STORED[coin], unit);
	const e = ENTRY_UNIT[TOKEN_BY_UNIT[coin]];
	// the wallet takes TRUgv and TRUcys whole, and TRUtyu with 6 decimals, which is whole TRUtys
	assert.equal(e.decimals, coin === 'TRUt' ? 6 : 0);
	const cols = (await (await this.db()).query(`select numeric_scale from information_schema.columns where table_name in ('ledger_entries', 'balances') and column_name = 'amount'`)).rows;
	assert.ok(cols.length === 2 && cols.every((c) => Number(c.numeric_scale) === 0));
});
Then(/^1 (TRUgac|TRUtyu|TRUc) is stored as ([\d,]+) (TRUgv|TRUtys|TRUcys)$/, function (coin, n, _unit) {
	const stored = { TRUgac: TRUGV_PER_TRUGAC, TRUtyu: parseEntry('TRUT', '1'), TRUc: TRUCYS_PER_TRUC }[coin];
	assert.equal(stored, num(n));
});
Given('the TRUc cap of 21,000,000 TRUc is 21,000,000,000,000,000,000 TRUcys', function () { assert.equal(CAPS.TRUC, 21_000_000_000_000_000_000n); });
Given('the largest ordinary 64-bit whole number is 9,223,372,036,854,775,807', function () {
	assert.equal(2n ** 63n - 1n, 9_223_372_036_854_775_807n);
	assert.ok(CAPS.TRUC > 2n ** 63n - 1n);
});
Then('the database stores amounts as exact whole decimals with no fractions', async function () {
	const db = await this.db();
	const cols = (await db.query(`select table_name, data_type, numeric_precision, numeric_scale from information_schema.columns where column_name = 'amount' and table_name in ('ledger_entries', 'balances')`)).rows;
	for (const c of cols) { assert.equal(c.data_type, 'numeric'); assert.equal(Number(c.numeric_scale), 0); assert.ok(Number(c.numeric_precision) >= 20); }
	assert.equal((await db.query(`select ($1::numeric(40,0))::text as v`, [CAPS.TRUC.toString()])).rows[0].v, CAPS.TRUC.toString());
});
Then('the server and the app pass amounts as text, never as floating-point numbers', async function () {
	const b = await balancesFor(await this.db(), 'system', null).catch(() => null);
	const mine = await balancesFor(this._db, 'person', this.me.id);
	for (const t of ['TRUG', 'TRUT', 'TRUC']) assert.equal(typeof mine[t].main.amount, 'string');
	void b;
});
When('a request asks to move 2.5 TRUcys', async function () {
	const db = await this.db();
	this.acted = true;
	assert.equal(parseEntry('TRUC', '2.5'), null, 'the wallet screen reads it as no amount');
	const mine = await ownerWalletId(db, 'person', this.me.id, 'main', 'TRUC');
	const js = await systemWalletId(db, 'jubilee_supply', 'TRUC');
	await this.attempt(() => postTransaction(db, { type: 'test', entries: [{ walletId: js, amount: -2.5 }, { walletId: mine, amount: 2.5 }] }));
});

// ── Only grows ──
When('anyone, including an admin, tries to change or delete a ledger entry', async function () {
	const db = await this.db();
	await db.query(`insert into audit_log (action, detail) values ('test', '{}')`); // something in the audit log to try to edit
	this.refusals = [];
	for (const sql of [`update ledger_entries set amount = amount + 1`, `delete from ledger_entries`, `update ledger_tx set memo = 'edited'`, `delete from ledger_tx`, `truncate ledger_entries cascade`, `update audit_log set action = 'x'`, `delete from audit_log`, `truncate audit_log`]) {
		try { await db.query(sql); this.refusals.push({ sql, refused: false }); } catch { this.refusals.push({ sql, refused: true }); }
	}
});
Then('the database refuses', function () {
	assert.deepEqual(this.refusals.filter((r) => !r.refused), []);
});

// ── One money function ──
Then('one server function checks that I may spend from my wallet', async function () {
	const marcus = await this.person('Marcus');
	await assert.rejects(send(this._db, { actorId: marcus.id, from: { type: 'person', id: this.me.id }, toHandle: marcus.handle, token: 'TRUG', amount: 1n }), (e) => e.code === 'forbidden');
});
Then(/^checks that I have at least ([\d,]+) TRUgv$/, async function (n) {
	const marcus = await this.person('Marcus');
	const have = await this.balance({ type: 'person', id: this.me.id }, 'TRUG');
	await assert.rejects(send(this._db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: have + 1n }), (e) => e.code === 'insufficient_funds');
	assert.ok(num(n) > 0n);
});
Then('locks both wallets while it writes', async function () {
	// Sends in both directions at once never deadlock or lose money
	const marcus = await this.person('Marcus');
	await this.setBalance({ type: 'person', id: this.me.id }, 'TRUG', 50n);
	await this.setBalance({ type: 'person', id: marcus.id }, 'TRUG', 50n);
	await Promise.all(Array.from({ length: 10 }, (_, i) => (i % 2
		? send(this._db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: 3n })
		: send(this._db, { actorId: marcus.id, toHandle: 'kaleotest', token: 'TRUG', amount: 3n }))));
	assert.equal((await this.balance({ type: 'person', id: this.me.id }, 'TRUG')) + (await this.balance({ type: 'person', id: marcus.id }, 'TRUG')), 100n);
	assert.match(readFileSync('src/lib/server/ledger.js', 'utf8'), /for update/i);
});
Then('writes the entries and the new balances together', async function () {
	const r = (await runNightlyChecks(this._db, null)).results.find((c) => c.check === "each balance equals the sum of its wallet's entries");
	assert.ok(r.ok);
});
Then('if any step fails, nothing is written', async function () {
	const db = this._db;
	const n = (await db.query(`select count(*)::int as n from ledger_tx`)).rows[0].n;
	const have = await this.balance({ type: 'person', id: this.me.id }, 'TRUG');
	const marcus = await this.person('Marcus');
	await assert.rejects(postTransaction(db, {
		type: 'send', actorId: this.me.id, entries: [{ walletId: await ownerWalletId(db, 'person', this.me.id, 'main', 'TRUG'), amount: -1n }, { walletId: await ownerWalletId(db, 'person', marcus.id, 'main', 'TRUG'), amount: 1n }],
		within: async () => { throw new Error('a later step failed'); }
	}));
	assert.equal((await db.query(`select count(*)::int as n from ledger_tx`)).rows[0].n, n);
	assert.equal(await this.balance({ type: 'person', id: this.me.id }, 'TRUG'), have);
});

When(/^two requests to send ([\d,]+) TRUgv reach the server at the same moment$/, async function (n) {
	const marcus = await this.person('Marcus');
	this.acted = true;
	this.settled = await Promise.allSettled([1, 2].map(() => send(this._db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: num(n) })));
});
Then('one succeeds and the other is refused', function () {
	assert.deepEqual(this.settled.map((s) => s.status).sort(), ['fulfilled', 'rejected']);
	assert.equal(this.settled.find((s) => s.status === 'rejected').reason.code, 'insufficient_funds');
});

Given(/^my send of ([\d,]+) TRUgv reached the server$/, async function (n) {
	const marcus = await this.person('Marcus');
	await this.setBalance({ type: 'person', id: this.me.id }, 'TRUG', 1000n);
	this.first = await send(this._db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: num(n), idempotencyKey: 'send-7f3a' });
	this.amount = num(n);
});
When('the app sends the same request again because the network hiccuped', async function () {
	const marcus = await this.person('Marcus');
	this.acted = true;
	this.second = await send(this._db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: this.amount, idempotencyKey: 'send-7f3a' });
});
Then("the server recognizes the request's key and doesn't pay again", async function () {
	assert.equal(this.second.duplicate, true);
	assert.equal(this.second.tx.id, this.first.tx.id);
	assert.equal(await this.balance({ type: 'person', id: this.me.id }, 'TRUG'), 1000n - this.amount);
});

Then('the server refuses any transaction that would leave one of those wallets below zero', async function () {
	const db = await this.db();
	const church = await this.org('Grace Community Church');
	const business = await this.org('Kaino Boat Repair');
	const mint = await systemWalletId(db, 'mint', 'TRUG');
	for (const [type, id] of [['person', this.me.id], ['church', church.id], ['business', business.id]]) {
		const w = await ownerWalletId(db, type, id, 'main', 'TRUG');
		await assert.rejects(postTransaction(db, { type: 'test', entries: [{ walletId: w, amount: -1n }, { walletId: mint, amount: 1n }] }), (e) => e.code === 'insufficient_funds', type);
	}
});

Then(/^money leaves (.+) only when (.+) asks$/, async function (wallet, _who) {
	const db = await this.db();
	const marcus = await this.person('Marcus');
	const can = (actor, w) => canSpendFrom(db, actor, w);
	if (wallet === 'my wallets') {
		for (const t of ['TRUG', 'TRUT', 'TRUC']) {
			const w = await ownerWalletId(db, 'person', this.me.id, 'main', t);
			assert.equal(await can(this.me.id, w), true); assert.equal(await can(marcus.id, w), false);
		}
		return;
	}
	const orgCase = wallet.match(/^a (church|business)'s wallets$/);
	if (orgCase) {
		const o = await this.org(orgCase[1] === 'church' ? 'Grace Community Church' : 'Kaino Boat Repair');
		const w = await ownerWalletId(db, o.kind, o.id, 'main', 'TRUG');
		const roles = {};
		for (const role of ['admin', 'treasurer', 'moderator', 'member']) {
			const p = await this.person(`${role}person`, `${role}_${o.kind}`.slice(0, 20));
			await this.giveRole(o.name, p, role);
			roles[role] = await can(p.id, w);
		}
		assert.deepEqual(roles, { admin: true, treasurer: true, moderator: false, member: false });
		assert.equal(await can(marcus.id, w), false);
		return;
	}
	if (wallet === 'Mint') {
		await this.giveRole('Grace Community Church', this.me, 'admin');
		for (const t of ['TRUG', 'TRUT', 'TRUC']) assert.equal(await can(this.me.id, await systemWalletId(db, 'mint', t)), false);
		return;
	}
	return 'pending'; // groups, the Jubilee Supply's connected account, and the escrow rules aren't built yet
});

// ── Proof ──
Then('each transaction stores its own hash and the hash of the transaction before it', async function () {
	const db = await this.db();
	const marcus = await this.person('Marcus');
	await this.setBalance({ type: 'person', id: this.me.id }, 'TRUG', 30n);
	for (let i = 0; i < 3; i++) await send(db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: 1n });
	const rows = (await db.query(`select seq, hash, prev_hash from ledger_tx order by seq`)).rows;
	for (let i = 1; i < rows.length; i++) assert.equal(rows[i].prev_hash, rows[i - 1].hash, `tx ${rows[i].seq}`);
});
Then('the hash format is the same one file 21 describes', async function () {
	const rows = (await this._db.query(`select hash from ledger_tx`)).rows;
	assert.ok(rows.every((r) => /^[0-9a-f]{64}$/.test(r.hash)), 'SHA-256, as 64 hex characters');
	assert.equal((await verifyHashChain(this._db)).ok, true, 'recomputed from stored data alone');
});

// ── Nightly checks ──
const CHECK_NAMES = {
	"each token's entries add up to zero": "each token's entries add up to zero",
	"each balance equals the sum of its wallet's entries": "each balance equals the sum of its wallet's entries",
	'no token has been issued past its cap': 'no token has been issued past its cap',
	'the hash chain checks out from the first transaction to the last': 'the hash chain checks out from the first transaction to the last',
	"the TRUc issued in the ledger equals TRUc's total supply on BNB Smart Chain": 'TRUc total supply on chain equals TRUc issued in the ledger',
	'the TRUc in custody on BNB Smart Chain equals the total supply minus the Bridge wallet': 'TRUc in custody equals total supply minus the Bridge wallet'
};
Then(/^every night the server checks that (.+)$/, async function (check) {
	const name = CHECK_NAMES[check];
	if (!name) return 'pending'; // the escrow checks come with the storefront and boosts
	const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
	assert.ok(vercel.crons.some((c) => c.path === '/api/cron/ledger' && /^\d+ \d+ \* \* \*$/.test(c.schedule)), 'scheduled once a day');
	const cfg = /BNB/.test(check) ? (await this.chain()).cfg : null;
	this.checkCfg = cfg;
	const { results } = await runNightlyChecks(await this.db(), cfg);
	const r = results.find((x) => x.check === name);
	assert.ok(r, `no check named ${name}`);
	assert.equal(r.ok, true, JSON.stringify(r.detail));
});
Then("if the check fails, admins are alerted and TRUc withdrawals pause until it's fixed", async function () {
	const db = this._db;
	// Knock one balance out of step with its entries, as a bug might
	const w = await ownerWalletId(db, 'person', this.me.id, 'main', 'TRUG');
	await db.query(`update balances set amount = amount + 1 where wallet_id = $1`, [w]);
	const failed = await runNightlyChecks(db, this.checkCfg);
	assert.equal(failed.ok, false);
	assert.ok((await db.query(`select 1 from audit_log where action = 'ledger_check_failed'`)).rows.length, 'admins alerted');
	assert.ok(await withdrawalsPaused(db), 'withdrawals paused');
	const member = { id: this.me.id, idVerified: true, tradingOpen: true };
	await assert.rejects(requestWithdrawal(db, { reviewLimit: 10n ** 30n }, { account: member, toAddress: '0x000000000000000000000000000000000000dEaD', amount: 1n }), (e) => e.code === 'withdrawals_paused');
	await db.query(`update balances set amount = amount - 1 where wallet_id = $1`, [w]);
	assert.equal((await runNightlyChecks(db, this.checkCfg)).ok, true);
	assert.equal(await withdrawalsPaused(db), null, 'withdrawals resume once it passes');
});
