// 📈 Market (file 16): the order book, live prices and Time & Sales for one token at a time, with the
// actions to list, place buy orders, buy listings, sell into buy orders, cancel, and finish dollar trades.
import { fail } from '@sveltejs/kit';
import { LedgerError, balancesFor } from '#lib/server/ledger.js';
import {
	MARKET_TOKENS, PAY_IN, buyListing, cancelOrder, confirmPayment, markPaymentSent, marketPrices, openDollarTrades,
	orderBook, placeBuy, placeSell, recentTrades, sellIntoBuy, tradingBlock
} from '#lib/server/market.js';
import { TRUTYS_PER_TRUTYU } from '#lib/units.js';
import { accessView } from '#lib/server/trading.js';

const pickToken = (t) => (MARKET_TOKENS.includes(t ?? '') ? t : 'TRUT');

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const token = pickToken(url.searchParams.get('t'));
	const b = await balancesFor(locals.db, 'person', locals.user.id);
	return {
		token,
		blocked: await tradingBlock(locals.db, locals.user),
		// In credits mode the Market is replaced by a note on how trading opens
		access: await accessView(locals.db, locals.user.id),
		prices: await marketPrices(locals.db),
		book: await orderBook(locals.db, token, locals.user.id),
		trades: await recentTrades(locals.db, token),
		dollarTrades: await openDollarTrades(locals.db, locals.user.id),
		// Whole units, as the Market trades them
		have: { TRUG: b.TRUG.main.amount, TRUT: (BigInt(b.TRUT.main.amount) / TRUTYS_PER_TRUTYU).toString(), TRUC: b.TRUC.main.amount }
	};
}

/** Whole units typed with or without commas, or null */
const whole = (v) => { const s = String(v ?? '').replace(/[,\s]/g, ''); return /^\d+$/.test(s) && BigInt(s) > 0n ? BigInt(s) : null; };

/** Run a Market action; a refusal comes back as the page's message */
async function act(name, f, fn) {
	try {
		const r = await fn();
		return { action: name, message: r.message };
	} catch (e) {
		if (e instanceof LedgerError) return fail(400, { action: name, error: e.message, values: Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)])) });
		throw e;
	}
}

/** @type {import('./$types').Actions} */
export const actions = {
	sell: async ({ request, locals }) => {
		const f = await request.formData();
		return act('sell', f, () => placeSell(locals.db, {
			account: locals.user, token: pickToken(String(f.get('token'))), payIn: PAY_IN.includes(String(f.get('payIn'))) ? String(f.get('payIn')) : 'USD',
			price: String(f.get('price') || ''), qty: whole(f.get('qty')) ?? 0n
		}));
	},
	buy: async ({ request, locals }) => {
		const f = await request.formData();
		return act('buy', f, () => placeBuy(locals.db, {
			account: locals.user, token: pickToken(String(f.get('token'))), payIn: PAY_IN.includes(String(f.get('payIn'))) ? String(f.get('payIn')) : 'USD',
			price: String(f.get('price') || ''), qty: whole(f.get('qty')) ?? 0n
		}));
	},
	take: async ({ request, locals }) => {
		const f = await request.formData();
		return act('take', f, () => buyListing(locals.db, { account: locals.user, orderId: String(f.get('order') || '') }));
	},
	sellInto: async ({ request, locals }) => {
		const f = await request.formData();
		return act('sellInto', f, () => sellIntoBuy(locals.db, { account: locals.user, orderId: String(f.get('order') || ''), qty: whole(f.get('qty')) ?? 0n }));
	},
	cancel: async ({ request, locals }) => {
		const f = await request.formData();
		return act('cancel', f, () => cancelOrder(locals.db, { account: locals.user, orderId: String(f.get('order') || '') }));
	},
	paid: async ({ request, locals }) => {
		const f = await request.formData();
		return act('paid', f, () => markPaymentSent(locals.db, { account: locals.user, tradeId: String(f.get('trade') || '') }));
	},
	confirm: async ({ request, locals }) => {
		const f = await request.formData();
		return act('confirm', f, () => confirmPayment(locals.db, { account: locals.user, tradeId: String(f.get('trade') || '') }));
	}
};

