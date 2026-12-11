// Everyday money moves built on the ledger: sending, daily grants and loves.
import { DAILY_GRANT_TRUGV } from '../units.js';
import { textIsClean } from '../wordfilter.js';
import { resolveHandle } from './accounts.js';
import { LedgerError, canSpendFrom, ownerWalletId, postTransaction, systemWalletId } from './ledger.js';
import { baseAddress, walletOwner } from './search.js';

const PREFIX_TOKEN = { trug: 'TRUG', trut: 'TRUT', truc: 'TRUC' };
/**
 * Who a "To" means: a .tru name (@marcus.tru) or a wallet address. Inside Kingdom Connect the bare address
 * takes any coin; a prefixed one (TRUt-…) only its own coin. Returns { ownerType, ownerId, name } or null.
 */
export async function resolveRecipient(db, to, token) {
	const text = String(to || '').trim();
	const address = baseAddress(text);
	if (address) {
		const prefix = text.match(/^(TRU[gtc])-/i)?.[1].toLowerCase();
		if (prefix && PREFIX_TOKEN[prefix] !== token) throw new LedgerError('wrong_prefix', `That address is for ${prefix.replace('tru', 'TRU')} — use the bare address or the ${UNIT_WORD[token]} one`);
		const w = await walletOwner(db, address);
		return w ? { ownerType: w.type, ownerId: w.id, name: w.name } : null;
	}
	return resolveHandle(db, text);
}

const MAX_BACKPAY_DAYS = 30;
const UNIT_WORD = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys' };

/**
 * Send a token from a wallet the actor may spend from (their own, or a church or business where they're an
 * admin or treasurer) to someone's .tru name.
 */
export async function send(db, { actorId, from = { type: 'person', id: actorId }, toHandle, token, amount, memo = null, idempotencyKey = null }) {
	if (!['TRUG', 'TRUT', 'TRUC'].includes(token)) throw new LedgerError('bad_token', 'Pick TRUgv, TRUtyu or TRUcys');
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Enter an amount above zero');
	if (memo && !textIsClean(memo)) throw new LedgerError('filtered', "Please reword your note — Kingdom Connect doesn't allow profanity or slurs.");
	const to = await resolveRecipient(db, toHandle, token);
	if (!to) throw new LedgerError('no_recipient', baseAddress(toHandle) ? 'No wallet has that address' : `No one has the name @${String(toHandle).replace(/^@/, '').replace(/\.tru$/, '')}.tru`);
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

// ── Earned TRUgv (file 13): ad earnings wait in their own wallet until the member deposits them ──

/** Move everything in my earned TRUgv wallet into my TRUg wallet, where it can be sent and loved with */
export async function depositEarned(db, { accountId, idempotencyKey = null }) {
	const earned = await ownerWalletId(db, 'person', accountId, 'earned', 'TRUG');
	const main = await ownerWalletId(db, 'person', accountId, 'main', 'TRUG');
	const amount = BigInt((await db.query(`select amount from balances where wallet_id = $1`, [earned])).rows[0]?.amount ?? 0);
	if (amount <= 0n) throw new LedgerError('nothing_earned', 'There are no earned TRUgv to deposit yet');
	await postTransaction(db, {
		type: 'earned_deposit', actorId: accountId, memo: 'Earned TRUgv deposited', idempotencyKey,
		entries: [{ walletId: earned, amount: -amount }, { walletId: main, amount }]
	});
	return amount;
}

// ── Who I deal with most (file 13): the Send window lists them first ──

/**
 * People, churches and businesses I recently messaged or sent money to, most recent first:
 * [{ type, id, name, handle, at }]
 */
export async function recentRecipients(db, meId, limit = 8) {
	const { rows } = await db.query(
		`with talked as (
		   select cm.member_type as type, cm.member_id as id, max(m.sent_at) as at
		   from messages m join chats c on c.id = m.chat_id and c.kind = 'direct'
		   join chat_members cm on cm.chat_id = c.id and not (cm.member_type = 'person' and cm.member_id = $1)
		   where m.kind = 'text' and m.sender_type = 'person' and m.sender_id = $1
		   group by 1, 2
		 ), paid as (
		   select w2.owner_type as type, w2.owner_id as id, max(t.created_at) as at
		   from ledger_tx t
		   join ledger_entries e1 on e1.tx_seq = t.seq and e1.amount < 0
		   join wallets w1 on w1.id = e1.wallet_id and w1.owner_type = 'person' and w1.owner_id = $1
		   join ledger_entries e2 on e2.tx_seq = t.seq and e2.amount > 0
		   join wallets w2 on w2.id = e2.wallet_id and w2.owner_type in ('person', 'church', 'business')
		   where t.type = 'send' and not (w2.owner_type = 'person' and w2.owner_id = $1)
		   group by 1, 2
		 ), recent as (
		   select type, id, max(at) as at from (select * from talked union all select * from paid) x group by 1, 2
		 )
		 select r.type, r.id, r.at, h.handle, coalesce(a.display_name, o.name) as name, coalesce(a.wallet_address, o.wallet_address) as address, a.photo_version
		 from recent r join handles h on h.owner_type = r.type and h.owner_id = r.id
		 left join accounts a on r.type = 'person' and a.id = r.id and a.deleted_at is null
		 left join organizations o on r.type <> 'person' and o.id = r.id and o.deleted_at is null
		 where coalesce(a.display_name, o.name) is not null
		 order by r.at desc limit $2`, [meId, limit]);
	return rows.map((r) => ({ type: r.type, id: r.id, name: r.name, handle: r.handle, address: r.address, photo: r.photo_version > 0 ? `/photo/${r.id}?v=${r.photo_version}` : null, at: new Date(r.at).toISOString() }));
}
