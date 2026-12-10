// A member's Supporters or Supporting list (Gherkin file 02), after the prototype's SupportingListModal.
// Only the list's owner pins; only a supporter can stop supporting.
import { error, fail } from '@sveltejs/kit';
import { resolveHandle } from '#lib/server/accounts.js';
import { ProfileError, pinAt, stopSupporting, supportList, unpin } from '#lib/server/profiles.js';

const LISTS = ['supporters', 'supporting'];

async function owner(locals, params) {
	if (!LISTS.includes(params.list)) error(404, 'Not found');
	const who = await resolveHandle(locals.db, params.handle);
	if (!who || who.ownerType !== 'person') error(404, 'No one has that .tru name');
	return who;
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, locals }) {
	const who = await owner(locals, params);
	const l = await supportList(locals.db, who.ownerId, params.list);
	const iSupport = (await locals.db.query(`select 1 from supports where supporter_id = $1 and target_type = 'person' and target_id = $2`, [locals.user.id, who.ownerId])).rows.length > 0;
	return { who: { id: who.ownerId, handle: who.handle, name: who.name }, list: params.list, isOwn: who.ownerId === locals.user.id, iSupport, ...l };
}

const target = (f) => ({ type: String(f.get('type') ?? ''), id: String(f.get('id') ?? '') });
const failed = (e) => { if (e instanceof ProfileError) return fail(400, { error: e.message }); throw e; };

/** @type {import('./$types').Actions} */
export const actions = {
	pin: async ({ request, params, locals }) => {
		const who = await owner(locals, params);
		if (who.ownerId !== locals.user.id) return fail(403, { error: 'Only you can feature people on your lists' });
		const f = await request.formData();
		try {
			const slot = await pinAt(locals.db, { accountId: locals.user.id, list: params.list, ...target(f), slot: Number(f.get('slot')) });
			return { moved: target(f).id, slot };
		} catch (e) { return failed(e); }
	},
	unpin: async ({ request, params, locals }) => {
		const who = await owner(locals, params);
		if (who.ownerId !== locals.user.id) return fail(403, { error: 'Only you can feature people on your lists' });
		const f = await request.formData();
		await unpin(locals.db, { accountId: locals.user.id, list: params.list, ...target(f) });
		return { unpinned: target(f).id };
	},
	/** Stop supporting: always the signed-in member's own support, never someone else's */
	stop: async ({ request, locals }) => {
		const t = target(await request.formData());
		try {
			await stopSupporting(locals.db, { supporterId: locals.user.id, targetType: t.type, targetId: t.id });
			return { stopped: t.id };
		} catch (e) { return failed(e); }
	}
};
