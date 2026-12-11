// Sharing a post into Connect (file 04): who it can go to, and sending it
import { json, error } from '@sveltejs/kit';
import { sharePost, shareTargets, ChatError } from '#lib/server/messages.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ locals }) {
	if (!locals.user) error(401, 'Sign in first');
	return json(await shareTargets(locals.db, locals.user.id));
}

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in first');
	// JSON only, so another site's form can't share for a signed-in member
	if (!String(request.headers.get('content-type') || '').startsWith('application/json')) error(415, 'Send JSON');
	const b = await request.json().catch(() => null);
	if (!b) error(400, 'Send JSON');
	const list = (v) => (Array.isArray(v) ? v.slice(0, 200) : []);
	try {
		const sent = await sharePost(locals.db, {
			meId: locals.user.id, postId: String(b.postId || ''), note: String(b.note || ''),
			people: list(b.people).map((p) => ({ type: String(p?.type), id: String(p?.id) })),
			chatIds: list(b.chatIds).map(String), chatgroupIds: list(b.chatgroupIds).map(String)
		});
		return json({ sent });
	} catch (e) {
		if (e instanceof ChatError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
}
