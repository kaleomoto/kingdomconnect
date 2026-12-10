// Starts the server's services once: opens the database, applies migrations, makes sure the system
// wallets and the Jubilee Supply's genesis exist.
import { openDatabase, migrate } from './db.js';
import { ensureGenesis, ensureSystemWallets } from './ledger.js';

/** @typedef {{ databaseUrl?: string, dataDir?: string, migrations: {name: string, sql: string}[] }} AppConfig */

/** @param {import('./db.js').Database} db @param {{name: string, sql: string}[]} migrations */
export async function prepareDatabase(db, migrations) {
	await migrate(db, migrations);
	await ensureSystemWallets(db);
	await ensureGenesis(db);
	return db;
}

let ready = null;
/** @param {AppConfig} config */
export function getApp(config) {
	// The Cucumber suite runs the app in-process against its own fresh database for each scenario
	if (globalThis.__kingdomConnectTestDatabase) return Promise.resolve({ db: globalThis.__kingdomConnectTestDatabase });
	ready ||= (async () => {
		const db = await openDatabase({ url: config.databaseUrl, dataDir: config.dataDir });
		await prepareDatabase(db, config.migrations);
		return { db };
	})();
	return ready;
}
