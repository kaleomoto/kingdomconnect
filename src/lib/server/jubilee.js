// The Jubilee Supply's exchange and separate (cold) wallets (Gherkin file 15).
//
// Exchange: a member sends whole TRUtyu from their personal wallet to the Jubilee Supply, and the same
// number of TRUcys is minted to them, up to the 21 million TRUc cap. Each exchange then waits for the
// stewards to issue those TRUcys on BNB Smart Chain (see chainChecks in chain/bridge.js).
//
// Cold wallets: separate TRUg, TRUt and TRUc wallets, opened with a 64-character private key and a
// password. Only the key's SHA-256 and the password's scrypt hash are stored, so a lost key can't be
// recovered. A wallet is used only by accounts that connected it; connecting never merges balances.
// The Jubilee Supply can be connected the same way, with a key the operators create (systemWalletKey);
// the storefront escrow and the Mint never can.
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword } from './accounts.js';
import {
	LedgerError, balancesFor, createOwnerWallets, mainWalletId, ownerWalletId, postTransaction, systemWalletId
} from './ledger.js';
import { CAPS, TRUTYS_PER_TRUTYU } from '../units.js';

const TOKENS = ['TRUG', 'TRUT', 'TRUC'];

// ── The exchange ──

/** TRUcys still under the 21 million TRUc cap */
export async function trucRemaining(db) {
	const mint = await systemWalletId(db, 'mint', 'TRUC');
	const bal = BigInt((await db.query(`select amount from balances where wallet_id = $1`, [mint])).rows[0]?.amount ?? 0);
	const left = CAPS.TRUC + bal; // the Mint's balance goes negative as TRUc is issued
	return left > 0n ? left : 0n;
}

/** How much TRUc exists so far, for "TRUc SUPPLY — 21M CAP" */
export async function trucSupply(db) {
	const left = await trucRemaining(db);
	return { minted: CAPS.TRUC - left, cap: CAPS.TRUC, left };
}

/**
 * Exchange whole TRUtyu for TRUcys, one for one. Always from and to the member's personal wallet,
 * whichever wallet they're paying from elsewhere. Near the cap, only what's left is minted, and only
 * that much TRUtyu is taken. Returns { taken, minted, capped } (taken in TRUtyu, minted in TRUcys).
 */
export async function exchangeTrutyu(db, { accountId, trutyu, idempotencyKey = null }) {
	const n = BigInt(trutyu);
	if (n <= 0n) throw new LedgerError('bad_amount', 'Enter a whole number of TRUtyu');
	const left = await trucRemaining(db);
	if (left <= 0n) throw new LedgerError('cap_reached', '⚠ TRUcys supply cap reached — no more can be minted');
	const mine = await ownerWalletId(db, 'person', accountId, 'main', 'TRUT');
	const have = BigInt((await db.query(`select amount from balances where wallet_id = $1`, [mine])).rows[0].amount);
	if (have < n * TRUTYS_PER_TRUTYU) throw new LedgerError('insufficient_funds', '⚠ Insufficient TRUtyu balance');
	const minted = n < left ? n : left;
	const trutys = minted * TRUTYS_PER_TRUTYU;
	const res = await postTransaction(db, {
		type: 'jubilee_exchange', actorId: accountId, memo: `${minted} TRUtyu exchanged for ${minted} TRUcys`, idempotencyKey,
		entries: [
			{ walletId: mine, amount: -trutys },
			{ walletId: await systemWalletId(db, 'jubilee_supply', 'TRUT'), amount: trutys },
			{ walletId: await systemWalletId(db, 'mint', 'TRUC'), amount: -minted },
			{ walletId: await ownerWalletId(db, 'person', accountId, 'main', 'TRUC'), amount: minted }
		],
		within: async (q, tx) => {
			await q.query(`insert into jubilee_exchanges (account_id, tx_id, trutys, trucys) values ($1, $2, $3, $4)`, [accountId, tx.id, String(trutys), String(minted)]);
		}
	});
	return { taken: minted, minted, capped: minted < n, tx: res.tx };
}

/** The message a finished exchange shows */
export const exchangeMessage = (r) => (r.capped
	? `⚠ Supply cap hit — only ${r.minted} TRUcys minted (cap reached)`
	: `🏦 ${r.taken} TRUtyu → Jubilee Supply · +${r.minted} TRUcys minted`);

/** After the stewards issue waiting TRUcys on chain: mark every exchange up to that moment as issued */
export async function markExchangesIssued(db, { upTo = new Date() } = {}) {
	const r = await db.query(`update jubilee_exchanges set chain_issued_at = now() where chain_issued_at is null and created_at <= $1 returning trucys`, [upTo]);
	return r.rows.reduce((s, x) => s + BigInt(x.trucys), 0n);
}

// ── Cold wallets ──

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** A new private key: 64 random letters and digits (case matters) */
export function newPrivateKey() {
	let out = '';
	while (out.length < 64) {
		for (const b of randomBytes(96)) {
			if (b < 248 && out.length < 64) out += BASE62[b % 62]; // 248 = 4 × 62, so every character is equally likely
		}
	}
	return out;
}
const keyHash = (key) => createHash('sha256').update(String(key)).digest('hex');

export const MIN_WALLET_PASSWORD = 6;
function checkPassword(password, confirm) {
	if (String(password || '').length < MIN_WALLET_PASSWORD) throw new LedgerError('weak_password', 'Password must be at least 6 characters');
	if (confirm !== undefined && password !== confirm) throw new LedgerError('password_mismatch', "Passwords don't match");
}

/**
 * Make a new cold wallet. Returns its private key, shown once and never stored, and its address.
 * It starts with zero balances and isn't connected to anyone yet.
 */
export async function exportWallet(db, { accountId, password, confirm }) {
	checkPassword(password, confirm);
	const key = newPrivateKey();
	const passwordHash = await hashPassword(password);
	const id = await db.transaction(async (q) => {
		const r = await q.query(`insert into cold_wallets (key_hash, password_hash, created_by) values ($1, $2, $3) returning id`, [keyHash(key), passwordHash, accountId]);
		await createOwnerWallets(q, 'cold', r.rows[0].id);
		return r.rows[0].id;
	});
	const { address } = (await db.query(`select address from cold_wallets where id = $1`, [id])).rows[0];
	return { id, key, address };
}

/** Connect a wallet to an account with its private key (exact, case and all) and password */
export async function connectWallet(db, { accountId, key, password }) {
	const w = (await db.query(`select id, password_hash, system_kind from cold_wallets where key_hash = $1`, [keyHash(String(key || '').trim())])).rows[0];
	if (!w) throw new LedgerError('no_key', 'Private key not found. Make sure you exported this wallet first.');
	if (!(await verifyPassword(String(password || ''), w.password_hash))) throw new LedgerError('wrong_password', 'Incorrect password.');
	await db.query(`insert into cold_wallet_connections (account_id, cold_wallet_id) values ($1, $2) on conflict do nothing`, [accountId, w.id]);
	return { id: w.id, system: w.system_kind };
}

export async function disconnectWallet(db, { accountId, coldId }) {
	await db.query(`delete from cold_wallet_connections where account_id = $1 and cold_wallet_id = $2`, [accountId, coldId]);
}

/** Is this cold wallet connected to this account? */
async function isConnected(db, accountId, coldId) {
	return (await db.query(`select 1 from cold_wallet_connections where account_id = $1 and cold_wallet_id = $2`, [accountId, coldId])).rows.length > 0;
}

/** The wallets an account has connected, each with its own balances: [{ id, name, address, system, balances }] */
export async function connectedWallets(db, accountId) {
	const { rows } = await db.query(
		`select c.id, c.address, c.system_kind from cold_wallet_connections k join cold_wallets c on c.id = k.cold_wallet_id
		 where k.account_id = $1 order by k.connected_at`, [accountId]);
	const out = [];
	for (const r of rows) {
		const balances = {};
		for (const t of TOKENS) {
			const wid = await mainWalletId(db, 'cold', r.id, t);
			balances[t] = String((await db.query(`select amount from balances where wallet_id = $1`, [wid])).rows[0].amount);
		}
		out.push({ id: r.id, address: r.address, system: r.system_kind, name: r.system_kind === 'jubilee_supply' ? 'Jubilee Supply' : `Wallet ${r.address.slice(0, 6)}…`, balances });
	}
	return out;
}

/** Move coins from my personal wallet into a wallet I've connected */
export async function fundWallet(db, { accountId, coldId, token, amount, idempotencyKey = null }) {
	if (!TOKENS.includes(token)) throw new LedgerError('bad_token', 'Pick TRUgv, TRUtyu or TRUcys');
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Enter an amount above zero');
	if (!(await isConnected(db, accountId, coldId))) throw new LedgerError('forbidden', 'Connect this wallet with its private key and password first');
	return postTransaction(db, {
		type: 'send', actorId: accountId, memo: 'Funded a connected wallet', idempotencyKey,
		entries: [{ walletId: await ownerWalletId(db, 'person', accountId, 'main', token), amount: -amount }, { walletId: await mainWalletId(db, 'cold', coldId, token), amount }]
	});
}

/** Send everything in a connected wallet back to my personal wallet, all three coins in one transaction */
export async function sendAllHome(db, { accountId, coldId }) {
	if (!(await isConnected(db, accountId, coldId))) throw new LedgerError('forbidden', 'Connect this wallet with its private key and password first');
	const entries = [];
	const moved = {};
	for (const t of TOKENS) {
		const from = await mainWalletId(db, 'cold', coldId, t);
		const amount = BigInt((await db.query(`select amount from balances where wallet_id = $1`, [from])).rows[0].amount);
		if (amount <= 0n) continue;
		moved[t] = amount;
		entries.push({ walletId: from, amount: -amount }, { walletId: await ownerWalletId(db, 'person', accountId, 'main', t), amount });
	}
	if (!entries.length) throw new LedgerError('empty', 'This wallet is empty');
	await postTransaction(db, { type: 'send', actorId: accountId, memo: 'Moved to My Wallet', entries });
	return moved;
}

/**
 * For the operators: give the Jubilee Supply a private key and password, so it can be connected like a
 * cold wallet (file 15). Replaces any key it had. Returns the key, shown once.
 */
export async function systemWalletKey(db, { kind = 'jubilee_supply', password }) {
	if (kind !== 'jubilee_supply') throw new LedgerError('not_connectable', 'Only the Jubilee Supply can be connected; the storefront escrow never can');
	checkPassword(password);
	const key = newPrivateKey();
	await db.query(
		`insert into cold_wallets (key_hash, password_hash, system_kind) values ($1, $2, $3)
		 on conflict (system_kind) do update set key_hash = excluded.key_hash, password_hash = excluded.password_hash`,
		[keyHash(key), await hashPassword(password), kind]);
	return key;
}

export { balancesFor };
