// 🛡 Kingdom Connect Admin › ⚖️ Trading by state (file 17): switch trading on or off, one US state at a time.
import { error, fail } from '@sveltejs/kit';
import { hasStaffRole } from '#lib/server/accounts.js';
import { LedgerError } from '#lib/server/ledger.js';
import { setStateOpen, stateBoard } from '#lib/server/trading.js';

async function staffOnly(locals) {
	if (!(await hasStaffRole(locals.db, locals.user.id, 'admin'))) error(403, 'Only Kingdom Connect admins can see this page');
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	await staffOnly(locals);
	return { states: await stateBoard(locals.db) };
}

/** @type {import('./$types').Actions} */
export const actions = {
	toggle: async ({ locals, request }) => {
		await staffOnly(locals);
		const f = await request.formData();
		try {
			return { message: await setStateOpen(locals.db, { byId: locals.user.id, region: String(f.get('region') ?? ''), open: f.get('open') === 'true' }) };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { error: e.message });
			throw e;
		}
	}
};
