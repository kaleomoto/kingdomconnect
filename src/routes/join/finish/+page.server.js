// Someone Google or Apple confirmed chooses their name and .tru username, then their account is made
import { fail, redirect } from '@sveltejs/kit';
import { AccountError } from '#lib/server/accounts.js';
import { finishJoining, pendingIdentity } from '#lib/server/oauth.js';
import { setSessionCookie, safeNext } from '#lib/server/session.js';
import { slugifyHandle } from '#lib/units.js';
import { LEGAL_VERSION } from '#lib/legal.js';
import { PENDING_COOKIE } from '../../auth/cookies.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, cookies }) {
	if (locals.user) redirect(303, '/feed');
	const p = await pendingIdentity(locals.db, cookies.get(PENDING_COOKIE));
	if (!p) redirect(303, '/signin?notice=expired');
	return { providerName: p.providerName, email: p.email, suggestedName: p.suggestedName || '', suggestedHandle: slugifyHandle(p.suggestedName || '') };
}

/** @type {import('./$types').Actions} */
export const actions = {
	default: async ({ request, locals, cookies, url }) => {
		const f = await request.formData();
		const values = { name: String(f.get('name') || ''), handle: String(f.get('handle') || '') };
		if (f.get('agree') !== 'yes') return fail(400, { ...values, error: 'Tick the box to agree to the Terms of Service, Privacy Policy and Community Guidelines', field: 'agree' });
		try {
			const { token } = await finishJoining(locals.db, { pendingId: String(cookies.get(PENDING_COOKIE) || ''), ...values, termsVersion: LEGAL_VERSION });
			setSessionCookie(cookies, token, url);
			cookies.delete(PENDING_COOKIE, { path: '/' });
		} catch (e) {
			if (e instanceof AccountError) return fail(400, { ...values, error: e.message, field: e.field });
			throw e;
		}
		const next = url.searchParams.get('next'); // set when they started from a shared post
		redirect(303, next ? safeNext(next) : '/welcome'); // setting up a profile is optional (file 01)
	}
};
