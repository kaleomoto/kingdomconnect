// Credits mode and trading by state (file 17): who can trade, what credits mode says, the ID check and
// the admin's state switches
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, sessionAccount, grantStaffRole } from '../src/lib/server/accounts.js';
import { tradingBlock } from '../src/lib/server/market.js';
import {
	joinList, openStates, statesText, tradingAccess, creditsMessage, closedHeading, verifyId, recordProviderResult,
	setStateOpen, stateBoard, accessView
} from '../src/lib/server/trading.js';

let db, n = 0;
const member = async (name) => {
	const handle = `t${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const r = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: r.accountId, token: r.token, name };
};
const verify = (m, country, region, extra = {}) => verifyId(db, { accountId: m.id, legalName: m.name, country, region, adult: true, ...extra });

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('trading opens first in Montana and Hawaii', async () => {
	assert.deepEqual((await openStates(db)).map((s) => s.region), ['MT', 'HI']);
	assert.equal(statesText(await openStates(db)), 'Montana and Hawaii');
	assert.equal(statesText([]), 'no states yet');
	assert.equal(joinList(['A', 'B', 'C']), 'A, B and C');
	assert.equal(joinList(['A']), 'A');
});

test('only members verified in an open state can trade', async () => {
	const cases = [[null, null, false, 'unverified'], ['US', 'HI', true, null], ['US', 'MT', true, null], ['US', 'TX', false, 'state'], ['CA', 'ON', false, 'country']];
	for (const [country, region, on, reason] of cases) {
		const m = await member('Who');
		if (country) await verify(m, country, region);
		const a = await tradingAccess(db, m.id);
		assert.deepEqual([a.on, a.reason], [on, reason], `${country} ${region}`);
		assert.equal((await sessionAccount(db, m.token)).tradingOpen, on);
	}
});

test('credits mode says what members can do, and why', async () => {
	const states = await openStates(db);
	assert.equal(creditsMessage({ reason: 'unverified' }, states),
		'You can buy TRUgac (up to $2,000 a day), love, boost, give, send to members and earn TRUt. Selling for dollars, the Market and the Chain open once you verify your ID, in states that allow it (now Montana and Hawaii).');
	assert.equal(creditsMessage({ reason: 'state', where: 'Texas' }, states),
		"Trading isn't open in Texas yet, so your tokens work as in-app credits: buy TRUgac (up to $2,000 a day), love, boost, give, send to members and earn TRUt. They can't be sold, cashed out or traded.");
	assert.match(creditsMessage({ reason: 'country', where: 'Canada' }, states), /^Trading isn't offered in Canada yet, so/);
	assert.equal(closedHeading('Market', { reason: 'unverified' }), 'Verify your ID to see the Market');
	assert.equal(closedHeading('Chain', { reason: 'state', where: 'Texas' }), "The Chain isn't available in Texas yet");
	const m = await member('View');
	await verify(m, 'US', 'MT');
	assert.equal((await accessView(db, m.id)).message, null);
});

test('the ID check needs a name, a country, a US state and the confirmation', async () => {
	const m = await member('Check');
	const bad = [
		[{ legalName: 'K' }, 'legal_name'], [{ country: 'ZZ' }, 'country'], [{ region: 'XX' }, 'region'], [{ region: '' }, 'region'], [{ adult: false }, 'adult']
	];
	for (const [change, code] of bad) {
		await assert.rejects(verifyId(db, { accountId: m.id, legalName: 'Kaleo Test', country: 'US', region: 'HI', adult: true, ...change }), (e) => e.code === code);
	}
	assert.equal((await tradingAccess(db, m.id)).reason, 'unverified');
	// Outside the US a region can be typed, and states are never open there
	assert.deepEqual(await verify(m, 'KE', 'Nairobi'), { on: false, reason: 'country', where: 'Kenya' });
});

test('only the result is kept, and verifying again replaces it', async () => {
	const m = await member('Moved');
	await verify(m, 'US', 'TX', { idNumber: 'X999' });
	let r = (await db.query(`select id_country, id_region, id_provider, trading_open from accounts where id = $1`, [m.id])).rows[0];
	assert.deepEqual(r, { id_country: 'US', id_region: 'TX', id_provider: 'prototype', trading_open: false });
	assert.ok(!JSON.stringify((await db.query(`select * from accounts where id = $1`, [m.id])).rows).includes('X999'));
	await verify(m, 'US', 'HI');
	r = (await db.query(`select id_region, trading_open from accounts where id = $1`, [m.id])).rows[0];
	assert.deepEqual(r, { id_region: 'HI', trading_open: true });
});

test("a provider's result takes the state from the document", async () => {
	const m = await member('Doc');
	await recordProviderResult(db, { accountId: m.id, provider: 'persona', document: { legalName: 'Doc Holliday', country: 'US', region: 'MT', adult: true } });
	const r = (await db.query(`select id_region, id_provider, id_legal_name from accounts where id = $1`, [m.id])).rows[0];
	assert.deepEqual(r, { id_region: 'MT', id_provider: 'persona', id_legal_name: 'Doc Holliday' });
	await assert.rejects(recordProviderResult(db, { accountId: m.id, provider: 'prototype', document: {} }), (e) => e.code === 'provider');
});

test('admins switch states, and members there change at once', async () => {
	const admin = await member('Admin');
	await grantStaffRole(db, { accountId: admin.id, role: 'admin' });
	const texan = await member('Texan');
	await verify(texan, 'US', 'TX');
	const before = await sessionAccount(db, texan.token);
	assert.equal(before.tradingOpen, false);
	await assert.rejects(setStateOpen(db, { byId: texan.id, region: 'TX', open: true }), (e) => e.code === 'not_admin');
	assert.equal(await setStateOpen(db, { byId: admin.id, region: 'tx', open: true }), '✅ Trading is on in Texas');
	assert.equal((await sessionAccount(db, texan.token)).tradingOpen, true);
	assert.equal((await stateBoard(db)).find((s) => s.region === 'TX').on, true);
	await setStateOpen(db, { byId: admin.id, region: 'TX', open: false });
	const now = await sessionAccount(db, texan.token);
	assert.equal(now.tradingOpen, false);
	assert.equal(await tradingBlock(db, now), "🔒 Trading isn't available in Texas");
	await assert.rejects(setStateOpen(db, { byId: admin.id, region: 'ON', open: true }), (e) => e.code === 'region');
	// Switching every state off leaves everyone in credits mode
	for (const s of await openStates(db)) await setStateOpen(db, { byId: admin.id, region: s.region, open: false });
	assert.deepEqual(await openStates(db), []);
	const hawaiian = await member('Hawaiian');
	assert.equal((await verify(hawaiian, 'US', 'HI')).on, false);
	assert.match(creditsMessage({ reason: 'unverified' }, []), /\(now no states yet\)\.$/);
});
