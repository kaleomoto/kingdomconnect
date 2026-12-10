// "Connect" on a profile, a match card or a search result: open my chat with that .tru name
import { error, redirect } from '@sveltejs/kit';
import { ChatError, openDirectByHandle } from '#lib/server/messages.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params, locals }) {
	if (!locals.user) redirect(303, `/signin?next=${encodeURIComponent(`/connect/to/${params.handle}`)}`);
	let chatId;
	try {
		chatId = await openDirectByHandle(locals.db, { meId: locals.user.id, handle: params.handle });
	} catch (e) {
		if (e instanceof ChatError) error(404, e.message);
		throw e;
	}
	redirect(303, `/connect/${chatId}`);
}
