// Events, RSVPs and community projects (file 05)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization } from '../src/lib/server/accounts.js';
import { postTransaction, systemWalletId, ownerWalletId, LedgerError } from '../src/lib/server/ledger.js';
import { createPost, getPost } from '../src/lib/server/posts.js';
import { rsvp, setRsvpList, backProject, pledgeProject, projectOf, pledgesFor, eventsBetween, EventError } from '../src/lib/server/events.js';
import { eventDate, projectTotals, countsAs, countsHint, formatIn, alsoGiven, goalPreview, countsLine, pledgedMessage } from '../src/lib/projects.js';

let db, n = 0;
const person = async (name) => {
	const handle = `e${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const give = async (type, id, token, amount) => postTransaction(db, {
	type: 'test_setup', memo: 'Test setup',
	entries: [{ walletId: await systemWalletId(db, token === 'TRUC' ? 'jubilee_supply' : 'mint', token), amount: -amount }, { walletId: await ownerWalletId(db, type, id, 'main', token), amount }]
});
const balance = async (type, id, token) => BigInt((await db.query(
	`select coalesce(sum(e.amount), 0)::text as n from ledger_entries e where e.wallet_id = $1`, [await ownerWalletId(db, type, id, 'main', token)])).rows[0].n);
const project = (actorId, title, goal, currency, as = null) => createPost(db, { actorId, as, type: 'project', content: 'Help us', project: { title, goal, currency } });

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('event dates: picked days read "Fri, Dec 11, 2026"; typed ones show as typed', () => {
	assert.equal(eventDate('2026-12-11'), 'Fri, Dec 11, 2026');
	assert.equal(eventDate('Second Sunday in May'), 'Second Sunday in May');
});

test('an event needs a title, a date, a start time and a description, and so does a project', async () => {
	const host = await person('Host');
	await assert.rejects(createPost(db, { actorId: host.id, type: 'event', content: '', event: { title: 'Picnic', start: '1:00 PM' } }), (e) => e.code === 'date');
	await assert.rejects(createPost(db, { actorId: host.id, type: 'event', content: '', event: { date: '2026-12-11', start: '1:00 PM' } }), (e) => e.code === 'title');
	await assert.rejects(createPost(db, { actorId: host.id, type: 'event', content: '', event: { title: 'Picnic', date: '2026-12-11' } }), (e) => e.code === 'start');
	await assert.rejects(createPost(db, { actorId: host.id, type: 'post', content: '' }), /Write something/);
	await assert.rejects(createPost(db, { actorId: host.id, type: 'event', content: ' ', event: { title: 'Picnic', date: '2026-12-11', start: '1:00 PM' } }), /Describe your event/);
	await assert.rejects(createPost(db, { actorId: host.id, type: 'project', content: '', project: { title: 'Van', goal: '100', currency: 'TRUgv' } }), /Describe your project/);
	const { id } = await createPost(db, { actorId: host.id, type: 'event', content: 'Bring a blanket', event: { title: 'Picnic', date: '2026-12-11', start: '1:00 PM', capacity: '2' } });
	const post = await getPost(db, { postId: id, viewerId: host.id });
	assert.equal(post.event.title, 'Picnic');
	assert.equal(post.event.date, '2026-12-11');
	assert.equal(post.event.host, true);
});

test('RSVPs count once per person, stop at capacity, and the host decides who sees the list', async () => {
	const host = await person('Host'), a = await person('Ann'), b = await person('Ben'), c = await person('Cal');
	const { id } = await createPost(db, { actorId: host.id, type: 'event', content: 'Come!', event: { title: 'Dinner', date: '2026-12-20', start: '6:00 PM', capacity: 2 } });
	assert.equal((await rsvp(db, { actorId: a.id, postId: id })).count, 1);
	assert.equal((await rsvp(db, { actorId: a.id, postId: id })).count, 1);
	assert.equal((await rsvp(db, { actorId: b.id, postId: id })).count, 2);
	await assert.rejects(rsvp(db, { actorId: c.id, postId: id }), (e) => e instanceof EventError && e.code === 'full');
	const seen = await getPost(db, { postId: id, viewerId: c.id });
	assert.equal(seen.event.full, true);
	assert.equal(seen.event.attendees, null, 'the list is private at first');
	await assert.rejects(setRsvpList(db, { actorId: a.id, postId: id, isPublic: true }), (e) => e.code === 'forbidden');
	assert.equal(await setRsvpList(db, { actorId: host.id, postId: id, isPublic: true }), true);
	assert.deepEqual((await getPost(db, { postId: id, viewerId: c.id })).event.attendees.map((x) => x.name), ['Ann', 'Ben']);
	assert.deepEqual((await eventsBetween(db, { from: '2026-12-20', to: '2026-12-20', viewerId: c.id })).map((e) => e.postId), [id]);
});

test('project totals: TRUgv, TRUgac and dollars count toward each other; TRUtyu and TRUcys only toward their own goals', () => {
	const usd = projectTotals({ goal: '100', currency: 'USD', raised: { usd: 10n, trugv: 2500n } });
	assert.equal(formatIn(usd.raisedBase, 'USD'), '$15');
	assert.equal(usd.pct, 15);
	assert.equal(formatIn(usd.remainingBase, 'USD'), '$85');
	const gv = projectTotals({ goal: '50000000', currency: 'TRUgv', raised: { trutyu: 1_000_000_000n } });
	assert.equal(gv.raisedBase, 0n);
	assert.equal(alsoGiven(gv.also), 'Also given: 1,000 TRUtyu');
	const cys = projectTotals({ goal: '50', currency: 'TRUcys', raised: { trucys: 5n, trugv: 10n } });
	assert.equal(cys.pct, 10);
	assert.equal(alsoGiven(cys.also), 'Also given: 10 TRUgv');
	const gac = projectTotals({ goal: '2', currency: 'TRUgac', raised: { trugv: 2_000_000n } });
	assert.equal(gac.funded, true);
	assert.equal(countsAs('trugv', 2500n, 'USD'), 2500n);
	assert.equal(countsAs('trucys', 5n, 'TRUgv'), null);
	assert.equal(countsHint('trugv', 2500n, 'USD', 'Marcus'), 'Counts as $5 toward the goal ($1 = 500 TRUgv)');
	assert.match(countsHint('trutyu', 1n, 'TRUgv', 'DeShawn'), /^TRUtyu don't count toward a TRUgv goal/);
	assert.equal(goalPreview(2500n, 'USD'), '🚀 Goal: $2,500');
	assert.match(countsLine('TRUgac'), /TRUgv count toward this goal \(1 TRUgac = 1,000,000 TRUgv\)/);
	assert.equal(pledgedMessage(10n), '✅ Marked as paid — $10 USD pledged (counts as 5,000 TRUgv)!');
});

test('backing moves TRUcoin to the owner on the ledger, never more than the payer has', async () => {
	const owner = await person('Owner'), backer = await person('Backer');
	const { id } = await project(owner.id, 'Church van', '1000', 'TRUgv');
	await give('person', backer.id, 'TRUG', 600n);
	await give('person', backer.id, 'TRUT', 2_000_000n);
	await backProject(db, { actorId: backer.id, postId: id, unit: 'trugv', amount: 400n });
	await backProject(db, { actorId: backer.id, postId: id, unit: 'trutyu', amount: 1_000_000n });
	await assert.rejects(backProject(db, { actorId: backer.id, postId: id, unit: 'trugv', amount: 201n }), (e) => e instanceof LedgerError && e.code === 'insufficient_funds');
	await assert.rejects(backProject(db, { actorId: owner.id, postId: id, unit: 'trugv', amount: 1n }), (e) => e.code === 'own_wallet');
	assert.equal(await balance('person', owner.id, 'TRUG'), 400n);
	assert.equal(await balance('person', owner.id, 'TRUT'), 1_000_000n);
	const p = await projectOf(db, id);
	assert.equal(p.totals.raisedBase, 400n);
	assert.equal(p.backers, 1, 'backers count people, not gifts');
	assert.deepEqual(p.totals.also, [{ unit: 'trutyu', amount: 1_000_000n }]);
	const tx = (await db.query(`select type, memo from ledger_tx t join project_backings b on b.ledger_tx = t.id where b.post_id = $1 limit 1`, [id])).rows[0];
	assert.deepEqual(tx, { type: 'project_backing', memo: '🚀 Project backing: Church van' });
});

test('a church backs from its wallet only by its admins or treasurers, and never its own project', async () => {
	const pastor = await person('Pastor'), member = await person('Member');
	const church = await createOrganization(db, { kind: 'church', name: 'Grace Chapel', handle: `grace${n}`, creatorId: pastor.id });
	const other = await person('Other');
	const theirs = await project(other.id, 'Food pantry', '100', 'TRUgv');
	const ours = await project(pastor.id, 'Roof', '100', 'TRUgv', { type: 'church', id: church });
	await give('church', church, 'TRUG', 500n);
	await backProject(db, { actorId: pastor.id, from: { type: 'church', id: church }, postId: theirs.id, unit: 'trugv', amount: 50n });
	assert.equal(await balance('person', other.id, 'TRUG'), 50n);
	await assert.rejects(backProject(db, { actorId: member.id, from: { type: 'church', id: church }, postId: theirs.id, unit: 'trugv', amount: 1n }), (e) => e.code === 'forbidden');
	await assert.rejects(backProject(db, { actorId: pastor.id, from: { type: 'church', id: church }, postId: ours.id, unit: 'trugv', amount: 1n }),
		(e) => e.code === 'own_wallet' && /switch wallets in the header to back this project/.test(e.message));
});

test('dollar pledges go only to dollar goals, count at $1 = 500 TRUgv and are noted for the pledger', async () => {
	const owner = await person('Owner'), fan = await person('Fan');
	const usd = await project(owner.id, 'Camp scholarships', '100', 'USD');
	const gv = await project(owner.id, 'Paint', '100', 'TRUgv');
	await assert.rejects(pledgeProject(db, { actorId: fan.id, postId: gv.id, dollars: 10n }), (e) => e.code === 'not_usd');
	await pledgeProject(db, { actorId: fan.id, postId: usd.id, dollars: 10n });
	const p = await projectOf(db, usd.id);
	assert.equal(p.totals.raisedBase, 5000n);
	assert.equal(p.totals.pct, 10);
	assert.deepEqual((await pledgesFor(db, fan.id)).map((x) => [x.dollars, x.title]), [['10', 'Camp scholarships']]);
});
