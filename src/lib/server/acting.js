// The header's "paying and commenting as" picker (file 04): a church or business the member speaks for,
// kept in a cookie and checked against their roles each time it's used.
import { voicesOf, voiceFor } from './comments.js';

export const ACTING_COOKIE = 'kc_as';
const parse = (v) => { const m = /^(church|business):([0-9a-f-]{36})$/i.exec(String(v || '')); return m ? { type: m[1], id: m[2] } : null; };

/** Who the member is commenting as now: themselves, or a page they still speak for */
export async function actingAs(event) {
	const { locals, cookies } = event;
	if (!locals.user) return { type: 'person', id: null };
	return voiceFor(locals.db, locals.user.id, parse(cookies.get(ACTING_COOKIE)));
}

/** For the header: the pages the member can choose, and which one is chosen */
export async function actingChoices(event) {
	const voices = await voicesOf(event.locals.db, event.locals.user.id);
	const now = voices.length ? await actingAs(event) : { type: 'person', id: event.locals.user.id };
	return { voices, current: now.type === 'person' ? null : `${now.type}:${now.id}` };
}
