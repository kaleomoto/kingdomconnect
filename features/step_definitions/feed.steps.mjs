// Gherkin file 03: the home feed, posts, loves, views and fulfilled needs
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { createPost, loveScores, lovePost, markFulfilled, recordViews } from '../../src/lib/server/posts.js';
import { setItems, setLocation } from '../../src/lib/server/match.js';
import { addSupport, setChurches, supportersOf } from '../../src/lib/server/profiles.js';
import { ownerWalletId, systemWalletId } from '../../src/lib/server/ledger.js';
import { FEED_TABS, TYPE_LABEL } from '../../src/lib/feed-rules.js';

const HONOLULU = { city: 'Honolulu', region: 'HI', country: 'US' };
const me = (w) => ({ type: 'person', id: w.me.id });
const whole = (s) => BigInt(String(s).replace(/,/g, ''));

async function openAs(world, path, who = world.me) {
	const page = await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const card = (page, text) => page.locator('article.post').filter({ hasText: text });
const compose = (page) => page.locator('#compose');
async function walletAmount(db, walletId) {
	return BigInt((await db.query(`select coalesce(sum(amount), 0)::text as n from ledger_entries where wallet_id = $1`, [walletId])).rows[0].n);
}
/** A real JPEG, padded with trailing bytes to the size asked for (viewers stop reading at the image's end) */
async function photoOfSize(page, bytes) {
	const b64 = await page.evaluate(async () => {
		const c = document.createElement('canvas');
		c.width = 240; c.height = 160;
		const g = c.getContext('2d');
		g.fillStyle = '#0d9488'; g.fillRect(0, 0, 240, 160);
		g.fillStyle = '#f59e0b'; g.fillRect(80, 40, 80, 80);
		const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
		const a = new Uint8Array(await blob.arrayBuffer());
		let s = ''; for (const x of a) s += String.fromCharCode(x);
		return btoa(s);
	});
	const jpeg = Buffer.from(b64, 'base64');
	return Buffer.concat([jpeg, Buffer.alloc(Math.max(0, bytes - jpeg.length), 0)]);
}

// ── Creating posts ──
When(/^I create a "(\w+)" post saying "([^"]+)"$/, async function (type, text) {
	const page = await openAs(this, '/feed');
	const form = compose(page);
	await form.getByRole('radio', { name: TYPE_LABEL[type] }).click();
	// Events and projects also need their details (file 05)
	if (type === 'event') {
		await form.getByLabel('Event title').fill('Youth night');
		await form.getByLabel('Date').fill('2026-12-18');
		await form.getByLabel('Start time').fill('6:00 PM');
	}
	if (type === 'project') {
		await form.getByLabel('Project title').fill('Church van');
		await form.getByLabel('Funding goal').fill('50000');
	}
	await form.getByLabel('Share with the community').fill(text);
	await form.getByRole('button', { name: 'Post', exact: true }).click();
	await card(page, text).waitFor();
	this.lastText = text;
});
Then("it appears at the top of my profile's Posts", async function () {
	const page = await openAs(this, `/u/${this.me.handle}`);
	await page.locator('article.post').first().filter({ hasText: this.lastText }).waitFor();
});
Then(/^it is shown in the feed with a "(\w+)" label$/, async function (pill) {
	const page = await openAs(this, '/feed');
	const label = card(page, this.lastText).locator('[data-post-label]');
	await label.waitFor();
	assert.match(await label.innerText(), new RegExp(`\\b${pill}$`));
});

When(/^I attach a (\d+) MB photo to a new post$/, async function (mb) {
	const page = await openAs(this, '/feed');
	const form = compose(page);
	this.lastText = `A photo from the beach (${mb} MB)`;
	await form.getByLabel('Share with the community').fill(this.lastText);
	this.photoBytes = await photoOfSize(page, Number(mb) * 1024 * 1024);
	await form.getByLabel('Add a photo').setInputFiles({ name: 'beach.jpg', mimeType: 'image/jpeg', buffer: this.photoBytes });
});
Then('the photo is shown on the post', async function () {
	const page = this._page;
	await compose(page).getByRole('button', { name: 'Post', exact: true }).click();
	const img = card(page, this.lastText).locator('img[data-post-photo]');
	await img.waitFor();
	await img.scrollIntoViewIfNeeded();
	await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await img.elementHandle());
	const stored = (await this._db.query(`select octet_length(image) as n, mime from post_photos`)).rows[0];
	assert.equal(stored.n, this.photoBytes.length);
	assert.equal(stored.mime, 'image/jpeg');
});
Then("I'm told the image must be under 4 MB", async function () {
	const page = this._page;
	await compose(page).getByText('Image must be under 4 MB').waitFor();
	// The server says the same if the page's check is skipped
	await assert.rejects(createPost(this._db, { actorId: this.me.id, content: 'Too big', photo: new Uint8Array(this.photoBytes) }), /under 4 MB/);
});

async function boostForm(world, budget, bid) {
	const page = await openAs(world, '/feed');
	const form = compose(page);
	world.lastText = 'Join us for worship in the park this Sunday';
	await form.getByLabel('Share with the community').fill(world.lastText);
	await form.getByLabel('🚀 Boost this post').check();
	await form.getByLabel('Boost budget in TRUgv').fill(budget);
	if (bid) await form.getByLabel('TRUgv per view').fill(bid);
	return form;
}
When(/^I create a post with a boost budget of ([\d,]+) TRUgv at ([\d,]+) TRUgv per view$/, async function (budget, bid) {
	const form = await boostForm(this, budget, bid);
	const wallet = await ownerWalletId(this._db, 'person', this.me.id, 'main', 'TRUG');
	const escrow = await systemWalletId(this._db, 'ad_budget_escrow', 'TRUG');
	this.boostBefore = { mine: await walletAmount(this._db, wallet), escrow: await walletAmount(this._db, escrow), wallet, escrowId: escrow };
	await form.getByRole('button', { name: 'Post', exact: true }).click();
	await card(this._page, this.lastText).locator('[data-boost]').waitFor();
});
Then(/^([\d,]+) TRUgv leaves my wallet into the post's ad budget$/, async function (n) {
	const amount = whole(n), b = this.boostBefore;
	assert.equal(await walletAmount(this._db, b.wallet), b.mine - amount);
	assert.equal(await walletAmount(this._db, b.escrowId), b.escrow + amount);
	const row = (await this._db.query(`select budget::text, bid::text from post_boosts`)).rows[0];
	assert.equal(row.budget, amount.toString());
	await card(this._page, this.lastText).getByText('🚀 Boosted').waitFor();
});
When(/^I create a post with a boost budget of ([\d,]+) TRUgv$/, async function (budget) {
	await boostForm(this, budget);
});
When('I write a post containing {string}', async function (text) {
	const page = await openAs(this, '/feed');
	await compose(page).getByLabel('Share with the community').fill(`This is ${text}`);
});
Then("the post can't be submitted", async function () {
	assert.equal(await compose(this._page).getByRole('button', { name: 'Post', exact: true }).isDisabled(), true);
	assert.equal((await this._db.query(`select count(*)::int as n from posts`)).rows[0].n, 0);
});

// ── Deleting ──
Given('I created a post', async function () {
	this.lastText = 'Selling my old bike, ask me';
	this.lastPost = await createPost(await this.db(), { actorId: this.me.id, content: this.lastText });
});
When('I delete it and confirm', async function () {
	const page = await openAs(this, '/feed');
	const post = card(page, this.lastText);
	await post.getByRole('button', { name: 'Post options' }).click();
	await post.getByRole('menuitem', { name: '🗑 Delete post' }).click();
	await post.getByText('Delete this post?').waitFor();
	await post.getByRole('menuitem', { name: 'Delete', exact: true }).click();
	await card(page, this.lastText).waitFor({ state: 'detached' });
});
Then('it disappears from the feed and my profile', async function () {
	assert.equal(await card(this._page, this.lastText).count(), 0);
	const other = await this.browserAs(this.me);
	await other.goto(`/u/${this.me.handle}`);
	await other.waitForSelector('html[data-ready]');
	assert.equal(await card(other, this.lastText).count(), 0);
	assert.ok((await this._db.query(`select deleted_at from posts where id = $1`, [this.lastPost.id])).rows[0].deleted_at);
});

// ── Tabs ──
const SLICES = {
	marcus: 'Marcus: worship night at my place',
	priya: 'Priya: thank you all for the meals',
	aiko: 'Aiko: choir practice moved to 6',
	church: 'Grace: Sunday service at 10am',
	deshawn: 'DeShawn: need car rides to the clinic on Tuesday',
	rachel: 'Rachel: offering tax help in Seattle'
};
/** A small community around me: someone I support, a supporter, a church friend, a neighbor and a stranger */
async function community(world) {
	if (world.community) return;
	const db = await world.db();
	const church = await world.org('Grace Community Church');
	const [marcus, priya, aiko, deshawn, rachel] = await Promise.all(['Marcus', 'Priya', 'Aiko', 'DeShawn', 'Rachel'].map((n) => world.person(n)));
	await setLocation(db, world.me.id, HONOLULU);
	await setChurches(db, world.me.id, [church.id]);
	await setItems(db, { actorId: world.me.id, kind: 'offer', items: ['car rides'] });
	await addSupport(db, world.me.id, 'person', marcus.id);
	await addSupport(db, priya.id, 'person', world.me.id);
	await setChurches(db, aiko.id, [church.id]);
	await setLocation(db, deshawn.id, HONOLULU);
	await setLocation(db, rachel.id, { city: 'Seattle', region: 'WA', country: 'US' });
	await setLocation(db, marcus.id, { city: 'Portland', region: 'OR', country: 'US' });
	for (const [p, key, type] of [[marcus, 'marcus', 'post'], [priya, 'priya', 'testimony'], [aiko, 'aiko', 'post'], [deshawn, 'deshawn', 'need'], [rachel, 'rachel', 'offer']]) {
		await createPost(db, { actorId: p.id, type, content: SLICES[key] });
	}
	await createPost(db, { actorId: church.adminId, as: { type: 'church', id: church.id }, content: SLICES.church });
	world.community = true;
}
async function openTab(world, label) {
	const page = await openAs(world, '/feed');
	await page.getByRole('navigation', { name: 'Feed' }).getByRole('link', { name: label, exact: true }).click();
	const id = FEED_TABS.find((t) => t.label === label).id;
	await page.waitForURL(id === 'foryou' ? /\/feed(\?.*)?$/ : new RegExp(`tab=${id}`));
	await page.getByRole('navigation', { name: 'Feed' }).getByRole('link', { name: label, exact: true }).and(page.locator('[aria-current="page"]')).waitFor();
	return page;
}
When('I open the {string} tab', async function (label) {
	if (!this.quietCity) await community(this);
	this.tabPage = await openTab(this, label);
});
async function showsOnly(world, keys) {
	const page = world.tabPage;
	for (const k of keys) await card(page, SLICES[k]).waitFor();
	for (const k of Object.keys(SLICES).filter((k) => !keys.includes(k))) assert.equal(await card(page, SLICES[k]).count(), 0, `${k}'s post shouldn't be here`);
}
Then('I see posts from everyone, ranked', async function () {
	await showsOnly(this, Object.keys(SLICES));
	await this.tabPage.getByRole('link', { name: '✨ Top' }).and(this.tabPage.locator('[aria-current="true"]')).waitFor();
});
Then('I see posts from accounts I support', async function () { await showsOnly(this, ['marcus']); });
Then('I see posts from people who support me', async function () { await showsOnly(this, ['priya']); });
Then('I see posts from people and pages in my churches', async function () { await showsOnly(this, ['aiko', 'church']); });
Then('I see posts from people in my city', async function () { await showsOnly(this, ['deshawn']); });
Then('I see open needs and offers that match what I offer or need', async function () {
	await showsOnly(this, ['deshawn']);
	await card(this.tabPage, SLICES.deshawn).locator('[data-match-reason]').filter({ hasText: 'You could help · you offer car rides' }).waitFor();
});

Given('nobody in Honolulu has posted', async function () {
	const db = await this.db();
	this.quietCity = true;
	await setLocation(db, this.me.id, HONOLULU);
	await setLocation(db, (await this.person('DeShawn')).id, HONOLULU); // a neighbor, with nothing posted
});
Given('people elsewhere in Hawaii have', async function () {
	const db = this._db;
	const aiko = await this.person('Aiko'), rachel = await this.person('Rachel');
	await setLocation(db, aiko.id, { city: 'Hilo', region: 'HI', country: 'US' });
	await setLocation(db, rachel.id, { city: 'Seattle', region: 'WA', country: 'US' });
	await createPost(db, { actorId: aiko.id, content: SLICES.aiko });
	await createPost(db, { actorId: rachel.id, content: SLICES.rachel });
});
Then('posts from the rest of the state', async function () {
	await card(this.tabPage, SLICES.aiko).waitFor();
	assert.equal(await card(this.tabPage, SLICES.rachel).count(), 0);
});

Given('I offer {string}', async function (item) {
	await setItems(await this.db(), { actorId: this.me.id, kind: 'offer', items: [item] });
	this.community = true; // just this need, no one else
});
Given('DeShawn posted a need mentioning car rides', async function () {
	const deshawn = await this.person('DeShawn');
	await createPost(this._db, { actorId: deshawn.id, type: 'need', content: SLICES.deshawn });
	await createPost(this._db, { actorId: (await this.person('Rachel')).id, type: 'need', content: 'Rachel: need a plumber this week' });
});
Then(/^DeShawn's post says "(.+)"$/, async function (text) {
	await card(this.tabPage, SLICES.deshawn).locator('[data-match-reason]').filter({ hasText: text }).waitFor();
	assert.equal(await card(this.tabPage, 'Rachel: need a plumber').count(), 0);
});

// ── Sorts ──
Then('it is sorted by {string}', async function (label) {
	await this.tabPage.locator('.sorts a[aria-current="true"]').filter({ hasText: label }).waitFor();
	assert.equal(await this.tabPage.locator('.sorts a[aria-current="true"]').count(), 1);
});
When('I sort {string} by {string}', async function (tab, label) {
	await community(this);
	const page = await openTab(this, tab);
	await page.getByRole('link', { name: label }).click();
	await page.waitForURL(/sort=latest/);
	// Newest first: the church's post was made last
	await page.locator('article.post').first().filter({ hasText: SLICES.church }).waitFor();
	this.tabPage = page;
});

// ── Filters ──
const FILTER_TYPE = { event: 'event', project: 'project', offer: 'offer', need: 'need', testimony: 'testimony' };
When('I filter the feed by {string}', async function (label) {
	const db = await this.db();
	const rachel = await this.person('Rachel');
	for (const type of ['post', 'offer', 'need', 'testimony', 'event', 'project']) await createPost(db, { actorId: rachel.id, type, content: `Rachel's ${type} post`,
		event: { title: 'Picnic', date: '2026-12-18', start: '1:00 PM' }, project: { title: 'Van', goal: '1000', currency: 'TRUgv' } });
	const met = await createPost(db, { actorId: rachel.id, type: 'need', content: "Rachel's need that was met" });
	await markFulfilled(db, { postId: met.id, actorId: rachel.id });
	const page = await openAs(this, '/feed');
	await page.locator('.filters').getByRole('link', { name: label, exact: true }).click();
	await page.waitForURL(/filter=/);
	await page.locator('.filters a[aria-current="true"]').filter({ hasText: label }).waitFor();
	this.tabPage = page;
});
Then(/^I only see (event|project|offer|need|testimony) posts$/, async function (type) {
	const posts = this.tabPage.locator('article.post');
	await posts.first().waitFor();
	const types = await posts.evaluateAll((els) => els.map((e) => e.dataset.postType));
	assert.ok(types.length > 0);
	assert.deepEqual([...new Set(types)], [FILTER_TYPE[type]]);
	await card(this.tabPage, `Rachel's ${type} post`).waitFor();
});
Then('I only see needs marked fulfilled', async function () {
	const posts = this.tabPage.locator('article.post');
	await posts.first().waitFor();
	assert.equal(await posts.count(), 1);
	await posts.first().filter({ hasText: "Rachel's need that was met" }).locator('[data-badge-fulfilled]').waitFor();
});
Then(/^the only filters are "(.+)", "(.+)" and "(.+)"$/, async function (a, b, c) {
	const labels = (await this.tabPage.locator('.filters a').allInnerTexts()).map((s) => s.trim());
	assert.deepEqual(labels, [a, b, c]);
});

// ── Loves ──
Then(/^I become one of (\w+)'s supporters$/, async function (name) {
	const them = await this.person(name);
	assert.ok((await supportersOf(this._db, 'person', them.id)).some((s) => s.id === this.me.id));
});
When(/^I send a love of ([\d,]+) TRUgv to a post by "([^"]+)"$/, async function (n, orgName) {
	const db = await this.db();
	this.church = await this.org(orgName);
	const text = 'Grace: thank you for the food drive';
	await createPost(db, { actorId: this.church.adminId, as: { type: this.church.kind, id: this.church.id }, content: text });
	this.churchBefore = await this.balance({ type: this.church.kind, id: this.church.id }, 'TRUG');
	const page = await openAs(this, '/feed');
	await card(page, text).getByRole('button', { name: `Love with ${n} TRUgv` }).click();
	await page.getByText(`♥ Loved with ${n} TRUgv`).waitFor();
});
Then(/^([\d,]+) TRUgv goes into the church's wallet$/, async function (n) {
	assert.equal(await this.balance({ type: this.church.kind, id: this.church.id }, 'TRUG'), this.churchBefore + whole(n));
});

// ── Ranking: loves count people, not money ──
let seq = 0;
/** A member who loves posts: `days` old, maybe ID-verified, in a city or a church, and active (they've posted) */
async function lover(world, { days = 90, verified = false, church = null, city = null } = {}) {
	const db = await world.db();
	const n = ++seq;
	const p = await world.person(`Lover${n} Test`, `lover${n}`);
	await db.query(`update accounts set created_at = now() - make_interval(days => $2), id_verified = $3 where id = $1`, [p.id, days, verified]);
	if (city) await setLocation(db, p.id, { city, region: 'HI', country: 'US' });
	if (church) await setChurches(db, p.id, [church.id]);
	await createPost(db, { actorId: p.id, content: `Hello from lover ${n}` });
	return p;
}
async function rankedPost(world, key) {
	world.ranked ||= {};
	if (!world.ranked[key]) {
		const author = await world.person('Rachel');
		world.ranked[key] = await createPost(await world.db(), { actorId: author.id, content: `Post ${key}` });
	}
	return world.ranked[key];
}
async function loveFrom(world, p, post, amount) {
	await world.setBalance({ type: 'person', id: p.id }, 'TRUG', amount);
	await lovePost(world._db, { actorId: p.id, postId: post.id, amount });
}
const CITIES = ['Hilo', 'Kona', 'Lihue', 'Kahului', 'Kailua', 'Pearl City'];
Given(/^an established member sent a love of ([\d,]+) TRUgv to post (\w)$/, async function (n, key) {
	await loveFrom(this, await lover(this, { city: 'Honolulu' }), await rankedPost(this, key), whole(n));
});
Given(/^(\d+) different established members each sent a love of ([\d,]+) TRUgv to post (\w)$/, async function (count, n, key) {
	const post = await rankedPost(this, key);
	for (let i = 0; i < Number(count); i++) await loveFrom(this, await lover(this, { city: CITIES[i] }), post, whole(n));
});
Given(/^post (\w)'s loves come from accounts created today$/, async function (key) {
	const post = await rankedPost(this, key);
	for (let i = 0; i < 3; i++) await loveFrom(this, await lover(this, { days: 0, city: CITIES[i] }), post, 1n);
});
Given(/^post (\w)'s loves come from established, ID-verified members$/, async function (key) {
	const post = await rankedPost(this, key);
	for (let i = 0; i < 3; i++) await loveFrom(this, await lover(this, { days: 90, verified: true, city: CITIES[i] }), post, 1n);
});
Given(/^post (\w)'s (\d+) loves all come from members of one church$/, async function (key, count) {
	const post = await rankedPost(this, key);
	const church = await this.org('Grace Community Church');
	for (let i = 0; i < Number(count); i++) await loveFrom(this, await lover(this, { church }), post, 1n);
});
Given(/^post (\w)'s (\d+) loves come from members of (\d+) different churches$/, async function (key, count, churches) {
	const post = await rankedPost(this, key);
	for (let i = 0; i < Number(count); i++) {
		const church = await this.org(`Harbor Church ${(i % Number(churches)) + 1}`);
		await loveFrom(this, await lover(this, { church }), post, 1n);
	}
});
async function scoresAB(world) {
	const s = await loveScores(world._db, [world.ranked.A.id, world.ranked.B.id]);
	return [s.get(world.ranked.A.id), s.get(world.ranked.B.id)];
}
Then(/^post B(?: earns more love points|'s loves count for more) (?:for|in) ranking(?: than post A)?$/, async function () {
	const [a, b] = await scoresAB(this);
	assert.ok(b > a, `post A ${a}, post B ${b}`);
	// And the Top feed puts B first
	const page = await openAs(this, '/feed');
	const order = (await page.locator('article.post .content').allInnerTexts()).map((t) => t.trim()).filter((t) => /^Post [AB]$/.test(t));
	assert.deepEqual(order, ['Post B', 'Post A']);
});

// ── Views ──
async function viewsOf(db, postId) {
	return (await db.query(`select count(*)::int as n from post_views where post_id = $1`, [postId])).rows[0].n;
}
When(/^I scroll past (\w+)'s post three times$/, async function (name) {
	const author = await this.person(name);
	this.lastText = `${author.name}: a verse for today`;
	this.lastPost = await createPost(await this.db(), { actorId: author.id, content: this.lastText });
	this.viewsBefore = await viewsOf(this._db, this.lastPost.id);
	const page = await openAs(this, '/feed');
	for (let i = 0; i < 3; i++) {
		if (i) { await page.reload(); await page.waitForSelector('html[data-ready]'); }
		await card(page, this.lastText).scrollIntoViewIfNeeded();
		await page.mouse.wheel(0, 1200);
		await page.mouse.wheel(0, -1200);
		await new Promise((r) => setTimeout(r, 900)); // the page sends what's been seen after half a second
	}
	for (let i = 0; i < 20 && (await viewsOf(this._db, this.lastPost.id)) === this.viewsBefore; i++) await new Promise((r) => setTimeout(r, 200));
});
Then(/^(?:his|her|their) post's view count goes up by (\d+)$/, async function (n) {
	assert.equal(await viewsOf(this._db, this.lastPost.id), this.viewsBefore + Number(n));
	await this._page.reload();
	await this._page.waitForSelector('html[data-ready]');
	await card(this._page, this.lastText).locator(`[data-views][aria-label="${this.viewsBefore + Number(n)} view"]`).waitFor();
});
When('I look at my own post', async function () {
	this.lastText = 'My own little update';
	this.lastPost = await createPost(await this.db(), { actorId: this.me.id, content: this.lastText });
	const page = await openAs(this, '/feed');
	await card(page, this.lastText).waitFor();
	await new Promise((r) => setTimeout(r, 1200));
	await page.reload();
	await page.waitForSelector('html[data-ready]');
	await new Promise((r) => setTimeout(r, 1200));
});
Then("its view count doesn't change", async function () {
	// Even if the page asked, the server wouldn't count the poster's own look
	await recordViews(this._db, { viewerId: this.me.id, postIds: [this.lastPost.id] });
	assert.equal(await viewsOf(this._db, this.lastPost.id), 0);
	await card(this._page, this.lastText).locator('[data-views][aria-label="0 views"]').waitFor();
});

// ── Fulfilled needs ──
Given('I posted a need', async function () {
	this.lastText = 'Need a ride to the airport Friday';
	this.lastPost = await createPost(await this.db(), { actorId: this.me.id, type: 'need', content: this.lastText });
});
Given('the church posted a need', async function () {
	const church = this.myOrg;
	this.lastText = 'Grace needs volunteers for the food pantry';
	this.lastPost = await createPost(this._db, { actorId: church.adminId, as: { type: church.kind, id: church.id }, type: 'need', content: this.lastText });
});
Given(/^(?!I )(\w+) posted a need$/, async function (name) {
	const them = await this.person(name);
	this.lastText = `${them.name} needs help moving a couch`;
	this.lastPost = await createPost(await this.db(), { actorId: them.id, type: 'need', content: this.lastText });
});
When(/^I tick "Need fulfilled"(?: on it)?$/, async function () {
	const page = await openAs(this, '/feed');
	await card(page, this.lastText).getByRole('checkbox', { name: /Need fulfilled/ }).check();
	await card(page, this.lastText).locator('[data-badge-fulfilled]').waitFor();
});
Then('everyone sees the need as fulfilled', async function () {
	const other = await this.browserAs(await this.person('Marcus'));
	await other.goto('/feed');
	await other.waitForSelector('html[data-ready]');
	await card(other, this.lastText).locator('[data-badge-fulfilled]').filter({ hasText: '✓ Need fulfilled' }).waitFor();
	assert.equal(await card(other, this.lastText).getByRole('checkbox').count(), 0);
});
Then('the need shows as fulfilled', async function () {
	await card(this._page, this.lastText).locator('[data-badge-fulfilled]').waitFor();
	assert.ok((await this._db.query(`select fulfilled_at from posts where id = $1`, [this.lastPost.id])).rows[0].fulfilled_at);
});
Then("I can't mark it fulfilled", async function () {
	const page = await openAs(this, '/feed');
	await card(page, this.lastText).waitFor();
	assert.equal(await card(page, this.lastText).getByRole('checkbox', { name: /Need fulfilled/ }).count(), 0);
	await assert.rejects(markFulfilled(this._db, { postId: this.lastPost.id, actorId: this.me.id }), /Only the person who posted/);
	assert.equal((await this._db.query(`select fulfilled_at from posts where id = $1`, [this.lastPost.id])).rows[0].fulfilled_at, null);
});

// ── The prototype's simulated replies (not part of the real app) ──
When('I post a need for {string}', function (_what) {
	return 'pending'; // the prototype fakes a reply from a matching member; the real app waits for real people
});
Then('about 6 seconds later a member who offers home repair comments on it', function () {
	return 'pending';
});
