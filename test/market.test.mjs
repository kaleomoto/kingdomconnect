// The peer Market (file 16): exact prices, whole-TRUcys rounding, escrow, matching, swaps, dollar trades
// and who may trade
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp } from '../src/lib/server/accounts.js';
import { ownerWalletId, postTransaction, systemWalletId, nightlyChecks } from '../src/lib/server/ledger.js';
import {
	parsePrice, sellRound, buyRound, tokenTotal, tradingBlock, usdPrices, placeSell, placeBuy, buyListing, sellIntoBuy,
	cancelOrder, markPaymentSent, confirmPayment, orderBook
} from '../src/lib/server/market.js';

let db, n = 0;
const SCALE = { TRUG: 1n, TRUT: 1_000_000n, TRUC: 1n };
const trader = async (name) => {
	const handle = `m${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	await db.query(`update accounts set id_verified = true, trading_open = true where id = $1`, [accountId]);
	return { id: accountId, idVerified: true, tradingOpen: true };
};
const wallet = (p, t) => ownerWalletId(db, 'person', p.id, 'main', t);
const has = async (p, t) => BigInt((await db.query(`select amount from balances where wallet_id = $1`, [await wallet(p, t)])).rows[0].amount) / SCALE[t];
const give = async (p, t, whole) => postTransaction(db, { type: 'test_setup', entries: [{ walletId: await systemWalletId(db, t === 'TRUC' ? 'jubilee_supply' : 'mint', t), amount: -whole * SCALE[t] }, { walletId: await wallet(p, t), amount: whole * SCALE[t] }] });
const escrowOf = async (t) => BigInt((await db.query(`select amount from balances where wallet_id = $1`, [await systemWalletId(db, 'market_escrow', t)])).rows[0].amount) / SCALE[t];

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('prices are exact fractions', () => {
	assert.deepEqual(parsePrice('$0.020'), { text: '0.02', num: 1n, den: 50n });
	assert.deepEqual(parsePrice('2'), { text: '2', num: 2n, den: 1n });
	assert.equal(parsePrice('0'), null);
	assert.equal(parsePrice('-1'), null);
	assert.equal(parsePrice('abc'), null);
	assert.equal(tokenTotal('TRUG', parsePrice('0.5'), 1000n), 500n);
	assert.equal(tokenTotal('TRUG', parsePrice('0.4'), 1n), 0n);
	assert.equal(tokenTotal('TRUC', parsePrice('0.4'), 6n), 2n, 'TRUcys never round up');
});

test('trades paid in TRUcys settle in whole TRUcys', () => {
	const p = parsePrice('0.4');
	assert.deepEqual([sellRound(6n, p, 100n).qty, sellRound(6n, p, 100n).pay], [8n, 3n]);
	assert.deepEqual([sellRound(6n, p, 6n).qty, sellRound(6n, p, 6n).pay], [5n, 2n]);
	assert.deepEqual([sellRound(2n, p, 2n).qty, sellRound(2n, p, 2n).needQty], [0n, 3n]);
	assert.deepEqual([sellRound(5n, p).qty, sellRound(5n, p).pay], [5n, 2n], 'already whole');
	assert.deepEqual([buyRound(19n, p).qty, buyRound(19n, p).pay], [20n, 8n]);
	assert.deepEqual([buyRound(10n, p).qty, buyRound(10n, p).pay], [10n, 4n]);
});

test('only verified members where trading is open can trade', async () => {
	const p = await trader('Locked');
	assert.equal(await tradingBlock(db, { id: p.id, idVerified: false }), "🔒 Trading isn't available until you verify your ID");
	await db.query(`update accounts set id_country = 'US', id_region = 'TX' where id = $1`, [p.id]);
	assert.equal(await tradingBlock(db, { id: p.id, idVerified: true, tradingOpen: false }), "🔒 Trading isn't available in Texas");
	await db.query(`update accounts set id_country = 'CA', id_region = 'ON' where id = $1`, [p.id]);
	assert.equal(await tradingBlock(db, { id: p.id, idVerified: true, tradingOpen: false }), "🔒 Trading isn't available in Canada");
	await assert.rejects(placeSell(db, { account: { id: p.id, idVerified: false }, token: 'TRUT', payIn: 'USD', price: '1', qty: 1n }), /verify your ID/);
	assert.equal(await tradingBlock(db, p), null);
});

test('a listing holds the tokens in escrow; cancelling returns them', async () => {
	const s = await trader('Seller');
	await give(s, 'TRUT', 1000n);
	await assert.rejects(placeSell(db, { account: s, token: 'TRUT', payIn: 'USD', price: '0.02', qty: 1001n }), /Insufficient TRUtyu/);
	const r = await placeSell(db, { account: s, token: 'TRUT', payIn: 'USD', price: '0.02', qty: 500n });
	assert.equal(r.message, 'Sell order placed');
	assert.equal(await has(s, 'TRUT'), 500n);
	assert.equal(await escrowOf('TRUT'), 500n);
	const book = await orderBook(db, 'TRUT', s.id);
	assert.deepEqual(book.sells.map((o) => [o.qty, o.price, o.total, o.mine]), [['500', '0.02', '10.00', true]]);
	const c = await cancelOrder(db, { account: s, orderId: r.orderId });
	assert.equal(c.message, 'Listing cancelled');
	assert.equal(await has(s, 'TRUT'), 1000n);
	await assert.rejects(cancelOrder(db, { account: s, orderId: r.orderId }), /no longer open/);
});

test('swaps settle at once and re-price the token through what it was paid in', async () => {
	const s = await trader('Swapper');
	const b = await trader('Buyer');
	await give(s, 'TRUT', 100n);
	await give(b, 'TRUG', 50n);
	const l = await placeSell(db, { account: s, token: 'TRUT', payIn: 'TRUG', price: '0.5', qty: 100n });
	await assert.rejects(buyListing(db, { account: s, orderId: l.orderId }), /your own listing/);
	const r = await buyListing(db, { account: b, orderId: l.orderId });
	assert.equal(r.message, '✓ Swapped 50 TRUgv → 100 TRUtyu!');
	assert.deepEqual([await has(b, 'TRUT'), await has(b, 'TRUG'), await has(s, 'TRUG')], [100n, 0n, 50n]);
	assert.equal((await usdPrices(db)).TRUT, '0.001', '0.5 TRUgv × $0.002');
	await assert.rejects(buyListing(db, { account: b, orderId: l.orderId }), /no longer available/);
});

test('dollar trades release the tokens only when the seller confirms', async () => {
	const s = await trader('DollarSeller');
	const b = await trader('DollarBuyer');
	await give(s, 'TRUT', 1000n);
	const l = await placeSell(db, { account: s, token: 'TRUT', payIn: 'USD', price: '0.02', qty: 1000n });
	const r = await buyListing(db, { account: b, orderId: l.orderId });
	assert.equal(r.message, 'Payment marked — awaiting seller confirmation');
	assert.equal(await has(b, 'TRUT'), 0n);
	await assert.rejects(confirmPayment(db, { account: b, tradeId: r.tradeId }), /isn’t waiting for you/);
	const c = await confirmPayment(db, { account: s, tradeId: r.tradeId });
	assert.equal(c.message, 'Payment confirmed — tokens released to the buyer');
	assert.equal(await has(b, 'TRUT'), 1000n);
	assert.equal((await usdPrices(db)).TRUT, '0.02');
});

test('a sell order meeting a dollar buy order waits for the buyer to pay', async () => {
	const b = await trader('Bidder');
	const s = await trader('Lister');
	await placeBuy(db, { account: b, token: 'TRUC', payIn: 'USD', price: '1.5', qty: 200n });
	await give(s, 'TRUC', 500n);
	const r = await placeSell(db, { account: s, token: 'TRUC', payIn: 'USD', price: '1.5', qty: 500n });
	assert.equal(r.pending, 200n);
	assert.equal(r.listed, 300n);
	const t = (await db.query(`select id from market_trades where buyer_id = $1`, [b.id])).rows[0];
	await markPaymentSent(db, { account: b, tradeId: t.id });
	await confirmPayment(db, { account: s, tradeId: t.id });
	assert.equal(await has(b, 'TRUC'), 200n);
});

test('buy orders hold the payment, fill whole listings first and refund on cancel', async () => {
	const s = await trader('Ask');
	const b = await trader('Bid');
	await give(s, 'TRUT', 1000n);
	await placeSell(db, { account: s, token: 'TRUT', payIn: 'TRUG', price: '2', qty: 1000n });
	await give(b, 'TRUG', 10_000n);
	await assert.rejects(placeBuy(db, { account: b, token: 'TRUT', payIn: 'TRUG', price: '0.4', qty: 1n }), /Order total is too small/);
	await assert.rejects(placeBuy(db, { account: b, token: 'TRUT', payIn: 'TRUG', price: '100', qty: 1000n }), /Insufficient TRUgv/);
	const r = await placeBuy(db, { account: b, token: 'TRUT', payIn: 'TRUG', price: '2', qty: 2000n });
	assert.equal(r.message, '✓ Bought 1000 TRUtyu instantly · buy order placed for the rest');
	assert.deepEqual([r.got, r.escrow], [1000n, 2000n]);
	assert.deepEqual([await has(b, 'TRUG'), await has(b, 'TRUT'), await has(s, 'TRUG')], [6000n, 1000n, 2000n]);
	const c = await cancelOrder(db, { account: b, orderId: r.orderId });
	assert.equal(c.message, 'Buy order cancelled');
	assert.equal(await has(b, 'TRUG'), 8000n);
});

test('selling into a buy order pays from its escrow, in whole TRUcys when paid in TRUcys', async () => {
	const b = await trader('Wants');
	await give(b, 'TRUC', 40n);
	const o = await placeBuy(db, { account: b, token: 'TRUT', payIn: 'TRUC', price: '0.4', qty: 100n });
	assert.equal(o.escrow, 40n);
	const s = await trader('Has');
	await give(s, 'TRUT', 6n);
	await assert.rejects(sellIntoBuy(db, { account: s, orderId: o.orderId, qty: 7n }), /Insufficient TRUtyu/);
	const r = await sellIntoBuy(db, { account: s, orderId: o.orderId, qty: 6n });
	assert.deepEqual([r.sold, r.received], [5n, 2n]);
	assert.equal(r.message, '✓ Sold 5 TRUtyu → 2 TRUcys');
	assert.deepEqual([await has(s, 'TRUT'), await has(s, 'TRUC'), await has(b, 'TRUT')], [1n, 2n, 5n]);
	await assert.rejects(sellIntoBuy(db, { account: s, orderId: o.orderId, qty: 1n }), /sell at least 3 TRUtyu to get 1 TRUcys/);
	const left = (await db.query(`select remaining::text, escrow::text from market_orders where id = $1`, [o.orderId])).rows[0];
	assert.deepEqual(left, { remaining: '95', escrow: '38' });
});

test('the ledger still balances after all of it', async () => {
	for (const c of await nightlyChecks(db)) assert.equal(c.ok, true, c.check);
});
