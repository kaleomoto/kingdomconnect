// Business pages and storefronts: creating a business, items, escrowed purchases, disputes, dollar orders (file 10)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, setOrgRole, grantStaffRole } from '../src/lib/server/accounts.js';
import { postTransaction, systemWalletId, ownerWalletId, balancesFor, verifyHashChain } from '../src/lib/server/ledger.js';
import {
	acceptDelivery, addItem, buyItem, confirmPayment, createBusiness, deleteItem, disputeOrder, markPaid, parseDollars, parsePrices,
	releaseExpired, resolveDispute, storeItems, updateItem
} from '../src/lib/server/storefronts.js';

let db, n = 0;
const person = async (name) => {
	const handle = `s${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const shop = async (owner, name = 'Shop') => createBusiness(db, { creatorId: owner.id, name, handle: `b${++n}shop`, category: 'Automotive', city: 'Honolulu', region: 'HI', country: 'US' });
const give = async (type, id, token, amount) => postTransaction(db, {
	type: 'test_setup', memo: 'Test setup',
	entries: [{ walletId: await systemWalletId(db, token === 'TRUC' ? 'jubilee_supply' : 'mint', token), amount: -amount }, { walletId: await ownerWalletId(db, type, id, 'main', token), amount }]
});
const bal = async (type, id, token = 'TRUG') => BigInt((await balancesFor(db, type, id))[token].main.amount);
const escrow = async (token = 'TRUG') => BigInt((await db.query(`select amount from balances where wallet_id = $1`, [await systemWalletId(db, 'storefront_escrow', token)])).rows[0].amount);
const prices = (p) => ({ USD: null, TRUG: null, TRUT: null, TRUC: null, ...p });
const refused = (code) => (e) => e.code === code;

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('typed prices: dollars to cents, TRUtyu to TRUtys, and empty means not priced', () => {
	assert.equal(parseDollars('$80'), 8000n);
	assert.equal(parseDollars('80.5'), 8050n);
	assert.equal(parseDollars(''), null);
	assert.throws(() => parseDollars('80.555'), refused('price'));
	assert.throws(() => parseDollars('0'), refused('price'));
	assert.deepEqual(parsePrices({ usd: '', trug: '40,000', trut: '2.5', truc: '' }), { USD: null, TRUG: 40000n, TRUT: 2_500_000n, TRUC: null });
	assert.throws(() => parsePrices({ trug: '1.5' }), refused('price'));
});

test('a business page is its creator’s straight away; a taken username is refused', async () => {
	const me = await person('Kaleo');
	const id = await shop(me, 'Kaino Boat Repair');
	const { rows } = await db.query(`select o.kind, o.category, o.city, o.claimed, r.role from organizations o join org_roles r on r.org_id = o.id where o.id = $1`, [id]);
	assert.deepEqual(rows, [{ kind: 'business', category: 'Automotive', city: 'Honolulu', claimed: true, role: 'admin' }]);
	await assert.rejects(createBusiness(db, { creatorId: me.id, name: 'Copy', handle: me.handle, category: 'Automotive', city: 'Honolulu', region: 'HI', country: 'US' }), refused('handle'));
	await assert.rejects(createBusiness(db, { creatorId: me.id, name: 'No category', handle: 'nocat123', category: 'Spaceships', city: 'Honolulu', region: 'HI', country: 'US' }), refused('category'));
});

test('admins and moderators run the storefront; treasurers and members can’t; deleted items are gone', async () => {
	const [owner, mod, treasurer, member] = [await person('Owner'), await person('Mod'), await person('Treasurer'), await person('Member')];
	const id = await shop(owner);
	await setOrgRole(db, { byId: owner.id, orgId: id, accountId: mod.id, role: 'moderator' });
	await setOrgRole(db, { byId: owner.id, orgId: id, accountId: treasurer.id, role: 'treasurer' });
	const { id: itemId } = await addItem(db, { actorId: mod.id, orgId: id, name: 'Oil change', prices: prices({ USD: 4000n }), stock: '' });
	for (const who of [treasurer, member]) await assert.rejects(addItem(db, { actorId: who.id, orgId: id, name: 'X', prices: prices({ TRUG: 1n }) }), refused('forbidden'));
	await assert.rejects(addItem(db, { actorId: owner.id, orgId: id, name: 'Free', prices: prices({}) }), refused('price'));
	await assert.rejects(addItem(db, { actorId: owner.id, orgId: id, name: 'Bad photo', prices: prices({ TRUG: 1n }), photo: Buffer.from('not an image at all') }), refused('photo'));
	await updateItem(db, { actorId: owner.id, itemId, name: 'Oil change', prices: prices({ USD: 4500n, TRUC: 3n }), stock: '2' });
	assert.deepEqual((await storeItems(db, id)).map((i) => [i.prices.USD, i.prices.TRUC, i.stock]), [['4500', '3', 2]]);
	await deleteItem(db, { actorId: owner.id, itemId });
	assert.equal((await storeItems(db, id)).length, 0);
	await assert.rejects(buyItem(db, { actorId: member.id, itemId, currency: 'USD' }), refused('no_item'));
});

test('a TRUcoin purchase waits in escrow; accepting delivery releases it once', async () => {
	const [owner, buyer] = [await person('Seller'), await person('Buyer')];
	const id = await shop(owner);
	const { id: itemId } = await addItem(db, { actorId: owner.id, orgId: id, name: 'Hull cleaning', prices: prices({ TRUG: 40000n }), stock: 5 });
	await give('person', buyer.id, 'TRUG', 100000n);
	const e0 = await escrow();
	await assert.rejects(buyItem(db, { actorId: buyer.id, itemId, qty: 6, currency: 'TRUG' }), refused('no_stock'));
	await assert.rejects(buyItem(db, { actorId: buyer.id, itemId, currency: 'TRUC' }), refused('not_priced'));
	await assert.rejects(buyItem(db, { actorId: buyer.id, itemId, qty: 3, currency: 'TRUG' }), (e) => e.message === 'Not enough TRUgv in your wallet');
	assert.equal((await storeItems(db, id))[0].stock, 5, 'a refused purchase takes no stock');
	const r = await buyItem(db, { actorId: buyer.id, itemId, currency: 'TRUG' });
	assert.equal(r.message, '🛒 Paid 40000 TRUgv — held in escrow until you accept delivery');
	assert.equal(await bal('person', buyer.id), 60000n);
	assert.equal(await escrow(), e0 + 40000n);
	assert.equal(await bal('business', id), 0n);
	assert.equal((await storeItems(db, id))[0].stock, 4);
	await assert.rejects(acceptDelivery(db, { actorId: owner.id, orderId: r.orderId }), refused('forbidden'));
	assert.equal((await acceptDelivery(db, { actorId: buyer.id, orderId: r.orderId })).message, '✅ Delivery accepted — funds released to seller!');
	await assert.rejects(acceptDelivery(db, { actorId: buyer.id, orderId: r.orderId }), refused('state'));
	assert.equal(await bal('business', id), 40000n);
	assert.equal(await escrow(), e0);
	assert.ok((await verifyHashChain(db)).ok);
});

test('a business can’t buy from itself, but a treasurer can buy for another page', async () => {
	const [owner, other] = [await person('Owner2'), await person('Other')];
	const id = await shop(owner);
	const otherShop = await shop(other);
	await setOrgRole(db, { byId: other.id, orgId: otherShop, accountId: owner.id, role: 'treasurer' });
	const { id: itemId } = await addItem(db, { actorId: owner.id, orgId: id, name: 'Rope', prices: prices({ TRUG: 10n }) });
	await give('business', id, 'TRUG', 100n);
	await give('business', otherShop, 'TRUG', 100n);
	await assert.rejects(buyItem(db, { actorId: owner.id, from: { type: 'business', id }, itemId, currency: 'TRUG' }), refused('own_wallet'));
	const r = await buyItem(db, { actorId: owner.id, from: { type: 'business', id: otherShop }, itemId, currency: 'TRUG' });
	assert.equal(await bal('business', otherShop), 90n);
	// A dispute refunds the wallet that paid
	await disputeOrder(db, { actorId: owner.id, orderId: r.orderId, reason: 'Frayed' });
	const admin = await person('Staff');
	await grantStaffRole(db, { accountId: admin.id, role: 'admin' });
	assert.equal((await resolveDispute(db, { adminId: admin.id, orderId: r.orderId, resolution: 'refund' })).message, 'Refunded to buyer');
	assert.equal(await bal('business', otherShop), 100n);
	await assert.rejects(resolveDispute(db, { adminId: admin.id, orderId: r.orderId, resolution: 'release' }), refused('state'));
});

test('escrow releases itself after 7 days, unless disputed', async () => {
	const [owner, buyer] = [await person('Seller3'), await person('Buyer3')];
	const id = await shop(owner);
	const { id: itemId } = await addItem(db, { actorId: owner.id, orgId: id, name: 'Wax', prices: prices({ TRUT: 5_000_000n }) });
	await give('person', buyer.id, 'TRUT', 20_000_000n);
	const a = await buyItem(db, { actorId: buyer.id, itemId, currency: 'TRUT' });
	const b = await buyItem(db, { actorId: buyer.id, itemId, currency: 'TRUT' });
	assert.equal(a.message, '🛒 Paid 5 TRUtyu — held in escrow until you accept delivery');
	await disputeOrder(db, { actorId: buyer.id, orderId: b.orderId, reason: 'Wrong colour' });
	assert.deepEqual(await releaseExpired(db, Date.now() + 6 * 86_400_000), { released: 0 });
	assert.deepEqual(await releaseExpired(db, Date.now() + 7 * 86_400_000 + 60_000), { released: 1 });
	assert.equal(await bal('business', id, 'TRUT'), 5_000_000n);
	const status = async (oid) => (await db.query(`select status from store_orders where id = $1`, [oid])).rows[0].status;
	assert.equal(await status(a.orderId), 'released');
	assert.equal(await status(b.orderId), 'disputed');
});

test('a dollar order: placed, marked paid, confirmed by the seller, then delivered', async () => {
	const [owner, buyer] = [await person('Seller4'), await person('Buyer4')];
	const id = await shop(owner, 'Kaino');
	const { id: itemId } = await addItem(db, { actorId: owner.id, orgId: id, name: 'Hull cleaning', prices: prices({ USD: 8000n }), stock: 1 });
	const r = await buyItem(db, { actorId: buyer.id, itemId, currency: 'USD' });
	assert.equal(r.message, 'Order placed — pay Kaino $80.00 USD externally, then mark as paid.');
	await assert.rejects(buyItem(db, { actorId: buyer.id, itemId, currency: 'USD' }), refused('no_stock'));
	await assert.rejects(confirmPayment(db, { actorId: owner.id, orderId: r.orderId }), refused('state'));
	await assert.rejects(acceptDelivery(db, { actorId: buyer.id, orderId: r.orderId }), refused('state'));
	await markPaid(db, { actorId: buyer.id, orderId: r.orderId });
	await assert.rejects(confirmPayment(db, { actorId: buyer.id, orderId: r.orderId }), refused('forbidden'));
	assert.equal((await confirmPayment(db, { actorId: owner.id, orderId: r.orderId })).message, "Payment confirmed — awaiting buyer's delivery confirmation");
	await acceptDelivery(db, { actorId: buyer.id, orderId: r.orderId });
	assert.equal((await db.query(`select status from store_orders where id = $1`, [r.orderId])).rows[0].status, 'complete');
	assert.equal(await bal('business', id), 0n, 'no TRUcoin moves for dollars');
});
