import { fail } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { balancesFor, historyFor, LedgerError } from '#lib/server/ledger.js';
import { send, moneyMessage, amountMessage } from '#lib/server/money.js';
import { parseEntry } from '#lib/units.js';
import { chainConfig, depositAddressFor, requestWithdrawal, listWithdrawals } from '#lib/server/chain/bridge.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const b = await balancesFor(locals.db, 'person', locals.user.id);
	const ids = Object.values(b).flatMap((t) => Object.values(t).map((w) => w.walletId));
	const cfg = chainConfig(env);
	return {
		balances: {
			TRUG: b.TRUG.main.amount, EARNED: b.TRUG.earned.amount, TRUT: b.TRUT.main.amount, TRUC: b.TRUC.main.amount
		},
		history: await historyFor(locals.db, ids, 50),
		to: toHandle(url.searchParams.get('to')),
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
		return { action: 'send', sent: `${values.amount} ${tokenWord[token]} to @${values.to.replace(/^@/, '').replace(/\.tru$/, '')}.tru` };
	},
	withdraw: async ({ request, locals }) => {
		const cfg = chainConfig(env);
		if (!cfg) return fail(400, { action: 'withdraw', error: 'BNB Smart Chain isn’t connected yet' });
		const f = await request.formData();
		const values = { address: String(f.get('address') || '').trim(), amount: String(f.get('amount') || '') };
		const amount = parseEntry('TRUC', values.amount);
		if (!amount) return fail(400, { action: 'withdraw', ...values, error: 'Enter a whole number of TRUcys' });
		try {
			const w = await requestWithdrawal(locals.db, cfg, { account: locals.user, toAddress: values.address, amount });
			return { action: 'withdraw', status: w.status };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { action: 'withdraw', ...values, error: e.message });
			throw e;
		}
	}
};
