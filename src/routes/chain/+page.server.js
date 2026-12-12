// ⛓ Chain (file 12): look up a wallet by its address, bare or with any token's prefix.
// The full chain explorer and ledger proofs come with file 21.
import { PREFIXES, baseAddress, walletOwner } from '#lib/server/search.js';
import { accessView } from '#lib/server/trading.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const mine = (await locals.db.query(`select wallet_address from accounts where id = $1`, [locals.user.id])).rows[0].wallet_address;
	// In credits mode (file 17) the Chain is replaced by a note on how trading opens
	const access = await accessView(locals.db, locals.user.id);
	if (!access.on) return { access, q: '', mine, prefixes: PREFIXES, found: null, invalid: false };
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40);
	const found = q ? await walletOwner(locals.db, q) : null;
	return { access, q, mine, prefixes: PREFIXES, found, invalid: !!q && !baseAddress(q) };
}
