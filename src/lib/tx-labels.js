// What each kind of wallet transaction is called on screen and on statements (files 01, 13, 14, 15, 16)
export const TX_LABEL = {
	send: 'Sent', love: 'Love', daily_grant: 'Daily grant', genesis: 'Genesis', withdrawal: 'Withdrawal to BNB',
	withdrawal_return: 'Withdrawal returned', deposit: 'Deposit from BNB', org_withdrawal: 'Withdrawal',
	project_backing: 'Project backing', pledge: 'Project pledge (paid outside the app)',
	earned_deposit: 'Earned TRUgv deposited', ad_earnings: 'Ad earnings', test_setup: 'Adjustment',
	trugac_purchase: '💵 Bought TRUgac', plan_change_credit: 'Plan change credit',
	jubilee_exchange: '🏦 Sent to Jubilee Supply', market_trade: '⇄ Market trade',
	proof_of_act: '⏱️ Proof of Act'
};
/** A history row's title: a send that came in reads "Received" */
export const txTitle = (h) => (h.type === 'send' && BigInt(h.amount) > 0n ? 'Received'
	: h.type === 'jubilee_exchange' && BigInt(h.amount) > 0n ? '🪙 Received TRUcys' // file 15: the TRUc side of an exchange
	: TX_LABEL[h.type] || h.type);
