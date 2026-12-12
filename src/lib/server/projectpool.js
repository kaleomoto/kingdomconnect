// ProjectPool timers and Proof of Act (Gherkin file 19): members time what they do, a witness confirms it,
// and approval mints the TRUtyu earned. Weights (TRUtyu per minute) are in #lib/job-weights.js.
import {
	DEFAULT_WEIGHTS, PERSONAL_TIMERS, JOB_CATEGORIES, OTHER_WEIGHTS, MAX_SESSION_MS, ONE_TIMER, VERSE,
	weightKey, weightFor, parseWeight, earnedFor, earnEvery, parseRemove, clockText, durationText, categoryAverage
} from '#lib/job-weights.js';
import { textIsClean } from '#lib/wordfilter.js';
import { ownerWalletId, postTransaction, systemWalletId, LedgerError } from './ledger.js';
import { hasStaffRole } from './accounts.js';
import { notify } from './tags.js';
import { nowMs } from './clock.js';

export { VERSE, ONE_TIMER };
export const TRUTYS = 1_000_000n; // TRUtys in one TRUtyu
export class PoolError extends LedgerError {}

// ── Weights ──

/** Admin changes to weights, by weight key */
export async function weightOverrides(q) {
	return new Map((await q.query(`select name, weight from job_weight_overrides`)).rows.map((r) => [r.name, r.weight]));
}
/** The weight a timer named `name` earns now; a custom offer earns its category's average */
export async function weightOf(q, name) {
	const category = (await q.query(`select category from match_items where item = $1`, [weightKey(name)])).rows[0]?.category ?? null;
	return weightFor(name, { overrides: await weightOverrides(q), category });
}

/** An admin changes a job's weight: a whole number from 1 to 100. Running timers keep their weight. */
export async function setJobWeight(db, { adminId, name, weight }) {
	if (!(await hasStaffRole(db, adminId, 'admin'))) throw new PoolError('forbidden', 'Only Kingdom Connect admins can change job weights');
	const key = weightKey(name);
	if (!DEFAULT_WEIGHTS.has(key)) throw new PoolError('unknown', `“${name}” isn’t a listed job`);
	const w = parseWeight(weight);
	if (w === null) throw new PoolError('weight', '⚠ Weights are whole numbers from 1 to 100');
	return db.transaction(async (q) => {
		const old = (await weightOverrides(q)).get(key) ?? DEFAULT_WEIGHTS.get(key);
		await q.query(
			`insert into job_weight_overrides (name, weight, changed_by) values ($1, $2, $3)
			 on conflict (name) do update set weight = excluded.weight, changed_by = excluded.changed_by, changed_at = now()`, [key, w, adminId]);
		await q.query(`insert into job_weight_log (name, old_weight, new_weight, changed_by) values ($1, $2, $3, $4)`, [key, old, w, adminId]);
		return { message: `✓ ${key}: ${old} → ${w} TRUtyu per minute`, old, weight: w };
	});
}

/** Every weight for the admin screen and the multipliers list, with each category's average */
export async function weightBoard(q) {
	const o = await weightOverrides(q);
	const cur = (name) => o.get(name) ?? DEFAULT_WEIGHTS.get(name);
	const log = (await q.query(
		`select l.name, l.old_weight, l.new_weight, l.changed_at, a.display_name as by
		 from job_weight_log l left join accounts a on a.id = l.changed_by order by l.changed_at desc limit 50`)).rows
		.map((r) => ({ name: r.name, old: r.old_weight, weight: r.new_weight, at: new Date(r.changed_at).toISOString(), by: r.by ?? 'An admin' }));
	return {
		personal: PERSONAL_TIMERS.map((p) => ({ name: p.name, weight: cur(p.name), changed: o.has(p.name) })),
		categories: JOB_CATEGORIES.map((c) => ({
			id: c.id, label: c.label, average: categoryAverage(c.id, o),
			jobs: c.jobs.map((j) => ({ name: j.name, weight: cur(j.name), changed: o.has(j.name) }))
		})),
		other: OTHER_WEIGHTS.map((x) => ({ name: x.name, weight: cur(x.name), changed: o.has(x.name) })),
		log
	};
}

// ── Timers ──

/** A timer row's time now: what it had before this run plus the run so far, never past 10 hours */
function timeOf(row, now) {
	const run = row.run_started_at ? Math.max(0, now - new Date(row.run_started_at).getTime()) : 0;
	return Math.min(Number(row.elapsed_ms) + run, MAX_SESSION_MS);
}
/** A running timer that has reached 10 hours stops by itself, at 10 hours */
async function stopCapped(q, accountId, now) {
	const rows = (await q.query(`select * from timers where account_id = $1 and run_started_at is not null`, [accountId])).rows;
	for (const r of rows) {
		if (Number(r.elapsed_ms) + (now - new Date(r.run_started_at).getTime()) >= MAX_SESSION_MS)
			await q.query(`update timers set elapsed_ms = $3, run_started_at = null where account_id = $1 and name = $2`, [accountId, r.name, MAX_SESSION_MS]);
	}
}

/** The timers a member can run: one for each offer (Proof of Act), the personal timers, and their own */
async function timerNames(q, accountId) {
	const offers = (await q.query(`select item from offers_needs where owner_type = 'person' and owner_id = $1 and kind = 'offer' order by created_at, item`, [accountId])).rows.map((r) => r.item);
	const own = (await q.query(`select name from personal_timers where account_id = $1 order by created_at`, [accountId])).rows.map((r) => r.name);
	return { offers, personal: [...PERSONAL_TIMERS.map((p) => p.name), ...own], own };
}
async function kindOf(q, accountId, name) {
	const { offers, personal } = await timerNames(q, accountId);
	const k = weightKey(name);
	if (offers.some((o) => weightKey(o) === k)) return { kind: 'offer', name: offers.find((o) => weightKey(o) === k) };
	if (personal.some((p) => weightKey(p) === k)) return { kind: 'personal', name: personal.find((p) => weightKey(p) === k) };
	throw new PoolError('unknown', 'Add it as an offer, or as a personal timer, to time it');
}

/** The ProjectPool page's timers, each with its weight, time and TRUtyu earned so far */
export async function timerBoard(db, accountId, now = nowMs()) {
	await stopCapped(db, accountId, now);
	const { offers, personal, own } = await timerNames(db, accountId);
	const rows = new Map((await db.query(`select * from timers where account_id = $1`, [accountId])).rows.map((r) => [r.name, r]));
	const o = await weightOverrides(db);
	const cats = new Map((await db.query(`select item, category from match_items where item = any($1::text[])`, [[...offers, ...own].map(weightKey)])).rows.map((r) => [r.item, r.category]));
	const one = (name, kind) => {
		const r = rows.get(name);
		const weight = r ? r.weight : weightFor(name, { overrides: o, category: cats.get(weightKey(name)) ?? null });
		const ms = r ? timeOf(r, now) : 0;
		return {
			name, kind, weight, ms, every: earnEvery(weight), earned: earnedFor(ms, weight),
			running: !!r?.run_started_at, claiming: !!r?.claiming, capped: ms >= MAX_SESSION_MS,
			// The page counts on from these, reading its own clock
			elapsedMs: r ? Number(r.elapsed_ms) : 0, runStartedAt: r?.run_started_at ? new Date(r.run_started_at).getTime() : null,
			custom: own.includes(name)
		};
	};
	return { offers: offers.map((n) => one(n, 'offer')), personal: personal.map((n) => one(n, 'personal')), now };
}

/** Start (or resume) a timer. Only one runs at a time; its weight is fixed the first time it starts. */
export async function startTimer(db, { accountId, name, now = nowMs() }) {
	await stopCapped(db, accountId, now);
	const t = await kindOf(db, accountId, name);
	return db.transaction(async (q) => {
		const running = (await q.query(`select name from timers where account_id = $1 and run_started_at is not null`, [accountId])).rows[0];
		if (running && running.name !== t.name) throw new PoolError('one_timer', ONE_TIMER);
		if (running) return { message: null };
		const row = (await q.query(`select * from timers where account_id = $1 and name = $2`, [accountId, t.name])).rows[0];
		const at = new Date(now).toISOString();
		if (!row) {
			await q.query(`insert into timers (account_id, name, kind, weight, run_started_at, first_started) values ($1, $2, $3, $4, $5, $5)`,
				[accountId, t.name, t.kind, await weightOf(q, t.name), at]);
		} else {
			if (row.claiming) throw new PoolError('claiming', 'Finish or cancel your claim first');
			if (Number(row.elapsed_ms) >= MAX_SESSION_MS) throw new PoolError('capped', '⏱ Session limit reached — claim to continue');
			await q.query(`update timers set run_started_at = $3 where account_id = $1 and name = $2`, [accountId, t.name, at]);
		}
		return { message: null };
	});
}

/** Pause a timer; part of a TRUtyu carries over to when it runs again */
export async function pauseTimer(db, { accountId, name, now = nowMs() }) {
	const row = (await db.query(`select * from timers where account_id = $1 and name = $2`, [accountId, name])).rows[0];
	if (!row?.run_started_at) return { message: null };
	await db.query(`update timers set elapsed_ms = $3, run_started_at = null where account_id = $1 and name = $2`, [accountId, row.name, timeOf(row, now)]);
	return { message: null };
}

/** Take time out of a paused timer (a forgotten break): "4:30" or minutes */
export async function removeTime(db, { accountId, name, text }) {
	const row = (await db.query(`select * from timers where account_id = $1 and name = $2`, [accountId, name])).rows[0];
	if (!row) throw new PoolError('none', 'There’s no time on that timer');
	if (row.run_started_at) throw new PoolError('running', '⚠ Pause the timer before removing time');
	if (row.claiming) throw new PoolError('claiming', 'Finish or cancel your claim first');
	const minutes = parseRemove(text);
	if (minutes <= 0) throw new PoolError('time', 'Type the time to remove like “4:30” (4 hours 30 minutes) or “15” (minutes)');
	const ms = Math.max(0, Number(row.elapsed_ms) - minutes * 60_000);
	await db.query(`update timers set elapsed_ms = $3 where account_id = $1 and name = $2`, [accountId, row.name, ms]);
	return { minutes, ms, earned: earnedFor(ms, row.weight), message: `✂️ Removed ${durationText(minutes * 60_000)} · ${clockText(ms)} left` };
}

/** Add a personal timer of one's own */
export async function addPersonalTimer(db, { accountId, name }) {
	const n = String(name ?? '').trim().replace(/\s+/g, ' ');
	if (n.length < 2 || n.length > 40) throw new PoolError('length', 'Use 2 to 40 letters');
	if (!textIsClean(n)) throw new PoolError('filtered', 'Please reword that — Kingdom Connect doesn’t allow profanity or slurs.');
	const { offers, personal } = await timerNames(db, accountId);
	if ([...offers, ...personal].some((x) => weightKey(x) === weightKey(n))) throw new PoolError('exists', `“${n}” is already one of your timers`);
	await db.query(`insert into personal_timers (account_id, name) values ($1, $2)`, [accountId, n]);
	return { message: `⏱ Added “${n}”` };
}
export async function removePersonalTimer(db, { accountId, name }) {
	const t = (await db.query(`select 1 from timers where account_id = $1 and name = $2`, [accountId, name])).rows[0];
	if (t) throw new PoolError('time', 'Claim or clear the time on it first');
	await db.query(`delete from personal_timers where account_id = $1 and name = $2`, [accountId, name]);
	return { message: null };
}

// ── Claims ──

/** Ask to claim a timer's time: it stops, and the member chooses a witness next */
export async function requestClaim(db, { accountId, name, now = nowMs() }) {
	await stopCapped(db, accountId, now);
	await pauseTimer(db, { accountId, name, now });
	const row = (await db.query(`select * from timers where account_id = $1 and name = $2`, [accountId, name])).rows[0];
	if (!row || Number(row.elapsed_ms) <= 0) throw new PoolError('none', 'Time something first');
	await db.query(`update timers set claiming = true where account_id = $1 and name = $2`, [accountId, row.name]);
	return { verse: VERSE, ms: Number(row.elapsed_ms), earned: earnedFor(Number(row.elapsed_ms), row.weight) };
}
export async function cancelClaim(db, { accountId, name }) {
	await db.query(`update timers set claiming = false where account_id = $1 and name = $2`, [accountId, name]);
	return { message: null };
}

/** People a member might ask to witness: those they message, support or are supported by, and fellow church members */
export async function witnessChoices(q, accountId) {
	const { rows } = await q.query(
		`with people as (
		   select cm2.member_id as id from chat_members cm join chat_members cm2 on cm2.chat_id = cm.chat_id
		    where cm.member_type = 'person' and cm.member_id = $1 and cm2.member_type = 'person'
		   union select c2.account_id from church_members c1 join church_members c2 on c2.org_id = c1.org_id where c1.account_id = $1
		   union select l.account_id from loves l join posts p on p.id = l.post_id where p.author_type = 'person' and p.author_id = $1
		   union select p.author_id from loves l join posts p on p.id = l.post_id where p.author_type = 'person' and l.account_id = $1
		 )
		 select a.id, a.display_name as name, h.handle, a.job_title as job
		 from people x join accounts a on a.id = x.id and a.deleted_at is null
		 join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where a.id <> $1
		   and not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_type = 'person' and b.blocked_id = a.id)
		 order by a.display_name limit 100`, [accountId]);
	return rows.map((r) => ({ id: r.id, name: r.name, handle: r.handle, job: r.job }));
}

/** Send a stopped timer's claim to a witness (an account id, or a .tru name) */
export async function sendToWitness(db, { accountId, name, witness, now = nowMs() }) {
	const w = String(witness ?? '').trim().replace(/^@/, '').replace(/\.tru$/i, '').toLowerCase();
	if (!w) throw new PoolError('witness', 'Choose a witness');
	const who = (await db.query(
		`select a.id, a.display_name as name from accounts a join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where a.deleted_at is null and (h.handle = $1 or a.id::text = $1)`, [w])).rows[0];
	if (!who) throw new PoolError('witness', `No member is called @${w}.tru`);
	if (who.id === accountId) throw new PoolError('self', 'Your witness has to be someone else');
	return db.transaction(async (q) => {
		const row = (await q.query(`select * from timers where account_id = $1 and name = $2 for update`, [accountId, name])).rows[0];
		if (!row || Number(row.elapsed_ms) <= 0) throw new PoolError('none', 'Time something first');
		if (row.run_started_at) throw new PoolError('running', 'Stop the timer to claim it');
		const ms = Number(row.elapsed_ms);
		const id = (await q.query(
			`insert into time_claims (account_id, name, kind, weight, ms, earned, started_at, ended_at, witness_id)
			 values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
			[accountId, row.name, row.kind, row.weight, ms, earnedFor(ms, row.weight), row.first_started, new Date(now).toISOString(), who.id])).rows[0].id;
		await q.query(`delete from timers where account_id = $1 and name = $2`, [accountId, row.name]);
		return { id, message: `🤝 Sent to ${who.name} to witness` };
	});
}

async function pendingFor(q, witnessId, claimId) {
	const c = (await q.query(`select * from time_claims where id = $1 for update`, [claimId])).rows[0];
	if (!c || c.witness_id !== witnessId) throw new PoolError('forbidden', 'Only the witness can review this claim');
	if (c.status !== 'pending') throw new PoolError('decided', 'This claim has already been reviewed');
	return c;
}
const cleanNote = (note) => {
	const n = String(note ?? '').trim();
	if (n.length > 500) throw new PoolError('note', 'Notes can be up to 500 characters');
	if (n && !textIsClean(n)) throw new PoolError('filtered', 'Please reword that — Kingdom Connect doesn’t allow profanity or slurs.');
	return n || null;
};

/**
 * The witness approves: the TRUtyu earned is minted to the member, less what they owe from a reversed claim,
 * which comes out first. TRUcys are never minted here: they only come from the Jubilee Supply exchange.
 */
export async function approveClaim(db, { witnessId, claimId, note = '', now = nowMs() }) {
	const n = cleanNote(note);
	const c0 = (await db.query(`select * from time_claims where id = $1`, [claimId])).rows[0];
	if (!c0 || c0.witness_id !== witnessId) throw new PoolError('forbidden', 'Only the witness can review this claim');
	const mint = await systemWalletId(db, 'mint', 'TRUT');
	const wallet = await ownerWalletId(db, 'person', c0.account_id, 'main', 'TRUT');
	const witness = (await db.query(`select display_name from accounts where id = $1`, [witnessId])).rows[0].display_name;
	const earned = BigInt(c0.earned);
	const owed = await timeDebt(db, c0.account_id);
	const debtPaid = owed < earned ? owed : earned, minted = earned - debtPaid;
	// Everything below happens in one transaction with the mint, or not at all
	const settle = async (q, txId) => {
		const c = await pendingFor(q, witnessId, claimId);
		const nowOwed = BigInt((await q.query(`select trutyu from time_debts where account_id = $1 for update`, [c.account_id])).rows[0]?.trutyu ?? 0);
		if (nowOwed !== owed) throw new PoolError('retry', 'Something changed — please try again');
		if (debtPaid > 0n) await q.query(`update time_debts set trutyu = trutyu - $2, updated_at = now() where account_id = $1`, [c.account_id, debtPaid.toString()]);
		await q.query(
			`update time_claims set status = 'approved', note = $2, minted = $3, debt_paid = $4, ledger_tx = $5, decided_at = $6 where id = $1`,
			[c.id, n, minted.toString(), debtPaid.toString(), txId, new Date(now).toISOString()]);
		await notify(q, { recipientId: c.account_id, kind: 'work', actor: { type: 'person', id: witnessId }, text: `verified your Proof of Act for ${c.name} — +${earned} TRUtyu`, snippet: n ?? '' });
	};
	if (minted > 0n) {
		await postTransaction(db, {
			type: 'proof_of_act', actorId: witnessId, memo: `⏱️ Proof of Act · ${c0.name} · verified by ${witness}`, ref: { type: 'time_claim', id: c0.id },
			entries: [{ walletId: mint, amount: -minted * TRUTYS }, { walletId: wallet, amount: minted * TRUTYS }],
			within: (q, tx) => settle(q, tx.id)
		});
	} else await db.transaction((q) => settle(q, null));
	return {
		minted, debtPaid,
		message: debtPaid > 0n ? `✅ Verified · ${minted} TRUtyu released, ${debtPaid} kept for what was owed` : `✅ Verified · ${minted} TRUtyu released`
	};
}

/**
 * The witness rejects, with an optional note the member sees. "Reject & report" also sends a report that the
 * work didn't happen to the review team (file 20); the member isn't told who reported it.
 */
export async function rejectClaim(db, { witnessId, claimId, note = '', report = false, now = nowMs() }) {
	const n = cleanNote(note);
	return db.transaction(async (q) => {
		const c = await pendingFor(q, witnessId, claimId);
		await q.query(`update time_claims set status = 'rejected', note = $2, reported = $3, decided_at = $4 where id = $1`, [c.id, n, report, new Date(now).toISOString()]);
		if (report) {
			const details = `Witness says this work didn't happen as claimed: ${c.name}, ${clockText(Number(c.ms))} (${c.earned} TRUtyu)${n ? ` — “${n}”` : ''}`;
			await q.query(
				`insert into fraud_reports (reporter_id, subject_id, reason, details)
				 select $1, $2, 'time', $3
				 where not exists (select 1 from fraud_reports where reporter_id = $1 and subject_id = $2 and status = 'open')`,
				[witnessId, c.account_id, details.slice(0, 2000)]);
		}
		await notify(q, { recipientId: c.account_id, kind: 'work', actor: { type: 'person', id: witnessId }, text: `didn’t verify your Proof of Act for ${c.name}`, snippet: n ?? '' });
		return { message: report ? '🚩 Rejected and reported to the review team' : '✗ Rejected' };
	});
}

const claimRow = (r) => ({
	id: r.id, name: r.name, kind: r.kind, weight: r.weight, ms: Number(r.ms), earned: String(r.earned), status: r.status, note: r.note,
	reported: r.reported, minted: r.minted == null ? null : String(r.minted), debtPaid: r.debt_paid == null ? null : String(r.debt_paid),
	startedAt: new Date(r.started_at).toISOString(), endedAt: new Date(r.ended_at).toISOString(),
	createdAt: new Date(r.created_at).toISOString(), person: r.person, handle: r.handle
});
/** A member's own claims, newest first */
export async function claimsFor(q, accountId) {
	return (await q.query(
		`select c.*, a.display_name as person, h.handle from time_claims c join accounts a on a.id = c.witness_id
		 left join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where c.account_id = $1 order by c.created_at desc limit 100`, [accountId])).rows.map(claimRow);
}
/** Claims waiting for this member to witness them */
export async function witnessRequests(q, witnessId) {
	return (await q.query(
		`select c.*, a.display_name as person, h.handle from time_claims c join accounts a on a.id = c.account_id
		 left join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where c.witness_id = $1 and c.status = 'pending' order by c.created_at`, [witnessId])).rows.map(claimRow);
}
/** TRUtyu a member owes from reversed claims */
export async function timeDebt(q, accountId) {
	return BigInt((await q.query(`select trutyu from time_debts where account_id = $1`, [accountId])).rows[0]?.trutyu ?? 0);
}
