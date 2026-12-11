// The header's "paying and commenting as" picker (file 04): a church or business the member speaks for,
// kept in a cookie and checked against their roles each time it's used.
import { voicesOf, voiceFor } from './comments.js';
import { balancesFor, canSpendFrom, ownerWalletId } from './ledger.js';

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

/**
 * Whose wallet the member pays from (file 05's "switch wallets in the header"): the chosen page's, when
 * they're its admin or treasurer, else their own. With its balances, for the Back sheet's checks.
 */
export async function spendingAs(event) {
	const { locals } = event;
	const voice = await actingAs(event);
	let who = { type: 'person', id: locals.user.id, name: locals.user.name };
	if (voice.type !== 'person') {
		const wallet = await ownerWalletId(locals.db, voice.type, voice.id, 'main', 'TRUG');
		if (await canSpendFrom(locals.db, locals.user.id, wallet)) {
			const o = (await locals.db.query(`select name from organizations where id = $1`, [voice.id])).rows[0];
			who = { type: voice.type, id: voice.id, name: o?.name ?? '' };
		}
	}
	const b = await balancesFor(locals.db, who.type, who.id);
	return { ...who, balances: { TRUG: b.TRUG?.main?.amount ?? '0', TRUT: b.TRUT?.main?.amount ?? '0', TRUC: b.TRUC?.main?.amount ?? '0' } };
}
