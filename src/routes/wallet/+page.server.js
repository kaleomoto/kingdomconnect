import { fail } from '@sveltejs/kit';
import { env } from '#lib/server/env.js';
import { balancesFor, historyFor, LedgerError } from '#lib/server/ledger.js';
import { send, moneyMessage, amountMessage, depositEarned, recentRecipients } from '#lib/server/money.js';
import { blockedKeys } from '#lib/server/safety.js';
import { baseAddress } from '#lib/server/search.js';
import { CAPS, parseEntry, QUICK_USD, formatTrugac } from '#lib/units.js';
import { paymentProvider, buyLimits, parseUsd, startPurchase, completePurchase, NO_PROVIDER } from '#lib/server/purchases.js';
import { pledgesFor } from '#lib/server/events.js';
import { pledgeNote } from '#lib/projects.js';
import { chainConfig, depositAddressFor, listWithdrawals } from '#lib/server/chain/bridge.js';
import { quoteWithdrawal, confirmWithdrawal, priceText } from '#lib/server/chain/fees.js';

/** A fee quote as the page shows it (amounts as text) */
const quoteView = (q) => ({
	id: q.id, toAddress: q.toAddress, amount: q.amount.toString(), fee: q.fee.toString(), arrives: q.arrives.toString(),
	bnbUsd: priceText(q.bnbUsd), trucUsd: priceText(q.trucUsd), expiresAt: q.expiresAt
});

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const b = await balancesFor(locals.db, 'person', locals.user.id);
	const ids = Object.values(b).flatMap((t) => Object.values(t).map((w) => w.walletId));
	const cfg = chainConfig(env);
	const blocked = await blockedKeys(locals.db, locals.user.id);
	const recents = (await recentRecipients(locals.db, locals.user.id)).filter((r) => !blocked.has(`${r.type}:${r.id}`));
	const { wallet_address: address } = (await locals.db.query(`select wallet_address from accounts where id = $1`, [locals.user.id])).rows[0];
	const limits = await buyLimits(locals.db, locals.user);
	return {
		address, recents,
		buy: {
			connected: !!paymentProvider(env), ...limits,
			quick: QUICK_USD.filter((usd) => limits.dailyUsd == null || usd <= limits.dailyUsd),
			open: url.searchParams.has('buy')
		},
		circulation: await circulation(locals.db),
		adsToday: await adsToday(locals.db, b.TRUG.earned.walletId),
		balances: {
			TRUG: b.TRUG.main.amount, EARNED: b.TRUG.earned.amount, TRUT: b.TRUT.main.amount, TRUC: b.TRUC.main.amount
		},
		history: await withPledges(locals.db, locals.user.id, await historyFor(locals.db, ids, 50)),
		to: toHandle(url.searchParams.get('to')),
		token: ['TRUG', 'TRUT', 'TRUC'].includes(url.searchParams.get('token') ?? '') ? url.searchParams.get('token') : null,
		chain: cfg
			? {
					network: cfg.networkName,
					explorerTx: cfg.explorerTx,
					depositAddress: locals.user.idVerified && locals.user.tradingOpen && cfg.depositXpub ? await depositAddressFor(locals.db, cfg, locals.user.id) : null,
					withdrawals: await listWithdrawals(locals.db, locals.user.id)
				}
			: null
	};
}

/**
 * Dollar pledges to projects (file 05) were paid outside the app, so they aren't on the ledger; my
 * history still notes each one, with what it counted as, among my ledger entries by time.
 */
async function withPledges(db, accountId, history) {
	const pledges = (await pledgesFor(db, accountId, 50)).map((p) => ({
		seq: `pledge-${p.id}`, txId: null, type: 'pledge', memo: pledgeNote(p.dollars, p.title), token: 'USD',
		amount: `-${p.dollars}`, at: p.at, counterparty: '', counterpartyHandle: null, chainTx: null, external: true
	}));
	if (!pledges.length) return history;
	return [...history, ...pledges].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, 50);
}

/** How much of each coin exists so far, against its cap (the Mint's wallets have paid it all out) */
async function circulation(db) {
	const { rows } = await db.query(`select w.token, b.amount from wallets w join balances b on b.wallet_id = w.id where w.owner_type = 'system' and w.kind = 'mint'`);
	return Object.fromEntries(['TRUG', 'TRUT', 'TRUC'].map((t) => {
		const minted = -BigInt(rows.find((r) => r.token === t)?.amount ?? 0);
		return [t, { minted: minted.toString(), cap: CAPS[t].toString(), pct: Number((minted * 100_000_000n) / CAPS[t]) / 1_000_000 }];
	}));
}

/** Today's ad earnings and how many ads paid in the last hour, for the Earned card */
async function adsToday(db, earnedWalletId) {
	const { rows } = await db.query(
		`select coalesce(sum(e.amount) filter (where t.created_at >= date_trunc('day', now())), 0)::text as today,
		        count(*) filter (where t.created_at >= now() - interval '1 hour')::int as hour
		 from ledger_entries e join ledger_tx t on t.seq = e.tx_seq
		 where e.wallet_id = $1 and t.type = 'ad_earnings' and e.amount > 0`, [earnedWalletId]);
	return { today: rows[0].today, hour: rows[0].hour };
}

/** Show a ?to= handle the way people type it: @name.tru */
const toHandle = (h) => { const n = String(h || '').trim().replace(/^@/, '').replace(/\.tru$/, ''); return n ? `@${n}.tru` : ''; };
const tokenWord = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys' };

/** @type {import('./$types').Actions} */
export const actions = {
	send: async ({ request, locals }) => {
		const f = await request.formData();
		const token = String(f.get('token') || 'TRUG');
		const values = { to: String(f.get('to') || ''), token, amount: String(f.get('amount') || ''), memo: String(f.get('memo') || '') };
		const amount = parseEntry(token, values.amount);
		if (!amount) return fail(400, { action: 'send', ...values, error: amountMessage(token) });
		try {
			await send(locals.db, { actorId: locals.user.id, toHandle: values.to, token, amount, memo: values.memo || null, idempotencyKey: String(f.get('key') || '') || null });
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { action: 'send', ...values, error: moneyMessage(e, token) });
			throw e;
		}
		const who = baseAddress(values.to) ? values.to.trim() : `@${values.to.trim().replace(/^@/, '').replace(/\.tru$/, '')}.tru`;
		return { action: 'send', sent: `${values.amount} ${tokenWord[token]} to ${who}` };
	},
	// File 14: buy TRUgac with dollars. The purchase is written down, the provider takes the payment, and
	// the TRUgv is minted once it's confirmed (the test provider confirms at once).
	buy: async ({ request, locals }) => {
		const f = await request.formData();
		const usd = String(f.get('usd') || '');
		const cents = parseUsd(usd);
		if (!cents) return fail(400, { action: 'buy', usd, error: 'Enter an amount to continue' });
		const provider = paymentProvider(env);
		if (!provider) return fail(503, { action: 'buy', usd, error: NO_PROVIDER });
		try {
			const p = await startPurchase(locals.db, { account: locals.user, usdCents: cents, provider: provider.name });
			const done = await completePurchase(locals.db, { purchaseId: p.id, providerRef: `test_${p.id}` });
			return { action: 'buy', bought: formatTrugac(done.trugv), trugv: done.trugv.toString() };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { action: 'buy', usd, error: e.message });
			throw e;
		}
	},
	deposit: async ({ request, locals }) => {
		const f = await request.formData();
		try {
			const amount = await depositEarned(locals.db, { accountId: locals.user.id, idempotencyKey: String(f.get('key') || '') || null });
			return { action: 'deposit', deposited: amount.toString() };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { action: 'deposit', error: e.message });
			throw e;
		}
	},
	// Step 1: work out the network fee and show it before anything moves
	quote: async ({ request, locals }) => {
		const cfg = chainConfig(env);
		if (!cfg) return fail(400, { action: 'withdraw', error: 'BNB Smart Chain isn’t connected yet' });
		const f = await request.formData();
		const values = { address: String(f.get('address') || '').trim(), amount: String(f.get('amount') || '') };
		const amount = parseEntry('TRUC', values.amount);
		if (!amount) return fail(400, { action: 'withdraw', ...values, error: 'Enter a whole number of TRUcys' });
		try {
			return { action: 'quote', quote: quoteView(await quoteWithdrawal(locals.db, cfg, { account: locals.user, toAddress: values.address, amount })) };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { action: 'withdraw', ...values, error: e.message });
			throw e;
		}
	},
	// Step 2: confirm the quote; the member pays the fee they were shown
	withdraw: async ({ request, locals }) => {
		const cfg = chainConfig(env);
		if (!cfg) return fail(400, { action: 'withdraw', error: 'BNB Smart Chain isn’t connected yet' });
		const f = await request.formData();
		try {
			const w = await confirmWithdrawal(locals.db, cfg, { account: locals.user, quoteId: String(f.get('quoteId') || '') });
			return { action: 'withdraw', status: w.status };
		} catch (e) {
			if (e?.code === 'quote_expired' && e.quote) return { action: 'quote', quote: quoteView(e.quote), notice: e.message };
			if (e instanceof LedgerError) return fail(400, { action: 'withdraw', error: e.message });
			throw e;
		}
	}
};
