// Me (file 12): my own things — profile, wallet, ProjectPool, Market, the Chain, help, and Admin for admins
import { adminCountsFor } from '#lib/server/admin.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	const me = (await locals.db.query(`select wallet_address, photo_version from accounts where id = $1`, [locals.user.id])).rows[0];
	return { address: me.wallet_address, photo: me.photo_version > 0 ? `/photo/${locals.user.id}?v=${me.photo_version}` : null, admin: await adminCountsFor(locals.db, locals.user.id) };
}
