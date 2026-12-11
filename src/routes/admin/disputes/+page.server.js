// 🛡 Kingdom Connect Admin › Storefront disputes (file 10): release escrowed money to the seller or refund the buyer.
import { error, fail } from '@sveltejs/kit';
import { hasStaffRole } from '#lib/server/accounts.js';
import { StoreError, disputeQueue, resolveDispute } from '#lib/server/storefronts.js';

async function staffOnly(locals) {
	if (!(await hasStaffRole(locals.db, locals.user.id, 'admin'))) error(403, 'Only Kingdom Connect admins can see this page');
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	await staffOnly(locals);
	return { disputes: await disputeQueue(locals.db) };
}

/** @type {import('./$types').Actions} */
export const actions = {
	resolve: async ({ locals, request }) => {
		await staffOnly(locals);
		const f = await request.formData();
		try {
			return await resolveDispute(locals.db, { adminId: locals.user.id, orderId: String(f.get('id')), resolution: String(f.get('resolution')) });
		} catch (e) {
			if (e instanceof StoreError) return fail(400, { error: e.message });
			throw e;
		}
	}
};
