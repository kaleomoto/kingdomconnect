// Search (file 12): people, churches, businesses, items and posts, nearest first, or near a place
import { search } from '#lib/server/search.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const p = url.searchParams;
	return { result: await search(locals.db, { viewerId: locals.user.id, q: p.get('q') ?? '', near: p.get('near') ?? '', only: p.get('only') ?? '' }) };
}
