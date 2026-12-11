// Create a Business Page (file 10). Any member can; they're its admin straight away, with no claim or
// verification. The username follows the same rules as everyone's and must be free.
import { fail, redirect } from '@sveltejs/kit';
import { AccountError } from '#lib/server/accounts.js';
import { MatchError } from '#lib/server/match.js';
import { CATEGORIES, StoreError, createBusiness } from '#lib/server/storefronts.js';
import { slugifyHandle } from '#lib/units.js';

/** @type {import('./$types').PageServerLoad} */
export async function load() {
	return { categories: CATEGORIES };
}

/** @type {import('./$types').Actions} */
export const actions = {
	default: async ({ locals, request }) => {
		const f = await request.formData();
		const v = Object.fromEntries(['name', 'handle', 'category', 'website', 'address', 'city', 'region', 'country', 'description'].map((k) => [k, String(f.get(k) ?? '').trim()]));
		const handle = slugifyHandle(v.handle.replace(/^@/, '').replace(/\.tru$/, '') || v.name);
		try {
			await createBusiness(locals.db, { creatorId: locals.user.id, ...v, handle });
		} catch (e) {
			if (e instanceof AccountError || e instanceof StoreError || e instanceof MatchError) return fail(400, { ...v, error: e.message });
			throw e;
		}
		redirect(303, `/org/${handle}?created=1`);
	}
};
