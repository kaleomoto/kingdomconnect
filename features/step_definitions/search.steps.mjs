// File 12: getting around — the bottom bar, the Discover and Me hubs, search ranked by nearness, places on the
// built-in map and wallet addresses on the Chain. Everything runs in a real browser; distances are checked
// against the same map module the server uses.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { createPost } from '../../src/lib/server/posts.js';
import { setLocation, setOrgLocation } from '../../src/lib/server/match.js';
import { addItem } from '../../src/lib/server/storefronts.js';
import { claimChurch, listChurch } from '../../src/lib/server/churches.js';
import { reviewCounts } from '../../src/lib/server/admin.js';
import { distanceFrom, formatDistance, resolvePlace } from '../../src/lib/geo.js';

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const main = (page) => page.getByRole('main');
async function place(world, org, city, region, country) {
	if (city || region || country) await setOrgLocation(world._db, org.id, { city, region, country });
	return org;
}
/** Every link here opens a real page (not an error) */
async function opens(world, hrefs) {
	for (const href of hrefs) {
		const res = await world._page.goto(href);
		assert.ok(res?.ok(), `${href} opened with ${res?.status()}`);
		await world._page.locator('main h1').first().waitFor();
	}
}
async function search(world, { q = '', near = '', only = '' }) {
	const page = await openAs(world, `/search${only ? `?only=${only}` : ''}`);
	await main(page).getByLabel('Search', { exact: true }).fill(q);
	await main(page).getByLabel('Near', { exact: true }).fill(near);
	await Promise.all([page.waitForURL(/\/search\?/), main(page).getByRole('button', { name: 'Search' }).click()]);
	await page.waitForSelector('html[data-ready]');
	return page;
}
const titles = (page, kind) => page.locator(`[data-results="${kind}"] [data-result]`).evaluateAll((els) => els.map((e) => e.dataset.title));
const distances = (page) => page.locator('[data-result] [data-distance]').allInnerTexts();
/** "Here" 0, "< 1 mi" 0.5, "≈ 1,234 km" 1234 */
const miles = (t) => (t === 'Here' ? 0 : t.includes('< 1') ? 0.5 : Number(t.replace(/[^\d.]/g, '')));

Given('my profile says I live in Honolulu, HI, US', async function () {
	await setLocation(await this.db(), this.me.id, { city: 'Honolulu', region: 'HI', country: 'US' });
});

// ── The bottom bar and the hubs ──

Then('the bottom bar has {string}, {string}, {string}, {string} and {string}', async function (a, b, c, d, e) {
	const names = [a, b, c, d, e];
	const page = await openAs(this, '/feed');
	const links = page.locator('nav[aria-label="Bottom"] a');
	assert.deepEqual((await links.allInnerTexts()).map((t) => t.replace(/^\S+\s*/u, '').trim()), names);
	for (const n of names) await page.locator('nav[aria-label="Bottom"]').getByRole('link', { name: n, exact: true }).waitFor();
	// It stays on screen at the bottom
	const box = await page.locator('nav[aria-label="Bottom"]').boundingBox();
	assert.ok(box && Math.abs(box.y + box.height - page.viewportSize().height) < 2, 'the bar sits at the bottom of the screen');
});

When('I open Discover', async function () {
	const page = await openAs(this, '/feed');
	await page.locator('nav[aria-label="Bottom"]').getByRole('link', { name: 'Discover', exact: true }).click();
	await page.waitForURL('**/discover');
});
Then('I can open search, {string}, {string}, {string} and {string}', async function (a, b, c, d) {
	const names = [a, b, c, d];
	const m = main(this._page);
	const hrefs = [await m.getByRole('link', { name: '🔍 Search' }).getAttribute('href')];
	for (const n of names) hrefs.push(await m.getByRole('link', { name: new RegExp(`^${n}`, 'u') }).getAttribute('href'));
	assert.deepEqual(hrefs, ['/search', '/search?only=churches', '/business', '/calendar', '/match']);
	await opens(this, hrefs);
});

When('I open Me', async function () {
	const page = await openAs(this, '/feed');
	await page.locator('nav[aria-label="Bottom"]').getByRole('link', { name: 'Me', exact: true }).click();
	await page.waitForURL('**/me');
	await page.getByRole('heading', { name: 'Me', exact: true }).waitFor();
});
Then('I can open my profile, {string}, {string}, {string}, {string} and {string}', async function (a, b, c, d, e) {
	const names = [a, b, c, d, e];
	const m = main(this._page);
	const hrefs = [await m.getByRole('link', { name: new RegExp(`@${this.me.handle}\\.tru`) }).getAttribute('href')];
	for (const n of names) hrefs.push(await m.getByRole('link', { name: new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u') }).getAttribute('href'));
	assert.deepEqual(hrefs, [`/u/${this.me.handle}`, '/wallet', '/projectpool', '/market', '/chain', '/help']);
	assert.equal(await m.getByText('🛡 Admin').count(), 0, 'members who are not admins see no Admin');
	await opens(this, hrefs);
});
Then('I also see {string} with how many items are waiting for review', async function (label) {
	// Two church claims wait; Me is opened again to see them
	const db = this._db;
	for (const name of ['Aloha Chapel', 'Kona Fellowship']) {
		const id = await listChurch(db, { name, handle: name.toLowerCase().replace(/\s+/g, '') });
		await claimChurch(db, { meId: (await this.person('Marcus')).id, orgId: id, website: 'example.org' });
	}
	const n = (await reviewCounts(db)).total;
	assert.equal(n, 2);
	const page = await openAs(this, '/me');
	const tile = main(page).getByRole('link', { name: new RegExp(`^${label}`, 'u') });
	assert.equal(await tile.getAttribute('data-admin-count'), String(n));
	assert.match(await tile.innerText(), /2 items wait for review/);
	await tile.click();
	await page.waitForURL('**/admin');
	await page.getByRole('heading', { name: '🛡 Admin' }).waitFor();
});

When('I tap 🔔 in the header', async function () {
	const page = await openAs(this, '/feed');
	await page.locator('header nav[aria-label="Main"]').getByRole('link', { name: /^Activity/ }).click();
});
Then('{string} opens', async function (heading) {
	await this._page.waitForURL('**/activity');
	await this._page.getByRole('heading', { name: heading }).waitFor();
});

Given('I\'m on a church page opened from Discover', async function () {
	const church = await place(this, await this.org('Harbor Light Chapel'), 'Honolulu', 'HI', 'US');
	const page = await openAs(this, '/discover');
	await main(page).getByRole('link', { name: /^⛪ Churches/u }).click();
	await page.waitForURL('**/search?only=churches');
	await main(page).getByRole('link', { name: /Harbor Light Chapel/ }).click();
	await page.waitForURL(`**/org/${church.handle}`);
	// The church page is part of Discover
	assert.equal(await page.locator('nav[aria-label="Bottom"] a[aria-current="page"]').innerText().then((t) => t.includes('Discover')), true);
});
When('I tap {string} in the bottom bar', async function (name) {
	await this._page.locator('nav[aria-label="Bottom"]').getByRole('link', { name, exact: true }).click();
});
Then('I\'m back on the main Discover page', async function () {
	await this._page.waitForURL(/\/discover$/);
	await this._page.getByRole('heading', { name: 'Discover', exact: true }).waitFor();
});

Given('I scrolled far down the feed', async function () {
	const marcus = await this.person('Marcus');
	for (let i = 1; i <= 30; i++) await createPost(this._db, { actorId: marcus.id, content: `Morning thought number ${i}: give thanks in all things.` });
	const page = await openAs(this, '/feed');
	await page.evaluate(() => window.scrollTo(0, 2400));
	await page.waitForFunction(() => window.scrollY > 2000);
	this.feedScroll = await page.evaluate(() => window.scrollY);
});
Then('his profile opens at the top', async function () {
	const page = this._page;
	await page.waitForURL(`**/u/${this.them.handle}`);
	assert.equal(await page.evaluate(() => window.scrollY), 0);
});
const backToFeed = async (world) => {
	const page = world._page;
	await page.goBack();
	await page.waitForURL(/\/feed$/);
	await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 40, world.feedScroll, { timeout: 5000 });
};
Then('going back returns me to where I was in the feed', async function () {
	await backToFeed(this);
	// The same inside the app: tap his name on a post that's on screen, then go back
	const page = this._page;
	await page.evaluate((handle) => {
		const links = [...document.querySelectorAll(`main a.who[href="/u/${handle}"]`)];
		const onScreen = links.find((a) => { const r = a.getBoundingClientRect(); return r.top > 80 && r.bottom < innerHeight - 100; });
		onScreen.click();
	}, this.them.handle);
	await page.waitForURL(`**/u/${this.them.handle}`);
	await page.waitForSelector('[data-profile]');
	assert.equal(await page.evaluate(() => window.scrollY), 0, 'the profile opens at the top');
	await backToFeed(this);
});

// ── One search across everything ──

When('I search {string}', async function (q) {
	this.query = q;
	await search(this, { q });
});

Given('matches exist {}', async function (where) {
	// One church per distance band, so each band's place in the order can be checked
	const bands = {
		'in Honolulu, HI': ['Rankmatch Honolulu Chapel', 'Honolulu', 'HI', 'US'],
		'elsewhere in Hawaii': ['Rankmatch Hilo Chapel', 'Hilo', 'HI', 'US'],
		'elsewhere in the United States': ['Rankmatch Billings Chapel', 'Billings', 'MT', 'US'],
		'in other countries or unknown': ['Rankmatch Nairobi Chapel', 'Nairobi', null, 'KE']
	};
	assert.ok(bands[where], `no band called ${where}`);
	// Created in a scrambled order, so the order on screen comes from the ranking
	for (const key of ['in other countries or unknown', 'elsewhere in Hawaii', 'in Honolulu, HI', 'elsewhere in the United States']) {
		const [name, city, region, country] = bands[key];
		await place(this, await this.org(name), city, region, country);
	}
	await this.org('Rankmatch Unplaced Chapel'); // no location at all
	this.expected = bands[where][0];
	await search(this, { q: 'Rankmatch' });
});
Then(/^they rank (first|second|third|last)$/, async function (rank) {
	const list = await titles(this._page, 'churches');
	assert.equal(list.length, 5);
	const at = list.indexOf(this.expected);
	if (rank === 'last') {
		assert.ok(at >= 3, `${this.expected} is in the last band: ${list.join(', ')}`);
		assert.ok(list.indexOf('Rankmatch Unplaced Chapel') >= 3, 'unknown places rank last too');
	} else assert.equal(at, ['first', 'second', 'third'].indexOf(rank), list.join(', '));
});

Then('I see matching people, churches, businesses, items and posts', async function () {
	// Made after the search page first opened, so search again to see them
	const db = this._db;
	await this.person('Repairman Joe', 'repairjoe');
	await place(this, await this.org('Repair Cafe Chapel'), 'Honolulu', 'HI', 'US');
	const shop = await place(this, await this.org('Island Bike Repair'), 'Kailua', 'HI', 'US');
	await addItem(db, { actorId: shop.adminId, orgId: shop.id, name: 'Flat tire repair', prices: { USD: 1500n, TRUG: null, TRUT: null, TRUC: null } });
	await createPost(db, { actorId: (await this.person('Marcus')).id, content: 'Who can help repair a fence this Saturday?' });
	const page = await search(this, { q: this.query });
	const want = { people: 'Repairman Joe', churches: 'Repair Cafe Chapel', businesses: 'Island Bike Repair', items: 'Flat tire repair', posts: 'Who can help repair a fence this Saturday?' };
	for (const [kind, title] of Object.entries(want)) assert.ok((await titles(page, kind)).includes(title), `${kind}: ${title}`);
});

When('I open search without typing', async function () {
	await place(this, await this.org('Makiki Chapel'), 'Honolulu', 'HI', 'US');
	await place(this, await this.org('Billings Fellowship'), 'Billings', 'MT', 'US');
	await openAs(this, '/search');
});
Then('I see a {string} section', async function (name) {
	const page = this._page;
	await page.getByRole('heading', { name: new RegExp(name) }).waitFor();
	// Only what is in my city or state
	assert.deepEqual(await titles(page, 'churches'), ['Makiki Chapel']);
});

Given('my profile has no city or state', async function () {
	await this._db.query(`update accounts set city = null, region = null, country = null where id = $1`, [this.me.id]);
});
When('I open search', async function () {
	await openAs(this, '/search');
});

Then('I see {string} and {string}', async function (a, b) {
	const box = this._page.locator('[data-no-results]');
	await box.getByText(a, { exact: true }).waitFor();
	await box.getByText(b, { exact: true }).waitFor();
});

Then('Marcus isn\'t in the results', async function () {
	const marcus = this.blockedOne;
	// Marcus has a post that mentions him, and Priya has the same first name in hers, to be sure search works
	await createPost(this._db, { actorId: marcus.id, content: 'Marcus here, sharing a verse today.' });
	await createPost(this._db, { actorId: (await this.person('Priya')).id, content: 'Thank you Marcus for the ride!' });
	const page = await search(this, { q: 'Marcus' });
	assert.deepEqual(await titles(page, 'people'), []);
	assert.deepEqual(await titles(page, 'posts'), ['Thank you Marcus for the ride!']);
	assert.equal(await page.locator(`main a[href="/u/${marcus.handle}"]`).count(), 0);
});

// ── Places on the built-in map ──

const MAP_CHURCHES = [
	['Kaimuki Chapel', 'Honolulu', 'HI', 'US'], ['Hilo Bay Chapel', 'Hilo', 'HI', 'US'],
	['Rimrock Chapel', 'Billings', 'MT', 'US'], ['Clark Fork Fellowship', 'Missoula', 'MT', 'US'],
	['Queen Street Chapel', 'Toronto', 'ON', 'CA'], ['Upendo Chapel', 'Nairobi', null, 'KE'],
	['Coast Fellowship', 'Mombasa', null, 'KE'], ['Thames Fellowship', 'London', 'ENG', 'GB']
];
async function mapChurches(world) {
	for (const [name, city, region, country] of MAP_CHURCHES) await place(world, await world.org(name), city, region, country);
}
const NEAREST = { 'Honolulu, HI': ['Kaimuki Chapel', 'Honolulu, HI'], 'Billings, MT': ['Rimrock Chapel', 'Billings, MT'], 'Honolulu, HI (ZIP code)': ['Kaimuki Chapel', '96813 · Honolulu, HI'], 'Toronto, ON': ['Queen Street Chapel', 'M5V 2T6 · Toronto, ON, Canada'], 'Kenya\'s main city': ['Upendo Chapel', 'Kenya'] };

When('I search for churches near {string}', async function (near) {
	await mapChurches(this);
	await search(this, { near, only: 'churches' });
});
Then(/^results are sorted by distance from (.+)$/, async function (point) {
	const page = this._page;
	const [nearest, label] = NEAREST[point];
	assert.equal(await page.locator('[data-near]').getAttribute('data-near'), label);
	const list = await titles(page, 'churches');
	assert.equal(list[0], nearest);
	const miles_ = (await distances(page)).map(miles);
	assert.deepEqual(miles_, [...miles_].sort((a, b) => a - b), `in order of distance: ${miles_.join(', ')}`);
	if (point === 'Kenya\'s main city') assert.deepEqual(list, ['Upendo Chapel', 'Coast Fellowship'], 'a country lists what is inside it');
	else assert.equal(list.length, MAP_CHURCHES.length);
});

When('I search near a small town that isn\'t on the built-in map', async function () {
	await mapChurches(this);
	this.town = 'Lame Deer, MT';
	await search(this, { near: this.town, only: 'churches' });
});
Then('distances are measured from its state\'s center', async function () {
	const page = this._page;
	assert.match(await page.locator('[data-near]').innerText(), /Lame Deer, MT.*\(approximate\)/);
	const from = resolvePlace(this.town);
	assert.equal(from.approx, true);
	const row = page.locator('[data-result][data-title="Rimrock Chapel"] [data-distance]');
	assert.equal(await row.innerText(), formatDistance(distanceFrom(from, { city: 'Billings', region: 'MT', country: 'US' }), 'mi'));
});
Then('they are shown as approximate with {string}', async function (mark) {
	const all = await distances(this._page);
	assert.equal(all.length, MAP_CHURCHES.length);
	for (const d of all) assert.ok(d.startsWith(mark), d);
});

When('I search churches for {string}', async function (near) {
	await mapChurches(this);
	await search(this, { near, only: 'churches' });
});
Then('I see the churches located in Montana', async function () {
	assert.deepEqual((await titles(this._page, 'churches')).sort(), ['Clark Fork Fellowship', 'Rimrock Chapel']);
});

// ── Wallet addresses on the Chain ──

When('I search the Chain for {string}', async function (address) {
	this.walletOf = await this.person('Marcus');
	await this._db.query(`update accounts set wallet_address = 'k7q2m9x4p1z8w3n5r' where id = $1`, [this.walletOf.id]);
	// The Chain is open only to members verified in a state where trading is on (file 17)
	await this._db.query(`update accounts set id_verified = true, trading_open = true, id_country = 'US', id_region = 'MT' where id = $1`, [this.me.id]);
	const page = await openAs(this, '/chain');
	await page.getByLabel('Wallet address').fill(address);
	await Promise.all([page.waitForURL(/\/chain\?q=/), page.getByRole('button', { name: 'Find' }).click()]);
});
Then('I find the same member', async function () {
	const hit = this._page.locator('[data-wallet-owner]');
	assert.equal(await hit.getAttribute('data-wallet-owner'), this.walletOf.name);
	assert.equal(await hit.getAttribute('href'), `/u/${this.walletOf.handle}`);
	await this._page.getByText('TRUc-k7q2m9x4p1z8w3n5r').waitFor();
});
