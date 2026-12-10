import { fail } from '@sveltejs/kit';
import { moneyMessage } from '#lib/server/money.js';
import { createPost, listFeed, lovePost, PostError } from '#lib/server/posts.js';
import { LedgerError } from '#lib/server/ledger.js';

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
	love: async ({ request, locals }) => {
		const f = await request.formData();
		const amount = BigInt(String(f.get('amount') || '0').replace(/\D/g, '') || '0');
		if (amount <= 0n) return fail(400, { action: 'love', error: 'Pick an amount' }); // the chips offer 1, 5, 10 and 25; any whole amount works
		try {
			await lovePost(locals.db, { actorId: locals.user.id, postId: String(f.get('postId')), amount, idempotencyKey: f.get('key') ? String(f.get('key')) : null });
		} catch (e) {
			if (e instanceof PostError || e instanceof LedgerError) return fail(400, { action: 'love', error: moneyMessage(e, 'TRUG') });
			throw e;
		}
		return { action: 'love', loved: amount.toString() };
	}
};
