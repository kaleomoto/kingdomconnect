// 🛡 Kingdom Connect Admin › ⚖️ Job weights (files 19 and 32): TRUtyu per minute for each job. A change
// reaches timers started afterwards; timers already running keep their weight. Every change is logged.
import { error, fail } from '@sveltejs/kit';
import { hasStaffRole } from '#lib/server/accounts.js';
import { LedgerError } from '#lib/server/ledger.js';
import { setJobWeight, weightBoard } from '#lib/server/projectpool.js';

async function staffOnly(locals) {
	if (!(await hasStaffRole(locals.db, locals.user.id, 'admin'))) error(403, 'Only Kingdom Connect admins can see this page');
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	await staffOnly(locals);
	return { board: await weightBoard(locals.db), q: url.searchParams.get('q') ?? '' };
}

/** @type {import('./$types').Actions} */
export const actions = {
	set: async ({ locals, request }) => {
		await staffOnly(locals);
		const f = await request.formData();
		const name = String(f.get('name') ?? '');
		try {
			const r = await setJobWeight(locals.db, { adminId: locals.user.id, name, weight: String(f.get('weight') ?? '') });
			return { name, message: r.message };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { name, error: e.message });
			throw e;
		}
	}
};
