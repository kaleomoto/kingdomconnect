// The member's account: their email and how they can sign in (password, Google, Apple)
import { signInMethods } from '#lib/server/oauth.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	const m = await signInMethods(locals.db, locals.user.id);
	return { methods: { password: m.password, email: m.email, google: m.google?.email ?? (m.google ? '' : null), apple: m.apple?.email ?? (m.apple ? '' : null) } };
}
