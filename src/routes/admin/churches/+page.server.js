// 🛡 Kingdom Connect Admin › Churches (file 09): review claims and recovery petitions, restore deleted pages.
// The rest of the admin panel comes with file 25.
import { error, fail } from '@sveltejs/kit';
import { hasStaffRole } from '#lib/server/accounts.js';
import { ChurchError, churchReviewQueue, decideClaim, decidePetition, restoreChurch } from '#lib/server/churches.js';

async function staffOnly(locals) {
	if (!(await hasStaffRole(locals.db, locals.user.id, 'admin'))) error(403, 'Only Kingdom Connect admins can see this page');
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	await staffOnly(locals);
	return await churchReviewQueue(locals.db);
}

const act = (fn) => async ({ locals, request }) => {
	await staffOnly(locals);
	const f = await request.formData();
	try {
		return await fn(locals, f);
	} catch (e) {
		if (e instanceof ChurchError) return fail(400, { error: e.message });
		throw e;
	}
};

/** @type {import('./$types').Actions} */
export const actions = {
	claim: act((locals, f) => decideClaim(locals.db, { adminId: locals.user.id, claimId: String(f.get('id')), approve: f.get('approve') === 'true', reason: String(f.get('reason') || '') })),
	petition: act((locals, f) => decidePetition(locals.db, { adminId: locals.user.id, petitionId: String(f.get('id')), approve: f.get('approve') === 'true' })),
	restore: act((locals, f) => restoreChurch(locals.db, { adminId: locals.user.id, orgId: String(f.get('id')) }))
};
