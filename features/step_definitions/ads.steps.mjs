// File 18: boosts, paid views, targeted campaigns and the Sabbath. Boosting, cancelling, the campaign
// builder and Ad checks are driven on their pages; a paid view is seen in a real browser once, and the
// attention clock's edge cases and the money rules call the same code the pages use.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL, WEEKDAY_NOON } from '../support/world.mjs';
import { createPost, lovePost, topScore } from '../../src/lib/server/posts.js';
import { createOrganization, grantStaffRole } from '../../src/lib/server/accounts.js';
import { ownerWalletId, postTransaction, systemWalletId } from '../../src/lib/server/ledger.js';
import { send } from '../../src/lib/server/money.js';
import { setItems } from '../../src/lib/server/match.js';
import { payDailyGrants } from '../../src/lib/server/purchases.js';
import {
	adChargesFor, adPause, boostPost, boostTiers, clampBid, launchCampaign, recordAdView, rememberSlots, sabbathFor,
	usdPer1000, viewerEarns, SABBATH_BOOST, AD_GAP
} from '../../src/lib/server/ads.js';
import { attentionClock } from '../../src/lib/ad-attention.js';
import { resolvePlace } from '../../src/lib/geo.js';

const num = (s) => BigInt(String(s).replace(/,/g, ''));
const person = (who) => ({ type: 'person', id: who.id });

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const card = (page, text) => page.locator('article.post').filter({ hasText: text });
async function sysBalance(world, kind) {
	const db = await world.db();
	return BigInt((await db.query(`select amount from balances where wallet_id = $1`, [await systemWalletId(db, kind, 'TRUG')])).rows[0].amount);
}
const escrow = (w) => sysBalance(w, 'ad_budget_escrow');
const jubilee = (w) => sysBalance(w, 'jubilee_supply');
const earned = (w, who = w.me) => w.balance(person(who), 'TRUG', 'earned');

let posts = 0;
/** A post by someone; its text is unique in the scenario */
async function postBy(world, who, text = null) {
	const content = text ?? `Come and help at the food pantry, shift ${++posts}`;
	const p = await createPost(await world.db(), { actorId: who.id, content });
	return { id: p.id, text: content };
}
/** Someone boosts a post, from their own wallet (topped up to cover it) */
async function boostAs(world, who, postId, budget, bid) {
	const db = await world.db();
	await payDailyGrants(db, who.id);
	await world.setBalance(person(who), 'TRUG', (await world.balance(person(who), 'TRUG')) + BigInt(budget));
	return boostPost(db, { actorId: who.id, postId, budget: BigInt(budget), bid: BigInt(bid) });
}
/** The feed placed this ad for the viewer, and it had 2 seconds of their attention */
async function view(world, viewer, postId, now = undefined) {
	const db = await world.db();
	await rememberSlots(db, viewer.id, [postId], now);
	return recordAdView(db, { viewerId: viewer.id, postId, now });
}
const marcus = (w) => w.person('Marcus');
const verify = async (w, who) => (await w.db()).query(`update accounts set id_verified = true where id = $1`, [who.id]);

/** Open my feed and the Boost window on one of my posts */
async function openBoost(world, post) {
	const page = await openAs(world, '/feed?tab=foryou&sort=latest');
	await card(page, post.text).locator('[data-boost-button]').click();
	const sheet = page.getByRole('dialog', { name: 'Boost this post' });
	await sheet.getByText(/You have [\d,]+ TRUgv/).waitFor();
	return sheet;
}
async function fillBoost(sheet, budget, bid) {
	await sheet.getByLabel('Boost budget in TRUgv').fill(String(budget));
	await sheet.getByLabel('Bid per view in TRUgv').fill(String(bid));
}
async function myPost(world) {
	world.post ??= await postBy(world, world.me);
	world.lastText = world.post.text;
	return world.post;
}

// ── Boosting ──

When(/^I boost my post with a budget of ([\d,]+) TRUgv at ([\d,]+) TRUgv per view$/, async function (budget, bid) {
	const post = await myPost(this);
	const sheet = await openBoost(this, post);
	const db = this._db;
	const wallet = await ownerWalletId(db, 'person', this.me.id, 'main', 'TRUG');
	const escrowId = await systemWalletId(db, 'ad_budget_escrow', 'TRUG');
	const amt = async (id) => BigInt((await db.query(`select amount from balances where wallet_id = $1`, [id])).rows[0].amount);
	this.boostBefore = { mine: await amt(wallet), escrow: await amt(escrowId), wallet, escrowId };
	await fillBoost(sheet, budget, bid);
	await sheet.locator('[data-boost-submit]').click();
	await card(this._page, post.text).getByRole('status').filter({ hasText: `👁 Boosted with ${budget} TRUgv at ${bid} per view` }).waitFor();
});

When(/^I set a bid of ([\d,]+) TRUgv per view$/, async function (entered) {
	this.sheet = await openBoost(this, await myPost(this));
	await fillBoost(this.sheet, 20000, entered);
	this.entered = entered;
});
Then(/^the bid used is ([\d,]+)$/, async function (used) {
	assert.match(await this.sheet.locator('[data-boost-submit]').innerText(), new RegExp(`· ${used}/view$`));
	assert.equal(clampBid(this.entered), num(used), 'the server uses the same bid');
});

When(/^I boost with a budget of ([\d,]+) TRUgv at ([\d,]+) TRUgv per view$/, async function (budget, bid) {
	const post = await myPost(this);
	const sheet = await openBoost(this, post);
	await fillBoost(sheet, budget, bid);
	assert.ok(await sheet.locator('[data-boost-submit]').isDisabled());
	await assert.rejects(boostPost(this._db, { actorId: this.me.id, postId: post.id, budget: num(budget), bid: num(bid) }),
		{ message: '⚠ The budget has to cover at least one view at your bid' });
});

Then('each TRUgv bid per view costs $2 per 1,000 views', async function () {
	assert.equal(usdPer1000(1n), 2);
	assert.equal(usdPer1000(4n), 8);
	const sheet = await openBoost(this, await myPost(this));
	await fillBoost(sheet, 1000, 1);
	assert.equal(await sheet.locator('[data-usd-per-1000]').innerText(), '$2 per 1,000 views');
	await fillBoost(sheet, 1000, 4);
	assert.equal(await sheet.locator('[data-usd-per-1000]').innerText(), '$8 per 1,000 views');
});

Given(/^the post already has boosts at ([\d,]+) TRUgv per view$/, async function (bid) {
	const post = await myPost(this);
	await boostAs(this, await marcus(this), post.id, 100, num(bid));
});
When(/^I add a boost at ([\d,]+) TRUgv per view$/, async function (bid) {
	const sheet = await openBoost(this, this.post);
	await fillBoost(sheet, 100, bid);
	await sheet.locator('[data-boost-submit]').click();
	await card(this._page, this.post.text).getByRole('status').waitFor();
});

Given('a post has a 10\\/view boost and a 4\\/view boost', async function () {
	const post = await myPost(this);
	await boostAs(this, this.me, post.id, 20, 10); // two views at 10
	await boostAs(this, this.me, post.id, 40, 4);
	assert.deepEqual((await boostTiers(this._db, post.id)).map((t) => t.bid), ['10', '4']);
});
When('people view it', async function () {
	this.charges = [];
	for (const name of ['Priya', 'Rachel', 'Naomi', 'Ruth']) {
		const r = await view(this, await this.person(name), this.post.id);
		assert.equal(r.charged, true, `${name}'s view`);
		this.charges.push(r.charge);
	}
});
Then('the 10\\/view boost is spent first', async function () {
	assert.deepEqual(this.charges.slice(0, 2), [10n, 10n]);
});
Then('the 4\\/view boost takes over when it runs out', async function () {
	assert.deepEqual(this.charges.slice(2), [4n, 4n]);
	assert.deepEqual(await boostTiers(this._db, this.post.id), [{ bid: '4', left: '32', boosts: 1 }]);
});

Given(/^my ([\d,]+) TRUgv boost has ([\d,]+) TRUgv left$/, async function (budget, left) {
	const post = await myPost(this);
	await boostAs(this, this.me, post.id, num(budget), 40);
	for (let i = 0; i < Number((num(budget) - num(left)) / 40n); i++) await view(this, await this.person(`Viewer${i} Test`), post.id);
	assert.equal((await boostTiers(this._db, post.id))[0].left, String(num(left)));
	this.cancelIt = cancelMyBoost;
});
// "I cancel it" is shared with the Market's buy orders (file 16): that step calls this one for a boost
async function cancelMyBoost() {
	const sheet = await openBoost(this, this.post);
	this.before = await this.balance(person(this.me), 'TRUG');
	await sheet.getByRole('button', { name: '↩ Cancel & refund' }).click();
	await card(this._page, this.post.text).getByRole('status').filter({ hasText: 'refunded' }).waitFor();
}
Then(/^([\d,]+) TRUgv returns to my wallet$/, async function (n) {
	assert.equal(await this.balance(person(this.me), 'TRUG') - this.before, num(n));
	assert.deepEqual(await boostTiers(this._db, this.post.id), []);
});
When('I cancel just the 10\\/view boost', async function () {
	const sheet = await openBoost(this, this.post);
	await sheet.getByRole('button', { name: 'Cancel the 10 per view boost and refund it' }).click();
	await card(this._page, this.post.text).getByRole('status').filter({ hasText: '10/view boost cancelled' }).waitFor();
});
Then('the 4\\/view boost keeps running', async function () {
	assert.deepEqual(await boostTiers(this._db, this.post.id), [{ bid: '4', left: '40', boosts: 1 }]);
});

Given('two posts have the same bid', function () {
	this.bid = 4n;
});
Given('one is loved by many people and the other by none', function () {
	this.scores = { loved: 50, none: 0 };
});
Then('the loved post gets up to 3 times the placement weight of the unloved one', function () {
	const lift = (score, bid = this.bid) => topScore({ score, boostBid: bid, boostLeft: 100n, type: 'post' }) - topScore({ score, type: 'post' });
	const close = (a, b) => Math.abs(a - b) < 1e-9;
	assert.ok(close(lift(this.scores.loved) / lift(this.scores.none), 3));
	assert.ok(close(lift(500) / lift(0), 3) && lift(2) / lift(0) < 3, 'never more than 3 times');
	// Higher bids rank higher, with diminishing returns: doubling the bid doesn't double the lift
	assert.ok(lift(0, 8n) > lift(0, 4n));
	assert.ok(lift(0, 8n) / lift(0, 4n) < 2);
});

// ── Real attention ──

/** Ruth posts something ordinary first, so Marcus's ad has a regular post before it in the feed */
async function adInMyFeed(world) {
	const m = await marcus(world);
	await postBy(world, await world.person('Ruth'), 'Thank you all for the meals this week');
	world.ad = await postBy(world, m, 'Our youth group is raising money for camp');
	await boostAs(world, m, world.ad.id, 400, 4);
	world.escrowBefore = await escrow(world);
	return world.ad;
}
When('at least half of a boosted post stays on my screen for 2 seconds in a row with the app in front', async function () {
	const ad = await adInMyFeed(this);
	const page = await openAs(this, '/feed');
	const el = card(page, ad.text);
	assert.equal(await el.getAttribute('data-ad'), 'boost');
	await el.scrollIntoViewIfNeeded();
	await page.locator(`article[data-post-id="${ad.id}"][data-ad-reported]`).waitFor({ timeout: 8000 });
});
Then('the view is charged to the advertiser', async function () {
	const rows = (await this._db.query(`select charge::text from ad_views where viewer_id = $1 and post_id = $2`, [this.me.id, this.ad.id])).rows;
	assert.deepEqual(rows, [{ charge: '4' }]);
	assert.equal(this.escrowBefore - await escrow(this), 4n);
});

/** The attention clock on a pretend timeline: [ms, {ratio, screenShare, visible}] */
function timeline(steps, until) {
	let paidAt = null, now = 0;
	const timers = [];
	const clock = attentionClock({
		onPaid: () => { paidAt = now; },
		setTimer: (fn, ms) => { const t = { fn, at: now + ms, live: true }; timers.push(t); return t; },
		clearTimer: (t) => { t.live = false; }
	});
	const run = (to) => { for (const t of timers.filter((x) => x.live && x.at <= to).sort((a, b) => a.at - b.at)) { now = t.at; t.live = false; t.fn(); } now = to; };
	for (const [at, s] of steps) { run(at); clock.update({ visible: true, screenShare: 0, ...s }); }
	run(until);
	return paidAt;
}
When('half the ad is on screen for 1.5 seconds and I scroll away', function () {
	this.paidAt = timeline([[0, { ratio: 0.5 }], [1500, { ratio: 0.1 }], [1600, { ratio: 0 }]], 10_000);
	// …and coming back starts the 2 seconds again
	this.again = timeline([[0, { ratio: 0.6 }], [1500, { ratio: 0 }], [3000, { ratio: 0.6 }]], 10_000);
});
Then('nothing is charged', function () {
	assert.equal(this.paidAt, null);
	assert.equal(this.again, 5000);
	// Switching to another app counts the same as scrolling away
	assert.equal(timeline([[0, { ratio: 1 }], [1000, { ratio: 1, visible: false }]], 10_000), null);
});
Given('a post taller than my screen', function () {
	this.tall = { ratio: 0.3 }; // only 30% of the post fits on screen at once
});
When('it fills half my screen for 2 seconds', function () {
	this.paidAt = timeline([[0, { ...this.tall, screenShare: 0.6 }]], 5000);
	this.notEnough = timeline([[0, { ...this.tall, screenShare: 0.4 }]], 5000);
});
Then('the view is paid', function () {
	assert.equal(this.paidAt, 2000);
	assert.equal(this.notEnough, null);
});

When('I see the same boosted post three times', async function () {
	const m = await marcus(this);
	this.ad = await postBy(this, m);
	await boostAs(this, m, this.ad.id, 400, 4);
	this.escrowBefore = await escrow(this);
	this.results = [];
	for (let i = 0; i < 3; i++) this.results.push(await view(this, this.me, this.ad.id));
});
Then('the advertiser is charged once', async function () {
	assert.deepEqual(this.results.map((r) => r.charged), [true, false, false]);
	assert.equal(this.escrowBefore - await escrow(this), 4n);
});

When('I see my own boosted post, or a boost paid by a church I run', async function () {
	const db = await this.db();
	await verify(this, this.me);
	const mine = await postBy(this, this.me);
	await boostAs(this, this.me, mine.id, 100, 4);
	const churchId = await createOrganization(db, { kind: 'church', name: 'Grace Fellowship', handle: 'gracefellowship', creatorId: this.me.id });
	const theirs = await postBy(this, await marcus(this));
	await this.setBalance({ type: 'church', id: churchId }, 'TRUG', 100n);
	await boostPost(db, { actorId: this.me.id, postId: theirs.id, budget: 100n, bid: 4n, payer: { type: 'church', id: churchId } });
	this.escrowBefore = await escrow(this);
	this.earnedBefore = await earned(this);
	this.results = [await view(this, this.me, mine.id), await view(this, this.me, theirs.id)];
});
Then('nothing is charged and I earn nothing', async function () {
	assert.deepEqual(this.results.map((r) => [r.charged, r.reason]), [[false, 'own'], [false, 'own']]);
	assert.equal(await escrow(this), this.escrowBefore);
	assert.equal(await earned(this), this.earnedBefore);
});

Given(/^I've had (\d+) paid views in the last hour$/, async function (count) {
	const m = await marcus(this);
	this.now = Date.now();
	for (let i = 0; i < count; i++) {
		const p = await postBy(this, m);
		await boostAs(this, m, p.id, 1, 1);
		const r = await view(this, this.me, p.id, this.now - (count - i) * 50_000); // one every 50 seconds
		assert.equal(r.charged, true, `paid view ${i + 1}`);
		// This scenario is about the hourly cap, not the farming checks, so any case they open is closed
		await this._db.query(`delete from ad_reviews where account_id = $1`, [this.me.id]);
	}
});
When('I see another boosted post', async function () {
	const m = await marcus(this);
	this.ad = await postBy(this, m);
	await boostAs(this, m, this.ad.id, 10, 1);
	this.escrowBefore = await escrow(this);
	this.result = await view(this, this.me, this.ad.id, this.now);
});
Then('nobody is charged for it', async function () {
	assert.deepEqual([this.result.charged, this.result.reason], [false, 'hour_cap']);
	assert.equal(await escrow(this), this.escrowBefore);
});

// ── What viewers earn ──

Given('my ID is verified', async function () {
	await verify(this, this.me);
});
When(/^I view an ad bid at ([\d,]+) TRUgv per view$/, async function (bid) {
	const m = await marcus(this);
	this.ad = await postBy(this, m);
	await boostAs(this, m, this.ad.id, num(bid), num(bid));
	this.before = { escrow: await escrow(this), jubilee: await jubilee(this), earned: await earned(this) };
	this.result = await view(this, this.me, this.ad.id);
	assert.equal(this.result.charged, true);
});
Then(/^the advertiser's ([\d,]+) TRUgv goes to the Jubilee Supply$/, async function (bid) {
	assert.equal(this.before.escrow - await escrow(this), num(bid));
	const tx = (await this._db.query(
		`select e.amount::text, w.owner_type, w.kind from ledger_entries e join wallets w on w.id = e.wallet_id
		 where e.tx_seq = (select max(seq) from ledger_tx where type = 'ad_earnings') order by e.amount`)).rows;
	assert.equal(tx[0].kind, 'ad_budget_escrow');
	assert.equal(tx[0].amount, `-${num(bid)}`);
	assert.ok(!tx.some((r) => r.owner_type === 'person' && r.kind === 'main'), "no advertiser's or viewer's main wallet in the view");
});
Then(/^the Jubilee Supply pays me ([\d,]+) earned TRUgv$/, async function (n) {
	assert.equal(await earned(this) - this.before.earned, num(n));
	assert.equal(viewerEarns(this.result.charge), num(n));
	// The Jubilee Supply keeps the rest of the charge
	assert.equal(await jubilee(this) - this.before.jubilee, this.result.charge - num(n));
});

When(/^I boost my post at ([\d,]+) TRUgv per view$/, async function (bid) {
	this.sheet = await openBoost(this, await myPost(this));
	await fillBoost(this.sheet, 300, bid);
});
Then(/^I see that the Jubilee Supply pays verified viewers ([\d,]+) TRUgv each "([^"]+)"$/, async function (n, note) {
	const text = await this.sheet.locator('[data-viewer-earns]').innerText();
	assert.ok(text.includes(`pays verified viewers ${n} TRUgv each ${note}`), text);
});

When('an ad view of mine is charged', async function () {
	const m = await marcus(this);
	this.ad = await postBy(this, m);
	await boostAs(this, m, this.ad.id, 40, 4);
	this.before = { escrow: await escrow(this), jubilee: await jubilee(this), earned: await earned(this) };
	this.result = await view(this, this.me, this.ad.id);
	assert.equal(this.result.charged, true);
});
Then('the charge still goes to the Jubilee Supply', async function () {
	assert.equal(this.before.escrow - await escrow(this), this.result.charge);
	assert.equal(await jubilee(this) - this.before.jubilee, this.result.charge - this.result.earned);
});
Then('I earn nothing', async function () {
	assert.equal(this.result.earned, 0n);
	assert.equal(await earned(this), this.before.earned);
});

Given(/^I've earned ([\d,]+) TRUgv from ads today$/, async function (n) {
	await verify(this, this.me);
	const m = await marcus(this);
	for (let i = 0; i < 2; i++) {
		const p = await postBy(this, m);
		await boostAs(this, m, p.id, 10_000, 10_000);
		await view(this, this.me, p.id);
	}
	assert.equal(await earned(this), num(n));
});
When('I view another ad', async function () {
	const m = await marcus(this);
	this.ad = await postBy(this, m);
	await boostAs(this, m, this.ad.id, 40, 4);
	this.before = { escrow: await escrow(this), jubilee: await jubilee(this), earned: await earned(this) };
	this.result = await view(this, this.me, this.ad.id);
});
Then('I earn nothing more today', async function () {
	assert.equal(this.result.charged, true, 'the advertiser is still charged, into the Jubilee Supply');
	assert.equal(this.result.earned, 0n);
	assert.equal(await earned(this), this.before.earned);
	assert.equal(await jubilee(this) - this.before.jubilee, 4n);
});

When("my view of Marcus's boost pays me", async function () {
	await verify(this, this.me);
	this.marcus = await marcus(this);
	this.ad = await postBy(this, this.marcus, 'Men’s breakfast on Saturday at 8');
	await boostAs(this, this.marcus, this.ad.id, 40, 4);
	this.result = await view(this, this.me, this.ad.id);
	assert.equal(this.result.earned, 2n);
});
Then("Marcus's records show the charge to the Jubilee Supply, not my name", async function () {
	const charges = await adChargesFor(this._db, person(this.marcus));
	assert.deepEqual(charges.map((c) => ({ charge: c.charge, to: c.to, postId: c.postId })), [{ charge: '4', to: 'Jubilee Supply', postId: this.ad.id }]);
	assert.ok(!JSON.stringify(charges).includes(this.me.id));
	// Nothing in Marcus's wallet history names me
	const page = await openAs(this, '/wallet', this.marcus);
	const history = await page.locator('[data-tx]').allInnerTexts();
	assert.ok(history.length > 0 && !history.join(' ').includes(this.me.name) && !history.join(' ').includes(this.me.handle));
});
Then("my own history notes it was Marcus's ad and which post", async function () {
	const page = await openAs(this, '/wallet');
	await page.locator('[data-tx]').filter({ hasText: `${this.marcus.name}'s ad` }).filter({ hasText: 'Men’s breakfast on Saturday at 8' }).waitFor();
});

Given(/^ads paid me ([\d,]+) TRUgv$/, async function (n) {
	const db = await this.db();
	await payDailyGrants(db, this.me.id);
	await this.setBalance(person(this.me), 'TRUG', 0n);
	await postTransaction(db, {
		type: 'ad_earnings', memo: 'Ad reward from the Jubilee Supply',
		entries: [{ walletId: await systemWalletId(db, 'jubilee_supply', 'TRUG'), amount: -num(n) }, { walletId: await ownerWalletId(db, 'person', this.me.id, 'earned', 'TRUG'), amount: num(n) }]
	}).catch(async () => {
		// An empty Jubilee Supply in a fresh database: the Mint stands in
		await postTransaction(db, { type: 'ad_earnings', entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUG'), amount: -num(n) }, { walletId: await ownerWalletId(db, 'person', this.me.id, 'earned', 'TRUG'), amount: num(n) }] });
	});
});
Then("I can't love or send with it until I deposit it into my TRUg wallet", async function () {
	const m = await marcus(this);
	const theirs = await postBy(this, m);
	await assert.rejects(send(this._db, { actorId: this.me.id, toHandle: m.handle, token: 'TRUG', amount: 1n }), { code: 'insufficient_funds' });
	await assert.rejects(lovePost(this._db, { actorId: this.me.id, postId: theirs.id, amount: 1n }), { code: 'insufficient_funds' });
	assert.equal(await earned(this), 300n);
});

// ── Ads in the feed ──

When('I scroll the feed', async function () {
	const m = await marcus(this), ruth = await this.person('Ruth');
	for (let i = 0; i < 6; i++) {
		await postBy(this, ruth);
		if (i % 2 === 0) { const ad = await postBy(this, m); await boostAs(this, m, ad.id, 100, 4); }
		for (let k = 0; k < 2; k++) await postBy(this, ruth);
	}
	const page = await openAs(this, '/feed?tab=foryou&sort=latest');
	await page.locator('article.post').first().waitFor();
	this.order = await page.locator('article.post').evaluateAll((els) => els.map((e) => (e.dataset.ad ? 'ad' : 'post')));
});
Then('there are always at least 4 regular posts between two ads', function () {
	const ads = this.order.map((k, i) => (k === 'ad' ? i : -1)).filter((i) => i >= 0);
	assert.equal(ads.length, 3, this.order.join(' '));
	for (let i = 1; i < ads.length; i++) assert.ok(ads[i] - ads[i - 1] - 1 >= AD_GAP, this.order.join(' '));
});

Given('there are more ads than regular posts to space them out', async function () {
	const m = await marcus(this), ruth = await this.person('Ruth');
	this.ads = [];
	for (let i = 0; i < 3; i++) { const ad = await postBy(this, m); await boostAs(this, m, ad.id, 100, 4); this.ads.push(ad); }
	for (let i = 0; i < 2; i++) await postBy(this, ruth);
	const page = await openAs(this, '/feed?tab=foryou&sort=latest');
	await page.locator('article.post').first().waitFor();
	this.order = await page.locator('article.post').evaluateAll((els) => els.map((e) => ({ id: e.dataset.postId, ad: e.dataset.ad ?? null, extra: e.dataset.adUnspaced === 'true' })));
});
Then('the extra ads show at the end as ordinary posts', function () {
	const kinds = this.order.map((p) => (p.ad ? 'ad' : p.extra ? 'extra' : 'post'));
	// Two regular posts make room for one ad (after at least one of them); the other two come last
	assert.deepEqual(kinds.filter((k) => k !== 'extra'), kinds.slice(0, 3), kinds.join(' '));
	assert.deepEqual(kinds.slice(3), ['extra', 'extra'], kinds.join(' '));
	assert.equal(kinds.filter((k) => k === 'ad').length, 1);
	assert.equal(kinds[0], 'post');
});
Then("views of them aren't charged", async function () {
	for (const p of this.order.filter((x) => x.extra)) {
		const r = await recordAdView(this._db, { viewerId: this.me.id, postId: p.id });
		assert.deepEqual([r.charged, r.reason], [false, 'not_placed']);
	}
});

// ── Ad checks ──

Given('an account views ads every few seconds with no other activity', async function () {
	this.farmer = await this.person('Naomi');
	await verify(this, this.farmer);
	const m = await marcus(this);
	this.adPosts = [];
	for (let i = 0; i < 21; i++) { const p = await postBy(this, m); await boostAs(this, m, p.id, 4, 4); this.adPosts.push(p); }
	this.t0 = Date.now() - 10 * 60_000;
	for (let i = 0; i < 19; i++) assert.equal((await view(this, this.farmer, this.adPosts[i].id, this.t0 + i * 5000)).charged, true);
	assert.equal(await adPause(this._db, this.farmer.id), null, 'not yet');
});
When('the checks run after a paid view', async function () {
	this.result = await view(this, this.farmer, this.adPosts[19].id, this.t0 + 19 * 5000);
	assert.equal(this.result.charged, true);
});
Then("that account's ad earnings are paused", async function () {
	assert.equal(await adPause(this._db, this.farmer.id), 'review');
});
Then("advertisers aren't charged for its views", async function () {
	const before = await escrow(this);
	const r = await view(this, this.farmer, this.adPosts[20].id, this.t0 + 20 * 5000);
	assert.deepEqual([r.charged, r.reason], [false, 'paused']);
	assert.equal(await escrow(this), before);
});
Then('an admin gets a case to review under "Ad checks"', async function () {
	await grantStaffRole(this._db, { accountId: this.me.id, role: 'admin' });
	const page = await openAs(this, '/admin');
	await page.getByRole('link', { name: /📺 Ad checks\s*1/ }).click();
	const c = page.locator(`[data-ad-case="open"][data-ad-case-for="${this.farmer.name}"]`);
	await c.getByText(/the last 20 paid ads came at an almost identical pace, about every 5\.0 seconds/).waitFor();
});

Given("an account's ad earnings are paused for review", async function () {
	const db = await this.db();
	this.farmer = await this.person('Naomi');
	await postTransaction(db, { type: 'ad_earnings', entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUG'), amount: -120n }, { walletId: await ownerWalletId(db, 'person', this.farmer.id, 'earned', 'TRUG'), amount: 120n }] });
	await db.query(`insert into ad_reviews (account_id, reasons, paid_day) values ($1, $2, 240)`, [this.farmer.id, JSON.stringify(['240 paid ads in the last 24 hours (more than 200)'])]);
	assert.equal(await adPause(db, this.farmer.id), 'review');
	await grantStaffRole(db, { accountId: this.me.id, role: 'admin' });
});
When('an admin chooses "Looks fine — resume earnings"', async function () {
	const page = await openAs(this, '/admin/ads');
	await page.locator(`[data-ad-case-for="${this.farmer.name}"]`).getByRole('button', { name: 'Looks fine — resume earnings' }).click();
	await page.getByRole('status').filter({ hasText: 'Cleared — ad earnings resumed' }).waitFor();
});
Then("the account's ad earnings resume", async function () {
	assert.equal(await adPause(this._db, this.farmer.id), null);
	assert.equal(await earned(this, this.farmer), 120n, 'what it earned stays');
});
When('an admin confirms misuse', async function () {
	this.jubileeBefore = await jubilee(this);
	const page = await openAs(this, '/admin/ads');
	await page.locator(`[data-ad-case-for="${this.farmer.name}"]`).getByRole('button', { name: 'Misuse — return 120 TRUgv to the Jubilee Supply, pause 30 days' }).click();
	await page.getByRole('status').filter({ hasText: 'Misuse confirmed — 120 TRUgv returned to the Jubilee Supply' }).waitFor();
});
Then('everything it earned from ads returns to the Jubilee Supply', async function () {
	assert.equal(await earned(this, this.farmer), 0n);
	assert.equal(await jubilee(this) - this.jubileeBefore, 120n);
});
Then('its ad earnings stay off until a set date', async function () {
	const until = new Date((await this._db.query(`select ad_earnings_blocked_until as u from accounts where id = $1`, [this.farmer.id])).rows[0].u).getTime();
	assert.ok(Math.abs(until - (Date.now() + 30 * 86_400_000)) < 120_000, 'thirty days from now');
	assert.equal(await adPause(this._db, this.farmer.id), 'blocked');
	assert.equal(await adPause(this._db, this.farmer.id, until + 1000), null, 'and back on after that date');
});

// ── Campaigns ──

/** Members who live somewhere and list a need */
async function members(world, prefix, count, { city, region, country = 'US' }, needs = []) {
	const out = [];
	for (let i = 0; i < count; i++) {
		const who = await world.person(`${prefix}${i} ${city.replace(/\W/g, '')}`);
		await (await world.db()).query(`update accounts set city = $2, region = $3, country = $4 where id = $1`, [who.id, city, region, country]);
		if (needs.length) await setItems(world._db, { actorId: who.id, kind: 'need', items: needs });
		out.push(who);
	}
	return out;
}
const RIDES = 'rides to appointments';

When('I start a campaign for my post', async function () {
	await members(this, 'Hon', 2, { city: 'Honolulu', region: 'HI' }, [RIDES]);
	await members(this, 'HonX', 1, { city: 'Honolulu', region: 'HI' });
	await members(this, 'Hil', 1, { city: 'Hilo', region: 'HI' }, [RIDES]);
	await members(this, 'Bil', 1, { city: 'Billings', region: 'MT' }, [RIDES]);
	const sheet = await openBoost(this, await myPost(this));
	await Promise.all([this._page.waitForURL(`**/p/${this.post.id}/campaign`), sheet.getByRole('link', { name: /Targeted campaign/ }).click()]);
});
When(/^I pick "Honolulu" and "Hilo" from the cities members live in, with their member counts$/, async function () {
	const cities = this._page.getByRole('group', { name: 'Cities' });
	await cities.getByText('Honolulu, HI · 3 members').click();
	await this._page.waitForURL(/city=/);
	await cities.getByText('Hilo, HI · 1 member').click();
	await this._page.waitForURL(/city=.*city=/);
});
When('I pick the need {string}', async function (need) {
	await this._page.getByRole('group', { name: 'Needs' }).getByText(need).click();
	await this._page.waitForURL(/need=/);
});
Then('I see the audience: members in those cities who list that need', async function () {
	const a = this._page.locator('[data-audience="3"]');
	await a.waitFor();
	assert.equal((await a.innerText()).trim(), '👥 Audience: 3 members in Honolulu, HI or Hilo, HI who need rides to appointments');
});
When(/^I launch it with a budget of ([\d,]+) TRUgv$/, async function (budget) {
	this.before = { mine: await this.balance(person(this.me), 'TRUG'), escrow: await escrow(this) };
	await this._page.getByLabel('Campaign budget in TRUgv').fill(budget);
	await this._page.getByRole('button', { name: '🎯 Launch campaign' }).click();
	await this._page.getByRole('status').filter({ hasText: '🎯 Campaign launched' }).waitFor();
});
Then(/^([\d,]+) TRUgv leaves my wallet into the campaign$/, async function (n) {
	assert.equal(this.before.mine - await this.balance(person(this.me), 'TRUG'), num(n));
	assert.equal(await escrow(this) - this.before.escrow, num(n));
	const c = (await this._db.query(`select budget::text, audience, cities, needs from ad_campaigns where post_id = $1`, [this.post.id])).rows[0];
	assert.deepEqual({ budget: c.budget, audience: c.audience, cities: c.cities.map((x) => x.city), needs: c.needs }, { budget: String(num(n)), audience: 3, cities: ['Honolulu', 'Hilo'], needs: [RIDES] });
});

async function campaign(world, audience, budget) {
	world.audience = await members(world, 'Aud', audience, { city: 'Kailua-Kona', region: 'HI' }, [RIDES]);
	const post = await myPost(world);
	await payDailyGrants(world._db, world.me.id);
	world.before = await world.balance(person(world.me), 'TRUG');
	const r = await launchCampaign(world._db, { actorId: world.me.id, postId: post.id, cities: [{ city: 'Kailua-Kona', region: 'HI', country: 'US' }], needs: [RIDES], budget: BigInt(budget) });
	world.campaignId = r.id;
	assert.equal(r.audience, audience);
	return r;
}
Given(/^my campaign's audience is (\d+) people$/, async function (count) {
	await campaign(this, count, 100);
	for (const who of this.audience) for (let i = 0; i < 2; i++) await view(this, who, this.post.id);
});
Then('no one in it is charged for more than once', async function () {
	const rows = (await this._db.query(`select viewer_id, count(*)::int as c from ad_views where campaign_id = $1 group by viewer_id`, [this.campaignId])).rows;
	assert.equal(rows.length, this.audience.length);
	assert.ok(rows.every((r) => r.c === 1));
});
Given('my campaign reached everyone in its audience with TRUgv left over', async function () {
	await campaign(this, 3, 50);
	for (const who of this.audience) assert.equal((await view(this, who, this.post.id)).source, 'campaign');
});
Then('the campaign completes', async function () {
	const c = (await this._db.query(`select status, spent::text, refunded::text from ad_campaigns where id = $1`, [this.campaignId])).rows[0];
	assert.deepEqual(c, { status: 'completed', spent: '3', refunded: '47' });
});
Then('the unspent TRUgv returns to whoever paid', async function () {
	assert.equal(this.before - await this.balance(person(this.me), 'TRUG'), 3n);
});
When('I cancel an active campaign', async function () {
	await campaign(this, 2, 80);
	await view(this, this.audience[0], this.post.id);
	const sheet = await openBoost(this, this.post);
	await sheet.locator('[data-campaign="active"]').getByRole('button', { name: 'Stop & refund' }).click();
	await card(this._page, this.post.text).getByRole('status').filter({ hasText: '↩ 79 TRUgv refunded' }).waitFor();
});
Then("what's left of its budget comes back", async function () {
	assert.equal(this.before - await this.balance(person(this.me), 'TRUG'), 1n);
	assert.equal((await this._db.query(`select status from ad_campaigns where id = $1`, [this.campaignId])).rows[0].status, 'cancelled');
});

Given('a post has both a campaign that targets me and a boost', async function () {
	const m = await marcus(this);
	await (await this.db()).query(`update accounts set city = 'Hilo', region = 'HI', country = 'US' where id = $1`, [this.me.id]);
	await setItems(this._db, { actorId: this.me.id, kind: 'need', items: [RIDES] });
	this.ad = await postBy(this, m);
	await boostAs(this, m, this.ad.id, 100, 4);
	await this.setBalance(person(m), 'TRUG', 100n);
	this.campaign = await launchCampaign(this._db, { actorId: m.id, postId: this.ad.id, cities: [{ city: 'Hilo', region: 'HI', country: 'US' }], needs: [RIDES], budget: 50n, bid: 2n });
});
When('I view it', async function () {
	this.results = [await view(this, this.me, this.ad.id), await view(this, this.me, this.ad.id)];
});
Then('the campaign pays for my view, once per campaign', async function () {
	assert.deepEqual(this.results.map((r) => [r.charged, r.source ?? r.reason]), [[true, 'campaign'], [true, 'boost']]);
	const rows = (await this._db.query(`select campaign_id, boost_id is not null as boost, charge::text from ad_views where viewer_id = $1 order by created_at, boost`, [this.me.id])).rows;
	assert.deepEqual(rows.map((r) => [r.campaign_id, r.boost, r.charge]), [[this.campaign.id, false, '2'], [null, true, '4']]);
	assert.equal((await view(this, this.me, this.ad.id)).charged, false, 'and nothing more after that');
});

// ── The Sabbath ──

const SATURDAY_MORNING_HONOLULU = Date.UTC(2026, 11, 19, 20); // Sat Dec 19, 10 am in Honolulu
Given('it is the Sabbath where I live', async function () {
	await (await this.db()).query(`update accounts set city = 'Honolulu', region = 'HI', country = 'US', time_zone = 'Pacific/Honolulu' where id = $1`, [this.me.id]);
	globalThis.__kcSabbathNow = SATURDAY_MORNING_HONOLULU;
	assert.equal((await sabbathFor(this._db, this.me.id)).active, true);
});
Then("boosted posts get no extra placement in anyone's feed", async function () {
	const m = await marcus(this), ruth = await this.person('Ruth');
	this.ad = await postBy(this, m, 'A boosted post from earlier');
	globalThis.__kcSabbathNow = WEEKDAY_NOON;
	await boostAs(this, m, this.ad.id, 100, 4);
	const p1 = await postBy(this, ruth, 'A newer post nobody boosted');
	const p2 = await postBy(this, ruth, 'The newest post, also not boosted');
	const ids = [this.ad.id, p1.id, p2.id];
	const { feed } = await import('../../src/lib/server/posts.js');
	const order = async () => (await feed(this._db, { viewerId: this.me.id, sort: 'top' })).posts.filter((p) => ids.includes(p.id));
	const weekday = await order();
	assert.equal(weekday.find((p) => p.id === this.ad.id).ad, 'boost');
	globalThis.__kcSabbathNow = SATURDAY_MORNING_HONOLULU;
	const sabbath = await order();
	// On a weekday the boost lifts the older post as high as an ad may go (after one regular post);
	// during the Sabbath it gets no lift and sits where its loves and age put it, and nothing is an ad
	assert.deepEqual(weekday.map((p) => p.id), [p2.id, this.ad.id, p1.id]);
	assert.deepEqual(sabbath.map((p) => p.id), [p2.id, p1.id, this.ad.id]);
	assert.ok(sabbath.every((p) => !p.ad && !p.adUnspaced));
});
Then('no TRUgv is spent on views', async function () {
	const before = await escrow(this);
	const r = await view(this, this.me, this.ad.id);
	assert.deepEqual([r.charged, r.reason], [false, 'sabbath']);
	assert.equal(await escrow(this), before);
});
Then('campaigns pause', async function () {
	const m = await marcus(this);
	await setItems(this._db, { actorId: this.me.id, kind: 'need', items: [RIDES] });
	globalThis.__kcSabbathNow = WEEKDAY_NOON;
	await this.setBalance(person(m), 'TRUG', 100n);
	const c = await launchCampaign(this._db, { actorId: m.id, postId: this.ad.id, cities: [{ city: 'Honolulu', region: 'HI', country: 'US' }], needs: [RIDES], budget: 50n });
	globalThis.__kcSabbathNow = SATURDAY_MORNING_HONOLULU;
	const r = await view(this, this.me, this.ad.id);
	assert.deepEqual([r.charged, r.reason], [false, 'sabbath']);
	const row = (await this._db.query(`select status, spent::text from ad_campaigns where id = $1`, [c.id])).rows[0];
	assert.deepEqual(row, { status: 'active', spent: '0' }, 'it waits, budget untouched');
});
When('I try to boost a post', async function () {
	const post = await myPost(this);
	await assert.rejects(boostPost(this._db, { actorId: this.me.id, postId: post.id, budget: 100n, bid: 4n }), { message: SABBATH_BOOST });
	const sheet = await openBoost(this, post);
	assert.ok(await sheet.locator('[data-boost-submit]').isDisabled());
});

/** Sundown on Friday Dec 18, 2026, from an almanac, in each place's own clock time */
const SUNDOWN = { 'Honolulu, HI': ['17:53', -10], 'Billings, MT': ['16:30', -7], 'Lagos, Nigeria': ['18:35', 1] };
// "Honolulu, HI" and "Billings, MT" use the profile step from file 6; a country name is handled here
Given(/^my profile says I live in ([^,]+), (\w{3,}[\w ]*)$/, async function (city, where) {
	this.place = `${city}, ${where}`;
	const p = resolvePlace(this.place);
	assert.ok(p?.city, `found ${this.place}`);
	await (await this.db()).query(`update accounts set city = $2, region = $3, country = $4 where id = $1`, [this.me.id, p.city, p.region, p.country]);
});
Then('the Sabbath starts at Friday\'s sundown in {word}, {word} and ends at Saturday\'s sundown', async function (city, where) {
	const place = `${city}, ${where}`;
	const [hhmm, offset] = SUNDOWN[place];
	const w = await sabbathFor(this._db, this.me.id, WEEKDAY_NOON);
	const local = (t) => new Date(t + offset * 3_600_000);
	const start = local(w.start), end = local(w.end);
	assert.equal(start.getUTCDay(), 5, 'a Friday');
	assert.equal(end.getUTCDay(), 6, 'to the Saturday after');
	assert.equal(start.getUTCDate(), 18);
	const minutes = (d) => d.getUTCHours() * 60 + d.getUTCMinutes();
	const [h, m] = hhmm.split(':').map(Number);
	assert.ok(Math.abs(minutes(start) - (h * 60 + m)) <= 5, `${place}: sundown at ${start.toISOString().slice(11, 16)}, expected about ${hhmm}`);
	assert.ok(Math.abs(minutes(end) - minutes(start)) <= 3, 'Saturday’s sundown is about the same time');
	assert.equal(w.active, false, 'not on a Wednesday');
});
