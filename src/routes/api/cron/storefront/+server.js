import { json } from '@sveltejs/kit';
import { env } from '#lib/server/env.js';
import { requireCron } from '#lib/server/cron.js';
import { releaseExpired } from '#lib/server/storefronts.js';
/** Every day: escrowed storefront orders nobody accepted or disputed in 7 days go to the seller (file 10) */
export async function GET({ request, locals }) {
	requireCron(request, env.CRON_SECRET);
	return json(await releaseExpired(locals.db));
}
