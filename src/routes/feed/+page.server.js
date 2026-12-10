import { fail } from '@sveltejs/kit';
import { createPost, listFeed, PostError } from '#lib/server/posts.js';
import { loveAction } from '#lib/server/love-action.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	return { posts: await listFeed(locals.db, { viewerId: locals.user.id }) };
}

/** @type {import('./$types').Actions} */
export const actions = {
	post: async ({ request, locals }) => {
		const f = await request.formData();
		const content = String(f.get('content') || '');
		try {
			await createPost(locals.db, { actorId: locals.user.id, type: String(f.get('type') || 'post'), content });
		} catch (e) {
			if (e instanceof PostError) return fail(400, { action: 'post', content, error: e.message });
			throw e;
		}
		return { action: 'post', posted: true };
	},
	love: loveAction
};
