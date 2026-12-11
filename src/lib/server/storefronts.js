// Business pages and storefronts (Gherkin file 10).
// Anyone can start a business page and runs it straight away. Its storefront sells items priced in any
// mix of dollars, TRUgv, TRUtyu and TRUcys. A TRUcoin purchase goes into the Storefront Escrow system
// wallet, not the business, and stays there until the buyer accepts delivery, a Kingdom Connect admin
// settles a dispute, or 7 days pass. Dollar purchases are paid outside the app and confirmed by both sides.
import { randomUUID } from 'node:crypto';
import { textIsClean } from '../wordfilter.js';
import { createOrganization, hasStaffRole } from './accounts.js';
import { LedgerError, balancesFor, canSpendFrom, historyFor, ownerWalletId, postTransaction, systemWalletId } from './ledger.js';
import { checkLocation } from './match.js';
import { sendNotice } from './messages.js';
import { photoType } from './posts.js';
import { TOKENS, formatEntry, parseEntry } from '../units.js';

export class StoreError extends Error {
	/** @param {string} code @param {string} message */
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

export const ESCROW_DAYS = 7;
export const CATEGORIES = [
	'Restaurant & Food', 'Retail & Goods', 'Trades & Home Services', 'Beauty & Personal Care', 'Health & Wellness',
	'Professional Services', 'Automotive', 'Creative & Design', 'Technology', 'Education & Tutoring',
	'Events & Entertainment', 'Other'
];
/** The words members see (from the prototype) */
export const STORE_TEXT = {
	notPriced: "This item isn't priced in that currency",
	noStock: 'Not enough stock',
	ownWallet: "You're spending from this business's own wallet — switch wallets to buy",
	accepted: '✅ Delivery accepted — funds released to seller!',
	completed: '✅ Delivery confirmed — order complete!',
	disputed: '⚠ Dispute filed — Kingdom Connect Admin will review',
	markedPaid: 'Marked as paid — waiting on seller to confirm receipt',
	confirmed: "Payment confirmed — awaiting buyer's delivery confirmation",
	released: 'Released to seller',
	refunded: 'Refunded to buyer',
	removed: 'Item removed from storefront'
};
export const CURRENCIES = ['USD', 'TRUG', 'TRUT', 'TRUC'];
const PRICE_COL = { USD: 'price_usd', TRUG: 'price_trug', TRUT: 'price_trut', TRUC: 'price_truc' };
const UNIT_WORD = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys' };

/** "$80.00" from cents */
export const dollars = (cents) => `$${(Number(cents) / 100).toFixed(2)}`;
/** An amount the way the order messages write it: "40000 TRUgv" */
const plainAmount = (token, amount) => formatEntry(token, amount).replace(/,/g, '');
/** "80", "80.5" or "$80.00" → cents; null when empty */
export function parseDollars(text) {
	const s = String(text ?? '').trim().replace(/^\$/, '').replace(/,/g, '');
	if (!s) return null;
	if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new StoreError('price', 'Enter a dollar price like 80 or 80.50');
	const [w, f = ''] = s.split('.');
	const cents = BigInt(w) * 100n + BigInt((f + '00').slice(0, 2));
	if (cents <= 0n) throw new StoreError('price', 'Prices must be above zero');
	return cents;
}
/** A TRUcoin price typed in its entry unit; null when empty */
function parseCoins(token, text) {
	const s = String(text ?? '').trim();
	if (!s) return null;
	const v = parseEntry(token, s);
	if (!v) throw new StoreError('price', `Enter a ${UNIT_WORD[token]} price above zero${token === 'TRUT' ? '' : ' (whole numbers)'}`);
	return v;
}
/** Typed prices → stored prices: { USD, TRUG, TRUT, TRUC }, each a bigint or null */
export function parsePrices({ usd, trug, trut, truc }) {
	return { USD: parseDollars(usd), TRUG: parseCoins('TRUG', trug), TRUT: parseCoins('TRUT', trut), TRUC: parseCoins('TRUC', truc) };
}

async function rolesIn(q, accountId, orgId) {
	return (await q.query(`select role from org_roles where org_id = $1 and account_id = $2`, [orgId, accountId])).rows.map((r) => r.role);
}
async function business(q, orgId) {
	const b = (await q.query(`select id, name, kind from organizations where id = $1 and kind = 'business' and deleted_at is null`, [orgId])).rows[0];
	if (!b) throw new StoreError('no_business', 'That business page no longer exists');
	return b;
}
/** Admins and moderators run the storefront */
async function mustEdit(q, actorId, orgId) {
	const r = await rolesIn(q, actorId, orgId);
	if (!r.includes('admin') && !r.includes('moderator')) throw new StoreError('forbidden', 'Only the business’s admins and moderators can change its storefront');
}

// ── Creating a business ──

/**
 * Start a business page. The creator is its admin straight away: no claim or verification. Its username
 * follows the same rules as everyone's and must be free.
 */
export async function createBusiness(db, { creatorId, name, handle, category, website = '', address = '', city, region, country, description = '' }) {
	name = String(name || '').trim();
	if (!name || name.length > 80) throw new StoreError('name', 'Enter the business’s name');
	if (!CATEGORIES.includes(category)) throw new StoreError('category', 'Pick a category');
	website = String(website || '').trim();
	if (website && (website.length < 3 || website.length > 200)) throw new StoreError('website', 'That website doesn’t look right');
	address = String(address || '').trim().slice(0, 200);
	description = String(description || '').trim();
	if (description.length > 2000) throw new StoreError('description', 'Use up to 2,000 characters');
	if (!textIsClean(address, description, website)) throw new StoreError('filtered', 'Please reword that — Kingdom Connect doesn’t allow profanity or slurs.');
	const place = checkLocation({ city, region, country });
	const id = await createOrganization(db, { kind: 'business', name, handle, creatorId });
	await db.query(
		`update organizations set category = $2, website = $3, address = $4, description = $5, city = $6, region = $7, country = $8 where id = $1`,
		[id, category, website || null, address || null, description || null, place.city, place.region, place.country]);
	await db.query(`insert into audit_log (actor_id, action, detail) values ($1, 'create_business', $2)`, [creatorId, JSON.stringify({ orgId: id })]);
	return id;
}

// ── Store items ──

function checkItem({ name, description = '', prices, stock }) {
	name = String(name || '').trim();
	if (!name || name.length > 80) throw new StoreError('name', 'Give the item a name');
	description = String(description || '').trim();
	if (description.length > 1000) throw new StoreError('description', 'Use up to 1,000 characters');
	if (!textIsClean(name, description)) throw new StoreError('filtered', 'Please reword that — Kingdom Connect doesn’t allow profanity or slurs.');
	if (!CURRENCIES.some((c) => prices[c] != null)) throw new StoreError('price', 'Give the item at least one price');
	let s = null;
	if (stock !== null && stock !== undefined && String(stock).trim() !== '') {
		if (!/^\d+$/.test(String(stock).trim()) || Number(stock) > 1_000_000) throw new StoreError('stock', 'Stock must be a whole number (or leave it empty for unlimited)');
		s = Number(stock);
	}
	return { name, description, stock: s };
}
function checkPhoto(photo) {
	if (!photo) return null;
	const bytes = Buffer.from(photo);
	if (bytes.length >= 4 * 1024 * 1024) throw new StoreError('photo', 'Photos must be under 4 MB');
	const mime = photoType(bytes);
	if (!mime) throw new StoreError('photo', 'Photos must be a JPEG, PNG, WebP or GIF');
	return { bytes, mime };
}

/** Add an item. `prices` holds stored amounts (cents, TRUgv, TRUtys, TRUcys) or null; no stock means unlimited. */
export async function addItem(db, { actorId, orgId, name, description = '', prices, stock = null, photo = null }) {
	await business(db, orgId);
	await mustEdit(db, actorId, orgId);
	const it = checkItem({ name, description, prices, stock });
	const p = checkPhoto(photo);
	const { rows } = await db.query(
		`insert into store_items (org_id, name, description, price_usd, price_trug, price_trut, price_truc, stock, photo, photo_mime, photo_version)
		 values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
		[orgId, it.name, it.description, ...CURRENCIES.map((c) => prices[c]?.toString() ?? null), it.stock, p?.bytes ?? null, p?.mime ?? null, p ? 1 : 0]);
	return { id: rows[0].id, message: `✓ "${it.name}" added to storefront!` };
}

/** Change an item's name, prices, stock or photo (a missing photo keeps the old one) */
export async function updateItem(db, { actorId, itemId, name, description = '', prices, stock = null, photo = null }) {
	const item = (await db.query(`select org_id from store_items where id = $1 and deleted_at is null`, [itemId])).rows[0];
	if (!item) throw new StoreError('no_item', 'That item is no longer for sale');
	await mustEdit(db, actorId, item.org_id);
	const it = checkItem({ name, description, prices, stock });
	const p = checkPhoto(photo);
	await db.query(
		`update store_items set name = $2, description = $3, price_usd = $4, price_trug = $5, price_trut = $6, price_truc = $7, stock = $8
		 ${p ? ', photo = $9, photo_mime = $10, photo_version = photo_version + 1' : ''} where id = $1`,
		[itemId, it.name, it.description, ...CURRENCIES.map((c) => prices[c]?.toString() ?? null), it.stock, ...(p ? [p.bytes, p.mime] : [])]);
	return { message: `✓ "${it.name}" updated` };
}

/** Take an item off the storefront. Past orders keep their record of it. */
export async function deleteItem(db, { actorId, itemId }) {
	const item = (await db.query(`select org_id from store_items where id = $1 and deleted_at is null`, [itemId])).rows[0];
	if (!item) throw new StoreError('no_item', 'That item is no longer for sale');
	await mustEdit(db, actorId, item.org_id);
	await db.query(`update store_items set deleted_at = now() where id = $1`, [itemId]);
	return { message: STORE_TEXT.removed };
}

const itemRow = (r) => ({
	id: r.id, name: r.name, description: r.description, stock: r.stock == null ? null : Number(r.stock),
	prices: { USD: r.price_usd, TRUG: r.price_trug, TRUT: r.price_trut, TRUC: r.price_truc },
	photo: r.has_photo ? `/store-photo/${r.id}?v=${r.photo_version}` : null
});
/** The items a business sells now, newest first */
export async function storeItems(db, orgId) {
	const { rows } = await db.query(
		`select id, name, description, price_usd::text, price_trug::text, price_trut::text, price_truc::text, stock, photo is not null as has_photo, photo_version
		 from store_items where org_id = $1 and deleted_at is null order by created_at desc`, [orgId]);
	return rows.map(itemRow);
}
export async function itemPhoto(db, itemId) {
	const r = (await db.query(`select photo, photo_mime from store_items where id = $1 and photo is not null and deleted_at is null`, [itemId])).rows[0];
	return r ? { bytes: r.photo, mime: r.photo_mime } : null;
}

// ── Buying ──

async function noticeTeam(db, orgId, body, roles = ['admin', 'treasurer']) {
	const { rows } = await db.query(`select distinct account_id from org_roles where org_id = $1 and role = any($2::text[])`, [orgId, roles]);
	for (const r of rows) await sendNotice(db, { toId: r.account_id, body });
}

/**
 * Buy an item. `from` is the wallet paying: the member's own, or a church or business they're an admin
 * or treasurer of, but never the selling business itself. TRUcoin goes into the Storefront Escrow;
 * a dollar order only records what's owed.
 */
export async function buyItem(db, { actorId, from = { type: 'person', id: actorId }, itemId, qty = 1, currency }) {
	const item = (await db.query(
		`select i.*, o.name as biz_name from store_items i join organizations o on o.id = i.org_id and o.deleted_at is null
		 where i.id = $1 and i.deleted_at is null`, [itemId])).rows[0];
	if (!item) throw new StoreError('no_item', 'That item is no longer for sale');
	if (!CURRENCIES.includes(currency) || item[PRICE_COL[currency]] == null) throw new StoreError('not_priced', STORE_TEXT.notPriced);
	qty = Number(qty);
	if (!Number.isInteger(qty) || qty < 1 || qty > 1000) throw new StoreError('qty', 'Choose how many to buy');
	if (item.stock != null && Number(item.stock) < qty) throw new StoreError('no_stock', STORE_TEXT.noStock);
	if (from.type === 'business' && from.id === item.org_id) throw new StoreError('own_wallet', STORE_TEXT.ownWallet);
	const unit = BigInt(item[PRICE_COL[currency]]);
	const total = unit * BigInt(qty);
	const orderId = randomUUID();

	/** Inside the same database transaction: take the stock (checked again under a lock) and write the order */
	const place = async (q, status) => {
		const left = (await q.query(`select stock from store_items where id = $1 for update`, [itemId])).rows[0];
		if (left.stock != null && Number(left.stock) < qty) throw new StoreError('no_stock', STORE_TEXT.noStock);
		if (left.stock != null) await q.query(`update store_items set stock = stock - $2 where id = $1`, [itemId, qty]);
		await q.query(
			`insert into store_orders (id, item_id, org_id, buyer_id, payer_type, payer_id, item_name, qty, currency, unit_price, total, status)
			 values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
			[orderId, itemId, item.org_id, actorId, from.type, from.id, item.name, qty, currency, unit.toString(), total.toString(), status]);
	};

	if (currency === 'USD') {
		if (from.type !== 'person' && !(await canSpendFrom(db, actorId, await ownerWalletId(db, from.type, from.id, 'main', 'TRUG')))) {
			throw new StoreError('forbidden', "You can't buy for that page");
		}
		await db.transaction((q) => place(q, 'awaiting_usd_payment'));
		await noticeTeam(db, item.org_id, `🛒 New dollar order: ${qty} × "${item.name}" for ${dollars(total)} USD. Confirm in your storefront once the payment arrives.`);
		return { orderId, status: 'awaiting_usd_payment', message: `Order placed — pay ${item.biz_name} ${dollars(total)} USD externally, then mark as paid.` };
	}

	const payer = await ownerWalletId(db, from.type, from.id, 'main', currency);
	if (!(await canSpendFrom(db, actorId, payer))) throw new StoreError('forbidden', "You can't spend from that wallet");
	try {
		await postTransaction(db, {
			type: 'store_purchase', actorId, memo: `Bought ${qty} × ${item.name} from ${item.biz_name} (held in escrow)`,
			ref: { type: 'store_order', id: orderId },
			entries: [{ walletId: payer, amount: -total }, { walletId: await systemWalletId(db, 'storefront_escrow', currency), amount: total }],
			within: (q) => place(q, 'escrowed')
		});
	} catch (e) {
		if (e instanceof LedgerError && e.code === 'insufficient_funds') throw new StoreError('insufficient_funds', `Not enough ${UNIT_WORD[currency]} in your wallet`);
		throw e;
	}
	await noticeTeam(db, item.org_id, `🛒 New order: ${qty} × "${item.name}" for ${plainAmount(currency, total)}, held in escrow until the buyer accepts delivery.`);
	return { orderId, status: 'escrowed', message: `🛒 Paid ${plainAmount(currency, total)} — held in escrow until you accept delivery` };
}

// ── After the purchase ──

async function orderFor(q, orderId, lock = false) {
	const o = (await q.query(`select * from store_orders where id = $1 ${lock ? 'for update' : ''}`, [orderId])).rows[0];
	if (!o) throw new StoreError('no_order', 'No such order');
	return o;
}
const mustBuy = (o, actorId) => { if (o.buyer_id !== actorId) throw new StoreError('forbidden', 'Only the buyer can do that'); };

/** Move an escrowed order's money to the seller or back to the payer, and mark it, in one transaction */
async function settle(db, o, { to, actorId, status, memo }) {
	const escrow = await systemWalletId(db, 'storefront_escrow', o.currency);
	const dest = to === 'seller' ? await ownerWalletId(db, 'business', o.org_id, 'main', o.currency) : await ownerWalletId(db, o.payer_type, o.payer_id, 'main', o.currency);
	const from = to === 'seller' ? ['escrowed', 'disputed'] : ['disputed'];
	return postTransaction(db, {
		type: to === 'seller' ? 'store_release' : 'store_refund', actorId, memo, ref: { type: 'store_order', id: o.id },
		idempotencyKey: `store-settle:${o.id}`,
		entries: [{ walletId: escrow, amount: -BigInt(o.total) }, { walletId: dest, amount: BigInt(o.total) }],
		within: async (q) => {
			const { rows } = await q.query(
				`update store_orders set status = $2, updated_at = now(), resolved_at = now(), resolved_by = $3
				 where id = $1 and status = any($4::text[]) returning id`, [o.id, status, actorId, from]);
			if (!rows.length) throw new StoreError('settled', 'That order has already been settled');
		}
	});
}

/** The buyer accepts delivery: escrowed TRUcoin goes to the business; a dollar order is complete */
export async function acceptDelivery(db, { actorId, orderId }) {
	const o = await orderFor(db, orderId);
	mustBuy(o, actorId);
	if (o.status === 'awaiting_delivery') {
		const { rows } = await db.query(`update store_orders set status = 'complete', updated_at = now(), resolved_at = now() where id = $1 and status = 'awaiting_delivery' returning id`, [orderId]);
		if (!rows.length) throw new StoreError('state', 'That order has already moved on');
		return { message: STORE_TEXT.completed };
	}
	if (o.status !== 'escrowed') throw new StoreError('state', o.status === 'disputed' ? 'This order is in dispute — Kingdom Connect Admin will decide it' : 'That order can’t be accepted now');
	await settle(db, o, { to: 'seller', actorId, status: 'released', memo: `Delivery accepted: ${o.qty} × ${o.item_name}` });
	return { message: STORE_TEXT.accepted };
}

/** The buyer disputes an escrowed order; the money stays in escrow for Kingdom Connect Admin */
export async function disputeOrder(db, { actorId, orderId, reason }) {
	reason = String(reason || '').trim();
	if (!reason) throw new StoreError('reason', 'Tell us what went wrong');
	if (reason.length > 1000) throw new StoreError('reason', 'Use up to 1,000 characters');
	if (!textIsClean(reason)) throw new StoreError('filtered', 'Please reword that — Kingdom Connect doesn’t allow profanity or slurs.');
	const o = await orderFor(db, orderId);
	mustBuy(o, actorId);
	const { rows } = await db.query(
		`update store_orders set status = 'disputed', dispute_reason = $2, updated_at = now() where id = $1 and status = 'escrowed' returning id`, [orderId, reason]);
	if (!rows.length) throw new StoreError('state', 'Only orders held in escrow can be disputed');
	await noticeTeam(db, o.org_id, `⚠ A buyer disputed their order of "${o.item_name}". Kingdom Connect Admin will review it; the money stays in escrow until then.`);
	return { message: STORE_TEXT.disputed };
}

/** A Kingdom Connect admin settles a dispute: release to the seller, or refund the buyer */
export async function resolveDispute(db, { adminId, orderId, resolution }) {
	if (!(await hasStaffRole(db, adminId, 'admin'))) throw new StoreError('forbidden', 'Only Kingdom Connect admins can settle disputes');
	if (!['release', 'refund'].includes(resolution)) throw new StoreError('resolution', 'Choose release or refund');
	const o = await orderFor(db, orderId);
	if (o.status !== 'disputed') throw new StoreError('state', 'That order isn’t in dispute');
	const release = resolution === 'release';
	await settle(db, o, { to: release ? 'seller' : 'buyer', actorId: adminId, status: release ? 'released' : 'refunded', memo: release ? `Dispute settled for the seller: ${o.item_name}` : `Dispute refunded: ${o.item_name}` });
	await sendNotice(db, { toId: o.buyer_id, body: release ? `Your dispute over "${o.item_name}" was reviewed and the payment was released to the seller.` : `Your dispute over "${o.item_name}" was reviewed and you were refunded ${plainAmount(o.currency, BigInt(o.total))}.` });
	return { message: release ? STORE_TEXT.released : STORE_TEXT.refunded };
}

/** The buyer says they've paid a dollar order outside the app */
export async function markPaid(db, { actorId, orderId }) {
	const o = await orderFor(db, orderId);
	mustBuy(o, actorId);
	const { rows } = await db.query(`update store_orders set status = 'pending_seller_confirmation', updated_at = now() where id = $1 and status = 'awaiting_usd_payment' returning id`, [orderId]);
	if (!rows.length) throw new StoreError('state', 'That order isn’t waiting for payment');
	await noticeTeam(db, o.org_id, `💵 A buyer marked their ${dollars(o.total)} order of "${o.item_name}" as paid. Confirm once it arrives.`);
	return { message: STORE_TEXT.markedPaid };
}

/** The business (an admin or treasurer) confirms a dollar payment arrived */
export async function confirmPayment(db, { actorId, orderId }) {
	const o = await orderFor(db, orderId);
	const r = await rolesIn(db, actorId, o.org_id);
	if (!r.includes('admin') && !r.includes('treasurer')) throw new StoreError('forbidden', 'Only the business’s admins and treasurers can confirm payments');
	const { rows } = await db.query(`update store_orders set status = 'awaiting_delivery', updated_at = now() where id = $1 and status = 'pending_seller_confirmation' returning id`, [orderId]);
	if (!rows.length) throw new StoreError('state', 'That order isn’t waiting for your confirmation');
	await sendNotice(db, { toId: o.buyer_id, body: `💵 Your payment for "${o.item_name}" was confirmed. Accept delivery in your orders once it arrives.` });
	return { message: STORE_TEXT.confirmed };
}

/** Escrowed orders nobody accepted or disputed in 7 days go to the seller (run daily, and safe to rerun) */
export async function releaseExpired(db, now = Date.now()) {
	const cutoff = new Date(now - ESCROW_DAYS * 86_400_000).toISOString();
	const { rows } = await db.query(`select * from store_orders where status = 'escrowed' and created_at <= $1 order by created_at limit 500`, [cutoff]);
	let released = 0;
	for (const o of rows) {
		try {
			await settle(db, o, { to: 'seller', actorId: null, status: 'released', memo: `Released after ${ESCROW_DAYS} days: ${o.item_name}` });
			released++;
		} catch (e) {
			if (!(e instanceof StoreError)) throw e; // accepted or disputed in the meantime
		}
	}
	return { released };
}

// ── Lists ──

const orderRow = (r) => ({
	id: r.id, itemName: r.item_name, qty: r.qty, currency: r.currency, total: String(r.total), status: r.status,
	disputeReason: r.dispute_reason, createdAt: r.created_at, business: r.biz_name, businessHandle: r.biz_handle,
	buyer: r.buyer_name, buyerHandle: r.buyer_handle,
	releasesAt: r.status === 'escrowed' ? new Date(new Date(r.created_at).getTime() + ESCROW_DAYS * 86_400_000).toISOString() : null
});
const ORDER_SELECT = `select so.*, so.total::text as total, o.name as biz_name, bh.handle as biz_handle, a.display_name as buyer_name, ah.handle as buyer_handle
	from store_orders so join organizations o on o.id = so.org_id
	left join handles bh on bh.owner_type = 'business' and bh.owner_id = so.org_id
	join accounts a on a.id = so.buyer_id left join handles ah on ah.owner_type = 'person' and ah.owner_id = so.buyer_id`;
/** A member's orders from one business (or every business) */
export async function myOrders(db, { buyerId, orgId = null, limit = 50 }) {
	const { rows } = await db.query(`${ORDER_SELECT} where so.buyer_id = $1 and ($2::uuid is null or so.org_id = $2) order by so.created_at desc limit $3`, [buyerId, orgId, limit]);
	return rows.map(orderRow);
}
/** A business's orders, for its admins and treasurers */
export async function businessOrders(db, { orgId, limit = 100 }) {
	const { rows } = await db.query(`${ORDER_SELECT} where so.org_id = $1 order by so.created_at desc limit $2`, [orgId, limit]);
	return rows.map(orderRow);
}
/** Disputed orders, for Kingdom Connect admins */
export async function disputeQueue(db) {
	const { rows } = await db.query(`${ORDER_SELECT} where so.status = 'disputed' order by so.updated_at`);
	return rows.map(orderRow);
}

/** Everything a business page shows the viewer */
export async function businessPage(db, { orgId, viewerId }) {
	const o = (await db.query(
		`select o.id, o.name, o.category, o.website, o.address, o.description, o.city, o.region, o.country, o.created_at, h.handle
		 from organizations o join handles h on h.owner_type = 'business' and h.owner_id = o.id
		 where o.id = $1 and o.kind = 'business' and o.deleted_at is null`, [orgId])).rows[0];
	if (!o) return null;
	const roles = await rolesIn(db, viewerId, orgId);
	const team = (await db.query(
		`select r.role, a.id, a.display_name as name, h.handle from org_roles r join accounts a on a.id = r.account_id
		 left join handles h on h.owner_type = 'person' and h.owner_id = a.id where r.org_id = $1 order by r.role, a.display_name`, [orgId])).rows;
	const canSpend = roles.includes('admin') || roles.includes('treasurer');
	let wallet = null;
	if (canSpend) {
		const b = await balancesFor(db, 'business', orgId);
		const ids = await Promise.all(TOKENS.map((t) => ownerWalletId(db, 'business', orgId, 'main', t)));
		wallet = { balances: Object.fromEntries(TOKENS.map((t) => [t, b[t]?.main?.amount ?? '0'])), history: await historyFor(db, ids, 30) };
	}
	return {
		...o, roles, team, wallet,
		isAdmin: roles.includes('admin'),
		canEdit: roles.includes('admin') || roles.includes('moderator'),
		canSpend,
		isStaff: await hasStaffRole(db, viewerId, 'admin')
	};
}

/** Business pages, for the Businesses list: newest first, optionally one category */
export async function listBusinesses(db, { category = null, limit = 100 } = {}) {
	const { rows } = await db.query(
		`select o.id, o.name, o.category, o.city, o.region, h.handle,
		   (select count(*)::int from store_items i where i.org_id = o.id and i.deleted_at is null) as items
		 from organizations o join handles h on h.owner_type = 'business' and h.owner_id = o.id
		 where o.kind = 'business' and o.deleted_at is null and ($1::text is null or o.category = $1)
		 order by o.created_at desc limit $2`, [category, limit]);
	return rows;
}
