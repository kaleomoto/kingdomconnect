import { fail, redirect } from '@sveltejs/kit';
import { signIn, AccountError } from '#lib/server/accounts.js';
import { setSessionCookie, safeNext } from '#lib/server/session.js';

export function load({ locals }) {
	if (locals.user) redirect(303, '/feed');
}

/** @type {import('./$types').Actions} */
export const actions = {
	default: async ({ request, locals, cookies, url }) => {
		const f = await request.formData();
		const email = String(f.get('email') || '');
		try {
			const { token } = await signIn(locals.db, { email, password: String(f.get('password') || '') });
			setSessionCookie(cookies, token, url);
		} catch (e) {
			if (e instanceof AccountError) return fail(400, { email, error: e.message });
			throw e;
		}
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};
