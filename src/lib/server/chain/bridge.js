// TRUc on BNB Smart Chain (Gherkin file 31): ledger fingerprints, withdrawals, deposits and the checks
// that keep the chain and the ledger in step.
//
// How TRUc is backed: every TRUc issued in the app's ledger is matched by TRUc issued on chain into
// Kingdom Connect's custody (the bridge wallet plus members' deposit addresses). When a member
// withdraws, the ledger moves their TRUc to the Bridge wallet and custody sends the real tokens out.
// Deposits work the other way. So at all times:
//   1. TRUc's total supply on chain  = TRUc issued in the ledger (the Mint's TRUc, negated)
//   2. TRUc held in custody on chain = total supply − the ledger's Bridge balance
import { Contract, HDNodeWallet, JsonRpcProvider, Wallet, getAddress, id as topicId, isAddress, zeroPadValue } from 'ethers';
import TRUcArtifact from '../../../../contracts/artifacts/TRUc.json' with { type: 'json' };
import AnchorArtifact from '../../../../contracts/artifacts/LedgerAnchor.json' with { type: 'json' };
import { TRUCYS_PER_TRUC, formatTruc } from '../../units.js';
import { LedgerError, ownerWalletId, postTransaction, reverseTransaction, systemWalletId } from '../ledger.js';

const NETWORK_NAMES = { 56: 'BNB Smart Chain', 97: 'BNB Smart Chain Testnet', 31337: 'Local test chain' };
const EXPLORERS = { 56: 'https://bscscan.com/tx/', 97: 'https://testnet.bscscan.com/tx/' };
const TRANSFER_TOPIC = topicId('Transfer(address,address,uint256)');

/** Chain settings from the environment, or null when no chain is connected */
export function chainConfig(env) {
	if (!env?.CHAIN_RPC_URL || !env?.TRUC_TOKEN_ADDRESS) return null;
	const chainId = Number(env.CHAIN_ID || 0);
	return {
		rpcUrl: env.CHAIN_RPC_URL,
		chainId,
		networkName: NETWORK_NAMES[chainId] || `Chain ${chainId}`,
		explorerTx: EXPLORERS[chainId] || null,
		tokenAddress: env.TRUC_TOKEN_ADDRESS,
		anchorAddress: env.LEDGER_ANCHOR_ADDRESS || null,
		depositXpub: env.DEPOSIT_XPUB || null,
		confirmations: Number(env.DEPOSIT_CONFIRMATIONS ?? 15),
		reviewLimit: BigInt(env.WITHDRAW_REVIEW_LIMIT_TRUC || '1000') * TRUCYS_PER_TRUC,
		// The BNB price for withdrawal fees: a Chainlink-style price feed on the chain. A fixed
		// BNB_USD_PRICE is only for local and testnet use, and is ignored on BNB Smart Chain itself.
		bnbUsdFeed: env.BNB_USD_FEED || null,
		bnbUsdPrice: chainId === 56 ? null : env.BNB_USD_PRICE || null,
		priceMaxAgeSeconds: Number(env.PRICE_MAX_AGE_SECONDS || 3600),
		// Development only: unlocked accounts on the local test chain, or keys in settings.
		// The live app signs through a key management service instead (see README).
		localUnlocked: chainId === 31337 && env.LOCAL_UNLOCKED_SIGNERS === 'true',
		devBridgeKey: env.DEV_BRIDGE_PRIVATE_KEY || null,
		devAnchorKey: env.DEV_ANCHOR_PRIVATE_KEY || null
	};
}

const providers = new Map();
export function provider(cfg) {
	// cacheTimeout -1: always ask for the latest block, so a rescan right after a transfer sees it
	if (!providers.has(cfg.rpcUrl)) providers.set(cfg.rpcUrl, new JsonRpcProvider(cfg.rpcUrl, cfg.chainId || undefined, { staticNetwork: !!cfg.chainId, cacheTimeout: -1 }));
	return providers.get(cfg.rpcUrl);
}

/** Close chain connections (scripts and tests) */
export function closeProviders() {
	for (const pr of providers.values()) pr.destroy();
	providers.clear();
}

/**
 * The signer for a role ('bridge' sends withdrawals, 'anchor' posts fingerprints).
 * Replace this with your key management service's signer for the live app; private keys never belong in settings there.
 */
export async function signerFor(cfg, role) {
	const p = provider(cfg);
	if (cfg.localUnlocked) return p.getSigner(role === 'bridge' ? 1 : 2);
	const key = role === 'bridge' ? cfg.devBridgeKey : cfg.devAnchorKey;
	if (key) return new Wallet(key, p);
	throw new LedgerError('no_signer', `No signer is set up for ${role}. Connect the key management service.`);
}

export const tokenContract = (cfg, runner) => new Contract(cfg.tokenAddress, TRUcArtifact.abi, runner || provider(cfg));
export const anchorContract = (cfg, runner) => new Contract(cfg.anchorAddress, AnchorArtifact.abi, runner || provider(cfg));

// ── Deposit addresses: derived from an extended public key, so the server never holds their private keys ──
export async function depositAddressFor(db, cfg, accountId) {
	const have = (await db.query(`select address from deposit_addresses where account_id = $1`, [accountId])).rows[0];
	if (have) return have.address;
	if (!cfg.depositXpub) return null;
	const root = HDNodeWallet.fromExtendedKey(cfg.depositXpub);
	return db.transaction(async (q) => {
		const n = Number((await q.query(`select coalesce(max(derivation_index), -1) + 1 as n from deposit_addresses`)).rows[0].n);
		const address = root.deriveChild(n).address;
		await q.query(`insert into deposit_addresses (account_id, address, derivation_index) values ($1, $2, $3)`, [accountId, address, n]);
		return address;
	});
}

// ── Withdrawals ──
export async function listWithdrawals(db, accountId) {
	const { rows } = await db.query(`select id, to_address, amount::text as amount, fee::text as fee, status, chain_tx, created_at from chain_withdrawals where account_id = $1 order by created_at desc limit 10`, [accountId]);
	return rows.map((r) => ({ id: r.id, toAddress: r.to_address, amount: r.amount, fee: r.fee, status: r.status, chainTx: r.chain_tx }));
}

// Set by the nightly checks (src/lib/server/checks.js) when the ledger and the chain disagree
const isPaused = async (db) => (await db.query(`select 1 from chain_state where key = 'withdrawals_paused'`)).rows.length > 0;

/**
 * A member withdraws TRUc (whole TRUcys) to a BNB Smart Chain address. The network fee, in TRUcys, comes
 * out of the amount and goes to the Jubilee Supply; the rest goes to the Bridge wallet and is sent on chain.
 * Members reach this through confirmWithdrawal (fees.js), which supplies the fee they were shown.
 */
export async function requestWithdrawal(db, cfg, { account, toAddress, amount, fee = 0n, quoteId = null, send = true }) {
	if (!account.idVerified || !account.tradingOpen) throw new LedgerError('credits_mode', 'Withdrawing TRUc needs a verified ID in a state where trading is open.');
	if (!isAddress(toAddress)) throw new LedgerError('bad_address', "That isn't a valid BNB Smart Chain address");
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Enter a whole number of TRUcys');
	if (await isPaused(db)) throw new LedgerError('withdrawals_paused', 'TRUc withdrawals are paused while Kingdom Connect checks the ledger against the chain. Your TRUc are safe; please try again later.');
	if (typeof fee !== 'bigint' || fee < 0n) throw new LedgerError('bad_amount', 'The network fee is missing');
	if (fee >= amount) throw new LedgerError('fee_too_high', `This amount doesn't cover the network fee of ${formatTruc(fee)}`);
	const net = amount - fee;
	const status = amount > cfg.reviewLimit ? 'review' : 'pending';
	const from = await ownerWalletId(db, 'person', account.id, 'main', 'TRUC');
	const bridge = await systemWalletId(db, 'bridge', 'TRUC');
	const entries = [{ walletId: from, amount: -amount }, { walletId: bridge, amount: net }];
	if (fee > 0n) entries.push({ walletId: await systemWalletId(db, 'jubilee_supply', 'TRUC'), amount: fee });
	let withdrawalId;
	await postTransaction(db, {
		type: 'withdrawal', actorId: account.id, entries,
		memo: `Withdrawal to ${getAddress(toAddress)}${fee > 0n ? ` (network fee ${formatTruc(fee)})` : ''}`,
		within: async (q, tx) => {
			if (quoteId) {
				const claimed = (await q.query(`update withdrawal_quotes set used_at = now() where id = $1 and account_id = $2 and used_at is null returning id`, [quoteId, account.id])).rows[0];
				if (!claimed) throw new LedgerError('quote_used', 'This withdrawal has already been confirmed');
			}
			const { rows } = await q.query(
				`insert into chain_withdrawals (account_id, to_address, amount, fee, status, ledger_tx, quote_id) values ($1, $2, $3, $4, $5, $6, $7) returning id`,
				[account.id, getAddress(toAddress), net.toString(), fee.toString(), status, tx.id, quoteId]
			);
			withdrawalId = rows[0].id;
		}
	});
	if (status === 'pending' && send) await processWithdrawal(db, cfg, withdrawalId).catch(() => {});
	return { id: withdrawalId, status: (await db.query(`select status from chain_withdrawals where id = $1`, [withdrawalId])).rows[0].status };
}

/** Send one pending withdrawal from custody. If it can't be sent, the TRUc go back to the member. */
export async function processWithdrawal(db, cfg, id) {
	if (await isPaused(db)) return null;
	const claimed = (await db.query(`update chain_withdrawals set status = 'sending', updated_at = now() where id = $1 and status = 'pending' returning *`, [id])).rows[0];
	if (!claimed) return null;
	try {
		const token = tokenContract(cfg, await signerFor(cfg, 'bridge'));
		const sent = await token.transfer(claimed.to_address, BigInt(claimed.amount));
		await sent.wait(1);
		await db.query(`update chain_withdrawals set status = 'sent', chain_tx = $2, updated_at = now() where id = $1`, [id, sent.hash]);
		return { status: 'sent', chainTx: sent.hash };
	} catch (e) {
		const back = await reverseTransaction(db, claimed.ledger_tx, { memo: 'Withdrawal returned', idempotencyKey: `withdrawal-return:${id}` });
		await db.query(`update chain_withdrawals set status = 'failed', error = $2, return_tx = $3, updated_at = now() where id = $1`, [id, String(e?.shortMessage || e?.message || e).slice(0, 500), back.tx.id]);
		return { status: 'failed' };
	}
}

/** An admin approves a withdrawal that was over the review limit */
export async function approveWithdrawal(db, cfg, { adminId, id }) {
	const ok = (await db.query(`select 1 from staff_roles where account_id = $1 and role = 'admin'`, [adminId])).rows.length;
	if (!ok) throw new LedgerError('forbidden', 'Only Kingdom Connect admins can approve withdrawals');
	const r = (await db.query(`update chain_withdrawals set status = 'pending', updated_at = now() where id = $1 and status = 'review' returning id`, [id])).rows[0];
	if (!r) return null;
	await db.query(`insert into audit_log (actor_id, action, detail) values ($1, 'approve_withdrawal', $2)`, [adminId, JSON.stringify({ id })]);
	return processWithdrawal(db, cfg, id);
}

export async function processPendingWithdrawals(db, cfg) {
	if (await isPaused(db)) return { paused: true };
	const { rows } = await db.query(`select id from chain_withdrawals where status = 'pending' order by created_at limit 20`);
	const out = [];
	for (const r of rows) out.push(await processWithdrawal(db, cfg, r.id));
	return out;
}

// ── Deposits ──
/** Look for TRUc sent to members' deposit addresses and credit each transfer once, after enough confirmations */
export async function rescanDeposits(db, cfg, { maxBlocks = 5000 } = {}) {
	const addrs = (await db.query(`select account_id, address from deposit_addresses`)).rows;
	if (!addrs.length) return { credited: 0 };
	const byAddr = new Map(addrs.map((a) => [a.address.toLowerCase(), a.account_id]));
	const p = provider(cfg);
	const latest = await p.getBlockNumber();
	const safe = latest - cfg.confirmations;
	const last = Number((await db.query(`select value from chain_state where key = 'deposit_scan_block'`)).rows[0]?.value ?? -1);
	if (safe <= last) return { credited: 0 };
	const fromBlock = last + 1, toBlock = Math.min(safe, fromBlock + maxBlocks - 1);
	const logs = await p.getLogs({ address: cfg.tokenAddress, fromBlock, toBlock, topics: [TRANSFER_TOPIC, null, addrs.map((a) => zeroPadValue(a.address, 32))] });
	const bridge = await systemWalletId(db, 'bridge', 'TRUC');
	let credited = 0;
	for (const log of logs) {
		const to = getAddress('0x' + log.topics[2].slice(26)).toLowerCase();
		const accountId = byAddr.get(to);
		if (!accountId) continue;
		const amount = BigInt(log.data);
		const res = await postTransaction(db, {
			type: 'deposit', memo: `Deposit from ${getAddress('0x' + log.topics[1].slice(26))}`, ref: { type: 'chain_tx', id: log.transactionHash },
			idempotencyKey: `deposit:${log.transactionHash}:${log.index}`,
			entries: [{ walletId: bridge, amount: -amount }, { walletId: await ownerWalletId(db, 'person', accountId, 'main', 'TRUC'), amount }],
			within: async (q, tx) => {
				await q.query(
					`insert into chain_deposits (chain_tx, log_index, account_id, from_address, amount, block_number, ledger_tx) values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing`,
					[log.transactionHash, log.index, accountId, getAddress('0x' + log.topics[1].slice(26)), amount.toString(), log.blockNumber, tx.id]
				);
			}
		});
		if (!res.duplicate) credited++;
	}
	await db.query(`insert into chain_state (key, value) values ('deposit_scan_block', $1) on conflict (key) do update set value = excluded.value`, [String(toBlock)]);
	return { credited, fromBlock, toBlock };
}

// ── Ledger fingerprints ──
/** Post the newest ledger hash after 10 new transactions or 5 minutes (file 21), or right away with force */
export async function anchorLedger(db, cfg, { force = false } = {}) {
	if (!cfg.anchorAddress) return null;
	const head = (await db.query(`select last_seq, last_hash from ledger_head where id = 1`)).rows[0];
	const prev = (await db.query(`select last_seq, created_at from chain_anchors where status = 'sent' order by last_seq desc limit 1`)).rows[0];
	const newCount = Number(head.last_seq) - Number(prev?.last_seq ?? 0);
	const minutes = prev ? (Date.now() - new Date(prev.created_at).getTime()) / 60000 : Infinity;
	if (newCount <= 0 || (!force && newCount < 10 && minutes < 5)) return null;
	const row = (await db.query(`insert into chain_anchors (last_seq, ledger_hash) values ($1, $2) returning id`, [String(head.last_seq), head.last_hash])).rows[0];
	try {
		const c = anchorContract(cfg, await signerFor(cfg, 'anchor'));
		const sent = await c.anchor(BigInt(head.last_seq), '0x' + head.last_hash);
		await sent.wait(1);
		await db.query(`update chain_anchors set status = 'sent', chain_tx = $2 where id = $1`, [row.id, sent.hash]);
		return { seq: String(head.last_seq), hash: head.last_hash, chainTx: sent.hash };
	} catch (e) {
		await db.query(`update chain_anchors set status = 'failed', error = $2 where id = $1`, [row.id, String(e?.shortMessage || e?.message || e).slice(0, 500)]);
		throw e;
	}
}

// ── Keeping the chain and the ledger in step ──
export async function chainChecks(db, cfg) {
	const token = tokenContract(cfg);
	const supply = BigInt(await token.totalSupply());
	const bal = async (kind) => BigInt((await db.query(`select b.amount from wallets w join balances b on b.wallet_id = w.id where w.owner_type = 'system' and w.kind = $1 and w.token = 'TRUC'`, [kind])).rows[0].amount);
	const issued = -(await bal('mint'));
	const bridgeLedger = await bal('bridge');
	const custodyAddrs = [await (await signerFor(cfg, 'bridge')).getAddress(), ...(await db.query(`select address from deposit_addresses`)).rows.map((r) => r.address)];
	let custody = 0n;
	for (const a of custodyAddrs) custody += BigInt(await token.balanceOf(a));
	// TRUcys minted by the Jubilee exchange (file 15) wait for the stewards to issue them on chain
	const awaiting = BigInt((await db.query(`select coalesce(sum(trucys), 0)::text as n from jubilee_exchanges where chain_issued_at is null`)).rows[0].n);
	return [
		{ check: 'TRUc total supply on chain equals TRUc issued in the ledger', ok: supply + awaiting === issued, detail: { supply: supply.toString(), issued: issued.toString(), awaitingChainIssue: awaiting.toString() } },
		{ check: 'TRUc in custody equals total supply minus the Bridge wallet', ok: custody === supply - bridgeLedger, detail: { custody: custody.toString(), bridge: bridgeLedger.toString() } }
	];
}
