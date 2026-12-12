// The home feed: posts, ranking, boosts, views and fulfilled needs (file 03)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization } from '../src/lib/server/accounts.js';
import { postTransaction, systemWalletId, ownerWalletId } from '../src/lib/server/ledger.js';
import { setItems, setLocation } from '../src/lib/server/match.js';
import {
	createPost, deletePost, feed, loveScore, loverWeight, markFulfilled, matchReason, photoType, recordViews, topScore, PostError
} from '../src/lib/server/posts.js';
import { filtersFor, defaultSort } from '../src/lib/feed-rules.js';

let db, n = 0;
const person = async (name) => {
	const handle = `f${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const give = async (id, amount) => postTransaction(db, {
	type: 'test_setup', memo: 'Test setup',
	entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUG'), amount: -amount }, { walletId: await ownerWalletId(db, 'person', id, 'main', 'TRUG'), amount }]
});
const balance = async (walletId) => BigInt((await db.query(`select coalesce(sum(amount), 0)::text as n from ledger_entries where wallet_id = $1`, [walletId])).rows[0].n);
const views = async (id) => (await db.query(`select count(*)::int as n from post_views where post_id = $1`, [id])).rows[0].n;

// Boosts wait out the Sabbath (file 18), so these run on a Wednesday whatever today is
before(async () => { globalThis.__kcSabbathNow = Date.UTC(2026, 11, 16, 12); db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => { delete globalThis.__kcSabbathNow; db.close(); });

const NOW = Date.parse('2026-06-01T00:00:00Z');
const daysAgo = (d) => new Date(NOW - d * 86400000).toISOString();

test('a love counts the person, not the money: weights by age, verification and activity', () => {
	assert.equal(loverWeight({ createdAt: daysAgo(0.5), verified: false, active: true }, NOW), 0.1);
	assert.equal(loverWeight({ createdAt: daysAgo(3), verified: false, active: true }, NOW), 0.3);
	assert.equal(loverWeight({ createdAt: daysAgo(10), verified: false, active: true }, NOW), 0.6);
	assert.equal(loverWeight({ createdAt: daysAgo(90), verified: false, active: true }, NOW), 1);
	assert.equal(loverWeight({ createdAt: daysAgo(0), verified: true, active: true }, NOW), 0.8);
	assert.equal(loverWeight({ createdAt: daysAgo(90), verified: false, active: false }, NOW), 0.25);
});

test('loves from one circle count less than loves from many', () => {
	const est = (circle) => ({ createdAt: daysAgo(90), verified: false, active: true, circle });
	const one = loveScore(Array.from({ length: 6 }, () => est('church:a')), NOW);
	const many = loveScore(Array.from({ length: 6 }, (_, i) => est(`church:${i}`)), NOW);
	assert.equal(many, 6);
	assert.ok(one < many && one > 1);
	// one big love vs five small ones
	assert.ok(loveScore([est('a'), est('b'), est('c'), est('d'), est('e')], NOW) > loveScore([est('x')], NOW));
});

test('the Top score lifts boosted posts while budget is left, and events and projects a little', () => {
	assert.equal(topScore({ score: 0, type: 'post' }), 0);
	assert.equal(topScore({ score: 0, type: 'event' }), 150);
	assert.equal(topScore({ score: 0, type: 'project' }), 200);
	assert.equal(topScore({ score: 0, boostBid: 3n, boostLeft: 10n, type: 'post' }), 1000);
	assert.equal(topScore({ score: 0, boostBid: 3n, boostLeft: 0n, type: 'post' }), 0);
	assert.equal(topScore({ score: 2, type: 'post' }), 2000);
});

test('photos are recognized by their first bytes and must be under 4 MB', async () => {
	assert.equal(photoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(12).fill(0)])), 'image/jpeg');
	assert.equal(photoType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), 'image/png');
	assert.equal(photoType(new TextEncoder().encode('<svg></svg>')), null);
	const me = await person('Photo Taker');
	await assert.rejects(createPost(db, { actorId: me.id, content: 'big', photo: new Uint8Array(4 * 1024 * 1024) }), (e) => e.code === 'photo_size');
	await assert.rejects(createPost(db, { actorId: me.id, content: 'svg', photo: new TextEncoder().encode('<svg></svg>') }), (e) => e.code === 'photo_type');
});

test('a boost moves its budget into escrow, and deleting the post refunds what is left', async () => {
	const me = await person('Booster One');
	await give(me.id, 300n);
	const wallet = await ownerWalletId(db, 'person', me.id, 'main', 'TRUG');
	const escrow = await systemWalletId(db, 'ad_budget_escrow', 'TRUG');
	const escrowBefore = await balance(escrow);
	await assert.rejects(createPost(db, { actorId: me.id, content: 'too much', boost: { budget: 500n, bid: 4n } }), (e) => e.code === 'insufficient_funds');
	await assert.rejects(createPost(db, { actorId: me.id, content: 'bad bid', boost: { budget: 10n, bid: 20n } }), PostError);
	const post = await createPost(db, { actorId: me.id, content: 'Boosted!', boost: { budget: 200n, bid: 4n } });
	assert.equal(await balance(wallet), 100n);
	assert.equal(await balance(escrow), escrowBefore + 200n);
	await deletePost(db, { postId: post.id, actorId: me.id });
	assert.equal(await balance(wallet), 300n);
	assert.equal(await balance(escrow), escrowBefore);
});

test('members delete only their own posts', async () => {
	const me = await person('Deleter'), other = await person('Other Poster');
	const post = await createPost(db, { actorId: other.id, content: 'not yours' });
	await assert.rejects(deletePost(db, { postId: post.id, actorId: me.id }), (e) => e.code === 'forbidden');
});

test('views count once per person, never the poster', async () => {
	const me = await person('Viewer'), author = await person('Viewed Author');
	const post = await createPost(db, { actorId: author.id, content: 'look' });
	for (let i = 0; i < 3; i++) await recordViews(db, { viewerId: me.id, postIds: [post.id] });
	await recordViews(db, { viewerId: author.id, postIds: [post.id] });
	assert.equal(await views(post.id), 1);
});

test('needs are marked fulfilled by their poster or the page admins only', async () => {
	const me = await person('Needy'), other = await person('Bystander'), admin = await person('Page Admin');
	const need = await createPost(db, { actorId: me.id, type: 'need', content: 'need a ladder' });
	await assert.rejects(markFulfilled(db, { postId: need.id, actorId: other.id }), (e) => e.code === 'forbidden');
	await markFulfilled(db, { postId: need.id, actorId: me.id });
	const offer = await createPost(db, { actorId: me.id, type: 'offer', content: 'offering ladders' });
	await assert.rejects(markFulfilled(db, { postId: offer.id, actorId: me.id }), (e) => e.code === 'not_need');
	const orgId = await createOrganization(db, { kind: 'church', name: 'Unit Test Church', handle: 'unittestchurch', creatorId: admin.id });
	const churchNeed = await createPost(db, { actorId: admin.id, as: { type: 'church', id: orgId }, type: 'need', content: 'church needs chairs' });
	await markFulfilled(db, { postId: churchNeed.id, actorId: admin.id });
	const { posts } = await feed(db, { viewerId: other.id, filter: 'fulfilled', sort: 'latest' });
	assert.deepEqual(posts.map((p) => p.content).sort(), ['church needs chairs', 'need a ladder']);
});

test('tabs default their sort, and Needs & offers has only its own filters', () => {
	assert.equal(defaultSort('foryou'), 'top');
	assert.equal(defaultSort('supporters'), 'latest');
	assert.deepEqual(filtersFor('needs').map((f) => f.id), ['all', 'offer', 'need']);
});

test('match reasons say why a need or offer fits me', () => {
	const me = { offers: ['Car rides'], needs: ['accounting'] };
	assert.equal(matchReason({ type: 'need', content: 'Need car rides Tuesday' }, me), 'You could help · you offer car rides');
	assert.equal(matchReason({ type: 'offer', content: 'Free accounting help' }, me), 'Matches your need · accounting');
	assert.equal(matchReason({ type: 'testimony', content: 'car rides' }, me), null);
});

test('Nearby widens to the state when the city is quiet', async () => {
	const me = await person('Near Me'), hilo = await person('Hilo Poster');
	await setLocation(db, me.id, { city: 'Honolulu', region: 'HI', country: 'US' });
	await setLocation(db, hilo.id, { city: 'Hilo', region: 'HI', country: 'US' });
	await createPost(db, { actorId: hilo.id, content: 'aloha from Hilo' });
	const r = await feed(db, { viewerId: me.id, tab: 'nearby' });
	assert.equal(r.note, 'Nothing from Honolulu yet — showing HI.');
	assert.ok(r.posts.some((p) => p.content === 'aloha from Hilo'));
	await setItems(db, { actorId: me.id, kind: 'offer', items: ['car rides'] });
	const needs = await feed(db, { viewerId: me.id, tab: 'needs', filter: 'event' });
	assert.equal(needs.filter, 'all'); // not one of the tab's filters
});
