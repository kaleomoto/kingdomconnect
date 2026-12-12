// Admin tasks that don't have a screen yet. Uses DATABASE_URL, or the local PGlite database
// (stop `npm run dev` first: PGlite allows one process at a time).
//
//   npm run admin -- grant-admin @handle              give a member the Kingdom Connect admin role
//   npm run admin -- truc-price 0.50 --by @handle     set the TRUc price in dollars (used for withdrawal fees)
//   npm run admin -- truc-price                       show the current TRUc price
//   WALLET_PASSWORD=… npm run admin -- jubilee-key    give the Jubilee Supply a new private key (printed once),
//                                                     so the stewards can connect it like a separate wallet
//   npm run admin -- jubilee-waiting                  TRUcys from exchanges still to issue on BNB Smart Chain
//   npm run admin -- jubilee-issued                   after issuing them on chain, mark them issued
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { resolveHandle, grantStaffRole } from '../src/lib/server/accounts.js';
import { systemWalletKey, markExchangesIssued } from '../src/lib/server/jubilee.js';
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
	} else if (cmd === 'jubilee-key') {
		const password = process.env.WALLET_PASSWORD;
		if (!password) throw new Error('Set WALLET_PASSWORD to the password the stewards will use (at least 6 characters)');
		const key = await systemWalletKey(db, { kind: 'jubilee_supply', password });
		console.log(`Jubilee Supply private key (shown once — store it with the password somewhere safe):\n${key}`);
	} else if (cmd === 'jubilee-waiting') {
		const r = (await db.query(`select count(*)::int as n, coalesce(sum(trucys), 0)::text as t from jubilee_exchanges where chain_issued_at is null`)).rows[0];
		console.log(`${r.n} exchanges waiting: ${r.t} TRUcys to issue on BNB Smart Chain`);
	} else if (cmd === 'jubilee-issued') {
		console.log(`Marked ${await markExchangesIssued(db)} TRUcys as issued on chain`);
	} else {
		console.log('Usage: npm run admin -- grant-admin @handle | truc-price [0.50 --by @handle] | jubilee-key | jubilee-waiting | jubilee-issued');
		process.exitCode = 1;
	}
} catch (e) {
	console.error(e.message);
	process.exitCode = 1;
} finally {
	await db.close();
}
