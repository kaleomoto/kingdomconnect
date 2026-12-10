import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireCron } from '#lib/server/cron.js';
import { chainConfig, anchorLedger, rescanDeposits, processPendingWithdrawals } from '#lib/server/chain/bridge.js';
/** Every few minutes: post the ledger fingerprint if it's due, catch missed deposits, retry pending withdrawals */
export async function GET({ request, locals }) {
	requireCron(request, env.CRON_SECRET);
	const cfg = chainConfig(env);
	if (!cfg) return json({ skipped: 'no chain connected' });
	const [anchor, deposits, withdrawals] = await Promise.allSettled([anchorLedger(locals.db, cfg), rescanDeposits(locals.db, cfg), processPendingWithdrawals(locals.db, cfg)]);
	const v = (r) => (r.status === 'fulfilled' ? r.value : { error: String(r.reason?.message || r.reason) });
	return json({ anchor: v(anchor), deposits: v(deposits), withdrawals: v(withdrawals) });
}
