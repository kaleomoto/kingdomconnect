// Shared by the Connect pages: run a form action, turning a ChatError into a form error
import { fail } from '@sveltejs/kit';
import { ChatError } from '#lib/server/messages.js';

/** @param {string} action @param {(f: FormData, locals: App.Locals) => Promise<object|void>} fn */
export const chatAction = (action, fn) => async ({ request, locals }) => {
	const f = await request.formData();
	try {
		return { action, ...((await fn(f, locals)) || {}) };
	} catch (e) {
		if (e instanceof ChatError) return fail(400, { action, error: e.message, body: String(f.get('body') ?? '') });
		throw e;
	}
};
