import { fail, redirect } from '@sveltejs/kit';
import { signUp, AccountError } from '#lib/server/accounts.js';
import { setSessionCookie, safeNext } from '#lib/server/session.js';
import { LEGAL_VERSION } from '#lib/legal.js';

export function load({ locals }) {
	if (locals.user) redirect(303, '/feed');
}

/** @type {import('./$types').Actions} */
export const actions = {
	default: async ({ request, locals, cookies, url }) => {
		const f = await request.formData();
		const values = { name: String(f.get('name') || ''), handle: String(f.get('handle') || ''), email: String(f.get('email') || '') };
		const password = String(f.get('password') || '');
		if (f.get('agree') !== 'yes') return fail(400, { ...values, error: 'Tick the box to agree to the Terms of Service, Privacy Policy and Community Guidelines', field: 'agree' });
		if (password !== String(f.get('confirm') ?? '')) return fail(400, { ...values, error: 'Passwords don’t match. Type the same password in both boxes.', field: 'confirm' });
		try {
			const { token } = await signUp(locals.db, { ...values, password, termsVersion: LEGAL_VERSION });
			setSessionCookie(cookies, token, url);
		} catch (e) {
			if (e instanceof AccountError) return fail(400, { ...values, error: e.message, field: e.field });
			throw e;
		}
		// Setting up a profile is optional (file 01); someone who came from a shared post goes back to it
		const next = url.searchParams.get('next');
		redirect(303, next ? safeNext(next) : '/welcome');
	}
};
