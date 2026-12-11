// Suggestions for an @tag being typed (file 04)
import { json, error } from '@sveltejs/kit';
import { suggestAccounts } from '#lib/server/tags.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ url, locals }) {
	if (!locals.user) error(401, 'Sign in first');
	return json(await suggestAccounts(locals.db, locals.user.id, url.searchParams.get('q') || ''));
}
