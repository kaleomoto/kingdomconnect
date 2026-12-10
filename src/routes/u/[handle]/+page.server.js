// A member's profile (Gherkin file 02), laid out after the prototype's ProfilePage
import { error } from '@sveltejs/kit';
import { balancesFor } from '#lib/server/ledger.js';
import { listFeed } from '#lib/server/posts.js';
import { catalog, offersAndNeeds } from '#lib/server/match.js';
import { profileByHandle } from '#lib/server/profiles.js';
import { loveAction } from '#lib/server/love-action.js';
import { replyRate } from '#lib/server/messages.js';

const TABS = ['posts', 'offers', 'needs', 'testimonials'];
const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, locals, url }) {
	const p = await profileByHandle(locals.db, params.handle, locals.user.id);
	if (!p) error(404, 'No one has that .tru name');
	const tab = TABS.includes(url.searchParams.get('tab') ?? '') ? url.searchParams.get('tab') : 'posts';
	const cats = await catalog(locals.db);
	const catOf = new Map(cats.flatMap((c) => c.items.map((i) => [norm(i), c])));
	const row = (item) => {
		const c = catOf.get(norm(item));
		return { item, emoji: c ? c.label.split(' ')[0] : null, category: c ? c.label.replace(/^\S+\s/, '') : null, color: c?.color ?? null };
	};
	const lists = await offersAndNeeds(locals.db, 'person', p.id);
	let wallet = null;
	if (p.isOwn) {
		const b = await balancesFor(locals.db, 'person', p.id);
		wallet = { TRUG: b.TRUG.main.amount, TRUT: b.TRUT.main.amount, TRUC: b.TRUC.main.amount };
	}
	return {
		p, tab, wallet, saved: url.searchParams.has('saved'), replyRate: await replyRate(locals.db, p.id),
		offers: lists.offers.map(row), needs: lists.needs.map(row),
		posts: tab === 'posts' ? await listFeed(locals.db, { viewerId: locals.user.id, authorId: p.id }) : []
	};
}

/** Loving a post here keeps you on the profile */
export const actions = { love: loveAction };
