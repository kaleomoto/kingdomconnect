// Church pages: membership, live status, claims, donations, deleting and restoring (file 09)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization, grantStaffRole } from '../src/lib/server/accounts.js';
import { postTransaction, systemWalletId, ownerWalletId } from '../src/lib/server/ledger.js';
import { churchesOf, searchChurches } from '../src/lib/server/profiles.js';
import { withdrawFromOrg } from '../src/lib/server/money.js';
import {
	ChurchError, claimChurch, decideClaim, decidePetition, deleteChurch, donate, goLive, joinChurch, leaveChurch, listChurch, liveStatus,
	petitionRecovery, rolesIn, churchPage, dayAndMinutes
} from '../src/lib/server/churches.js';

let db, n = 0;
const person = async (name) => {
	const handle = `c${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const church = async (name, creator) => createOrganization(db, { kind: 'church', name, handle: `ch${++n}${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20), creatorId: creator.id });
const give = async (type, id, token, amount) => postTransaction(db, {
	type: 'test_setup', memo: 'Test setup',
	entries: [{ walletId: await systemWalletId(db, token === 'TRUC' ? 'jubilee_supply' : 'mint', token), amount: -amount }, { walletId: await ownerWalletId(db, type, id, 'main', token), amount }]
});
const refused = (code) => (e) => e.code === code;

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('joining adds the church to the end of my list, up to 10; leaving closes the gap', async () => {
	const [me, pastor] = [await person('Ana M.'), await person('Pastor P.')];
	const ids = [];
	for (let i = 0; i < 10; i++) ids.push(await church(`Church ${i}`, pastor));
	for (const id of ids) assert.match((await joinChurch(db, { meId: me.id, orgId: id })).message, /^Joined Church/);
	await assert.rejects(joinChurch(db, { meId: me.id, orgId: await church('Eleventh', pastor) }), refused('too_many'));
	await leaveChurch(db, { meId: me.id, orgId: ids[3] });
	const mine = await churchesOf(db, me.id);
	assert.equal(mine.length, 9);
	assert.ok(!mine.some((c) => c.id === ids[3]));
	assert.equal((await joinChurch(db, { meId: me.id, orgId: ids[3] })).message, 'Joined Church 3');
});

test('live: a started stream lasts 4 hours; services run in the church’s own time zone', () => {
	const sunday9 = { day: 0, startsAt: 540, endsAt: 630, name: 'Worship' };
	const lagos = { region: 'LA', country: 'NG', live_started_at: null };
	assert.deepEqual(dayAndMinutes(Date.UTC(2026, 11, 13, 8, 0), 'Africa/Lagos'), { day: 0, minutes: 540 });
	assert.equal(liveStatus(lagos, [sunday9], Date.UTC(2026, 11, 13, 8, 30)).live, true);
	assert.equal(liveStatus(lagos, [sunday9], Date.UTC(2026, 11, 13, 19, 0)).live, false);
	const started = new Date(Date.UTC(2026, 11, 14, 12)).toISOString();
	assert.equal(liveStatus({ ...lagos, live_started_at: started }, [], Date.UTC(2026, 11, 14, 15, 59)).manual, true);
	assert.equal(liveStatus({ ...lagos, live_started_at: started }, [], Date.UTC(2026, 11, 14, 16, 1)).live, false);
});

test('going live tells members and supporters, not the admin who started it', async () => {
	const [admin, member, fan] = [await person('Ad Min'), await person('Mem Ber'), await person('Fan F.')];
	const id = await church('Live Church', admin);
	await joinChurch(db, { meId: member.id, orgId: id });
	await db.query(`insert into supports (supporter_id, target_type, target_id) values ($1, 'church', $2)`, [fan.id, id]);
	await assert.rejects(goLive(db, { actorId: member.id, orgId: id, streamUrl: 'youtube.com/x' }), refused('forbidden'));
	assert.equal((await goLive(db, { actorId: admin.id, orgId: id, streamUrl: 'youtube.com/x' })).message, '🔴 Live Church is live');
	const told = (await db.query(`select recipient_id from notifications where kind = 'live' and actor_id = $1`, [id])).rows.map((r) => r.recipient_id).sort();
	assert.deepEqual(told, [member.id, fan.id].sort());
	assert.equal((await churchPage(db, { orgId: id, viewerId: member.id })).live.streamUrl, 'https://youtube.com/x');
});

test('claims: one pending per person; approval makes an admin, denial allows another', async () => {
	const [me, staff] = [await person('Claire C.'), await person('Staff S.')];
	await grantStaffRole(db, { accountId: staff.id, role: 'admin' });
	const id = await listChurch(db, { name: 'Listed Chapel', handle: 'listedchapel' });
	await claimChurch(db, { meId: me.id, orgId: id, website: 'https://listedchapel.org/' });
	await assert.rejects(claimChurch(db, { meId: me.id, orgId: id, website: 'listedchapel.org' }), { message: 'You already have a pending claim for this church.' });
	const claimId = async () => (await db.query(`select id from church_claims where org_id = $1 and status = 'pending'`, [id])).rows[0].id;
	await assert.rejects(decideClaim(db, { adminId: me.id, claimId: await claimId(), approve: true }), refused('forbidden'));
	await decideClaim(db, { adminId: staff.id, claimId: await claimId(), approve: false, reason: 'No match' });
	await claimChurch(db, { meId: me.id, orgId: id, website: 'listedchapel.org' });
	await decideClaim(db, { adminId: staff.id, claimId: await claimId(), approve: true });
	assert.deepEqual(await rolesIn(db, id, me.id), ['admin']);
	await assert.rejects(claimChurch(db, { meId: (await person('Late L.')).id, orgId: id, website: 'x.org' }), refused('claimed'));
});

test('donations go straight to the church; never from its own wallet; withdrawals word a shortfall', async () => {
	const [me, admin] = [await person('Don D.'), await person('Ad A.')];
	const id = await church('Giving Church', admin);
	await give('person', me.id, 'TRUT', 1000n);
	await donate(db, { actorId: me.id, orgId: id, token: 'TRUT', amount: 50n, note: 'Pantry' });
	await assert.rejects(donate(db, { actorId: me.id, orgId: id, token: 'TRUG', amount: 5n }), { message: 'Not enough TRUgv in your wallet' });
	await assert.rejects(donate(db, { actorId: admin.id, from: { type: 'church', id }, orgId: id, token: 'TRUT', amount: 1n }), (e) => e instanceof ChurchError && e.code === 'own_wallet');
	await assert.rejects(withdrawFromOrg(db, { actorId: admin.id, orgId: id, token: 'TRUT', amount: 51n }), { message: 'Insufficient church funds' });
	assert.ok((await withdrawFromOrg(db, { actorId: admin.id, orgId: id, token: 'TRUT', amount: 50n })).tx);
});

test('deleting moves the funds to a chosen admin and hides the church; a petition can restore it', async () => {
	const [admin, staff] = [await person('River Admin'), await person('Staff T.')];
	await grantStaffRole(db, { accountId: staff.id, role: 'admin' });
	const id = await church('Riverbend Church', admin);
	await give('church', id, 'TRUG', 300n);
	await assert.rejects(deleteChurch(db, { adminId: staff.id, orgId: id, reason: 'Spam', fundsToId: staff.id }), refused('funds'));
	await deleteChurch(db, { adminId: staff.id, orgId: id, reason: 'Spam', fundsToId: admin.id });
	assert.equal((await searchChurches(db, 'Riverbend')).length, 0);
	const bal = (await db.query(`select b.amount::text from balances b join wallets w on w.id = b.wallet_id where w.owner_type = 'person' and w.owner_id = $1 and w.token = 'TRUG' and w.kind = 'main'`, [admin.id])).rows[0].amount;
	assert.equal(bal, '300');
	await petitionRecovery(db, { meId: admin.id, orgId: id, message: 'Not spam' });
	const p = (await db.query(`select id from church_petitions where org_id = $1`, [id])).rows[0];
	await decidePetition(db, { adminId: staff.id, petitionId: p.id, approve: true });
	assert.equal((await searchChurches(db, 'Riverbend')).length, 1);
});
