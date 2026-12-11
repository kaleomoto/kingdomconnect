// Everyday money moves built on the ledger: sending, daily grants and loves.
import { DAILY_GRANT_TRUGV } from '../units.js';
import { textIsClean } from '../wordfilter.js';
import { resolveHandle } from './accounts.js';
import { LedgerError, canSpendFrom, ownerWalletId, postTransaction, systemWalletId } from './ledger.js';

const MAX_BACKPAY_DAYS = 30;

/**
 * Send a token from a wallet the actor may spend from (their own, or a church or business where they're an
 * admin or treasurer) to someone's .tru name.
 */
export async function send(db, { actorId, from = { type: 'person', id: actorId }, toHandle, token, amount, memo = null, idempotencyKey = null }) {
	if (!['TRUG', 'TRUT', 'TRUC'].includes(token)) throw new LedgerError('bad_token', 'Pick TRUgv, TRUtyu or TRUcys');
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Enter an amount above zero');
	if (memo && !textIsClean(memo)) throw new LedgerError('filtered', "Please reword your note — Kingdom Connect doesn't allow profanity or slurs.");
	const to = await resolveHandle(db, toHandle);
	if (!to) throw new LedgerError('no_recipient', `No one has the name @${String(toHandle).replace(/^@/, '').replace(/\.tru$/, '')}.tru`);
	const fromWallet = await ownerWalletId(db, from.type, from.id, 'main', token);
	const toWallet = await ownerWalletId(db, to.ownerType, to.ownerId, 'main', token);
	if (fromWallet === toWallet) throw new LedgerError('same_wallet', "That's the wallet you're sending from");
	if (!(await canSpendFrom(db, actorId, fromWallet))) throw new LedgerError('forbidden', from.type === 'person' ? "You can't spend from that wallet" : orgOnly(from.type));
	// A church or business wallet's history names who moved the money (files 09 and 10)
	const by = from.type === 'person' ? '' : ` by ${await actorName(db, actorId)}`;
	return postTransaction(db, {
		type: 'send', actorId, memo: from.type === 'person' ? memo : memo ? memo + by : `Sent to ${to.name}${by}`, idempotencyKey,
		entries: [{ walletId: fromWallet, amount: -amount }, { walletId: toWallet, amount }]
	});
}

const UNIT_WORD = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys' };
/** The words a member sees when a send or love is refused (the app adds the ⚠) */
export function moneyMessage(e, token = 'TRUG') {
	if (e?.code === 'insufficient_funds') return `Not enough ${UNIT_WORD[token] || 'funds'} in your wallet`;
	return e?.message || 'Something went wrong — please try again';
}
/** The words for an amount that can't be used */
export const amountMessage = (token) => (token === 'TRUC' ? 'Only whole TRUcys can be sent' : 'Enter an amount above zero');

/** What a member who isn't an admin or treasurer sees (files 09 and 10) */
export const orgOnly = (kind) => `${kind === 'business' ? 'Business' : 'Church'} wallet balances are visible to admins and treasurers only.`;
const actorName = async (db, id) => (await db.query(`select display_name from accounts where id = $1`, [id])).rows[0]?.display_name || 'a team member';

/** An admin or treasurer withdraws from a church or business wallet to their own wallet */
export async function withdrawFromOrg(db, { actorId, orgId, token, amount, idempotencyKey = null }) {
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Enter an amount above zero');
	const org = (await db.query(`select kind from organizations where id = $1 and deleted_at is null`, [orgId])).rows[0];
	if (!org) throw new LedgerError('no_wallet', 'That page no longer exists');
	const fromWallet = await ownerWalletId(db, org.kind, orgId, 'main', token);
	if (!(await canSpendFrom(db, actorId, fromWallet))) throw new LedgerError('forbidden', orgOnly(org.kind));
	try {
		return await postTransaction(db, {
			type: 'org_withdrawal', actorId, memo: `Withdrawal by ${await actorName(db, actorId)}`, idempotencyKey,
			entries: [{ walletId: fromWallet, amount: -amount }, { walletId: await ownerWalletId(db, 'person', actorId, 'main', token), amount }]
		});
	} catch (e) {
		// File 09: "Insufficient church funds"
		if (e instanceof LedgerError && e.code === 'insufficient_funds') throw new LedgerError('insufficient_funds', `Insufficient ${org.kind} funds`);
		throw e;
	}
}

/** Pay a member every daily grant they're owed since their last one (server date), up to 30 days */
export async function payDailyGrants(db, accountId) {
	const acct = (await db.query(`select plan, grants_paid_through, current_date::text as today, (current_date - grants_paid_through) as gap from accounts where id = $1 and deleted_at is null`, [accountId])).rows[0];
	if (!acct) return null;
	const days = acct.grants_paid_through == null ? 1 : Math.min(Number(acct.gap), MAX_BACKPAY_DAYS);
	if (days <= 0) return null;
	const rate = DAILY_GRANT_TRUGV[acct.plan] ?? DAILY_GRANT_TRUGV.free;
	const amount = rate * BigInt(days);
	const mint = await systemWalletId(db, 'mint', 'TRUG');
	const main = await ownerWalletId(db, 'person', accountId, 'main', 'TRUG');
	const res = await postTransaction(db, {
		type: 'daily_grant', memo: days === 1 ? 'Daily grant' : `Daily grants for ${days} days`,
		idempotencyKey: `grant:${accountId}:${acct.today}`,
		entries: [{ walletId: mint, amount: -amount }, { walletId: main, amount }],
		within: async (q) => { await q.query(`update accounts set grants_paid_through = current_date where id = $1`, [accountId]); }
	});
	return res.duplicate ? null : { days, amount };
}

/** For the scheduled job: everyone's grants */
export async function payAllDailyGrants(db) {
	const { rows } = await db.query(`select id from accounts where deleted_at is null and (grants_paid_through is null or grants_paid_through < current_date)`);
	let paid = 0;
	for (const r of rows) if (await payDailyGrants(db, r.id)) paid++;
	return { paid };
}
