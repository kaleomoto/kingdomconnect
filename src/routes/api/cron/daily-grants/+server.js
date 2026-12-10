import { json } from '@sveltejs/kit';
import { env } from '#lib/server/env.js';
import { requireCron } from '#lib/server/cron.js';
import { payAllDailyGrants } from '#lib/server/money.js';
/** Every day: pay each member's daily grant for their plan */
export async function GET({ request, locals }) {
	requireCron(request, env.CRON_SECRET);
	return json(await payAllDailyGrants(locals.db));
}
