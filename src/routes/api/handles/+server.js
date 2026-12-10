import { json } from '@sveltejs/kit';
import { handleAvailable } from '#lib/server/accounts.js';
import { slugifyHandle } from '#lib/units.js';
/** Is a .tru name free? GET /api/handles?h=name */
export async function GET({ url, locals }) {
	const h = slugifyHandle(url.searchParams.get('h'));
	return json({ handle: h, available: await handleAvailable(locals.db, h) });
}
