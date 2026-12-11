// "Connect" on a profile, a match card or a search result: open my chat with that .tru name. When the
// person is married with couple Connect on, it opens one group chat with both spouses instead (file 08).
import { error, redirect } from '@sveltejs/kit';
import { ChatError, openDirectByHandle } from '#lib/server/messages.js';
import { accountByHandle } from '#lib/server/safety.js';
import { coupleTarget, openCoupleChat } from '#lib/server/marriages.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params, locals }) {
	if (!locals.user) redirect(303, `/signin?next=${encodeURIComponent(`/connect/to/${params.handle}`)}`);
	let chatId;
	try {
		const who = await accountByHandle(locals.db, params.handle);
		const couple = who?.type === 'person' ? await coupleTarget(locals.db, { meId: locals.user.id, personId: who.id }) : null;
		chatId = couple
			? await openCoupleChat(locals.db, { meId: locals.user.id, target: couple })
			: await openDirectByHandle(locals.db, { meId: locals.user.id, handle: params.handle });
	} catch (e) {
		if (e instanceof ChatError) error(404, e.message);
		throw e;
	}
	redirect(303, `/connect/${chatId}`);
}
