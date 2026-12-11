// Activity: being tagged, and replies to my comments (file 04)
import { notificationsFor, markAllRead } from '#lib/server/tags.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	const items = await notificationsFor(locals.db, locals.user.id);
	await markAllRead(locals.db, locals.user.id);
	return { items };
}
