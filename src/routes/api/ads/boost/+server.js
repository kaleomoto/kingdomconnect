// What a post's Boost window shows (file 18): its boosts by bid, paid views, campaigns, the Sabbath and what I have
import { json, error } from '@sveltejs/kit';
import { boostInfo, sabbathFor } from '#lib/server/ads.js';
import { spendingAs } from '#lib/server/acting.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** @type {import('./$types').RequestHandler} */
export async function GET(event) {
	const { locals, url } = event;
	if (!locals.user) error(401, 'Sign in first');
	const postId = url.searchParams.get('post') ?? '';
	if (!UUID.test(postId)) error(400, 'Which post?');
	const info = await boostInfo(locals.db, postId, locals.user.id);
	const sabbath = await sabbathFor(locals.db, locals.user.id);
	const payer = await spendingAs(event);
	return json({ ...info, have: payer.balances.TRUG, payerName: payer.type === 'person' ? null : payer.name, sabbath: sabbath.active ? new Date(sabbath.end).toISOString() : null });
}
