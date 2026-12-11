// A member's profile (Gherkin file 02), laid out after the prototype's ProfilePage
import { error, fail } from '@sveltejs/kit';
import { balancesFor } from '#lib/server/ledger.js';
import { listFeed } from '#lib/server/posts.js';
import { catalog, offersAndNeeds } from '#lib/server/match.js';
import { profileByHandle } from '#lib/server/profiles.js';
import { loveAction } from '#lib/server/love-action.js';
import { replyRate } from '#lib/server/messages.js';
import { block, blockCount, isBlocked, unblock } from '#lib/server/safety.js';
import { coupleTarget, marriageOf } from '#lib/server/marriages.js';
import { testimonialsFor } from '#lib/server/testimonials.js';
import { testimonialActions } from '#lib/server/testimonial-actions.js';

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
	// "Married to" shows once both have agreed; my own profile also shows a request that's waiting (file 08)
	const m = await marriageOf(locals.db, p.id);
	const marriage = m && (m.linked || p.isOwn)
		? { linked: m.linked, spouse: m.spouse, iRequested: m.iRequested }
		: null;
	const couple = p.isOwn ? null : await coupleTarget(locals.db, { meId: locals.user.id, personId: p.id });
	return {
		p, tab, wallet, marriage, coupleConnect: couple ? { name: couple.name } : null, saved: url.searchParams.has('saved'), replyRate: await replyRate(locals.db, p.id),
		blocked: p.isOwn ? false : await isBlocked(locals.db, { meId: locals.user.id, type: 'person', id: p.id }),
		blockCount: p.isOwn ? await blockCount(locals.db, locals.user.id) : null,
		offers: lists.offers.map(row), needs: lists.needs.map(row),
		posts: tab === 'posts' ? await listFeed(locals.db, { viewerId: locals.user.id, authorId: p.id }) : [],
		testimonials: tab === 'testimonials' ? await testimonialsFor(locals.db, { target: { type: 'person', id: p.id }, viewerId: locals.user.id }) : null
	};
}

async function personFor(locals, handle) {
	const p = await profileByHandle(locals.db, handle, locals.user.id);
	if (!p) error(404, 'No one has that .tru name');
	return p;
}

/** Loving a post here keeps you on the profile; blocking is one-directional (files 02, 23) */
export const actions = {
	love: loveAction,
	...testimonialActions(async ({ locals, params }) => ({ type: 'person', id: (await personFor(locals, params.handle)).id })),
	block: async ({ locals, params }) => {
		const p = await personFor(locals, params.handle);
		if (p.isOwn) return fail(400, { error: 'You can’t block yourself' });
		await block(locals.db, { meId: locals.user.id, type: 'person', id: p.id });
		return { action: 'block' };
	},
	unblock: async ({ locals, params }) => {
		const p = await personFor(locals, params.handle);
		await unblock(locals.db, { meId: locals.user.id, type: 'person', id: p.id });
		return { action: 'unblock' };
	}
};
