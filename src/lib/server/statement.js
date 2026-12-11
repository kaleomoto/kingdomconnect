// A member's statement (file 13): every transaction in their wallet history, with dates and amounts,
// to print or download as CSV.
import { balancesFor, historyFor } from './ledger.js';
import { formatEntry } from '../units.js';
import { txTitle } from '../tx-labels.js';

const UNIT = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys' };

/** [{ date, description, counterparty, direction, amount, unit, wallet }] newest first */
export async function statementRows(db, accountId) {
	const b = await balancesFor(db, 'person', accountId);
	const walletKind = new Map();
	for (const t of Object.values(b)) for (const [kind, w] of Object.entries(t)) walletKind.set(w.walletId, kind);
	const history = await historyFor(db, [...walletKind.keys()], 100000);
	return history.map((h) => {
		const amt = BigInt(h.amount);
		const shown = formatEntry(h.token, amt); // "−1,234 TRUgv"
		return {
			date: h.at.slice(0, 10),
			time: h.at.slice(11, 16),
			description: [txTitle(h), h.memo && h.memo !== txTitle(h) ? h.memo : ''].filter(Boolean).join(' — '),
			counterparty: [h.counterparty, h.counterpartyHandle ? `@${h.counterpartyHandle}.tru` : ''].filter(Boolean).join(' '),
			direction: amt < 0n ? 'Out' : 'In',
			amount: (amt < 0n ? '-' : '+') + shown.replace(/^−/, '').replace(/ \S+$/, ''),
			unit: UNIT[h.token]
		};
	});
}

const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
export function statementCsv(rows) {
	const head = ['Date', 'Time (UTC)', 'Description', 'Counterparty', 'Direction', 'Amount', 'Unit'];
	return [head, ...rows.map((r) => [r.date, r.time, r.description, r.counterparty, r.direction, r.amount, r.unit])]
		.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
