import { json, error } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { chainConfig, rescanDeposits } from '#lib/server/chain/bridge.js';
/**
 * The blockchain data provider calls this when something reaches a deposit address. The message itself
 * isn't trusted: it only prompts a rescan, which reads the chain directly and credits each transfer once.
 */
export async function POST({ request, locals }) {
	const got = Buffer.from(request.headers.get('x-kc-webhook-secret') || '');
	const want = Buffer.from(env.CHAIN_WEBHOOK_SECRET || '');
	if (!want.length || got.length !== want.length || !timingSafeEqual(got, want)) error(401, 'Not allowed');
	const cfg = chainConfig(env);
	if (!cfg) return json({ skipped: 'no chain connected' });
	return json(await rescanDeposits(locals.db, cfg));
}
