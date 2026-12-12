// 🛡 Kingdom Connect Admin: the queues that wait for review (the full panel comes with file 25)
import { error } from '@sveltejs/kit';
import { adminCountsFor } from '#lib/server/admin.js';
import { openStates } from '#lib/server/trading.js';
import { openAdReviewCount } from '#lib/server/ads.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	const counts = await adminCountsFor(locals.db, locals.user.id);
	if (!counts) error(403, 'Only Kingdom Connect admins can see this page');
	return { counts, tradingStates: (await openStates(locals.db)).length, adChecks: await openAdReviewCount(locals.db),
		weightChanges: (await locals.db.query(`select count(*)::int as c from job_weight_overrides`)).rows[0].c };
}
