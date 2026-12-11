// Businesses (file 10): every business page, by category, and the way to start one
import { CATEGORIES, listBusinesses } from '#lib/server/storefronts.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const c = url.searchParams.get('category');
	const category = CATEGORIES.includes(c ?? '') ? c : null;
	return { businesses: await listBusinesses(locals.db, { category }), categories: CATEGORIES, category };
}
