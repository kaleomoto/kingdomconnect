// 🎯 A targeted campaign for a post (file 18): pick cities members live in and the needs or offers they
// list, see the audience, and launch with a budget. Each person in it is reached at most once.
import { error, fail, redirect } from '@sveltejs/kit';
import { getPost } from '#lib/server/posts.js';
import { LedgerError } from '#lib/server/ledger.js';
import { spendingAs } from '#lib/server/acting.js';
import { audienceOf, launchCampaign, memberCities, memberLists, sabbathFor, usdPer1000 } from '#lib/server/ads.js';

/** The chosen cities, needs and offers, from the page's query or form */
function chosen(get, cities, lists) {
	const pick = (key, list) => [...new Set(get(key))].filter((v) => list.includes(v));
	return {
		cities: pick('city', cities.map((c) => c.key)).map((k) => cities.find((c) => c.key === k)),
		needs: pick('need', lists.needs.map((x) => x.item)),
		offers: pick('offer', lists.offers.map((x) => x.item))
	};
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, params, url }) {
	if (!locals.user) redirect(303, `/signin?next=/p/${params.id}/campaign`);
	const post = await getPost(locals.db, { postId: params.id, viewerId: locals.user.id });
	if (!post) error(404, 'This post isn’t available any more.');
	const cities = await memberCities(locals.db);
	const lists = await memberLists(locals.db);
	const sel = chosen((k) => url.searchParams.getAll(k), cities, lists);
	const exclude = [locals.user.id, ...(post.authorType === 'person' ? [post.authorId] : [])];
	const any = sel.cities.length || sel.needs.length || sel.offers.length;
	const audience = any ? (await audienceOf(locals.db, { ...sel, exclude })).length : null;
	const sabbath = await sabbathFor(locals.db, locals.user.id);
	return {
		post: { id: post.id, authorName: post.authorName, content: post.content },
		cities, lists, audience, usdPer1000: usdPer1000(1n),
		selected: { cities: sel.cities.map((c) => c.key), needs: sel.needs, offers: sel.offers },
		sabbath: sabbath.active ? new Date(sabbath.end).toISOString() : null
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	launch: async (event) => {
		const { locals, params, request } = event;
		const f = await request.formData();
		const sel = chosen((k) => f.getAll(k).map(String), await memberCities(locals.db), await memberLists(locals.db));
		const payer = await spendingAs(event);
		try {
			const r = await launchCampaign(locals.db, {
				actorId: locals.user.id, postId: params.id, ...sel, budget: String(f.get('budget') ?? ''), bid: String(f.get('bid') || '1'), payer
			});
			return { launched: r.message, audience: r.audience };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { error: e.code === 'insufficient_funds' ? '⚠ Not enough TRUgv' : e.message });
			throw e;
		}
	}
};
