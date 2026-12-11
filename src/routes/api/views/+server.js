// Posts that came into view in the feed (file 03): each person counts once per post, never the poster
import { json, error } from '@sveltejs/kit';
import { recordViews } from '#lib/server/posts.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in first');
	// JSON only: another site's plain form or text post can't count views for a signed-in member
	if (!String(request.headers.get('content-type') || '').startsWith('application/json')) error(415, 'Send JSON');
	const body = await request.json().catch(() => null);
	const ids = Array.isArray(body?.ids) ? body.ids : [];
	return json({ counted: await recordViews(locals.db, { viewerId: locals.user.id, postIds: ids }) });
}
