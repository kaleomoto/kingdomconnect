// ⛓ Chain (file 12): look up a wallet by its address, bare or with any token's prefix.
// The full chain explorer and ledger proofs come with file 21.
import { PREFIXES, baseAddress, walletOwner } from '#lib/server/search.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40);
	const mine = (await locals.db.query(`select wallet_address from accounts where id = $1`, [locals.user.id])).rows[0].wallet_address;
	const found = q ? await walletOwner(locals.db, q) : null;
	return { q, mine, prefixes: PREFIXES, found, invalid: !!q && !baseAddress(q) };
}
