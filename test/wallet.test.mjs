// The wallet (file 13): unit names, sending to an address, earned TRUgv, who comes first, the statement
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp } from '../src/lib/server/accounts.js';
import { balancesFor, ownerWalletId, postTransaction, systemWalletId } from '../src/lib/server/ledger.js';
import { depositEarned, recentRecipients, send } from '../src/lib/server/money.js';
import { openDirect, sendMessage } from '../src/lib/server/messages.js';
import { statementCsv, statementRows } from '../src/lib/server/statement.js';
import { addressFor, unitName } from '../src/lib/units.js';

let db, n = 0;
const person = async (name) => {
	const handle = `w${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const fund = async (p, token, amount, kind = 'main') => postTransaction(db, {
	type: kind === 'earned' ? 'ad_earnings' : 'test_setup', memo: 'Test',
	entries: [{ walletId: await systemWalletId(db, token === 'TRUC' ? 'jubilee_supply' : 'mint', token), amount: -amount }, { walletId: await ownerWalletId(db, 'person', p.id, kind, token), amount }]
});
const bal = async (p, token, kind = 'main') => BigInt((await balancesFor(db, 'person', p.id))[token][kind].amount);
const addressOf = async (p) => (await db.query(`select wallet_address from accounts where id = $1`, [p.id])).rows[0].wallet_address;

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('unit names keep their capitals, and addresses take a coin prefix', () => {
	assert.deepEqual(['trucys', 'TRUCYS', 'trugac', 'trutys', 'trucyu'].map(unitName), ['TRUcys', 'TRUcys', 'TRUgac', 'TRUtys', 'TRUcyu']);
	assert.equal(addressFor('TRUT', 'k7q2m9x4p1z8w3n5r'), 'TRUt-k7q2m9x4p1z8w3n5r');
});

test('sending to a bare address takes any coin; a prefixed one only its own', async () => {
	const [ana, ben] = [await person('Ana'), await person('Ben')];
	await fund(ana, 'TRUG', 100n); await fund(ana, 'TRUC', 10n);
	const a = await addressOf(ben);
	await send(db, { actorId: ana.id, toHandle: a, token: 'TRUG', amount: 40n });
	await send(db, { actorId: ana.id, toHandle: `TRUc-${a}`, token: 'TRUC', amount: 3n });
	await assert.rejects(send(db, { actorId: ana.id, toHandle: `TRUt-${a}`, token: 'TRUG', amount: 1n }), (e) => e.code === 'wrong_prefix');
	await assert.rejects(send(db, { actorId: ana.id, toHandle: 'zzzzzzzzzzzzzzzzz', token: 'TRUG', amount: 1n }), (e) => e.code === 'no_recipient');
	assert.deepEqual([await bal(ben, 'TRUG'), await bal(ben, 'TRUC')], [40n, 3n]);
});

test('earned TRUgv waits apart until deposited', async () => {
	const cy = await person('Cy');
	await assert.rejects(depositEarned(db, { accountId: cy.id }), (e) => e.code === 'nothing_earned');
	await fund(cy, 'TRUG', 300n, 'earned');
	assert.equal(await depositEarned(db, { accountId: cy.id }), 300n);
	assert.deepEqual([await bal(cy, 'TRUG', 'earned'), await bal(cy, 'TRUG')], [0n, 300n]);
});

test('the people I deal with most come first, and the statement lists everything', async () => {
	const [me, old, paid, talked] = [await person('Dee'), await person('Old'), await person('Paid'), await person('Talked')];
	await sendMessage(db, { chatId: await openDirect(db, { meId: me.id, type: 'person', id: old.id }), senderId: me.id, body: 'Hi' });
	await db.query(`update messages set sent_at = now() - interval '5 days' where sender_id = $1`, [me.id]);
	await fund(me, 'TRUG', 50n);
	await send(db, { actorId: me.id, toHandle: paid.handle, token: 'TRUG', amount: 5n });
	await sendMessage(db, { chatId: await openDirect(db, { meId: me.id, type: 'person', id: talked.id }), senderId: me.id, body: 'Hello' });
	assert.deepEqual((await recentRecipients(db, me.id)).map((r) => r.name), ['Talked', 'Paid', 'Old']);
	const rows = await statementRows(db, me.id);
	assert.equal(rows.length, 2);
	assert.deepEqual(rows.map((r) => [r.direction, r.amount, r.unit]), [['Out', '-5', 'TRUgv'], ['In', '+50', 'TRUgv']]);
	assert.match(statementCsv(rows).split('\r\n')[1], /^"\d{4}-\d{2}-\d{2}","\d\d:\d\d","Sent","Paid @w\d+_paid\.tru","Out","-5","TRUgv"$/);
});
