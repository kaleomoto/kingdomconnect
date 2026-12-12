// Boosts, paid views, campaigns and the Sabbath (file 18): the pure rules, then the money on a real database
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp } from '../src/lib/server/accounts.js';
import { ownerWalletId, postTransaction, systemWalletId } from '../src/lib/server/ledger.js';
import { createPost } from '../src/lib/server/posts.js';
import {
	clampBid, viewerEarns, usdPer1000, placementNote, spaceAds, farmingReasons, boostPost, cancelBoost, boostTiers,
	recordAdView, rememberSlots, adChargesFor, launchCampaign, AD_GAP, SABBATH_BOOST
} from '../src/lib/server/ads.js';
import { attentionClock } from '../src/lib/ad-attention.js';
import { sabbathWindow, sunsetUtc } from '../src/lib/sabbath.js';

test('bids are whole TRUgv from 1 to 10,000', () => {
	assert.equal(clampBid(0), 1n);
	assert.equal(clampBid(-5), 1n);
	assert.equal(clampBid(4), 4n);
	assert.equal(clampBid(25000), 10_000n);
	assert.equal(clampBid('abc'), 1n, 'nothing sensible typed: the lowest bid');
});

test('viewers earn half of each charge, rounded up; $2 per 1,000 views per TRUgv bid', () => {
	assert.deepEqual([1n, 3n, 4n, 10n, 10_000n].map(viewerEarns), [1n, 2n, 2n, 5n, 5000n]);
	assert.equal(viewerEarns(0n), 0n);
	assert.equal(usdPer1000(1n), 2);
	assert.equal(usdPer1000(4n), 8);
});

test('where a new boost runs among the post\'s boosts', () => {
	assert.equal(placementNote([], 4n), '');
	assert.equal(placementNote([{ bid: '4' }], 10n), ' · runs first (highest bid)');
	assert.equal(placementNote([{ bid: '20' }, { bid: '10' }], 4n), ' · runs after the 10/view boost');
	assert.equal(placementNote([{ bid: '4' }], 4n), ' · added to the 4/view boost');
});

test('ads are spaced with at least 4 regular posts between them; extras go last', () => {
	const posts = ['a1', 'r1', 'r2', 'a2', 'r3', 'r4', 'r5', 'r6', 'a3', 'r7', 'a4'];
	const { posts: out, unspaced } = spaceAds(posts, (p) => p.startsWith('a'));
	assert.notEqual(out[0][0], 'a', 'never an ad first');
	const ads = out.map((p, i) => (p.startsWith('a') && !unspaced.has(p) ? i : -1)).filter((i) => i >= 0);
	for (let i = 1; i < ads.length; i++) assert.ok(ads[i] - ads[i - 1] - 1 >= AD_GAP, out.join(' '));
	assert.deepEqual(out.slice(-unspaced.size), [...unspaced]);
	assert.equal(out.length, posts.length);
});

test('farming checks: steady pace, too many in a day, no other activity', () => {
	const now = Date.UTC(2026, 11, 16, 12);
	const steady = Array.from({ length: 20 }, (_, i) => now - (20 - i) * 5000);
	assert.match(farmingReasons(steady, [now], now)[0], /almost identical pace, about every 5\.0 seconds/);
	const ragged = steady.map((t, i) => t - (i % 3) * 40_000 - (i % 7) * 13_000).sort((a, b) => a - b);
	assert.deepEqual(farmingReasons(ragged, [now], now), []);
	const many = Array.from({ length: 201 }, (_, i) => now - i * 300_000 * (1 + (i % 2)) / 10);
	assert.ok(farmingReasons(many, [now], now).some((r) => r.startsWith('201 paid ads in the last 24 hours')));
});

test('the attention clock pays after 2 seconds of half the ad, or half the screen, with the app in front', () => {
	const run = (steps, until) => {
		let now = 0, paid = null;
		const timers = [];
		const c = attentionClock({ onPaid: () => (paid = now), setTimer: (fn, ms) => { const t = { fn, at: now + ms, live: true }; timers.push(t); return t; }, clearTimer: (t) => (t.live = false) });
		const go = (to) => { for (const t of timers.filter((x) => x.live && x.at <= to)) { now = t.at; t.live = false; t.fn(); } now = to; };
		for (const [at, s] of steps) { go(at); c.update({ visible: true, screenShare: 0, ...s }); }
		go(until);
		return paid;
	};
	assert.equal(run([[0, { ratio: 0.5 }]], 5000), 2000);
	assert.equal(run([[0, { ratio: 0.5 }], [1500, { ratio: 0 }]], 5000), null);
	assert.equal(run([[0, { ratio: 0.3, screenShare: 0.5 }]], 5000), 2000);
	assert.equal(run([[0, { ratio: 1 }], [1000, { ratio: 1, visible: false }]], 5000), null);
});

test('sundown and the Sabbath window', () => {
	// Honolulu, Friday Dec 18 2026: sundown about 5:53 pm HST (03:53 UTC on the 19th)
	const s = sunsetUtc(2026, 11, 18, 21.31, -157.86);
	const hst = new Date(s - 10 * 3_600_000);
	assert.ok(Math.abs(hst.getUTCHours() * 60 + hst.getUTCMinutes() - (17 * 60 + 53)) <= 5, hst.toISOString());
	const point = { lat: 21.31, lng: -157.86 };
	assert.equal(sabbathWindow(Date.UTC(2026, 11, 16, 22), point).active, false, 'Wednesday');
	assert.equal(sabbathWindow(Date.UTC(2026, 11, 19, 20), point).active, true, 'Saturday morning');
	assert.equal(sabbathWindow(Date.UTC(2026, 11, 20, 6), point).active, false, 'Saturday night after sundown');
});

// ── On a database ──
let db, n = 0;
const member = async (name) => {
	const handle = `a${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const r = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: r.accountId, name };
};
const amount = async (walletId) => BigInt((await db.query(`select amount from balances where wallet_id = $1`, [walletId])).rows[0]?.amount ?? 0);
const fund = async (who, n) => postTransaction(db, {
	type: 'test_fund', entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUG'), amount: -n }, { walletId: await ownerWalletId(db, 'person', who.id, 'main', 'TRUG'), amount: n }]
});
const view = async (viewer, postId, now) => { await rememberSlots(db, viewer.id, [postId], now); return recordAdView(db, { viewerId: viewer.id, postId, now }); };
const WED = Date.UTC(2026, 11, 16, 12);

before(async () => {
	db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations());
	globalThis.__kcSabbathNow = WED;
});
after(async () => { delete globalThis.__kcSabbathNow; await db?.close(); });

test('a view charges the advertiser once, into the Jubilee Supply, and pays a verified viewer half', async () => {
	const adv = await member('Advertiser'), viewer = await member('Viewer');
	await db.query(`update accounts set id_verified = true where id = $1`, [viewer.id]);
	await fund(adv, 1000n);
	const post = await createPost(db, { actorId: adv.id, content: 'Help us paint the youth room' });
	const { message } = await boostPost(db, { actorId: adv.id, postId: post.id, budget: 100n, bid: 3n, now: WED });
	assert.equal(message, '👁 Boosted with 100 TRUgv at 3 per view');
	const jubilee = await systemWalletId(db, 'jubilee_supply', 'TRUG');
	const j0 = await amount(jubilee);
	const r = await view(viewer, post.id, WED);
	assert.deepEqual([r.charged, r.charge, r.earned], [true, 3n, 2n]);
	assert.equal(await amount(jubilee) - j0, 1n);
	assert.equal(await amount(await ownerWalletId(db, 'person', viewer.id, 'earned', 'TRUG')), 2n);
	assert.equal((await view(viewer, post.id, WED)).charged, false, 'once per ad');
	assert.equal((await view(adv, post.id, WED)).reason, 'own');
	const charges = await adChargesFor(db, { type: 'person', id: adv.id });
	assert.equal(charges.length, 1);
	assert.ok(!JSON.stringify(charges).includes(viewer.id), 'the advertiser never learns who was paid');
	// Cancelling refunds what's left
	const { message: m2 } = await cancelBoost(db, { actorId: adv.id, postId: post.id });
	assert.equal(m2, '↩ 97 TRUgv refunded!');
	assert.deepEqual(await boostTiers(db, post.id), []);
});

test('no views without a feed slot, and no boosting or spending during the Sabbath', async () => {
	const adv = await member('Sabbath Adv'), viewer = await member('Sabbath Viewer');
	await fund(adv, 1000n);
	const post = await createPost(db, { actorId: adv.id, content: 'Prayer night' });
	await boostPost(db, { actorId: adv.id, postId: post.id, budget: 100n, bid: 4n, now: WED });
	assert.equal((await recordAdView(db, { viewerId: viewer.id, postId: post.id, now: WED })).reason, 'not_placed');
	globalThis.__kcSabbathNow = Date.UTC(2026, 11, 19, 14); // Saturday afternoon at the default point
	try {
		await assert.rejects(boostPost(db, { actorId: adv.id, postId: post.id, budget: 100n, bid: 4n }), { message: SABBATH_BOOST });
		assert.equal((await view(viewer, post.id, WED)).reason, 'sabbath');
	} finally { globalThis.__kcSabbathNow = WED; }
});

test('a campaign reaches each person in its audience once, then completes and refunds', async () => {
	const adv = await member('Camp Adv');
	await fund(adv, 1000n);
	const people = [];
	for (let i = 0; i < 2; i++) {
		const p = await member(`Hilo ${i}`);
		await db.query(`update accounts set city = 'Hilo', region = 'HI', country = 'US' where id = $1`, [p.id]);
		people.push(p);
	}
	const post = await createPost(db, { actorId: adv.id, content: 'Rides to the clinic' });
	const c = await launchCampaign(db, { actorId: adv.id, postId: post.id, cities: [{ city: 'Hilo', region: 'HI', country: 'US' }], budget: 50n, bid: 2n, now: WED });
	assert.equal(c.audience, 2);
	for (const p of people) assert.equal((await view(p, post.id, WED)).source, 'campaign');
	const row = (await db.query(`select status, spent::text, refunded::text from ad_campaigns where id = $1`, [c.id])).rows[0];
	assert.deepEqual(row, { status: 'completed', spent: '4', refunded: '46' });
});
