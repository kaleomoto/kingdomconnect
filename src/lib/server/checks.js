// The nightly checks from Gherkin files 30 and 31, and what happens when one fails:
// admins are alerted (an entry in the audit log, which the admin panel will surface) and
// TRUc withdrawals pause until a later run passes.
import { nightlyChecks } from './ledger.js';
import { chainChecks } from './chain/bridge.js';

const bigintSafe = (k, v) => (typeof v === 'bigint' ? v.toString() : v);

/** Run every check; pause or resume withdrawals to match. Returns { ok, results }. */
export async function runNightlyChecks(db, cfg) {
	const results = await nightlyChecks(db);
	if (cfg) results.push(...(await chainChecks(db, cfg).catch((e) => [{ check: 'the chain can be reached', ok: false, detail: String(e?.message || e) }])));
	const failed = results.filter((r) => !r.ok);
	if (failed.length) {
		await db.query(`insert into audit_log (action, detail) values ('ledger_check_failed', $1)`, [JSON.stringify(failed, bigintSafe)]);
		await db.query(
			`insert into chain_state (key, value) values ('withdrawals_paused', $1) on conflict (key) do update set value = excluded.value`,
			[failed.map((r) => r.check).join('; ')]
		);
		console.error('LEDGER CHECK FAILED', failed.map((r) => r.check));
	} else {
		const was = (await db.query(`delete from chain_state where key = 'withdrawals_paused' returning value`)).rows[0];
		if (was) await db.query(`insert into audit_log (action, detail) values ('withdrawals_resumed', $1)`, [JSON.stringify({ after: was.value })]);
	}
	return { ok: failed.length === 0, results };
}

/** Why withdrawals are paused, or null when they aren't */
export async function withdrawalsPaused(db) {
	return (await db.query(`select value from chain_state where key = 'withdrawals_paused'`)).rows[0]?.value ?? null;
}
