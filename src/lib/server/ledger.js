// The money ledger (Gherkin file 30).
// Every wallet is an account. Money only moves in transactions whose entries add up to zero for each
// token. Nothing is edited or deleted; corrections are new transactions. All money moves through
// postTransaction, which checks, locks, writes and hashes in one database transaction.
import { createHash } from 'node:crypto';
import { CAPS, JUBILEE_GENESIS_TRUC, TOKENS } from '../units.js';

export class LedgerError extends Error {
	/** @param {string} code @param {string} message */
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

/** System wallets and the tokens each one holds */
export const SYSTEM_WALLETS = {
	mint: ['TRUG', 'TRUT', 'TRUC'], // where newly issued tokens come from, up to each cap
	jubilee_supply: ['TRUG', 'TRUT', 'TRUC'],
	storefront_escrow: ['TRUG', 'TRUT', 'TRUC'],
	ad_budget_escrow: ['TRUG'],
	bridge: ['TRUC'], // TRUc that has left the app for BNB Smart Chain
	market_escrow: ['TRUG', 'TRUT', 'TRUC'] // tokens listed for sale and payments held for buy orders (file 16)
};
export const SYSTEM_WALLET_LABEL = {
	mint: 'Mint',
	jubilee_supply: 'Jubilee Supply',
	storefront_escrow: 'Storefront Escrow',
	ad_budget_escrow: 'Ad Budget Escrow',
	bridge: 'Bridge',
	market_escrow: 'Market Escrow'
};

/** Wallets every member, church, business and group gets */
export const OWNER_WALLETS = {
	person: [['main', 'TRUG'], ['main', 'TRUT'], ['main', 'TRUC'], ['earned', 'TRUG']],
	church: [['main', 'TRUG'], ['main', 'TRUT'], ['main', 'TRUC']],
	business: [['main', 'TRUG'], ['main', 'TRUT'], ['main', 'TRUC']],
	group: [['main', 'TRUG'], ['main', 'TRUT'], ['main', 'TRUC']],
	cold: [['main', 'TRUG'], ['main', 'TRUT'], ['main', 'TRUC']] // separate wallets opened with a key and password (file 15)
};

async function insertWallet(q, ownerType, ownerId, kind, token) {
	const { rows } = await q.query(
		`insert into wallets (owner_type, owner_id, kind, token) values ($1, $2, $3, $4) returning id`,
		[ownerType, ownerId, kind, token]
	);
	await q.query(`insert into balances (wallet_id, amount) values ($1, 0)`, [rows[0].id]);
	return rows[0].id;
}

/** Create the system wallets that don't exist yet */
export async function ensureSystemWallets(db) {
	await db.transaction(async (q) => {
		for (const [kind, tokens] of Object.entries(SYSTEM_WALLETS)) {
			for (const token of tokens) {
				const { rows } = await q.query(`select id from wallets where owner_type = 'system' and kind = $1 and token = $2`, [kind, token]);
				if (!rows.length) await insertWallet(q, 'system', null, kind, token);
			}
		}
	});
}

/** Give a new member, church, business or group its wallets (inside the caller's transaction) */
export async function createOwnerWallets(q, ownerType, ownerId) {
	for (const [kind, token] of OWNER_WALLETS[ownerType]) await insertWallet(q, ownerType, ownerId, kind, token);
}

export async function systemWalletId(q, kind, token) {
	const { rows } = await q.query(`select id from wallets where owner_type = 'system' and kind = $1 and token = $2`, [kind, token]);
	if (!rows.length) throw new LedgerError('no_wallet', `No ${kind} wallet for ${token}`);
	return rows[0].id;
}

export async function ownerWalletId(q, ownerType, ownerId, kind, token) {
	const { rows } = await q.query(
		`select id from wallets where owner_type = $1 and owner_id = $2 and kind = $3 and token = $4`,
		[ownerType, ownerId, kind, token]
	);
	if (!rows.length) throw new LedgerError('no_wallet', `No ${kind} ${token} wallet for that ${ownerType}`);
	return rows[0].id;
}

/**
 * The wallet that holds an owner's coins of one token. A connected cold wallet that stands for a system
 * wallet (the Jubilee Supply, file 15) uses the system wallet itself.
 */
export async function mainWalletId(q, ownerType, ownerId, token) {
	if (ownerType === 'cold') {
		const c = (await q.query(`select system_kind from cold_wallets where id = $1`, [ownerId])).rows[0];
		if (!c) throw new LedgerError('no_wallet', 'That wallet was not found');
		if (c.system_kind) return systemWalletId(q, c.system_kind, token);
	}
	return ownerWalletId(q, ownerType, ownerId, 'main', token);
}

/** The text each transaction's hash covers. It includes the previous hash, so each hash covers all history. */
export function hashText(t) {
	const entries = [...t.entries]
		.map((e) => `${e.walletId}:${e.amount.toString()}`)
		.sort()
		.join(',');
	return [t.seq.toString(), t.type, t.actorId || '', t.memo || '', t.refType || '', t.refId || '', t.createdAt, entries, t.prevHash].join('|');
}
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

/**
 * Move money. Entries: [{ walletId, amount: BigInt }], negative = out of a wallet, positive = into it.
 * Throws LedgerError on any broken rule; nothing is written unless everything passes.
 * @param {import('./db.js').Database} db
 * @param {{ type: string, actorId?: string|null, entries: {walletId: string, amount: bigint}[], memo?: string|null,
 *   ref?: {type: string, id: string}|null, idempotencyKey?: string|null, reversesTx?: string|null,
 *   within?: (q: import('./db.js').Queryable, tx: {id: string, seq: bigint}) => Promise<void> }} t
 */
export async function postTransaction(db, t) {
	const entries = t.entries || [];
	if (entries.length < 2) throw new LedgerError('too_few_entries', 'A transaction needs money going out and coming in');
	for (const e of entries) {
		if (typeof e.amount !== 'bigint' || e.amount === 0n) throw new LedgerError('bad_amount', 'Amounts must be whole, non-zero numbers of the smallest unit');
	}
	try {
		return await db.transaction(async (q) => {
			if (t.idempotencyKey) {
				const dup = await q.query(`select id, seq, hash from ledger_tx where idempotency_key = $1`, [t.idempotencyKey]);
				if (dup.rows.length) return { tx: { id: dup.rows[0].id, seq: BigInt(dup.rows[0].seq), hash: dup.rows[0].hash }, duplicate: true };
			}
			const ids = [...new Set(entries.map((e) => e.walletId))];
			const ws = (await q.query(`select id, token, kind, owner_type from wallets where id = any($1::uuid[])`, [ids])).rows;
			if (ws.length !== ids.length) throw new LedgerError('no_wallet', 'Unknown wallet');
			const byId = new Map(ws.map((w) => [w.id, w]));

			// Each token adds up to zero
			const sums = {};
			for (const e of entries) {
				const token = byId.get(e.walletId).token;
				sums[token] = (sums[token] || 0n) + e.amount;
			}
			for (const [token, s] of Object.entries(sums)) {
				if (s !== 0n) throw new LedgerError('unbalanced', `The ${token} entries don't add up to zero`);
			}

			// Lock the wallets (in a fixed order, so two transactions can't wait on each other forever)
			const locked = (await q.query(`select wallet_id, amount from balances where wallet_id = any($1::uuid[]) order by wallet_id for update`, [ids])).rows;
			const next = new Map(locked.map((b) => [b.wallet_id, BigInt(b.amount)]));
			for (const e of entries) next.set(e.walletId, next.get(e.walletId) + e.amount);
			for (const [id, bal] of next) {
				const w = byId.get(id);
				if (w.kind === 'mint') {
					if (-bal > CAPS[w.token]) throw new LedgerError('cap_exceeded', `That would issue more ${w.token} than its cap`);
				} else if (bal < 0n) {
					throw new LedgerError('insufficient_funds', `Not enough ${w.token}`);
				}
			}

			const head = (await q.query(`select last_seq, last_hash from ledger_head where id = 1 for update`)).rows[0];
			const createdAt = new Date((await q.query(`select now() as now`)).rows[0].now).toISOString();
			const seq = BigInt(head.last_seq) + 1n;
			const record = {
				seq, type: t.type, actorId: t.actorId || null, memo: t.memo || null,
				refType: t.ref?.type || null, refId: t.ref?.id || null, createdAt, entries, prevHash: head.last_hash
			};
			const hash = sha256(hashText(record));
			const ins = await q.query(
				`insert into ledger_tx (seq, type, actor_id, memo, ref_type, ref_id, reverses_tx, idempotency_key, created_at, prev_hash, hash)
				 values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
				[seq.toString(), t.type, record.actorId, record.memo, record.refType, record.refId, t.reversesTx || null, t.idempotencyKey || null, createdAt, head.last_hash, hash]
			);
			const txId = ins.rows[0].id;
			for (const e of entries) {
				await q.query(`insert into ledger_entries (tx_seq, wallet_id, token, amount) values ($1, $2, $3, $4)`, [seq.toString(), e.walletId, byId.get(e.walletId).token, e.amount.toString()]);
			}
			for (const [id, bal] of next) {
				await q.query(`update balances set amount = $2, updated_at = $3 where wallet_id = $1`, [id, bal.toString(), createdAt]);
			}
			await q.query(`update ledger_head set last_seq = $1, last_hash = $2 where id = 1`, [seq.toString(), hash]);
			if (t.within) await t.within(q, { id: txId, seq });
			return { tx: { id: txId, seq, hash, createdAt }, duplicate: false };
		});
	} catch (e) {
		// Two copies of the same request racing: the second one hits the unique key and gets the first one's result
		if (t.idempotencyKey && /idempotency_key|unique/i.test(String(e?.message))) {
			const dup = await db.query(`select id, seq, hash from ledger_tx where idempotency_key = $1`, [t.idempotencyKey]);
			if (dup.rows.length) return { tx: { id: dup.rows[0].id, seq: BigInt(dup.rows[0].seq), hash: dup.rows[0].hash }, duplicate: true };
		}
		throw e;
	}
}

/** Undo a transaction with a new, opposite one linked to it */
export async function reverseTransaction(db, txId, { actorId = null, memo = 'Reversal', idempotencyKey = null } = {}) {
	const orig = (await db.query(`select seq, type from ledger_tx where id = $1`, [txId])).rows[0];
	if (!orig) throw new LedgerError('no_tx', 'No such transaction');
	const rows = (await db.query(`select wallet_id, amount from ledger_entries where tx_seq = $1`, [orig.seq])).rows;
	return postTransaction(db, {
		type: `reverse_${orig.type}`, actorId, memo, reversesTx: txId,
		idempotencyKey: idempotencyKey || `reverse:${txId}`,
		entries: rows.map((r) => ({ walletId: r.wallet_id, amount: -BigInt(r.amount) }))
	});
}

/** Issue the Jubilee Supply's 7,000,000 TRUc once, from the Mint */
export async function ensureGenesis(db) {
	const mint = await systemWalletId(db, 'mint', 'TRUC');
	const jubilee = await systemWalletId(db, 'jubilee_supply', 'TRUC');
	return postTransaction(db, {
		type: 'genesis', memo: 'Jubilee Supply genesis: 7,000,000 TRUc', idempotencyKey: 'genesis:jubilee-supply',
		entries: [{ walletId: mint, amount: -JUBILEE_GENESIS_TRUC }, { walletId: jubilee, amount: JUBILEE_GENESIS_TRUC }]
	});
}

/** Balances for one owner: { TRUG: { main, earned }, TRUT: { main }, TRUC: { main } } as strings */
export async function balancesFor(db, ownerType, ownerId) {
	const { rows } = await db.query(
		`select w.id, w.kind, w.token, b.amount from wallets w join balances b on b.wallet_id = w.id
		 where w.owner_type = $1 and w.owner_id = $2`,
		[ownerType, ownerId]
	);
	const out = {};
	for (const r of rows) (out[r.token] ||= {})[r.kind] = { walletId: r.id, amount: String(r.amount) };
	return out;
}

/** May this account move money out of this wallet? (Gherkin file 30: "Who can move a wallet's money") */
export async function canSpendFrom(q, actorId, walletId) {
	const w = (await q.query(`select owner_type, owner_id, kind from wallets where id = $1`, [walletId])).rows[0];
	if (!w || !actorId) return false;
	if (w.owner_type === 'person') return w.owner_id === actorId;
	if (w.owner_type === 'church' || w.owner_type === 'business') {
		const { rows } = await q.query(
			`select 1 from org_roles r join organizations o on o.id = r.org_id
			 where r.org_id = $1 and r.account_id = $2 and r.role in ('admin', 'treasurer') and o.deleted_at is null`,
			[w.owner_id, actorId]
		);
		return rows.length > 0;
	}
	// File 15: a cold wallet, or the Jubilee Supply, can be spent from by an account that connected it
	// with its private key and password. The storefront escrow and the Mint never can.
	if (w.owner_type === 'cold' || (w.owner_type === 'system' && w.kind === 'jubilee_supply')) {
		const { rows } = await q.query(
			`select 1 from cold_wallet_connections c join cold_wallets cw on cw.id = c.cold_wallet_id
			 where c.account_id = $1 and ${w.owner_type === 'cold' ? 'cw.id = $2' : `cw.system_kind = 'jubilee_supply' and $2::uuid is null`}`,
			[actorId, w.owner_type === 'cold' ? w.owner_id : null]);
		return rows.length > 0;
	}
	return false; // other system wallets move only by their own rules, never by a person directly
}

/** Recent history for a set of wallets, newest first, with who was on the other side */
export async function historyFor(db, walletIds, limit = 50) {
	const mine = (await db.query(
		`select e.tx_seq, e.wallet_id, e.token, e.amount, t.id as tx_id, t.type, t.memo, t.created_at, t.ref_type, t.ref_id
		 from ledger_entries e join ledger_tx t on t.seq = e.tx_seq
		 where e.wallet_id = any($1::uuid[]) order by e.tx_seq desc, e.id desc limit $2`,
		[walletIds, limit]
	)).rows;
	if (!mine.length) return [];
	const seqs = [...new Set(mine.map((r) => String(r.tx_seq)))];
	const others = (await db.query(
		`select e.tx_seq, e.amount, w.owner_type, w.owner_id, w.kind, h.handle, a.display_name, o.name as org_name, cw.address as cold_address
		 from ledger_entries e join wallets w on w.id = e.wallet_id
		 left join cold_wallets cw on w.owner_type = 'cold' and cw.id = w.owner_id
		 left join handles h on h.owner_type = w.owner_type and h.owner_id = w.owner_id
		 left join accounts a on w.owner_type = 'person' and a.id = w.owner_id
		 left join organizations o on w.owner_type in ('church', 'business') and o.id = w.owner_id
		 where e.tx_seq = any($1::bigint[]) and not (e.wallet_id = any($2::uuid[]))`,
		[seqs, walletIds]
	)).rows;
	return mine.map((r) => {
		const amt = BigInt(r.amount);
		const same = (o) => String(o.tx_seq) === String(r.tx_seq);
		const other = others.find((o) => same(o) && (BigInt(o.amount) < 0n) !== (amt < 0n)) || others.find(same);
		// A cold wallet is known only by its address (file 15)
		const name = !other ? '' : other.owner_type === 'system' ? SYSTEM_WALLET_LABEL[other.kind] : other.owner_type === 'cold' ? `Wallet ${other.cold_address}` : other.display_name || other.org_name || '';
		return {
			seq: String(r.tx_seq), txId: r.tx_id, type: r.type, memo: r.memo, token: r.token,
			amount: String(r.amount), at: new Date(r.created_at).toISOString(),
			counterparty: name, counterpartyHandle: other?.handle || null,
			chainTx: r.ref_type === 'chain_tx' ? r.ref_id : null
		};
	});
}

/** Walk the hash chain from the first transaction and confirm every hash */
export async function verifyHashChain(db) {
	const txs = (await db.query(`select seq, id, type, actor_id, memo, ref_type, ref_id, created_at, prev_hash, hash from ledger_tx order by seq`)).rows;
	const entries = (await db.query(`select tx_seq, wallet_id, amount from ledger_entries order by tx_seq, id`)).rows;
	const bySeq = new Map();
	for (const e of entries) (bySeq.get(String(e.tx_seq)) || bySeq.set(String(e.tx_seq), []).get(String(e.tx_seq))).push({ walletId: e.wallet_id, amount: BigInt(e.amount) });
	let prev = '0'.repeat(64);
	for (const t of txs) {
		if (t.prev_hash !== prev) return { ok: false, seq: String(t.seq), reason: 'previous hash does not match' };
		const h = sha256(hashText({
			seq: BigInt(t.seq), type: t.type, actorId: t.actor_id, memo: t.memo, refType: t.ref_type, refId: t.ref_id,
			createdAt: new Date(t.created_at).toISOString(), entries: bySeq.get(String(t.seq)) || [], prevHash: t.prev_hash
		}));
		if (h !== t.hash) return { ok: false, seq: String(t.seq), reason: 'hash does not match its contents' };
		prev = t.hash;
	}
	return { ok: true, count: txs.length, head: prev };
}

/**
 * The nightly checks (Gherkin file 30). Returns [{ check, ok, detail }].
 * The chain comparison is added by the chain service when a chain is configured.
 */
export async function nightlyChecks(db) {
	const results = [];
	const sums = (await db.query(`select token, sum(amount)::text as s from ledger_entries group by token`)).rows;
	results.push({ check: "each token's entries add up to zero", ok: sums.every((r) => BigInt(r.s) === 0n), detail: sums });
	const drift = (await db.query(
		`select b.wallet_id from balances b left join (select wallet_id, sum(amount) s from ledger_entries group by wallet_id) e on e.wallet_id = b.wallet_id
		 where b.amount <> coalesce(e.s, 0)`
	)).rows;
	results.push({ check: "each balance equals the sum of its wallet's entries", ok: drift.length === 0, detail: drift });
	const mints = (await db.query(`select w.token, b.amount from wallets w join balances b on b.wallet_id = w.id where w.owner_type = 'system' and w.kind = 'mint'`)).rows;
	results.push({ check: 'no token has been issued past its cap', ok: mints.every((m) => -BigInt(m.amount) <= CAPS[m.token]), detail: mints.map((m) => ({ token: m.token, issued: (-BigInt(m.amount)).toString() })) });
	const chain = await verifyHashChain(db);
	results.push({ check: 'the hash chain checks out from the first transaction to the last', ok: chain.ok, detail: chain });
	return results;
}

export { TOKENS };
