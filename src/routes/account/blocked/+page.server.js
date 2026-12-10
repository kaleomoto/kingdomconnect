// 🚫 Blocked accounts, from your own profile's menu (files 02, 23)
import { fail } from '@sveltejs/kit';
import { blockedList, unblock } from '#lib/server/safety.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	return { blocked: await blockedList(locals.db, locals.user.id) };
}

/** @type {import('./$types').Actions} */
export const actions = {
	unblock: async ({ locals, request }) => {
		const f = await request.formData();
		const type = String(f.get('type') || ''), id = String(f.get('id') || '');
		const row = (await blockedList(locals.db, locals.user.id)).find((b) => b.type === type && b.id === id);
		if (!row) return fail(400, { error: 'That account isn’t blocked' });
		await unblock(locals.db, { meId: locals.user.id, type, id });
		return { unblocked: row.name };
	}
};
