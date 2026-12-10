// Connect: my chats, Favorites and chatgroups, and finding people to message (Gherkin file 07)
import {
	chatList, createChatgroup, deleteChatgroup, messageChatgroup, moveToChatgroup, removeFromList, renameChatgroup, searchConnect, setFavorite
} from '#lib/server/messages.js';
import { chatAction } from './actions.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const q = (url.searchParams.get('q') || '').trim();
	return {
		q,
		results: q ? await searchConnect(locals.db, q, locals.user.id) : [],
		chats: await chatList(locals.db, locals.user.id)
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	favorite: chatAction('favorite', async (f, locals) => {
		await setFavorite(locals.db, { chatId: String(f.get('chat')), meId: locals.user.id, on: f.get('on') === 'true' });
	}),
	chatgroup: chatAction('chatgroup', async (f, locals) => {
		await createChatgroup(locals.db, { meId: locals.user.id, name: f.get('name'), chatIds: f.getAll('chat').map(String) });
	}),
	move: chatAction('move', async (f, locals) => {
		await moveToChatgroup(locals.db, { meId: locals.user.id, chatId: String(f.get('chat')), chatgroupId: String(f.get('chatgroup') || '') || null });
	}),
	renameChatgroup: chatAction('renameChatgroup', async (f, locals) => {
		await renameChatgroup(locals.db, { meId: locals.user.id, chatgroupId: String(f.get('chatgroup')), name: f.get('name') });
	}),
	deleteChatgroup: chatAction('deleteChatgroup', async (f, locals) => {
		await deleteChatgroup(locals.db, { meId: locals.user.id, chatgroupId: String(f.get('chatgroup')) });
	}),
	everyone: chatAction('everyone', async (f, locals) => {
		const sent = await messageChatgroup(locals.db, { meId: locals.user.id, chatgroupId: String(f.get('chatgroup')), body: f.get('body') });
		return { sent, chatgroup: String(f.get('chatgroup')) };
	}),
	remove: chatAction('remove', async (f, locals) => {
		await removeFromList(locals.db, { chatId: String(f.get('chat')), meId: locals.user.id });
		return { removed: true };
	})
};
