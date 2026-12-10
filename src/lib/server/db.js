// One database interface for the whole server.
// - With DATABASE_URL set (Supabase in production), it uses a normal Postgres connection pool.
// - Without it, it runs PGlite: real Postgres compiled to WebAssembly, stored in ./.data/pglite
//   (or kept in memory for tests). The same SQL runs on both.
import { mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * @typedef {{ query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> }} Queryable
 * @typedef {Queryable & { transaction: <T>(fn: (tx: Queryable) => Promise<T>) => Promise<T>, close: () => Promise<void> }} Database
 */

/** @param {{ url?: string, dataDir?: string }} opts @returns {Promise<Database>} */
/** loadDataDir: a PGlite snapshot (from raw.dumpDataDir) to start from, which tests use to skip migrations */
export async function openDatabase({ url = '', dataDir = './.data/pglite', loadDataDir = undefined } = {}) {
	if (url) {
		const { default: pg } = await import('pg');
		// Postgres numeric comes back as text, which is what the ledger wants (no floating point)
		const pool = new pg.Pool({ ...(await connectionOptions(url)), max: 5 });
		return {
			query: (sql, params) => pool.query(sql, params),
			async transaction(fn) {
				const client = await pool.connect();
				try {
					await client.query('begin');
					const out = await fn({ query: (sql, params) => client.query(sql, params) });
					await client.query('commit');
					return out;
				} catch (e) {
					await client.query('rollback').catch(() => {});
					throw e;
				} finally {
					client.release();
				}
			},
			close: () => pool.end()
		};
	}
	const { PGlite } = await import('@electric-sql/pglite');
	if (dataDir !== 'memory') await mkdir(dataDir, { recursive: true });
	const db = loadDataDir ? new PGlite({ loadDataDir }) : dataDir === 'memory' ? new PGlite() : new PGlite(dataDir);
	await db.waitReady;
	// PGlite runs one statement at a time; this queue keeps transactions from interleaving
	let chain = Promise.resolve();
	const exclusive = (fn) => {
		const run = chain.then(fn, fn);
		chain = run.catch(() => {});
		return run;
	};
	return {
		query: (sql, params) => exclusive(() => (params?.length ? db.query(sql, params) : db.exec(sql).then((r) => r[r.length - 1] || { rows: [] }))),
		transaction: (fn) => exclusive(() => db.transaction((tx) => fn({ query: (sql, params) => (params?.length ? tx.query(sql, params) : tx.exec(sql).then((r) => r[r.length - 1] || { rows: [] })) }))),
		close: () => db.close(),
		raw: db
	};
}

/**
 * Supabase signs its database certificates with its own root, so for Supabase hosts the connection is
 * checked against that root (plus the usual public ones) instead of skipping the check.
 */
export async function connectionOptions(url) {
	const u = new URL(url);
	if (!/\.supabase\.(com|co)$/.test(u.hostname)) return { connectionString: url };
	const { rootCertificates } = await import('node:tls');
	const { SUPABASE_ROOT_2021_CA } = await import('./certs/supabase-root-2021.js');
	u.searchParams.delete('sslmode'); // the ssl option below decides, and the connection string would override it
	return { connectionString: u.toString(), ssl: { ca: [...rootCertificates, SUPABASE_ROOT_2021_CA], rejectUnauthorized: true, servername: u.hostname } };
}

/** Read db/migrations/*.sql from disk (scripts and tests; the web app bundles them instead) */
export async function readMigrations(dir = path.resolve('db/migrations')) {
	const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
	return Promise.all(files.map(async (name) => ({ name, sql: await readFile(path.join(dir, name), 'utf8') })));
}

/** Apply every migration not yet applied, in name order. @param {{name: string, sql: string}[]} migrations */
export async function migrate(db, migrations) {
	await db.query(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
	// Like every table here: row level security on, no policies, so only the server's own role can touch it
	await db.query(`alter table schema_migrations enable row level security`);
	const done = new Set((await db.query('select name from schema_migrations')).rows.map((r) => r.name));
	for (const m of [...migrations].sort((x, y) => x.name.localeCompare(y.name))) {
		if (done.has(m.name)) continue;
		await db.transaction(async (tx) => {
			await tx.query(m.sql);
			await tx.query('insert into schema_migrations (name) values ($1)', [m.name]);
		});
	}
}
