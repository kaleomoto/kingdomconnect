// MatchConnect (Gherkin file 06)
import { fail } from '@sveltejs/kit';
import { addCustomItem, matchPage, MatchError, setGroupAllowed, setItems, setLocation } from '#lib/server/match.js';
import { COUNTRIES, REGIONS_BY_COUNTRY } from '#lib/places.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	return { match: await matchPage(locals.db, locals.user.id), countries: COUNTRIES, regions: REGIONS_BY_COUNTRY };
}

const handle = (action, fn) => async ({ request, locals }) => {
	const f = await request.formData();
	try {
		return { action, ...(await fn(f, locals)) };
	} catch (e) {
		if (e instanceof MatchError) return fail(400, { action, kind: f.get('kind'), error: e.message });
		throw e;
	}
};

/** @type {import('./$types').Actions} */
export const actions = {
	items: handle('items', async (f, locals) => {
		const kind = String(f.get('kind'));
		await setItems(locals.db, { actorId: locals.user.id, kind, items: f.getAll('item').map(String) });
		return { kind, saved: true };
	}),
	custom: handle('custom', async (f, locals) => {
		const kind = String(f.get('kind'));
		const r = await addCustomItem(locals.db, { actorId: locals.user.id, kind, item: String(f.get('item') || ''), category: String(f.get('category') || '') });
		return { kind, added: r[kind === 'offer' ? 'offers' : 'needs'].at(-1) };
	}),
	place: handle('place', async (f, locals) => {
		await setLocation(locals.db, locals.user.id, { city: f.get('city'), region: f.get('region'), country: f.get('country') });
		return { placed: true };
	}),
	allow: handle('allow', async (f, locals) => {
		await setGroupAllowed(locals.db, locals.user.id, String(f.get('group')), f.get('on') === 'true');
		return {};
	})
};
