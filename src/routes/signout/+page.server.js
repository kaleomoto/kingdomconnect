import { redirect } from '@sveltejs/kit';
import { signOut } from '#lib/server/accounts.js';
import { clearSessionCookie } from '#lib/server/session.js';

export function load() {
	redirect(303, '/');
}
/** @type {import('./$types').Actions} */
export const actions = {
	default: async ({ locals, cookies }) => {
		await signOut(locals.db, locals.sessionToken);
		clearSessionCookie(cookies);
		redirect(303, '/');
	}
};
