// The "love a post" form action, shared by every page that shows posts (feed, profiles)
import { fail } from '@sveltejs/kit';
import { moneyMessage } from './money.js';
import { lovePost, PostError } from './posts.js';
import { LedgerError } from './ledger.js';

/** @type {import('@sveltejs/kit').Action} */
export async function loveAction({ request, locals }) {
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
