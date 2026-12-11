// 💍 Marriage (Gherkin file 08): link your profile with your spouse's once you both agree
import { fail } from '@sveltejs/kit';
import { MarriageError, confirmMarriage, endRequest, markAnnounced, marriageOf, requestMarriage, searchSpouse, setCoupleConnect, unlinkMarriage } from '#lib/server/marriages.js';
import { MARRIAGE_TEXT } from '#lib/marriage.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const marriage = await marriageOf(locals.db, locals.user.id);
	// Tell the requester once that the other person confirmed
	let announce = null;
	if (marriage?.announce) {
		announce = MARRIAGE_TEXT.confirmed(marriage.spouse?.name);
		await markAnnounced(locals.db, { meId: locals.user.id, marriageId: marriage.id });
	}
	const q = url.searchParams.get('q') ?? '';
	return {
		marriage, announce, q,
		results: marriage ? [] : await searchSpouse(locals.db, { meId: locals.user.id, text: q })
	};
}

/** Each action answers with the words the prototype shows */
const run = (fn) => async ({ locals, request }) => {
	const f = await request.formData();
	try {
		return await fn(locals, f);
	} catch (e) {
		if (e instanceof MarriageError) return fail(400, { error: e.message });
		throw e;
	}
};

/** @type {import('./$types').Actions} */
export const actions = {
	request: run((locals, f) => requestMarriage(locals.db, { meId: locals.user.id, spouseId: String(f.get('spouse') || ''), role: String(f.get('role') || '') })),
	cancel: run((locals) => endRequest(locals.db, { meId: locals.user.id })),
	decline: run((locals) => endRequest(locals.db, { meId: locals.user.id })),
	confirm: run((locals) => confirmMarriage(locals.db, { meId: locals.user.id })),
	unlink: run((locals) => unlinkMarriage(locals.db, { meId: locals.user.id })),
	couple: run((locals, f) => setCoupleConnect(locals.db, { meId: locals.user.id, on: f.get('on') === 'true' }))
};
