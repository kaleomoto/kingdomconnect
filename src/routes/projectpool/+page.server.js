// ⏱️ ProjectPool (file 19): timers for each offer and the personal timers, claims sent to a witness,
// and the claims others asked me to witness.
import { fail } from '@sveltejs/kit';
import { balancesFor, LedgerError } from '#lib/server/ledger.js';
import {
	timerBoard, startTimer, pauseTimer, removeTime, addPersonalTimer, removePersonalTimer, requestClaim, cancelClaim,
	sendToWitness, approveClaim, rejectClaim, claimsFor, witnessRequests, witnessChoices, timeDebt
} from '#lib/server/projectpool.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	const db = locals.db, me = locals.user.id;
	const [board, claims, requests, witnesses, debt, bal] = await Promise.all([
		timerBoard(db, me), claimsFor(db, me), witnessRequests(db, me), witnessChoices(db, me), timeDebt(db, me), balancesFor(db, 'person', me)
	]);
	return { board, claims, requests, witnesses, debt: debt.toString(), trutys: bal.TRUT.main.amount, trucys: bal.TRUC.main.amount, myName: locals.user.name };
}

/** Run one action; a refusal comes back with the timer or claim it was about */
async function run(locals, request, fn) {
	const f = await request.formData();
	const get = (k) => String(f.get(k) ?? '');
	const about = { name: get('name') || null, claim: get('claim') || null };
	try {
		return { ...about, ...(await fn(get, locals.user.id, locals.db)) };
	} catch (e) {
		if (e instanceof LedgerError) return fail(400, { ...about, error: e.message });
		throw e;
	}
}

/** @type {import('./$types').Actions} */
export const actions = {
	start: ({ locals, request }) => run(locals, request, (g, me, db) => startTimer(db, { accountId: me, name: g('name') })),
	pause: ({ locals, request }) => run(locals, request, (g, me, db) => pauseTimer(db, { accountId: me, name: g('name') })),
	removeTime: ({ locals, request }) => run(locals, request, (g, me, db) => removeTime(db, { accountId: me, name: g('name'), text: g('trim') })),
	addTimer: ({ locals, request }) => run(locals, request, (g, me, db) => addPersonalTimer(db, { accountId: me, name: g('timer') }).then((r) => ({ ...r, added: true }))),
	removeTimer: ({ locals, request }) => run(locals, request, (g, me, db) => removePersonalTimer(db, { accountId: me, name: g('name') })),
	claim: ({ locals, request }) => run(locals, request, (g, me, db) => requestClaim(db, { accountId: me, name: g('name') }).then(() => ({ message: null }))),
	cancelClaim: ({ locals, request }) => run(locals, request, (g, me, db) => cancelClaim(db, { accountId: me, name: g('name') })),
	sendClaim: ({ locals, request }) => run(locals, request, (g, me, db) => sendToWitness(db, { accountId: me, name: g('name'), witness: g('handle') || g('witness') })),
	approve: ({ locals, request }) => run(locals, request, (g, me, db) => approveClaim(db, { witnessId: me, claimId: g('claim'), note: g('note') }).then((r) => ({ message: r.message }))),
	reject: ({ locals, request }) => run(locals, request, (g, me, db) => rejectClaim(db, { witnessId: me, claimId: g('claim'), note: g('note'), report: g('report') === 'true' }))
};
