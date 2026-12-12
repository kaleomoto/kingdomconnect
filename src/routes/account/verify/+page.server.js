// 🪪 Verify ID (file 17): the address on a member's ID decides whether trading is open to them.
// This form stands in for a licensed ID check (Stripe Identity, Persona) that scans the ID and reads the
// state from it. Kingdom Connect keeps only the result, never the ID number.
import { fail } from '@sveltejs/kit';
import { LedgerError } from '#lib/server/ledger.js';
import { accessView, idCheckFor, verifyId, verifiedMessage } from '#lib/server/trading.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const check = await idCheckFor(locals.db, locals.user.id);
	const profile = (await locals.db.query(`select country, region from accounts where id = $1`, [locals.user.id])).rows[0];
	return {
		check,
		again: url.searchParams.has('again'),
		access: await accessView(locals.db, locals.user.id),
		defaults: {
			legalName: check?.legalName ?? locals.user.name ?? '',
			country: check?.country ?? profile?.country ?? 'US',
			region: check?.region ?? profile?.region ?? ''
		}
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	verify: async ({ locals, request }) => {
		const f = await request.formData();
		const values = { legalName: String(f.get('legalName') ?? ''), country: String(f.get('country') ?? ''), region: String(f.get('region') ?? '') };
		try {
			const access = await verifyId(locals.db, { accountId: locals.user.id, ...values, adult: f.get('adult') === 'on' });
			return { verified: verifiedMessage(access), on: access.on };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { error: e.message, values });
			throw e;
		}
	}
};
