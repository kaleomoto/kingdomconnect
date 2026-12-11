// A church's or business's page, for now its name and posts, so @tags and links to it land somewhere
// (file 04). The full pages come with files 09 and 10.
import { error, redirect } from '@sveltejs/kit';
import { resolveHandle } from '#lib/server/accounts.js';
import { listFeed } from '#lib/server/posts.js';
import { loveAction } from '#lib/server/love-action.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, locals }) {
	const who = await resolveHandle(locals.db, params.handle);
	if (!who) error(404, 'No one has that .tru name');
	if (who.ownerType === 'person') redirect(307, `/u/${who.handle}`);
	if (!['church', 'business'].includes(who.ownerType)) error(404, 'No one has that .tru name');
	const posts = await listFeed(locals.db, { viewerId: locals.user.id, authorId: who.ownerId, limit: 50 });
	return { org: { type: who.ownerType, name: who.name, handle: who.handle }, posts };
}

/** @type {import('./$types').Actions} */
export const actions = { love: loveAction };
