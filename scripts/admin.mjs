// Admin tasks that don't have a screen yet. Uses DATABASE_URL, or the local PGlite database
// (stop `npm run dev` first: PGlite allows one process at a time).
//
//   npm run admin -- grant-admin @handle              give a member the Kingdom Connect admin role
//   npm run admin -- truc-price 0.50 --by @handle     set the TRUc price in dollars (used for withdrawal fees)
//   npm run admin -- truc-price                       show the current TRUc price
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { resolveHandle, grantStaffRole } from '../src/lib/server/accounts.js';
import { setTrucPrice, trucUsd, priceText } from '../src/lib/server/chain/fees.js';

const [cmd, arg, ...rest] = process.argv.slice(2);
const by = rest[rest.indexOf('--by') + 1];
const db = await prepareDatabase(await openDatabase({ url: process.env.DATABASE_URL, dataDir: process.env.PGLITE_DIR || './.data/pglite' }), await readMigrations());
const member = async (h) => {
	const r = await resolveHandle(db, h);
	if (!r || r.ownerType !== 'person') throw new Error(`No member is called ${h}`);
	return r;
};
try {
	if (cmd === 'grant-admin' && arg) {
		const m = await member(arg);
		await grantStaffRole(db, { accountId: m.ownerId, role: 'admin' });
		console.log(`@${m.handle}.tru is now a Kingdom Connect admin`);
	} else if (cmd === 'truc-price' && arg) {
		if (!by || rest.indexOf('--by') < 0) throw new Error('Say which admin is setting it: --by @handle');
		const v = await setTrucPrice(db, { adminId: (await member(by)).ownerId, usd: arg });
		console.log(`TRUc price set to ${priceText(v)}`);
	} else if (cmd === 'truc-price') {
		const v = await trucUsd(db);
		console.log(v ? `TRUc price: ${priceText(v)}` : 'No TRUc price is set, so withdrawals can\'t start');
	} else {
		console.log('Usage: npm run admin -- grant-admin @handle | truc-price [0.50 --by @handle]');
		process.exitCode = 1;
	}
} catch (e) {
	console.error(e.message);
	process.exitCode = 1;
} finally {
	await db.close();
}
