// A shared post (file 01). Members see the post; anyone else sees who shared it, with the post hidden
// until they join or sign in, which brings them back here.
import { error } from '@sveltejs/kit';
import { getPost } from '#lib/server/posts.js';
import { loveAction } from '#lib/server/love-action.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, params, url }) {
	const from = String(url.searchParams.get('from') || '').toLowerCase();
	const sharer = /^[a-z0-9_]{1,20}$/.test(from) ? (await locals.db.query(
		`select a.display_name as name, h.handle from handles h join accounts a on a.id = h.owner_id and a.deleted_at is null
		 where h.handle = $1 and h.owner_type = 'person'`, [from])).rows[0] ?? null : null;
	const back = `/p/${params.id}${from ? `?from=${from}` : ''}`;
	if (!locals.user) return { post: null, sharer, back }; // nothing about the post itself, not even whether it exists
	const post = await getPost(locals.db, { postId: params.id, viewerId: locals.user.id });
	if (!post) error(404, 'This post isn’t available any more.');
	return { post, sharer, back };
}

/** @type {import('./$types').Actions} */
export const actions = {
	love: async (event) => {
		if (!event.locals.user) error(401, 'Sign in to love a post');
		return loveAction(event);
	}
};
