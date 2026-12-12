// A paid-view report from the browser (file 18): a boosted post stayed at least half on screen for 2 seconds.
// The server decides whether it's charged: once per person per ad, never their own, 60 an hour at most.
import { json, error } from '@sveltejs/kit';
import { recordAdView } from '#lib/server/ads.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in first');
	// JSON only: another site's plain form can't report views for a signed-in member
	if (!String(request.headers.get('content-type') || '').startsWith('application/json')) error(415, 'Send JSON');
	const body = await request.json().catch(() => null);
	const postId = String(body?.postId ?? '');
	if (!UUID.test(postId)) error(400, 'Which post?');
	const r = await recordAdView(locals.db, { viewerId: locals.user.id, postId });
	return json({ charged: r.charged, earned: r.earned?.toString() ?? '0', reason: r.reason ?? null });
}
