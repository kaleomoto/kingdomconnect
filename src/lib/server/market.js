// The peer Market (Gherkin file 16): members list TRUgv, TRUtyu and TRUcys for sale and place buy orders,
// priced in another token or in dollars. Quantities are whole units (TRUgv, TRUtyu, TRUcys); a price is
// per whole unit. Sell orders hold the seller's tokens, and buy orders the buyer's payment, in the Market
// Escrow wallets. A new order first fills against opposite orders paying in the same token. Trades paid in
// tokens settle at once; trades paid in dollars are paid outside the app, and the tokens stay in escrow
// until the seller confirms the money arrived. Each token's price is its last trade, in dollars.
// TRUcys can't be split, so trades paid in TRUcys settle in whole TRUcys (sellRound and buyRound).
import { LedgerError, ownerWalletId, postTransaction, systemWalletId } from './ledger.js';
import { TRUTYS_PER_TRUTYU, TRUGV_PER_USD } from '../units.js';
import { countryName, regionName } from '../places.js';

export const MARKET_TOKENS = ['TRUG', 'TRUT', 'TRUC'];
export const PAY_IN = ['TRUG', 'TRUT', 'TRUC', 'USD'];
export const UNIT = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys', USD: 'USD' };
/** Ledger units in one whole Market unit */
const SCALE = { TRUG: 1n, TRUT: TRUTYS_PER_TRUTYU, TRUC: 1n };
/** What each token is worth before it has ever traded, in dollars ($1 = 500 TRUgv) */
export const OPENING_USD = { TRUG: String(1 / Number(TRUGV_PER_USD)), TRUT: '1', TRUC: '1' };
const MAX_DECIMALS = 18;

// ── Prices as exact fractions ──

const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
/**
 * A price someone typed ("0.02", "$1.04", "2") as an exact fraction, or null if it isn't a price above zero
 * @returns {{text: string, num: bigint, den: bigint} | null}
 */
export function parsePrice(text) {
	const m = String(text ?? '').replace(/[$,\s]/g, '').match(/^(\d*)(?:\.(\d*))?$/);
	if (!m || (!m[1] && !m[2]) || (m[2] || '').length > MAX_DECIMALS) return null;
	const frac = (m[2] || '').replace(/0+$/, '');
	const num0 = BigInt((m[1] || '0') + frac);
	const den0 = 10n ** BigInt(frac.length);
	if (num0 <= 0n) return null;
	const g = gcd(num0, den0);
	return { text: decimalText(num0, den0), num: num0 / g, den: den0 / g };
}
/** num/den as a plain decimal, up to 18 places */
function decimalText(num, den) {
	const scaled = (num * 10n ** BigInt(MAX_DECIMALS)) / den;
	const s = scaled.toString().padStart(MAX_DECIMALS + 1, '0');
	const whole = s.slice(0, -MAX_DECIMALS);
	const frac = s.slice(-MAX_DECIMALS).replace(/0+$/, '');
	return frac ? `${whole}.${frac}` : whole;
}
/** price × qty, rounded to the nearest whole unit (halves up) */
const mulRound = (p, qty) => (qty * p.num * 2n + p.den) / (2n * p.den);
/** price × qty in dollars, rounded to the cent */
const dollars = (p, qty) => { const cents = mulRound({ num: p.num * 100n, den: p.den }, qty); return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`; };

/**
 * Selling into a TRUcys price: settle on whole TRUcys. Sells up to the next whole TRUcys when the seller has
 * enough (max), else rounds down; { qty: 0n, needQty } when not even one TRUcys can be reached.
 */
export function sellRound(qty, p, max = null) {
	if (!p || qty <= 0n) return { qty: 0n, pay: 0n, dir: null };
	const r = qty * p.num;
	const need = (h) => (h * p.den + p.num - 1n) / p.num; // the least qty that's worth h TRUcys
	if (r % p.den === 0n || (r / p.den > 0n && need(r / p.den) === qty)) return { qty, pay: r / p.den, dir: null };
	const up = need(r / p.den + 1n);
	if (max == null || up <= max) return { qty: up, pay: (up * p.num) / p.den, dir: 'up' };
	const g = r / p.den;
	if (g <= 0n) return { qty: 0n, pay: 0n, dir: 'short', needQty: up };
	const down = need(g);
	return { qty: down, pay: (down * p.num) / p.den, dir: 'down' };
}
/** Buying with TRUcys: pay up to the next whole TRUcys, and get what that buys */
export function buyRound(qty, p) {
	if (!p || qty <= 0n) return { qty: 0n, pay: 0n, dir: null };
	const i = qty * p.num;
	if (i % p.den === 0n) return { qty, pay: i / p.den, dir: null };
	const pay = i / p.den + 1n;
	return { qty: (pay * p.den) / p.num, pay, dir: 'up' };
}
/** What a listing of qty at price p costs in whole units of a token (TRUcys never round up) */
export const tokenTotal = (payIn, p, qty) => (payIn === 'TRUC' ? (qty * p.num) / p.den : mulRound(p, qty));

// ── Who may trade ──

/** Why this member can't trade, or null if they can (files 16 and 17) */
export async function tradingBlock(db, account) {
	if (!account?.idVerified) return "🔒 Trading isn't available until you verify your ID";
	if (account.tradingOpen) return null;
	const r = (await db.query(`select id_country, id_region from accounts where id = $1`, [account.id])).rows[0];
	const where = r?.id_country && r.id_country !== 'US' ? countryName(r.id_country) : r?.id_region ? regionName('US', r.id_region) : 'your state';
	return `🔒 Trading isn't available in ${where}`;
}
async function gate(db, account) {
	const why = await tradingBlock(db, account);
	if (why) throw new LedgerError('trading_closed', why);
}

// ── Prices ──

/** Each token's price now, in dollars, as exact decimal text: its last trade, else its opening price */
export async function usdPrices(db) {
	const { rows } = await db.query(
		`select distinct on (token) token, usd_price::text as p from market_trades
		 where status = 'settled' and usd_price is not null order by token, settled_at desc, created_at desc`);
	const out = { ...OPENING_USD, USD: '1' };
	for (const r of rows) out[r.token] = r.p.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
	return out;
}
/** What one unit sold at p (in payIn) is worth in dollars */
function usdOf(p, payIn, prices) {
	const px = parsePrice(prices[payIn]);
	return decimalText(p.num * px.num, p.den * px.den);
}

/**
 * For the Market page: each token's price, its change over 24 hours and its recent trades
 * @returns {Promise<Record<string, {px: string, opening: string, change: number, history: {t: string, px: number, qty: string}[]}>>}
 */
export async function marketPrices(db) {
	const now = await usdPrices(db);
	const out = {};
	for (const token of MARKET_TOKENS) {
		const hist = (await db.query(
			`select settled_at, usd_price::text as p, qty::text as q from market_trades
			 where token = $1 and status = 'settled' and usd_price is not null order by settled_at desc limit 200`, [token])).rows.reverse();
		const before = (await db.query(
			`select usd_price::text as p from market_trades where token = $1 and status = 'settled' and settled_at <= now() - interval '24 hours'
			 order by settled_at desc limit 1`, [token])).rows[0];
		const old = Number(before?.p ?? OPENING_USD[token]);
		out[token] = {
			px: now[token], opening: OPENING_USD[token], change: old ? ((Number(now[token]) - old) / old) * 100 : 0,
			history: hist.map((h) => ({ t: new Date(h.settled_at).toISOString(), px: Number(h.p), qty: h.q }))
		};
	}
	return out;
}

// ── Money moves ──

const mine = (q, accountId, token) => ownerWalletId(q, 'person', accountId, 'main', token);
const escrow = (q, token) => systemWalletId(q, 'market_escrow', token);
const L = (token, whole) => whole * SCALE[token];
async function balanceWhole(db, accountId, token) {
	const b = (await db.query(`select amount from balances where wallet_id = $1`, [await mine(db, accountId, token)])).rows[0];
	return BigInt(b.amount) / SCALE[token];
}
const insufficient = (token) => new LedgerError('insufficient_funds', `Insufficient ${UNIT[token]}`);

/** Post the entries (merged per wallet) with the order and trade changes in the same database transaction */
async function settle(db, { type, actorId, memo, entries, within }) {
	const merged = new Map();
	for (const e of entries) merged.set(e.walletId, (merged.get(e.walletId) || 0n) + e.amount);
	const list = [...merged].filter(([, a]) => a !== 0n).map(([walletId, amount]) => ({ walletId, amount }));
	try {
		if (list.length < 2) return await db.transaction(async (q) => { await within(q); });
		return await postTransaction(db, { type, actorId, memo, entries: list, within: (q) => within(q) });
	} catch (e) {
		if (e?.code === 'insufficient_funds' && list.length) throw new LedgerError('order_changed', 'Balances just changed — please try again');
		throw e;
	}
}

/** Take qty (and some escrow) from an order, only if nobody else changed it since it was read */
async function take(q, o, qty, esc) {
	const left = BigInt(o.remaining) - qty;
	const r = await q.query(
		`update market_orders set remaining = $2, escrow = escrow - $3, status = case when $2::numeric = 0 then 'filled' else status end,
		        closed_at = case when $2::numeric = 0 then now() else closed_at end
		 where id = $1 and status = 'active' and remaining = $4 and escrow = $5 returning escrow::text`,
		[o.id, left.toString(), esc.toString(), o.remaining, o.escrow]);
	if (!r.rows.length) throw new LedgerError('order_changed', 'That order just changed — please try again');
	return BigInt(r.rows[0].escrow);
}
async function addTrade(q, t) {
	const r = await q.query(
		`insert into market_trades (token, pay_in, price, qty, pay_total, seller_id, buyer_id, sell_order_id, buy_order_id, status, usd_price, settled_at)
		 values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, case when $10 = 'settled' then now() end) returning id`,
		[t.token, t.payIn, t.price, t.qty.toString(), String(t.payTotal), t.sellerId, t.buyerId, t.sellOrderId ?? null, t.buyOrderId ?? null, t.status, t.usdPrice ?? null]);
	return r.rows[0].id;
}
const asOrder = (r) => r && { ...r, price: String(r.price), remaining: String(r.remaining), escrow: String(r.escrow) };
async function loadOrder(db, id) {
	if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return null;
	return asOrder((await db.query(`select id, side, account_id, token, pay_in, price::text, remaining::text, escrow::text, status from market_orders where id = $1`, [id])).rows[0]);
}
function checkOrder({ token, payIn, qty, price }) {
	if (!MARKET_TOKENS.includes(token) || !PAY_IN.includes(payIn)) throw new LedgerError('bad_token', 'Pick what to trade and what it’s paid in');
	if (token === payIn) throw new LedgerError('bad_token', 'Pick a different token to be paid in');
	if (typeof qty !== 'bigint' || qty <= 0n) throw new LedgerError('bad_amount', 'Enter a whole number above zero');
	const p = parsePrice(price);
	if (!p) throw new LedgerError('bad_price', 'Enter a price above zero');
	return p;
}

/**
 * List tokens for sale. Fills first against waiting buy orders paying in the same token at this price or
 * better; the rest is listed, held in escrow. Returns { sold, received, listed, orderId, message }.
 */
export async function placeSell(db, { account, token, payIn, price, qty }) {
	await gate(db, account);
	const p = checkOrder({ token, payIn, qty, price });
	if (qty > (await balanceWhole(db, account.id, token))) throw insufficient(token);
	const prices = await usdPrices(db);
	const bids = (await db.query(
		`select id, side, account_id, token, pay_in, price::text, remaining::text, escrow::text, status from market_orders
		 where side = 'buy' and status = 'active' and token = $1 and pay_in = $2 and price >= $3 and account_id <> $4
		 order by price desc, created_at`, [token, payIn, p.text, account.id])).rows.map(asOrder);
	const entries = [];
	const steps = [];
	const me = await mine(db, account.id, token);
	let left = qty, sold = 0n, received = 0n, pending = 0n;
	for (const b of bids) {
		if (left <= 0n) break;
		const bp = parsePrice(b.price);
		const rem = BigInt(b.remaining), esc = BigInt(b.escrow);
		let h = left < rem ? left : rem;
		if (payIn === 'USD') {
			// Paid outside the app: the tokens wait in escrow for the buyer's dollars
			entries.push({ walletId: me, amount: -L(token, h) }, { walletId: await escrow(db, token), amount: L(token, h) });
			steps.push(async (q) => { await take(q, b, h, 0n); await addTrade(q, { token, payIn, price: b.price, qty: h, payTotal: dollars(bp, h), sellerId: account.id, buyerId: b.account_id, buyOrderId: b.id, status: 'awaiting_payment' }); });
			left -= h; pending += h;
			continue;
		}
		let pay;
		if (h === rem) pay = esc;
		else if (payIn === 'TRUC') { const sr = sellRound(h, bp, h); if (sr.qty <= 0n) continue; h = sr.qty; pay = sr.pay; }
		else pay = mulRound(bp, h);
		if (pay > esc) pay = esc;
		entries.push(
			{ walletId: me, amount: -L(token, h) }, { walletId: await mine(db, b.account_id, token), amount: L(token, h) },
			{ walletId: await escrow(db, payIn), amount: -L(payIn, pay) }, { walletId: await mine(db, account.id, payIn), amount: L(payIn, pay) });
		steps.push(async (q) => {
			await take(q, b, h, pay);
			await addTrade(q, { token, payIn, price: b.price, qty: h, payTotal: pay, sellerId: account.id, buyerId: b.account_id, buyOrderId: b.id, status: 'settled', usdPrice: usdOf(bp, payIn, prices) });
		});
		left -= h; sold += h; received += pay;
	}
	// The rest is listed; priced in TRUcys, it's trimmed so the whole listing settles on whole TRUcys
	let listed = left;
	if (listed > 0n && payIn === 'TRUC') listed = sellRound(listed, p, listed).qty;
	let orderId = null;
	if (listed > 0n) entries.push({ walletId: me, amount: -L(token, listed) }, { walletId: await escrow(db, token), amount: L(token, listed) });
	await settle(db, {
		type: 'market_trade', actorId: account.id, memo: `Sell order: ${qty} ${UNIT[token]}`, entries,
		within: async (q) => {
			for (const s of steps) await s(q);
			if (listed > 0n) {
				orderId = (await q.query(
					`insert into market_orders (side, account_id, token, pay_in, price, original, remaining, escrow) values ('sell', $1, $2, $3, $4, $5, $5, $5) returning id`,
					[account.id, token, payIn, p.text, listed.toString()])).rows[0].id;
			}
		}
	});
	const U = UNIT[token];
	const message = sold > 0n ? `✓ Sold ${sold} ${U} instantly${listed > 0n ? ' · rest listed' : ''}`
		: pending > 0n ? `✓ ${pending} ${U} matched a buy order — waiting for the buyer's USD payment${listed > 0n ? ' · rest listed' : ''}`
		: listed > 0n ? 'Sell order placed' : 'Nothing could be listed at that price';
	return { sold, received, pending, listed, orderId, message };
}

/**
 * Place a buy order. Fills first against whole waiting sell orders priced in the same token at this
 * price or better (cheapest first); the payment for the rest is held in escrow.
 * Returns { got, paid, qty, total, escrow, orderId, message }.
 */
export async function placeBuy(db, { account, token, payIn, price, qty }) {
	await gate(db, account);
	const p = checkOrder({ token, payIn, qty, price });
	let total = 0n;
	if (payIn === 'TRUC') { const z = buyRound(qty, p); qty = z.qty; total = z.pay; }
	else if (payIn !== 'USD') total = mulRound(p, qty);
	if (payIn !== 'USD') {
		if (total <= 0n) throw new LedgerError('too_small', 'Order total is too small');
		if (total > (await balanceWhole(db, account.id, payIn))) throw insufficient(payIn);
	}
	const prices = await usdPrices(db);
	const asks = (await db.query(
		`select id, side, account_id, token, pay_in, price::text, remaining::text, escrow::text, status from market_orders
		 where side = 'sell' and status = 'active' and token = $1 and pay_in = $2 and price <= $3 and account_id <> $4
		 order by price, created_at`, [token, payIn, p.text, account.id])).rows.map(asOrder);
	const entries = [];
	const steps = [];
	let left = qty, got = 0n, paid = 0n, pending = 0n;
	for (const a of asks) {
		const rem = BigInt(a.remaining);
		if (rem > left) continue; // listings sell whole
		const ap = parsePrice(a.price);
		if (payIn === 'USD') {
			steps.push(async (q) => { await take(q, a, rem, rem); await addTrade(q, { token, payIn, price: a.price, qty: rem, payTotal: dollars(ap, rem), sellerId: a.account_id, buyerId: account.id, sellOrderId: a.id, status: 'awaiting_payment' }); });
			left -= rem; pending += rem;
			continue;
		}
		const cost = tokenTotal(payIn, ap, rem);
		if (cost <= 0n || paid + cost > total) continue;
		entries.push(
			{ walletId: await mine(db, account.id, payIn), amount: -L(payIn, cost) }, { walletId: await mine(db, a.account_id, payIn), amount: L(payIn, cost) },
			{ walletId: await escrow(db, token), amount: -L(token, rem) }, { walletId: await mine(db, account.id, token), amount: L(token, rem) });
		steps.push(async (q) => {
			await take(q, a, rem, rem);
			await addTrade(q, { token, payIn, price: a.price, qty: rem, payTotal: cost, sellerId: a.account_id, buyerId: account.id, sellOrderId: a.id, status: 'settled', usdPrice: usdOf(ap, payIn, prices) });
		});
		left -= rem; got += rem; paid += cost;
	}
	let held = 0n;
	if (left > 0n && payIn !== 'USD') {
		held = payIn === 'TRUC' ? buyRound(left, p).pay : mulRound(p, left);
		if (held > total - paid) held = total - paid;
		if (held > 0n) entries.push({ walletId: await mine(db, account.id, payIn), amount: -L(payIn, held) }, { walletId: await escrow(db, payIn), amount: L(payIn, held) });
	}
	let orderId = null;
	await settle(db, {
		type: 'market_trade', actorId: account.id, memo: `Buy order: ${qty} ${UNIT[token]}`, entries,
		within: async (q) => {
			for (const s of steps) await s(q);
			if (left > 0n) {
				orderId = (await q.query(
					`insert into market_orders (side, account_id, token, pay_in, price, original, remaining, escrow) values ('buy', $1, $2, $3, $4, $5, $5, $6) returning id`,
					[account.id, token, payIn, p.text, left.toString(), held.toString()])).rows[0].id;
			}
		}
	});
	const U = UNIT[token];
	const message = got > 0n ? `✓ Bought ${got} ${U} instantly${left > 0n ? ' · buy order placed for the rest' : ''}`
		: pending > 0n ? `✓ Matched ${pending} ${U} listed for dollars — pay the seller, then mark the payment sent`
		: 'Buy order placed';
	return { got, paid, pending, qty, total, escrow: held, orderId, message };
}

/** Buy a whole listing: priced in tokens it swaps at once; priced in dollars it's paid outside the app */
export async function buyListing(db, { account, orderId }) {
	await gate(db, account);
	const o = await loadOrder(db, orderId);
	if (!o || o.side !== 'sell' || o.status !== 'active') throw new LedgerError('gone', 'That listing is no longer available');
	if (o.account_id === account.id) throw new LedgerError('own_order', "That's your own listing");
	const p = parsePrice(o.price);
	const qty = BigInt(o.remaining);
	if (o.pay_in === 'USD') {
		// The buyer has paid the seller outside the app; the tokens stay in escrow until the seller confirms
		let tradeId;
		await settle(db, { entries: [], within: async (q) => {
			await take(q, o, qty, qty);
			tradeId = await addTrade(q, { token: o.token, payIn: 'USD', price: o.price, qty, payTotal: dollars(p, qty), sellerId: o.account_id, buyerId: account.id, sellOrderId: o.id, status: 'payment_sent' });
		} });
		return { tradeId, message: 'Payment marked — awaiting seller confirmation' };
	}
	const total = tokenTotal(o.pay_in, p, qty);
	if (total <= 0n) throw new LedgerError('too_small', "This listing can't settle — it's worth less than 1 whole unit");
	if (total > (await balanceWhole(db, account.id, o.pay_in))) throw insufficient(o.pay_in);
	const prices = await usdPrices(db);
	await settle(db, {
		type: 'market_trade', actorId: account.id, memo: `Bought ${qty} ${UNIT[o.token]} from a listing`,
		entries: [
			{ walletId: await mine(db, account.id, o.pay_in), amount: -L(o.pay_in, total) }, { walletId: await mine(db, o.account_id, o.pay_in), amount: L(o.pay_in, total) },
			{ walletId: await escrow(db, o.token), amount: -L(o.token, qty) }, { walletId: await mine(db, account.id, o.token), amount: L(o.token, qty) }
		],
		within: async (q) => {
			await take(q, o, qty, qty);
			await addTrade(q, { token: o.token, payIn: o.pay_in, price: o.price, qty, payTotal: total, sellerId: o.account_id, buyerId: account.id, sellOrderId: o.id, status: 'settled', usdPrice: usdOf(p, o.pay_in, prices) });
		}
	});
	return { paid: total, got: qty, message: `✓ Swapped ${total} ${UNIT[o.pay_in]} → ${qty} ${UNIT[o.token]}!` };
}

/** Sell some or all of what a buy order wants into it */
export async function sellIntoBuy(db, { account, orderId, qty }) {
	await gate(db, account);
	const o = await loadOrder(db, orderId);
	if (!o || o.side !== 'buy' || o.status !== 'active') throw new LedgerError('gone', 'That buy order is no longer open');
	if (o.account_id === account.id) throw new LedgerError('own_order', "That's your own buy order");
	const rem = BigInt(o.remaining), esc = BigInt(o.escrow);
	if (typeof qty !== 'bigint' || qty <= 0n || qty > rem) throw new LedgerError('bad_amount', 'Invalid amount');
	const have = await balanceWhole(db, account.id, o.token);
	if (qty > have) throw insufficient(o.token);
	const p = parsePrice(o.price);
	let pay = null;
	if (o.pay_in === 'TRUC' && qty < rem) {
		const sr = sellRound(qty, p, rem < have ? rem : have);
		if (sr.qty <= 0n) throw new LedgerError('cant_split', `TRUcys can't be split — sell at least ${sr.needQty} ${UNIT[o.token]} to get 1 TRUcys`);
		qty = sr.qty; pay = sr.pay;
	}
	const buyer = (await db.query(`select display_name from accounts where id = $1`, [o.account_id])).rows[0]?.display_name ?? 'the buyer';
	const tokenOut = [{ walletId: await mine(db, account.id, o.token), amount: -L(o.token, qty) }];
	if (o.pay_in === 'USD') {
		let tradeId;
		await settle(db, {
			type: 'market_trade', actorId: account.id, memo: `${qty} ${UNIT[o.token]} held for a dollar buyer`,
			entries: [...tokenOut, { walletId: await escrow(db, o.token), amount: L(o.token, qty) }],
			within: async (q) => {
				await take(q, o, qty, 0n);
				tradeId = await addTrade(q, { token: o.token, payIn: 'USD', price: o.price, qty, payTotal: dollars(p, qty), sellerId: account.id, buyerId: o.account_id, buyOrderId: o.id, status: 'awaiting_payment' });
			}
		});
		return { tradeId, sold: qty, message: `Sale started — confirm ${buyer}'s USD payment of $${dollars(p, qty)} when it arrives` };
	}
	if (pay == null) pay = qty === rem ? esc : mulRound(p, qty);
	if (pay > esc) pay = esc;
	const leftover = qty === rem ? esc - pay : 0n; // a filled order gives back any escrow it didn't need
	const prices = await usdPrices(db);
	const entries = [
		...tokenOut, { walletId: await mine(db, o.account_id, o.token), amount: L(o.token, qty) },
		{ walletId: await escrow(db, o.pay_in), amount: -L(o.pay_in, pay + leftover) }, { walletId: await mine(db, account.id, o.pay_in), amount: L(o.pay_in, pay) }
	];
	if (leftover > 0n) entries.push({ walletId: await mine(db, o.account_id, o.pay_in), amount: L(o.pay_in, leftover) });
	await settle(db, {
		type: 'market_trade', actorId: account.id, memo: `Sold ${qty} ${UNIT[o.token]} into a buy order`, entries,
		within: async (q) => {
			await take(q, o, qty, pay + leftover);
			await addTrade(q, { token: o.token, payIn: o.pay_in, price: o.price, qty, payTotal: pay, sellerId: account.id, buyerId: o.account_id, buyOrderId: o.id, status: 'settled', usdPrice: usdOf(p, o.pay_in, prices) });
		}
	});
	return { sold: qty, received: pay, message: `✓ Sold ${qty} ${UNIT[o.token]} → ${pay} ${UNIT[o.pay_in]}` };
}

/** Cancel my open order: a listing's tokens, or a buy order's payment, come back */
export async function cancelOrder(db, { account, orderId }) {
	const o = await loadOrder(db, orderId);
	if (!o || o.account_id !== account.id || o.status !== 'active') throw new LedgerError('gone', 'That order is no longer open');
	const back = o.side === 'sell' ? { token: o.token, amount: BigInt(o.remaining) } : { token: o.pay_in, amount: BigInt(o.escrow) };
	const entries = back.token !== 'USD' && back.amount > 0n
		? [{ walletId: await escrow(db, back.token), amount: -L(back.token, back.amount) }, { walletId: await mine(db, account.id, back.token), amount: L(back.token, back.amount) }]
		: [];
	await settle(db, {
		type: 'market_trade', actorId: account.id, memo: o.side === 'sell' ? 'Listing cancelled' : 'Buy order cancelled', entries,
		within: async (q) => {
			const r = await q.query(`update market_orders set status = 'cancelled', escrow = 0, closed_at = now() where id = $1 and status = 'active' and remaining = $2 and escrow = $3 returning id`, [o.id, o.remaining, o.escrow]);
			if (!r.rows.length) throw new LedgerError('order_changed', 'That order just changed — please try again');
		}
	});
	return { message: o.side === 'sell' ? 'Listing cancelled' : 'Buy order cancelled', returned: back };
}

async function loadTrade(db, id) {
	if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return null;
	return (await db.query(`select id, token, pay_in, price::text, qty::text, pay_total::text, seller_id, buyer_id, status from market_trades where id = $1`, [id])).rows[0];
}
/** The buyer says they've paid the seller outside the app */
export async function markPaymentSent(db, { account, tradeId }) {
	const t = await loadTrade(db, tradeId);
	if (!t || t.buyer_id !== account.id || t.status !== 'awaiting_payment') throw new LedgerError('gone', 'That trade isn’t waiting for your payment');
	await db.query(`update market_trades set status = 'payment_sent' where id = $1 and status = 'awaiting_payment'`, [t.id]);
	return { message: 'Payment marked — awaiting seller confirmation' };
}
/** The seller confirms the dollars arrived: the tokens are released from escrow to the buyer */
export async function confirmPayment(db, { account, tradeId }) {
	const t = await loadTrade(db, tradeId);
	if (!t || t.seller_id !== account.id || !['awaiting_payment', 'payment_sent'].includes(t.status)) throw new LedgerError('gone', 'That trade isn’t waiting for you to confirm a payment');
	const qty = BigInt(t.qty);
	await settle(db, {
		type: 'market_trade', actorId: account.id, memo: `Dollar payment confirmed: ${qty} ${UNIT[t.token]} released`,
		entries: [{ walletId: await escrow(db, t.token), amount: -L(t.token, qty) }, { walletId: await mine(db, t.buyer_id, t.token), amount: L(t.token, qty) }],
		within: async (q) => {
			const r = await q.query(`update market_trades set status = 'settled', settled_at = now(), usd_price = price where id = $1 and status = $2 returning id`, [t.id, t.status]);
			if (!r.rows.length) throw new LedgerError('order_changed', 'That trade just changed — please try again');
		}
	});
	return { message: 'Payment confirmed — tokens released to the buyer' };
}

// ── Reading the book ──

/** The open orders for one token, sells cheapest first and buys highest first, with what each adds up to */
export async function orderBook(db, token, meId) {
	const { rows } = await db.query(
		`select o.id, o.side, o.account_id, o.pay_in, o.price::text, o.remaining::text, o.escrow::text, o.created_at, a.display_name as name
		 from market_orders o join accounts a on a.id = o.account_id
		 where o.token = $1 and o.status = 'active' order by o.side, case when o.side = 'sell' then o.price end, case when o.side = 'buy' then o.price end desc, o.created_at`,
		[token]);
	const view = (r) => {
		const p = parsePrice(r.price);
		const qty = BigInt(r.remaining);
		return {
			id: r.id, side: r.side, payIn: r.pay_in, price: p.text, qty: r.remaining, name: r.name, mine: r.account_id === meId,
			total: r.pay_in === 'USD' ? dollars(p, qty) : tokenTotal(r.pay_in, p, qty).toString(), at: new Date(r.created_at).toISOString()
		};
	};
	return { sells: rows.filter((r) => r.side === 'sell').map(view), buys: rows.filter((r) => r.side === 'buy').map(view) };
}

/** The latest settled trades for one token */
export async function recentTrades(db, token, limit = 15) {
	const { rows } = await db.query(
		`select id, pay_in, price::text, qty::text, pay_total::text, usd_price::text, settled_at from market_trades
		 where token = $1 and status = 'settled' order by settled_at desc limit $2`, [token, limit]);
	return rows.map((r) => ({ id: r.id, payIn: r.pay_in, price: parsePrice(r.price)?.text ?? r.price, qty: r.qty, total: r.pay_total.replace(/\.00$/, ''), usd: Number(r.usd_price), at: new Date(r.settled_at).toISOString() }));
}

/** My dollar trades still being paid for, as buyer or seller */
export async function openDollarTrades(db, meId) {
	const { rows } = await db.query(
		`select t.id, t.token, t.qty::text, t.pay_total::text, t.status, t.seller_id, s.display_name as seller, b.display_name as buyer
		 from market_trades t join accounts s on s.id = t.seller_id join accounts b on b.id = t.buyer_id
		 where t.status <> 'settled' and (t.seller_id = $1 or t.buyer_id = $1) order by t.created_at`, [meId]);
	return rows.map((r) => ({ id: r.id, token: r.token, qty: r.qty, usd: r.pay_total, status: r.status, selling: r.seller_id === meId, seller: r.seller, buyer: r.buyer }));
}
