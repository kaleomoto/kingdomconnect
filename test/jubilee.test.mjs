// The Jubilee Supply exchange and separate wallets (file 15): one-for-one minting under the TRUc cap,
// private keys that are never stored, connecting, and who may spend from what
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp } from '../src/lib/server/accounts.js';
import { canSpendFrom, mainWalletId, ownerWalletId, postTransaction, systemWalletId, verifyHashChain } from '../src/lib/server/ledger.js';
import { send } from '../src/lib/server/money.js';
import {
	exchangeTrutyu, exchangeMessage, trucRemaining, markExchangesIssued, newPrivateKey, exportWallet, connectWallet,
	disconnectWallet, connectedWallets, fundWallet, sendAllHome, systemWalletKey
} from '../src/lib/server/jubilee.js';
import { CAPS } from '../src/lib/units.js';

let db, n = 0;
const person = async (name) => {
	const handle = `j${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle };
};
const amount = async (walletId) => BigInt((await db.query(`select amount from balances where wallet_id = $1`, [walletId])).rows[0].amount);
const mine = async (p, token) => amount(await ownerWalletId(db, 'person', p.id, 'main', token));
const give = async (walletId, token, a) => postTransaction(db, { type: 'test_setup', entries: [{ walletId: await systemWalletId(db, token === 'TRUC' ? 'jubilee_supply' : 'mint', token), amount: -a }, { walletId, amount: a }] });

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('exchanging sends TRUtyu to the Jubilee Supply and mints the same TRUcys', async () => {
	const p = await person('Exchanger');
	await give(await ownerWalletId(db, 'person', p.id, 'main', 'TRUT'), 'TRUT', 600_000_000n);
	const jubilee = await systemWalletId(db, 'jubilee_supply', 'TRUT');
	const before = { left: await trucRemaining(db), jubilee: await amount(jubilee) };
	const r = await exchangeTrutyu(db, { accountId: p.id, trutyu: 500n });
	assert.deepEqual([r.taken, r.minted, r.capped], [500n, 500n, false]);
	assert.equal(exchangeMessage(r), '🏦 500 TRUtyu → Jubilee Supply · +500 TRUcys minted');
	assert.equal(await mine(p, 'TRUT'), 100_000_000n);
	assert.equal(await mine(p, 'TRUC'), 500n);
	assert.equal(await amount(jubilee) - before.jubilee, 500_000_000n);
	assert.equal(before.left - await trucRemaining(db), 500n);
	assert.equal((await verifyHashChain(db)).ok, true);
	await assert.rejects(exchangeTrutyu(db, { accountId: p.id, trutyu: 101n }), /Insufficient TRUtyu balance/);
	await assert.rejects(exchangeTrutyu(db, { accountId: p.id, trutyu: 0n }), /whole number/);
});

test('each exchange waits for the stewards, and are marked issued once', async () => {
	const waiting = BigInt((await db.query(`select coalesce(sum(trucys), 0)::text as s from jubilee_exchanges where chain_issued_at is null`)).rows[0].s);
	assert.ok(waiting >= 500n);
	assert.equal(await markExchangesIssued(db), waiting);
	assert.equal(await markExchangesIssued(db), 0n);
});

test('near the cap only what is left is minted, then nothing', async () => {
	const p = await person('Late');
	await give(await ownerWalletId(db, 'person', p.id, 'main', 'TRUT'), 'TRUT', 1_000_000_000n);
	const sink = await person('Sink');
	const want = (await trucRemaining(db)) - 300n;
	await postTransaction(db, { type: 'test_setup', entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUC'), amount: -want }, { walletId: await ownerWalletId(db, 'person', sink.id, 'main', 'TRUC'), amount: want }] });
	const r = await exchangeTrutyu(db, { accountId: p.id, trutyu: 500n });
	assert.deepEqual([r.taken, r.minted, r.capped], [300n, 300n, true]);
	assert.equal(exchangeMessage(r), '⚠ Supply cap hit — only 300 TRUcys minted (cap reached)');
	assert.equal(await mine(p, 'TRUT'), 700_000_000n);
	assert.equal(await trucRemaining(db), 0n);
	assert.equal(-(await amount(await systemWalletId(db, 'mint', 'TRUC'))), CAPS.TRUC);
	await assert.rejects(exchangeTrutyu(db, { accountId: p.id, trutyu: 1n }), /TRUcys supply cap reached — no more can be minted/);
});

test('private keys are 64 random letters and digits', () => {
	const keys = new Set(Array.from({ length: 50 }, newPrivateKey));
	assert.equal(keys.size, 50);
	for (const k of keys) assert.match(k, /^[A-Za-z0-9]{64}$/);
});

test('exporting keeps only hashes, and connecting needs the exact key and the password', async () => {
	const p = await person('Saver');
	await assert.rejects(exportWallet(db, { accountId: p.id, password: 'abc', confirm: 'abc' }), /at least 6 characters/);
	await assert.rejects(exportWallet(db, { accountId: p.id, password: 'secret12', confirm: 'secret13' }), /Passwords don't match/);
	const w = await exportWallet(db, { accountId: p.id, password: 'secret12', confirm: 'secret12' });
	const row = JSON.stringify((await db.query(`select * from cold_wallets where id = $1`, [w.id])).rows[0]);
	assert.ok(!row.includes(w.key) && !row.includes('secret12'));
	assert.match(w.address, /^[a-z0-9]{17}$/);
	assert.deepEqual(await connectedWallets(db, p.id), [], 'exporting does not connect it');
	const flipped = w.key.replace(/[A-Za-z]/, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()));
	await assert.rejects(connectWallet(db, { accountId: p.id, key: flipped, password: 'secret12' }), /Private key not found/);
	await assert.rejects(connectWallet(db, { accountId: p.id, key: w.key, password: 'wrong-one' }), /Incorrect password/);
	await connectWallet(db, { accountId: p.id, key: w.key, password: 'secret12' });
	await connectWallet(db, { accountId: p.id, key: w.key, password: 'secret12' }); // twice is fine
	const list = await connectedWallets(db, p.id);
	assert.equal(list.length, 1);
	assert.deepEqual(list[0].balances, { TRUG: '0', TRUT: '0', TRUC: '0' });
	await disconnectWallet(db, { accountId: p.id, coldId: w.id });
	assert.deepEqual(await connectedWallets(db, p.id), []);
});

test('a connected wallet is funded, spent from and emptied without merging', async () => {
	const p = await person('Owner');
	const friend = await person('Friend');
	const stranger = await person('Stranger');
	await give(await ownerWalletId(db, 'person', p.id, 'main', 'TRUG'), 'TRUG', 5000n);
	const w = await exportWallet(db, { accountId: p.id, password: 'secret12', confirm: 'secret12' });
	await assert.rejects(fundWallet(db, { accountId: p.id, coldId: w.id, token: 'TRUG', amount: 10n }), /Connect this wallet/);
	await connectWallet(db, { accountId: p.id, key: w.key, password: 'secret12' });
	await fundWallet(db, { accountId: p.id, coldId: w.id, token: 'TRUG', amount: 1000n });
	assert.equal(await mine(p, 'TRUG'), 4000n);
	assert.equal(await amount(await mainWalletId(db, 'cold', w.id, 'TRUG')), 1000n);
	await send(db, { actorId: p.id, from: { type: 'cold', id: w.id }, toHandle: friend.handle, token: 'TRUG', amount: 200n });
	assert.equal(await mine(friend, 'TRUG'), 200n);
	assert.equal(await mine(p, 'TRUG'), 4000n);
	await assert.rejects(send(db, { actorId: stranger.id, from: { type: 'cold', id: w.id }, toHandle: friend.handle, token: 'TRUG', amount: 1n }), /Connect this wallet/);
	await give(await mainWalletId(db, 'cold', w.id, 'TRUT'), 'TRUT', 7n);
	const moved = await sendAllHome(db, { accountId: p.id, coldId: w.id });
	assert.deepEqual(moved, { TRUG: 800n, TRUT: 7n });
	assert.equal(await mine(p, 'TRUG'), 4800n);
	await assert.rejects(sendAllHome(db, { accountId: p.id, coldId: w.id }), /empty/);
});

test('the Jubilee Supply connects with its key; the storefront escrow never does', async () => {
	const p = await person('Steward');
	const truc = await systemWalletId(db, 'jubilee_supply', 'TRUC');
	assert.equal(await canSpendFrom(db, p.id, truc), false);
	const key = await systemWalletKey(db, { password: 'steward-pass' });
	const jubilee = (await db.query(`select id from cold_wallets where system_kind = 'jubilee_supply'`)).rows[0];
	assert.equal(await mainWalletId(db, 'cold', jubilee.id, 'TRUC'), truc, 'its wallets are the system ones');
	assert.equal(await canSpendFrom(db, p.id, truc), false, 'a key alone is not a connection');
	await connectWallet(db, { accountId: p.id, key, password: 'steward-pass' });
	assert.equal(await canSpendFrom(db, p.id, truc), true);
	assert.equal((await connectedWallets(db, p.id))[0].name, 'Jubilee Supply');
	const again = await systemWalletKey(db, { password: 'steward-pass' });
	await assert.rejects(connectWallet(db, { accountId: p.id, key, password: 'steward-pass' }), /not found/, 'a new key replaces the old one');
	assert.notEqual(again, key);
	await assert.rejects(systemWalletKey(db, { kind: 'storefront_escrow', password: 'steward-pass' }), /never can/);
	assert.equal(await canSpendFrom(db, p.id, await systemWalletId(db, 'storefront_escrow', 'TRUG')), false);
});
