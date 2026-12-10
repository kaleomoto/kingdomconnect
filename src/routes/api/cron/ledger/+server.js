import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireCron } from '#lib/server/cron.js';
import { runNightlyChecks } from '#lib/server/checks.js';
import { chainConfig } from '#lib/server/chain/bridge.js';
/** Every night: check that the ledger balances and agrees with BNB Smart Chain. A failure alerts admins and pauses TRUc withdrawals. */
export async function GET({ request, locals }) {
	requireCron(request, env.CRON_SECRET);
	const { ok, results } = await runNightlyChecks(locals.db, chainConfig(env));
	return new Response(JSON.stringify({ ok, results }, (k, v) => (typeof v === 'bigint' ? v.toString() : v)), { status: ok ? 200 : 500, headers: { 'content-type': 'application/json' } });
}
