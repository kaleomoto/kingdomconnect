import { error } from '@sveltejs/kit';
import { resolveHandle } from '#lib/server/accounts.js';
import { listFeed } from '#lib/server/posts.js';
import { offersAndNeeds } from '#lib/server/match.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, locals }) {
	const who = await resolveHandle(locals.db, params.handle);
	if (!who || who.ownerType !== 'person') error(404, 'No one has that .tru name');
	return { who, lists: await offersAndNeeds(locals.db, 'person', who.ownerId), posts: await listFeed(locals.db, { viewerId: locals.user.id, authorId: who.ownerId }) };
}
