// 🛡 Kingdom Connect Admin › 📺 Ad checks (file 18): accounts whose ad viewing looked like farming, paused for review
import { error, fail } from '@sveltejs/kit';
import { hasStaffRole } from '#lib/server/accounts.js';
import { LedgerError } from '#lib/server/ledger.js';
import { AD_CHECKS, adReviews, clearAdReview, confirmAdMisuse } from '#lib/server/ads.js';

async function staffOnly(locals) {
	if (!(await hasStaffRole(locals.db, locals.user.id, 'admin'))) error(403, 'Only Kingdom Connect admins can see this page');
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	await staffOnly(locals);
	const show = url.searchParams.get('show') === 'done' ? 'done' : 'open';
	return { show, checks: AD_CHECKS, open: await adReviews(locals.db, { status: 'open' }), done: await adReviews(locals.db, { status: 'done' }) };
}

/** @type {import('./$types').Actions} */
export const actions = {
	clear: async ({ locals, request }) => {
		await staffOnly(locals);
		const f = await request.formData();
		try { return { message: await clearAdReview(locals.db, { adminId: locals.user.id, reviewId: String(f.get('id')) }) }; }
		catch (e) { if (e instanceof LedgerError) return fail(400, { error: e.message }); throw e; }
	},
	misuse: async ({ locals, request }) => {
		await staffOnly(locals);
		const f = await request.formData();
		try { return { message: await confirmAdMisuse(locals.db, { adminId: locals.user.id, reviewId: String(f.get('id')) }) }; }
		catch (e) { if (e instanceof LedgerError) return fail(400, { error: e.message }); throw e; }
	}
};
