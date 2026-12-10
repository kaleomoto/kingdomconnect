// Blocking and fraud reports (files 02, 20, 23)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization } from '../src/lib/server/accounts.js';
import { createPost, listFeed } from '../src/lib/server/posts.js';
import { searchConnect } from '../src/lib/server/messages.js';
import { block, blockCount, blockedList, isBlocked, reportFraud, unblock, SafetyError } from '../src/lib/server/safety.js';

let db, n = 0;
const person = async (name) => {
	const handle = `s${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const rejects = (p, code) => assert.rejects(p, (e) => e instanceof SafetyError && e.code === code);

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('blocking is one-directional and only about what I see', async () => {
	const me = await person('Kai Blocker'), marcus = await person('Marcus Blocked'), priya = await person('Priya Fine');
	await createPost(db, { actorId: marcus.id, content: 'Marcus post' });
	await createPost(db, { actorId: priya.id, content: 'Priya post' });
	await block(db, { meId: me.id, type: 'person', id: marcus.id });
	await block(db, { meId: me.id, type: 'person', id: marcus.id }); // twice is fine
	assert.equal(await blockCount(db, me.id), 1);
	assert.equal(await isBlocked(db, { meId: me.id, type: 'person', id: marcus.id }), true);

	const mine = (await listFeed(db, { viewerId: me.id })).map((p) => p.content);
	assert.ok(mine.includes('Priya post') && !mine.includes('Marcus post'));
	const his = (await listFeed(db, { viewerId: marcus.id })).map((p) => p.content); // nothing changes for him
	assert.ok(his.includes('Marcus post') && his.includes('Priya post'));
	assert.equal((await searchConnect(db, 'marcus blocked', me.id)).length, 0);
	assert.equal((await searchConnect(db, 'kai blocker', marcus.id)).length, 1);

	await unblock(db, { meId: me.id, type: 'person', id: marcus.id });
	assert.equal(await blockCount(db, me.id), 0);
	assert.ok((await listFeed(db, { viewerId: me.id })).some((p) => p.content === 'Marcus post'));
	await rejects(block(db, { meId: me.id, type: 'person', id: me.id }), 'self');
});

test('churches and businesses can be blocked too, and the list says which is which', async () => {
	const me = await person('List Owner'), owner = await person('Page Owner'), marcus = await person('Marcus Listed');
	const churchId = await createOrganization(db, { kind: 'church', name: 'City Light Church', handle: 'citylight', creatorId: owner.id });
	await block(db, { meId: me.id, type: 'person', id: marcus.id });
	await block(db, { meId: me.id, type: 'church', id: churchId });
	const list = await blockedList(db, me.id);
	assert.deepEqual(list.map((b) => [b.name, b.type]).sort(), [['City Light Church', 'church'], ['Marcus Listed', 'person']]);
});

test('fraud reports: a reason and details, one open report per person, never about yourself', async () => {
	const me = await person('Reporter'), marcus = await person('Marcus Reported');
	await rejects(reportFraud(db, { reporterId: me.id, subjectId: marcus.id, reason: 'nope', details: 'x' }), 'reason');
	await rejects(reportFraud(db, { reporterId: me.id, subjectId: marcus.id, reason: 'time', details: '   ' }), 'details');
	await rejects(reportFraud(db, { reporterId: me.id, subjectId: me.id, reason: 'time', details: 'x' }), 'self');
	// Reports aren't word-filtered: they may need to quote what was said
	await reportFraud(db, { reporterId: me.id, subjectId: marcus.id, reason: 'payment', details: 'He said "this is bullshit, no refund" and kept the money.' });
	await rejects(reportFraud(db, { reporterId: me.id, subjectId: marcus.id, reason: 'time', details: 'Again' }), 'open');
	// Two at the same moment: the database turns the second away too
	const other = await person('Marcus Twice');
	const both = await Promise.allSettled([1, 2].map(() => reportFraud(db, { reporterId: me.id, subjectId: other.id, reason: 'time', details: 'Same time' })));
	assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1);
	await db.query(`update fraud_reports set status = 'closed', closed_at = now() where subject_id = $1`, [marcus.id]);
	await reportFraud(db, { reporterId: me.id, subjectId: marcus.id, reason: 'time', details: 'A new concern' }); // a closed one doesn't count
});
