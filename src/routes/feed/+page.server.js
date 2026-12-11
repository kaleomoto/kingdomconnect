// The home feed (Gherkin file 03)
import { fail } from '@sveltejs/kit';
import { createPost, deletePost, feed, markFulfilled, PostError } from '#lib/server/posts.js';
import { LedgerError, balancesFor } from '#lib/server/ledger.js';
import { moneyMessage } from '#lib/server/money.js';
import { loveAction } from '#lib/server/love-action.js';
import { addComment, deleteComment, giftComment, giftSent, CommentError } from '#lib/server/comments.js';
import { actingAs } from '#lib/server/acting.js';
import { FULFILLED_NOTE, PHOTO_MAX, PHOTO_TOO_BIG, POST_DELETED } from '#lib/feed-rules.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const q = url.searchParams;
	const view = await feed(locals.db, { viewerId: locals.user.id, tab: q.get('tab') || 'foryou', sort: q.get('sort'), filter: q.get('filter') || 'all' });
	const b = await balancesFor(locals.db, 'person', locals.user.id);
	return { ...view, trugv: b.TRUG.main.amount };
}

const whole = (v) => { const s = String(v ?? '').replace(/[,\s]/g, ''); return /^\d+$/.test(s) ? BigInt(s) : null; };

/** @type {import('./$types').Actions} */
export const actions = {
	post: async ({ request, locals }) => {
		const f = await request.formData();
		const content = String(f.get('content') || '');
		const type = String(f.get('type') || 'post');
		const file = f.get('photo');
		let photo = null;
		if (file && typeof file === 'object' && file.size > 0) {
			if (file.size >= PHOTO_MAX) return fail(400, { action: 'post', content, type, error: PHOTO_TOO_BIG });
			photo = new Uint8Array(await file.arrayBuffer());
		}
		let boost = null;
		if (f.get('boost') === 'on') {
			const budget = whole(f.get('budget')), bid = whole(f.get('bid'));
			if (!budget || !bid) return fail(400, { action: 'post', content, type, error: 'Enter a boost budget and a price per view' });
			boost = { budget, bid };
		}
		try {
			await createPost(locals.db, { actorId: locals.user.id, type, content, photo, boost });
		} catch (e) {
			if (e instanceof PostError) return fail(400, { action: 'post', content, type, error: e.message });
			if (e instanceof LedgerError) return fail(400, { action: 'post', content, type, error: e.code === 'insufficient_funds' ? '⚠ Exceeds balance' : moneyMessage(e, 'TRUG') });
			throw e;
		}
		return { action: 'post', posted: true };
	},
	delete: async ({ request, locals }) => {
		const f = await request.formData();
		try {
			await deletePost(locals.db, { postId: String(f.get('postId') || ''), actorId: locals.user.id });
		} catch (e) {
			if (e instanceof PostError) return fail(400, { action: 'delete', error: e.message });
			throw e;
		}
		return { action: 'delete', message: POST_DELETED };
	},
	fulfill: async ({ request, locals }) => {
		const f = await request.formData();
		const on = f.get('on') === 'true';
		try {
			await markFulfilled(locals.db, { postId: String(f.get('postId') || ''), actorId: locals.user.id, on });
		} catch (e) {
			if (e instanceof PostError) return fail(400, { action: 'fulfill', error: e.message });
			throw e;
		}
		return { action: 'fulfill', message: on ? FULFILLED_NOTE : 'Marked as still needed.' };
	},
	love: loveAction,

	// ── Comments (file 04): posted from any page that shows posts ──
	comment: async (event) => {
		const { request, locals } = event;
		const f = await request.formData();
		const postId = String(f.get('postId') || ''), parentId = String(f.get('parentId') || '') || null;
		try {
			await addComment(locals.db, { actorId: locals.user.id, as: await actingAs(event), postId, parentId, body: String(f.get('body') || '') });
		} catch (e) {
			if (e instanceof CommentError) return fail(400, { action: 'comment', postId, error: e.message });
			throw e;
		}
		return { action: 'comment', postId, commented: true };
	},
	deleteComment: async ({ request, locals }) => {
		const f = await request.formData();
		try {
			await deleteComment(locals.db, { actorId: locals.user.id, commentId: String(f.get('commentId') || '') });
		} catch (e) {
			if (e instanceof CommentError) return fail(400, { action: 'deleteComment', error: e.message });
			throw e;
		}
		return { action: 'deleteComment', message: 'Comment deleted.' };
	},
	gift: async ({ request, locals }) => {
		const f = await request.formData();
		const amount = whole(f.get('amount'));
		if (!amount) return fail(400, { action: 'gift', error: 'Pick an amount' });
		try {
			const r = await giftComment(locals.db, { actorId: locals.user.id, commentId: String(f.get('commentId') || ''), amount });
			return { action: 'gift', message: giftSent(amount, r.firstName) };
		} catch (e) {
			if (e instanceof CommentError) return fail(400, { action: 'gift', error: e.message });
			if (e instanceof LedgerError) return fail(400, { action: 'gift', error: `⚠ ${moneyMessage(e, 'TRUG')}` });
			throw e;
		}
	}
};
