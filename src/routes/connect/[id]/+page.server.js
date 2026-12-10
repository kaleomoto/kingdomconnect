// One chat: its messages, the composer, Group info and the chat's options
import { error, redirect } from '@sveltejs/kit';
import { ChatError, chatView, leaveGroup, removeFromList, renameGroup, sendMessage, setFavorite } from '#lib/server/messages.js';
import { chatAction } from '../actions.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, locals }) {
	try {
		return { chat: await chatView(locals.db, { chatId: params.id, meId: locals.user.id }) };
	} catch (e) {
		if (e instanceof ChatError) error(404, e.message);
		throw e;
	}
}

const withChat = (action, fn) => async (event) => chatAction(action, (f, locals) => fn(f, locals, event.params.id))(event);

/** @type {import('./$types').Actions} */
export const actions = {
	send: withChat('send', async (f, locals, chatId) => {
		await sendMessage(locals.db, { chatId, senderId: locals.user.id, body: f.get('body') });
		return { sent: true };
	}),
	rename: withChat('rename', async (f, locals, chatId) => {
		const name = await renameGroup(locals.db, { chatId, meId: locals.user.id, name: f.get('name') });
		return { renamed: name };
	}),
	leave: withChat('leave', async (_f, locals, chatId) => {
		await leaveGroup(locals.db, { chatId, meId: locals.user.id });
		return { left: true };
	}),
	favorite: withChat('favorite', async (f, locals, chatId) => {
		await setFavorite(locals.db, { chatId, meId: locals.user.id, on: f.get('on') === 'true' });
	}),
	remove: withChat('remove', async (_f, locals, chatId) => {
		await removeFromList(locals.db, { chatId, meId: locals.user.id });
		redirect(303, '/connect?removed=1');
	})
};
