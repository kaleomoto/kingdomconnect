// ProjectPool timers and Proof of Act (file 19): the weight rules, then timers and claims on a database
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, grantStaffRole } from '../src/lib/server/accounts.js';
import { setItems, addCustomItem } from '../src/lib/server/match.js';
import { ownerWalletId } from '../src/lib/server/ledger.js';
import {
	weightFor, weightKey, categoryAverage, parseWeight, earnEvery, earnedFor, parseRemove, clockText, durationText,
	DEFAULT_WEIGHTS, JOB_CATEGORIES, MAX_SESSION_MS
} from '../src/lib/job-weights.js';
import {
	startTimer, pauseTimer, removeTime, requestClaim, sendToWitness, approveClaim, rejectClaim, timerBoard, setJobWeight,
	weightOf, addPersonalTimer, TRUTYS
} from '../src/lib/server/projectpool.js';

test('the weights table: 497 jobs in 42 categories, plus personal timers and a few other names', () => {
	assert.equal(JOB_CATEGORIES.length, 42);
	assert.equal(JOB_CATEGORIES.reduce((a, c) => a + c.jobs.length, 0), 497);
	assert.equal(DEFAULT_WEIGHTS.get('home repair'), 20);
	assert.equal(DEFAULT_WEIGHTS.get('prayer'), 20);
	assert.equal(DEFAULT_WEIGHTS.get('counseling'), 50);
});

test('what a timer earns: its own weight, a contained job, its category\'s average, or 1', () => {
	assert.equal(weightFor('Home Repair'), 20);
	assert.equal(weightFor('home repair for seniors'), 20);
	assert.equal(weightFor('ukulele lessons', { category: 'music' }), categoryAverage('music'));
	assert.equal(categoryAverage('housing'), 16);
	assert.equal(weightFor('something unheard of'), 1);
	assert.equal(weightKey('Exercise'), 'exercising');
	assert.equal(weightFor('exercise', { overrides: new Map([['exercising', 18]]) }), 18);
	assert.equal(categoryAverage('housing', new Map([['storage space', 100]])), 27, 'averages follow admin changes');
});

test('weights are whole numbers from 1 to 100', () => {
	assert.deepEqual(['0', '1', '100', '101', '12.5', 'abc', ''].map(parseWeight), [null, 1, 100, null, null, null, null]);
});

test('one TRUtyu at a time, at most 10 hours', () => {
	assert.deepEqual([1, 20, 25, 50, 100].map(earnEvery), ['60s', '3s', '2.4s', '1.2s', '0.6s']);
	assert.equal(earnedFor(2999, 20), 0);
	assert.equal(earnedFor(3000, 20), 1);
	assert.equal(earnedFor(11 * 3_600_000, 20), 12_000);
	assert.equal(clockText(MAX_SESSION_MS), '10:00:00');
	assert.equal(durationText(90 * 60_000), '1 hour 30 minutes');
	assert.equal(durationText(2 * 3_600_000), '2 hours');
	assert.deepEqual(['4:30', '15', '0:30', 'abc', '4:75'].map(parseRemove), [270, 15, 30, 0, 0]);
});

// ── On a database ──
let db, n = 0;
const member = async (name) => {
	const handle = `p${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const r = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: r.accountId, name, handle };
};
const trutyu = async (who) => BigInt((await db.query(`select amount from balances where wallet_id = $1`, [await ownerWalletId(db, 'person', who.id, 'main', 'TRUT')])).rows[0].amount) / TRUTYS;
const H = 3_600_000;

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('timers: one runs at a time, part-earned TRUtyu carry over, and time is trimmed only while paused', async () => {
	const me = await member('Timer Person');
	await setItems(db, { actorId: me.id, kind: 'offer', items: ['home repair'] });
	const t0 = Date.now() - 10 * H;
	await startTimer(db, { accountId: me.id, name: 'home repair', now: t0 });
	await assert.rejects(startTimer(db, { accountId: me.id, name: 'prayer', now: t0 + 1000 }), { message: '⚠ Pause your active timer before starting a new one' });
	await assert.rejects(removeTime(db, { accountId: me.id, name: 'home repair', text: '15' }), { message: '⚠ Pause the timer before removing time' });
	await pauseTimer(db, { accountId: me.id, name: 'home repair', now: t0 + 2000 });
	await startTimer(db, { accountId: me.id, name: 'home repair', now: t0 + 9000 });
	await pauseTimer(db, { accountId: me.id, name: 'home repair', now: t0 + 10_000 });
	let t = (await timerBoard(db, me.id)).offers[0];
	assert.deepEqual([t.ms, t.earned], [3000, 1]);
	await assert.rejects(startTimer(db, { accountId: me.id, name: 'not mine' }), { code: 'unknown' });
	const r = await removeTime(db, { accountId: me.id, name: 'home repair', text: '15' });
	assert.equal(r.ms, 0, 'never below zero');
	await addPersonalTimer(db, { accountId: me.id, name: 'Choir practice' });
	await assert.rejects(addPersonalTimer(db, { accountId: me.id, name: 'prayer' }), { code: 'exists' });
	assert.ok((await timerBoard(db, me.id)).personal.some((p) => p.name === 'Choir practice' && p.custom));
});

test('a running timer stops by itself at 10 hours', async () => {
	const me = await member('Long Runner');
	await setItems(db, { actorId: me.id, kind: 'offer', items: ['home repair'] });
	await startTimer(db, { accountId: me.id, name: 'home repair', now: Date.now() - 12 * H });
	const t = (await timerBoard(db, me.id)).offers[0];
	assert.deepEqual([t.running, t.ms, t.earned, t.capped], [false, MAX_SESSION_MS, 12_000, true]);
});

test('a claim goes to a witness; approval mints TRUtyu less any debt; rejection mints nothing', async () => {
	const me = await member('Claimer'), witness = await member('Witness');
	await setItems(db, { actorId: me.id, kind: 'offer', items: ['home repair'] });
	const claim = async (hours) => {
		const now = Date.now();
		await startTimer(db, { accountId: me.id, name: 'home repair', now: now - hours * H });
		await pauseTimer(db, { accountId: me.id, name: 'home repair', now });
		await requestClaim(db, { accountId: me.id, name: 'home repair' });
		return sendToWitness(db, { accountId: me.id, name: 'home repair', witness: `@${witness.handle}.tru` });
	};
	const c1 = await claim(2);
	await assert.rejects(approveClaim(db, { witnessId: me.id, claimId: c1.id }), { code: 'forbidden' });
	const r = await approveClaim(db, { witnessId: witness.id, claimId: c1.id, note: 'Saw it' });
	assert.equal(r.minted, 2400n);
	assert.equal(await trutyu(me), 2400n);
	await assert.rejects(approveClaim(db, { witnessId: witness.id, claimId: c1.id }), { code: 'decided' });

	await db.query(`insert into time_debts (account_id, trutyu) values ($1, 500)`, [me.id]);
	const c2 = await claim(2);
	const r2 = await approveClaim(db, { witnessId: witness.id, claimId: c2.id });
	assert.deepEqual([r2.minted, r2.debtPaid], [1900n, 500n]);
	assert.equal(await trutyu(me), 4300n);

	const c3 = await claim(1);
	await rejectClaim(db, { witnessId: witness.id, claimId: c3.id, note: 'Not what I saw', report: true });
	assert.equal(await trutyu(me), 4300n);
	assert.equal((await db.query(`select count(*)::int as c from fraud_reports where subject_id = $1 and reason = 'time'`, [me.id])).rows[0].c, 1);
	await assert.rejects(sendToWitness(db, { accountId: me.id, name: 'home repair', witness: me.handle }), { code: 'self' });
});

test('admins change weights: new timers use the new weight, running ones keep theirs, and it is logged', async () => {
	const admin = await member('Weight Admin'), worker = await member('Worker');
	await grantStaffRole(db, { accountId: admin.id, role: 'admin' });
	await setItems(db, { actorId: worker.id, kind: 'offer', items: ['lawn care'] });
	await startTimer(db, { accountId: worker.id, name: 'lawn care' });
	await assert.rejects(setJobWeight(db, { adminId: worker.id, name: 'lawn care', weight: '30' }), { code: 'forbidden' });
	await assert.rejects(setJobWeight(db, { adminId: admin.id, name: 'lawn care', weight: '12.5' }), { message: '⚠ Weights are whole numbers from 1 to 100' });
	await setJobWeight(db, { adminId: admin.id, name: 'lawn care', weight: '30' });
	assert.equal(await weightOf(db, 'lawn care'), 30);
	assert.equal((await timerBoard(db, worker.id)).offers[0].weight, 23);
	const log = (await db.query(`select old_weight, new_weight from job_weight_log where name = 'lawn care'`)).rows;
	assert.deepEqual(log, [{ old_weight: 23, new_weight: 30 }]);
	// A custom offer under a category earns that category's average
	await addCustomItem(db, { actorId: worker.id, kind: 'offer', item: 'ukulele lessons', category: 'music' });
	assert.equal(await weightOf(db, 'ukulele lessons'), categoryAverage('music'));
});
