// Ledger rules from Gherkin file 30, run against a fresh in-memory Postgres
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization, setOrgRole } from '../src/lib/server/accounts.js';
import { postTransaction, ownerWalletId, systemWalletId, balancesFor, nightlyChecks, reverseTransaction, LedgerError } from '../src/lib/server/ledger.js';
import { send, payDailyGrants } from '../src/lib/server/money.js';
import { createPost, lovePost } from '../src/lib/server/posts.js';

let db, kaleo, marcus;
before(async () => {
	db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations());
	kaleo = (await signUp(db, { name: 'Kaleo Test', handle: 'kaleotest', email: 'kaleo@example.com', password: 'password123' })).accountId;
	marcus = (await signUp(db, { name: 'Marcus T.', handle: 'marcust', email: 'marcus@example.com', password: 'password123' })).accountId;
});
const bal = async (id, token) => BigInt((await balancesFor(db, 'person', id))[token].main.amount);
const fund = async (id, token, amount) => postTransaction(db, { type: 'test_fund', entries: [
	{ walletId: await systemWalletId(db, 'mint', token), amount: -amount }, { walletId: await ownerWalletId(db, 'person', id, 'main', token), amount }] });

test('the Jubilee Supply starts with 7,000,000 TRUc', async () => {
	const { rows } = await db.query(`select b.amount from wallets w join balances b on b.wallet_id = w.id where w.kind = 'jubilee_supply' and w.token = 'TRUC'`);
	assert.equal(rows[0].amount, '7000000000000000000');
});
test('a daily grant pays 10 TRUgv once a day', async () => {
	assert.deepEqual(await payDailyGrants(db, kaleo), { days: 1, amount: 10n });
	assert.equal(await payDailyGrants(db, kaleo), null);
	assert.equal(await bal(kaleo, 'TRUG'), 10n);
});
test('sending moves money and refuses overdrafts', async () => {
	await fund(kaleo, 'TRUG', 90n);
	await send(db, { actorId: kaleo, toHandle: '@marcust.tru', token: 'TRUG', amount: 30n });
	assert.equal(await bal(kaleo, 'TRUG'), 70n);
	assert.equal(await bal(marcus, 'TRUG'), 30n);
	await assert.rejects(send(db, { actorId: kaleo, toHandle: 'marcust', token: 'TRUG', amount: 1000n }), (e) => e.code === 'insufficient_funds');
	assert.equal(await bal(kaleo, 'TRUG'), 70n);
});
test('two sends at the same moment cannot overspend', async () => {
	await fund(marcus, 'TRUG', 70n); // marcus has 100
	const r = await Promise.allSettled([80n, 80n].map((a) => send(db, { actorId: marcus, toHandle: 'kaleotest', token: 'TRUG', amount: a })));
	assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
	assert.equal(await bal(marcus, 'TRUG'), 20n);
});
test('a repeated request pays once', async () => {
	const before = await bal(kaleo, 'TRUG');
	const a = await send(db, { actorId: kaleo, toHandle: 'marcust', token: 'TRUG', amount: 5n, idempotencyKey: 'req-1' });
	const b = await send(db, { actorId: kaleo, toHandle: 'marcust', token: 'TRUG', amount: 5n, idempotencyKey: 'req-1' });
	assert.equal(b.duplicate, true); assert.equal(a.tx.id, b.tx.id);
	assert.equal(await bal(kaleo, 'TRUG'), before - 5n);
});
test('unbalanced transactions and edits are refused by the database', async () => {
	await assert.rejects(postTransaction(db, { type: 'bad', entries: [
		{ walletId: await ownerWalletId(db, 'person', kaleo, 'main', 'TRUG'), amount: -1n },
		{ walletId: await ownerWalletId(db, 'person', marcus, 'main', 'TRUG'), amount: 2n }] }), (e) => e.code === 'unbalanced');
	await assert.rejects(db.query(`update ledger_entries set amount = 999`), /only grows/);
	await assert.rejects(db.query(`delete from ledger_tx`), /only grows/);
});
test('loves move TRUgv to the author; you cannot love your own post', async () => {
	const p = await createPost(db, { actorId: marcus, type: 'testimony', content: 'God is good!' });
	const before = await bal(marcus, 'TRUG');
	await lovePost(db, { actorId: kaleo, postId: p.id, amount: 5n });
	assert.equal(await bal(marcus, 'TRUG'), before + 5n);
	await assert.rejects(lovePost(db, { actorId: marcus, postId: p.id, amount: 1n }), (e) => e.code === 'own');
});
test('treasurers can move church money; moderators cannot', async () => {
	const church = await createOrganization(db, { kind: 'church', name: 'Grace Community Church', handle: 'gracechurch', creatorId: marcus });
	await setOrgRole(db, { byId: marcus, orgId: church, accountId: kaleo, role: 'treasurer' });
	await postTransaction(db, { type: 'test_fund', entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUG'), amount: -500n }, { walletId: await ownerWalletId(db, 'church', church, 'main', 'TRUG'), amount: 500n }] });
	await send(db, { actorId: kaleo, from: { type: 'church', id: church }, toHandle: 'marcust', token: 'TRUG', amount: 100n });
	await setOrgRole(db, { byId: marcus, orgId: church, accountId: kaleo, role: 'treasurer', remove: true });
	await setOrgRole(db, { byId: marcus, orgId: church, accountId: kaleo, role: 'moderator' });
	await assert.rejects(send(db, { actorId: kaleo, from: { type: 'church', id: church }, toHandle: 'marcust', token: 'TRUG', amount: 1n }), (e) => e.code === 'forbidden');
	await assert.rejects(setOrgRole(db, { byId: kaleo, orgId: church, accountId: kaleo, role: 'admin' }), (e) => e.code === 'forbidden');
});
test('corrections are new, linked transactions', async () => {
	const t = await send(db, { actorId: kaleo, toHandle: 'marcust', token: 'TRUG', amount: 2n });
	const before = await bal(kaleo, 'TRUG');
	const r = await reverseTransaction(db, t.tx.id);
	assert.equal(await bal(kaleo, 'TRUG'), before + 2n);
	const { rows } = await db.query(`select reverses_tx from ledger_tx where id = $1`, [r.tx.id]);
	assert.equal(rows[0].reverses_tx, t.tx.id);
});
test('TRUc beyond the cap cannot be issued', async () => {
	await assert.rejects(fund(kaleo, 'TRUC', 14_000_001n * 1_000_000_000_000n), (e) => e.code === 'cap_exceeded');
});
test('the nightly checks pass', async () => {
	for (const c of await nightlyChecks(db)) assert.ok(c.ok, c.check);
});
