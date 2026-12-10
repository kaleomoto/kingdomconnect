// Withdrawal network fees (Gherkin file 31): members pay the BNB network fee out of the TRUc they
// withdraw, and that TRUc goes to the Jubilee Supply. The member sees a quote first; confirming
// uses that quote, once, within 2 minutes.
import { Contract, isAddress } from 'ethers';
import FeedArtifact from '../../../../contracts/artifacts/MockPriceFeed.json' with { type: 'json' };
import { formatTruc } from '../../units.js';
import { LedgerError } from '../ledger.js';
import { provider, requestWithdrawal, signerFor, tokenContract } from './bridge.js';

export const QUOTE_SECONDS = 120;
const PRICE_DECIMALS = 8; // prices are kept as whole numbers of 10⁻⁸ dollars
const SCALE = 10n ** BigInt(PRICE_DECIMALS);
const WEI_PER_BNB = 10n ** 18n;
const TRUCYS_PER_TRUC = 10n ** 12n;

/** "0.50" → 50000000n (dollars × 10⁸), or null if it isn't a positive price */
export function parsePrice(text) {
	const m = String(text ?? '').trim().replace(/^\$/, '').match(/^(\d+)(?:\.(\d{1,8}))?$/);
	if (!m) return null;
	const v = BigInt(m[1]) * SCALE + BigInt((m[2] || '').padEnd(PRICE_DECIMALS, '0') || '0');
	return v > 0n ? v : null;
}
export const priceText = (v) => {
	const f = (BigInt(v) % SCALE).toString().padStart(PRICE_DECIMALS, '0').replace(/0+$/, '');
	return `$${BigInt(v) / SCALE}${f ? '.' + f.padEnd(2, '0') : ''}`;
};

/** The network fee in TRUcys: BNB → dollars → TRUc, rounded up to a whole TRUcys */
export function trucysForFee(feeWei, bnbUsd, trucUsd) {
	const num = BigInt(feeWei) * BigInt(bnbUsd) * TRUCYS_PER_TRUC;
	const den = WEI_PER_BNB * BigInt(trucUsd);
	return (num + den - 1n) / den;
}

// ── Prices ──
/** The TRUc price in dollars × 10⁸. Until the market (file 16) opens, an admin sets it. */
export async function trucUsd(db) {
	const row = (await db.query(`select value from settings where key = 'truc_usd_price'`)).rows[0];
	return row ? parsePrice(row.value) : null;
}

/** An admin sets the TRUc price; the change goes in the audit log */
export async function setTrucPrice(db, { adminId, usd }) {
	const ok = (await db.query(`select 1 from staff_roles where account_id = $1 and role = 'admin'`, [adminId])).rows.length;
	if (!ok) throw new LedgerError('forbidden', 'Only Kingdom Connect admins can set the TRUc price');
	const v = parsePrice(usd);
	if (!v) throw new LedgerError('bad_price', 'Enter a price in dollars, like 0.50');
	return db.transaction(async (q) => {
		const before = (await q.query(`select value from settings where key = 'truc_usd_price'`)).rows[0]?.value ?? null;
		await q.query(
			`insert into settings (key, value, updated_by, updated_at) values ('truc_usd_price', $1, $2, now())
			 on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
			[String(usd).trim().replace(/^\$/, ''), adminId]
		);
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, 'set_truc_price', $2)`, [adminId, JSON.stringify({ before, after: String(usd).trim() })]);
		return v;
	});
}

/** The BNB price in dollars × 10⁸, from the chain's price feed (a fixed price is allowed off the live chain) */
export async function bnbUsd(cfg) {
	if (cfg.bnbUsdFeed) {
		const feed = new Contract(cfg.bnbUsdFeed, FeedArtifact.abi, provider(cfg));
		const [decimals, round, block] = await Promise.all([feed.decimals(), feed.latestRoundData(), provider(cfg).getBlock('latest')]);
		const [, answer, , updatedAt] = round;
		if (answer <= 0n) throw new LedgerError('no_price', 'The BNB price feed has no price right now');
		if (BigInt(block.timestamp) - BigInt(updatedAt) > BigInt(cfg.priceMaxAgeSeconds)) throw new LedgerError('stale_price', 'The BNB price is out of date, so withdrawals are waiting. Please try again soon.');
		const d = BigInt(decimals);
		return d >= BigInt(PRICE_DECIMALS) ? BigInt(answer) / 10n ** (d - BigInt(PRICE_DECIMALS)) : BigInt(answer) * 10n ** (BigInt(PRICE_DECIMALS) - d);
	}
	const fixed = cfg.bnbUsdPrice ? parsePrice(cfg.bnbUsdPrice) : null;
	if (!fixed) throw new LedgerError('no_price', 'No BNB price is set up, so withdrawals can\'t start');
	return fixed;
}

/** What sending this transfer costs on the network right now, in wei */
export async function networkFeeWei(cfg, { toAddress, amount }) {
	const from = await (await signerFor(cfg, 'bridge')).getAddress();
	const [gas, feeData] = await Promise.all([tokenContract(cfg).transfer.estimateGas(toAddress, amount, { from }), provider(cfg).getFeeData()]);
	const price = feeData.gasPrice ?? feeData.maxFeePerGas;
	if (price == null) throw new LedgerError('no_gas_price', 'The network fee can\'t be worked out right now');
	return gas * price;
}

// ── Quotes ──
function checkWithdrawal(account, toAddress, amount) {
	if (!account.idVerified || !account.tradingOpen) throw new LedgerError('credits_mode', 'Withdrawing TRUc needs a verified ID in a state where trading is open.');
	if (!isAddress(toAddress)) throw new LedgerError('bad_address', "That isn't a valid BNB Smart Chain address");
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Enter a whole number of TRUcys');
}

/** Work out the fee for a withdrawal and keep it as a quote the member can confirm for 2 minutes */
export async function quoteWithdrawal(db, cfg, { account, toAddress, amount }) {
	checkWithdrawal(account, toAddress, amount);
	if ((await db.query(`select 1 from chain_state where key = 'withdrawals_paused'`)).rows.length)
		throw new LedgerError('withdrawals_paused', 'TRUc withdrawals are paused while Kingdom Connect checks the ledger against the chain. Your TRUc are safe; please try again later.');
	const truc = await trucUsd(db);
	if (!truc) throw new LedgerError('no_price', 'Withdrawals can\'t start until the TRUc price is set');
	const [bnb, feeWei] = await Promise.all([bnbUsd(cfg), networkFeeWei(cfg, { toAddress, amount })]);
	const fee = trucysForFee(feeWei, bnb, truc);
	if (fee >= amount) throw new LedgerError('fee_too_high', `This amount doesn't cover the network fee of ${formatTruc(fee)}`);
	const row = (await db.query(
		`insert into withdrawal_quotes (account_id, to_address, amount, fee, fee_wei, bnb_usd, truc_usd, expires_at)
		 values ($1, $2, $3, $4, $5, $6, $7, now() + make_interval(secs => $8)) returning id, expires_at`,
		[account.id, toAddress, amount.toString(), fee.toString(), feeWei.toString(), (Number(bnb) / 1e8).toFixed(8), (Number(truc) / 1e8).toFixed(8), QUOTE_SECONDS]
	)).rows[0];
	return { id: row.id, toAddress, amount, fee, arrives: amount - fee, feeWei, bnbUsd: bnb, trucUsd: truc, expiresAt: new Date(row.expires_at).toISOString() };
}

/**
 * Confirm a quote. Within 2 minutes the member pays exactly the fee they were shown; after that they get
 * a fresh quote to confirm (error code quote_expired, with .quote). A quote makes one withdrawal at most.
 */
export async function confirmWithdrawal(db, cfg, { account, quoteId }) {
	const q = (await db.query(`select *, expires_at < now() as expired from withdrawal_quotes where id = $1 and account_id = $2`, [quoteId, account.id])).rows[0];
	if (!q) throw new LedgerError('no_quote', 'Start the withdrawal again');
	const done = async () => (await db.query(`select id, status from chain_withdrawals where quote_id = $1`, [quoteId])).rows[0];
	const already = await done();
	if (already) return { ...already, duplicate: true };
	if (q.expired) {
		const e = new LedgerError('quote_expired', 'The network fee may have changed. Check the new fee and confirm again.');
		e.quote = await quoteWithdrawal(db, cfg, { account, toAddress: q.to_address, amount: BigInt(q.amount) });
		throw e;
	}
	try {
		return await requestWithdrawal(db, cfg, { account, toAddress: q.to_address, amount: BigInt(q.amount), fee: BigInt(q.fee), quoteId });
	} catch (e) {
		const w = e?.code === 'quote_used' ? await done() : null;
		if (w) return { ...w, duplicate: true };
		throw e;
	}
}
