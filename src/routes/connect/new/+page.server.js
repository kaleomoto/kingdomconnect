// "New message": one person opens a one-to-one chat; two or more make a group chat
import { redirect } from '@sveltejs/kit';
import { GROUP_MAX_OTHERS, GROUP_NAME_MAX, searchConnect, startConversation } from '#lib/server/messages.js';
import { chatAction } from '../actions.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const q = (url.searchParams.get('q') || '').trim();
	const found = q ? await searchConnect(locals.db, q, locals.user.id, 20) : [];
	return { q, people: found.filter((r) => r.type === 'person'), max: GROUP_MAX_OTHERS, nameMax: GROUP_NAME_MAX };
}

/** @type {import('./$types').Actions} */
export const actions = {
	start: chatAction('start', async (f, locals) => {
		const r = await startConversation(locals.db, { meId: locals.user.id, picked: f.getAll('person').map(String), name: f.get('name') || '' });
		redirect(303, `/connect/${r.chatId}`);
	})
};
