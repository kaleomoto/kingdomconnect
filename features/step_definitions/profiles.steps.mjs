// File 02: Profiles, Supporters and Supporting, and file 01's profile setup after joining.
// Pages run in a real browser; who supports whom is also checked on the server.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { block, blockCount, isBlocked, REPORT_SENT } from '../../src/lib/server/safety.js';
import { openDirect, sendMessage } from '../../src/lib/server/messages.js';
import { createPost, lovePost } from '../../src/lib/server/posts.js';
import { payDailyGrants } from '../../src/lib/server/money.js';
import { setItems, setLocation } from '../../src/lib/server/match.js';
import {
	addSupport, churchMembers, churchesOf, jpegSize, photoBytes, pinAt, profileByHandle, setChurches, setPhoto, stopSupporting, supportList, supportersOf, updateProfile
} from '../../src/lib/server/profiles.js';
import { CHURCH_MAX, PIN_MAX } from '../../src/lib/profile-rules.js';
import { FEED_TABS } from '../../src/lib/feed-rules.js';

const HONOLULU = { city: 'Honolulu', region: 'HI', country: 'US' };

// ── Helpers ──
/** The browser, signed in as someone (me unless told otherwise) */
async function signedIn(world, who = world.me) {
	const page = await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	return page;
}
async function openAs(world, path, who = world.me) {
	await signedIn(world, who);
	return world.open(path);
}
/** A JPEG drawn in the browser: a red square in the middle, blue bands on the long sides */
async function pictureBytes(page, width, height, type = 'image/jpeg') {
	const b64 = await page.evaluate(async ({ width, height, type }) => {
		const c = document.createElement('canvas');
		c.width = width; c.height = height;
		const g = c.getContext('2d');
		g.fillStyle = '#1d4ed8'; g.fillRect(0, 0, width, height);
		const side = Math.min(width, height);
		g.fillStyle = '#dc2626'; g.fillRect((width - side) / 2, (height - side) / 2, side, side);
		const blob = await new Promise((r) => c.toBlob(r, type, 0.9));
		const bytes = new Uint8Array(await blob.arrayBuffer());
		let s = ''; for (const x of bytes) s += String.fromCharCode(x);
		return btoa(s);
	}, { width, height, type });
	return Buffer.from(b64, 'base64');
}
/** Someone with a post, a photo, a church, a place and a bio, as a profile would show them */
async function fullPerson(world, name) {
	const db = await world.db();
	const p = await world.person(name);
	if (p.full) return p;
	const page = await world.page();
	if (page.url() === 'about:blank') await world.open('/');
	await setPhoto(db, p.id, new Uint8Array(await pictureBytes(page, 200, 200)));
	const church = await world.org('Grace Community Church');
	await updateProfile(db, p.id, { name: p.name, handle: p.handle, bio: 'Carpenter, dad of two, and I love fixing things for neighbors.', jobTitle: 'Carpenter', website: 'marcus.example', ...HONOLULU, timeZone: 'auto', churchIds: [church.id] });
	await createPost(db, { actorId: p.id, content: `Thankful for this community! (${name})` });
	p.full = true;
	return p;
}
async function supportByLove(world, from, author) {
	const db = await world.db();
	await payDailyGrants(db, from.id);
	const post = await createPost(db, { actorId: author.id, content: `Post by ${author.name} ${Math.random().toString(36).slice(2, 7)}` });
	await lovePost(db, { actorId: from.id, postId: post.id, amount: 1n });
}
const rowFor = (page, handle) => page.locator(`[data-support-row="${handle}"]`);
async function openRowOptions(page, name) {
	await page.getByRole('button', { name: `Options for ${name}` }).click();
	return page.locator('li.editor');
}
async function stopSupportingInBrowser(world, other) {
	const page = await openAs(world, `/u/${world.me.handle}/supporting`);
	const editor = await openRowOptions(page, other.name);
	await editor.getByRole('button', { name: 'Stop supporting' }).click();
	await rowFor(page, other.handle).waitFor({ state: 'detached' });
}
async function churchSearchPick(page, name) {
	const search = page.getByLabel('Find your church');
	await search.fill(name);
	await page.locator('.menu .opt:not(.make)').filter({ hasText: name }).first().click();
	await page.locator('[data-church-slot]').filter({ hasText: name }).waitFor();
}

// ── A profile at a glance ──
When(/^I open (\w+)'s profile$/, async function (name) {
	this.them = await fullPerson(this, name);
	await openAs(this, `/u/${this.them.handle}`);
});
When('I open my own profile', async function () {
	await openAs(this, `/u/${this.me.handle}`);
});
Then('I see his photo, his Posts, Supporters and Supporting counts', async function () {
	const page = this._page;
	assert.match(await page.locator('[data-profile] .photo img[data-photo]').getAttribute('src'), new RegExp(`^/photo/${this.them.id}\\?v=\\d+$`));
	for (const label of ['Posts', 'Supporters', 'Supporting']) await page.locator(`[data-profile-count="${label}"]`).filter({ hasText: label }).waitFor();
	assert.equal((await page.locator('[data-profile-count="Posts"] strong').innerText()).trim(), '1');
});
Then(/^his name, "([^"]+)", his church and place, and his bio$/, async function (handle) {
	const page = this._page;
	assert.equal((await page.locator('[data-profile] h1').innerText()).trim(), this.them.name);
	assert.equal((await page.locator('[data-profile] p.handle').innerText()).trim(), handle);
	const where = await page.locator('[data-profile-where]').innerText();
	assert.match(where, /Grace Community Church/);
	assert.match(where, /Honolulu, HI/);
	assert.match(await page.locator('[data-profile-bio]').innerText(), /love fixing things/);
});
Then(/^(?:I see )?the buttons "([^"]+)" and "([^"]+)"$/, async function (a, b) {
	for (const name of [a, b]) {
		const el = this._page.locator('[data-profile]').getByRole('button', { name, exact: true }).or(this._page.locator('[data-profile]').getByRole('link', { name, exact: true }));
		await el.first().waitFor();
	}
});
Then('the sections Posts, Offers, Needs and Testimonials', async function () {
	const tabs = await this._page.getByRole('tablist', { name: 'Profile sections' }).getByRole('tab').allInnerTexts();
	assert.deepEqual(tabs.map((t) => t.trim()), ['Posts', 'Offers', 'Needs', 'Testimonials']);
});
Then('a summary of my wallet', async function () {
	const w = await this._page.locator('[data-profile-wallet]').innerText();
	for (const unit of ['TRUgv', 'TRUtyu', 'TRUcys']) assert.match(w, new RegExp(unit));
	assert.equal(await this._page.locator('[data-profile-wallet]').getAttribute('href'), '/wallet');
});
Given(/^(\w+) lists "([^"]+)" as one of his (offers|needs)$/, async function (name, item, list) {
	this.them = await this.person(name);
	await setItems(await this.db(), { actorId: this.them.id, kind: list === 'offers' ? 'offer' : 'need', items: [item] });
});
When(/^I open his (offers|needs) section$/, async function (list) {
	const page = await openAs(this, `/u/${this.them.handle}`);
	await page.getByRole('tab', { name: list === 'offers' ? 'Offers' : 'Needs' }).click();
	await page.locator(`[role="tabpanel"][data-tab="${list}"]`).waitFor();
});
Then(/^the "([^"]+)" row offers the action "([^"]+)"$/, async function (item, action) {
	const row = this._page.locator('[data-profile-item]').filter({ hasText: item });
	// The action opens a Connect chat with them
	const link = row.getByRole('link', { name: action, exact: true });
	await link.waitFor();
	assert.equal(await link.getAttribute('href'), `/connect/to/${this.them.handle}`);
});

// ── Editing ──
When('I open "Edit profile"', async function () {
	const page = await openAs(this, `/u/${this.me.handle}`);
	await page.getByRole('link', { name: 'Edit profile' }).click();
	await page.waitForURL(/\/profile\/edit$/);
	await page.waitForSelector('html[data-ready]');
});
When('I change my name, username, bio, job title, website, churches, city, state, country and time zone', async function () {
	const page = this._page;
	const grace = await this.org('Grace Community Church');
	const kaimuki = await this.org('Kaimuki Christian Church');
	this.edited = { name: 'Kaleo Kahale', handle: 'kaleo_k', bio: 'Builder and worship leader. 🙏', job: 'Contractor', website: 'kaleo.example', churches: [grace.name, kaimuki.name] };
	await page.getByLabel('Your name').fill(this.edited.name);
	await page.getByLabel('Username').fill(this.edited.handle);
	await page.locator('[data-handle-state="free"]').waitFor();
	await page.getByLabel('Bio').fill(this.edited.bio);
	await page.getByLabel('Job title').fill(this.edited.job);
	await page.getByLabel('Website').fill(`https://${this.edited.website}/`);
	await page.getByLabel('Country').selectOption('US');
	await page.getByLabel('State or region').selectOption('HI');
	await page.getByLabel('City').fill('Kailua');
	await page.getByLabel('Time zone').selectOption('Pacific/Honolulu');
	for (const c of this.edited.churches) await churchSearchPick(page, c);
	this.acted = true;
});
When('I tap "Save Profile"', async function () {
	await this._page.getByRole('button', { name: 'Save Profile' }).click();
	await this._page.waitForURL(/\/u\/[a-z0-9_]+\?saved=1$/);
	await this._page.waitForSelector('html[data-ready]');
});
Then('my profile shows the new details', async function () {
	const page = this._page, e = this.edited;
	assert.equal(new URL(page.url()).pathname, `/u/${e.handle}`);
	assert.equal((await page.locator('[data-profile] h1').innerText()).trim(), e.name);
	assert.equal((await page.locator('[data-profile] p.handle').innerText()).trim(), `@${e.handle}.tru`);
	assert.equal((await page.locator('[data-profile-bio]').innerText()).trim(), e.bio);
	assert.equal((await page.locator('[data-profile-job]').innerText()).trim(), e.job);
	assert.equal(await page.locator('[data-profile-website]').getAttribute('href'), `https://${e.website}`);
	const where = await page.locator('[data-profile-where]').innerText();
	for (const c of e.churches) assert.match(where, new RegExp(c));
	assert.match(where, /Kailua, HI/);
	const p = await profileByHandle(this._db, e.handle, this.me.id);
	assert.equal(p.timeZone, 'Pacific/Honolulu');
	await page.locator('nav[aria-label="Main"]').getByRole('link', { name: `@${e.handle}` }).waitFor();
});
When('I add churches in Edit profile', async function () {
	this.churches = [];
	for (let i = 1; i <= CHURCH_MAX + 1; i++) this.churches.push(await this.org(`Test Church ${String(i).padStart(2, '0')}`));
	const page = await openAs(this, '/profile/edit');
	for (const c of this.churches.slice(0, CHURCH_MAX)) await churchSearchPick(page, c.name);
});
Then(/^I can fill at most (\d+) church slots$/, async function (max) {
	const page = this._page;
	assert.equal(await page.locator('[data-church-slot]').count(), Number(max));
	await page.locator('[data-church-full]').waitFor();
	assert.equal(await page.getByLabel('Find your church').count(), 0);
	await assert.rejects(updateProfile(this._db, this.me.id, { name: this.me.name, handle: this.me.handle, churchIds: this.churches.map((c) => c.id) }), (e) => e.code === 'churches');
});
When('I put a filtered word in my bio', async function () {
	const page = await openAs(this, '/profile/edit');
	await page.getByLabel('Bio').fill('Honestly this is bullshit');
});
Then('I see a note asking me to reword it', async function () {
	await this._page.locator('[data-filter-note]').filter({ hasText: /reword/ }).waitFor();
});
Then(/^"([^"]+)" is disabled$/, async function (name) {
	const button = this._page.getByRole('button', { name, exact: true });
	await button.waitFor();
	assert.equal(await button.isDisabled(), true);
});
When('I change my username to one another account uses', async function () {
	const other = await this.person('Priya');
	const page = await openAs(this, '/profile/edit');
	await page.getByLabel('Username').fill(other.handle);
	await page.locator('[data-handle-state="taken"]').waitFor();
});
When('I upload a rectangular photo', async function () {
	const page = await openAs(this, '/profile/edit');
	const png = await pictureBytes(page, 360, 200, 'image/png');
	await page.locator('#photo-pick').setInputFiles({ name: 'beach.png', mimeType: 'image/png', buffer: png });
	await page.getByRole('status').filter({ hasText: 'Photo saved' }).waitFor();
	this.acted = true;
});
Then('it is cropped to a centered square', async function () {
	const bytes = await photoBytes(this._db, this.me.id);
	const size = jpegSize(bytes);
	assert.equal(size.width, size.height);
	// Only the red middle square is left: every corner is red, none of the blue bands
	const corners = await this._page.evaluate(async (src) => {
		const img = await createImageBitmap(await (await fetch(src)).blob());
		const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
		const g = c.getContext('2d'); g.drawImage(img, 0, 0);
		return [[2, 2], [img.width - 3, 2], [2, img.height - 3], [img.width - 3, img.height - 3]].map(([x, y]) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]);
	}, (await profileByHandle(this._db, this.me.handle, this.me.id)).photo);
	for (const [r, g, b] of corners) assert.ok(r > 180 && g < 90 && b < 90, `corner is ${r},${g},${b}, not red`);
});
Then("it appears on my profile, my posts and my churches' member lists", async function () {
	const db = this._db;
	const photo = (await profileByHandle(db, this.me.handle, this.me.id)).photo;
	let page = await openAs(this, `/u/${this.me.handle}`);
	assert.equal(await page.locator('[data-profile] .photo img').getAttribute('src'), photo);
	await createPost(db, { actorId: this.me.id, content: 'My first post with a photo' });
	page = await this.open('/feed');
	assert.equal(await page.locator('article.post').filter({ hasText: 'My first post with a photo' }).locator('img[data-photo]').getAttribute('src'), photo);
	const church = await this.org('Grace Community Church');
	await db.transaction((q) => setChurches(q, this.me.id, [church.id]));
	assert.equal((await churchMembers(db, church.id)).find((m) => m.id === this.me.id).photo, photo);
});
Given(/^my time zone setting is "([^"]+)"$/, async function (tz) {
	await (await this.db()).query(`update accounts set time_zone = $2 where id = $1`, [this.me.id, tz]);
});
When(/^my profile says I live in ([^,]+), (\w\w)$/, async function (city, region) {
	await setLocation(await this.db(), this.me.id, { city, region, country: 'US' });
});
Then('other people see my message times in Hawaii time', async function () {
	const p = await profileByHandle(this._db, this.me.handle, null);
	assert.equal(p.zone, 'Pacific/Honolulu'); // the zone others see, worked out from my profile
	// Marcus, in Los Angeles, reads a message I sent at 10:00 AM my time: mine first, then his
	const marcus = await this.person('Marcus');
	await setLocation(this._db, marcus.id, { city: 'Los Angeles', region: 'CA', country: 'US' });
	this.chatId = await openDirect(this._db, { meId: this.me.id, type: 'person', id: marcus.id });
	const id = await sendMessage(this._db, { chatId: this.chatId, senderId: this.me.id, body: 'Aloha from home' });
	await this._db.query(
		`update messages set sent_at = (date_trunc('day', now() at time zone 'Pacific/Honolulu') + interval '10 hours') at time zone 'Pacific/Honolulu' where id = $1`, [id]);
	const page = await this.browserAs(marcus);
	await page.goto(`/connect/${this.chatId}`);
	await page.waitForSelector('html[data-ready]');
	const time = page.locator('.msg').filter({ hasText: 'Aloha from home' }).locator('[data-message-time]');
	assert.equal((await time.innerText()).trim(), '10:00 AM > 12:00 PM');
	this.marcus = marcus;
});
Then("travelling with my phone doesn't change what they see", async function () {
	// I write from a phone set to Tokyo time; Marcus still sees my side of the clock in Hawaii time
	const mine = await this.browserAs(this.me, { timezoneId: 'Asia/Tokyo' });
	await mine.goto(`/connect/${this.chatId}`);
	await mine.waitForSelector('html[data-ready]');
	assert.equal(await mine.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone), 'Asia/Tokyo');
	await mine.getByLabel('Message', { exact: true }).fill('Landed in Tokyo!');
	await mine.getByLabel('Message', { exact: true }).press('Enter');
	await mine.locator('.msg.mine').filter({ hasText: 'Landed in Tokyo!' }).waitFor();
	const page = await this.browserAs(this.marcus);
	await page.goto(`/connect/${this.chatId}`);
	await page.waitForSelector('html[data-ready]');
	const shown = (await page.locator('.msg').filter({ hasText: 'Landed in Tokyo!' }).locator('[data-message-time]').innerText()).trim();
	const sentAt = (await this._db.query(`select sent_at from messages where body = 'Landed in Tokyo!'`)).rows[0].sent_at;
	const clock = (tz) => new Date(sentAt).toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
	assert.equal(shown, `${clock('Pacific/Honolulu')} > ${clock('America/Los_Angeles')}`);
	assert.notEqual(clock('Pacific/Honolulu'), clock('Asia/Tokyo'));
});

// ── Sending a love makes you a supporter ──
When(/^I send a love to one of (\w+)'s posts$/, async function (name) {
	this.them = await this.person(name);
	await createPost(await this.db(), { actorId: this.them.id, content: `Prayer for the week (${name})` });
	const page = await openAs(this, `/u/${this.them.handle}`); // signing in pays today's grant
	await page.locator('article.post').first().getByRole('button', { name: 'Love with 1 TRUgv' }).click();
	await page.locator('article.post [data-loved]').filter({ hasText: '1 love' }).waitFor();
	this.acted = true;
});
Then(/^I appear in (\w+)'s Supporters list$/, async function (name) {
	const them = await this.person(name);
	const page = await openAs(this, `/u/${them.handle}/supporters`);
	await rowFor(page, this.me.handle).waitFor();
});
Then(/^(\w+) appears in my Supporting list$/, async function (name) {
	const them = await this.person(name);
	const page = await openAs(this, `/u/${this.me.handle}/supporting`);
	await rowFor(page, them.handle).waitFor();
});
When(/^I send a love to a post by "([^"]+)"$/, async function (orgName) {
	const db = await this.db();
	this.church = await this.org(orgName);
	const { rows } = await db.query(`insert into posts (author_type, author_id, actor_id, type, content) values ($1, $2, $3, 'post', 'Sunday service at 10am — all welcome!') returning id`, [this.church.kind, this.church.id, this.church.adminId]);
	await payDailyGrants(db, this.me.id);
	await lovePost(db, { actorId: this.me.id, postId: rows[0].id, amount: 1n });
	this.acted = true;
});
Then("I appear in the church's Supporters list", async function () {
	assert.ok((await supportersOf(this._db, 'church', this.church.id)).some((s) => s.id === this.me.id));
	const page = await openAs(this, `/u/${this.me.handle}/supporting`);
	await rowFor(page, this.church.handle).filter({ hasText: 'Church' }).waitFor();
});
Given(/^I support (\w+)$/, async function (name) {
	this.them = await this.person(name);
	await supportByLove(this, this.me, this.them);
});
When(/^I stop supporting (\w+)$/, async function (name) {
	this.them = await this.person(name);
	await stopSupportingInBrowser(this, this.them);
	this.acted = true;
});
Then('I no longer appear in his Supporters list', async function () {
	const page = await openAs(this, `/u/${this.them.handle}/supporters`);
	await page.locator('[data-support-list="supporters"]').waitFor();
	assert.equal(await rowFor(page, this.me.handle).count(), 0);
});
Then(/^(\w+) has no way to remove me himself$/, async function (name) {
	const them = await this.person(name);
	await supportByLove(this, this.me, them); // I support him again
	// On his own Supporters list he can feature me, but there's nothing to remove me with
	const page = await openAs(this, `/u/${them.handle}/supporters`, them);
	const editor = await openRowOptions(page, this.me.name);
	await editor.getByRole('button', { name: 'Pin' }).waitFor();
	assert.equal(await editor.getByRole('button', { name: /Stop supporting|Remove/ }).count(), 0);
	// And the server only ever ends the caller's own support
	await assert.rejects(stopSupporting(this._db, { supporterId: them.id, targetType: 'person', targetId: this.me.id }), (e) => e.code === 'not_supporting');
	assert.ok((await supportersOf(this._db, 'person', them.id)).some((s) => s.id === this.me.id));
});
Given(/^I appear in the Supporters of (\d+) accounts$/, async function (count) {
	this.supported = [];
	for (const name of ['Marcus', 'Priya', 'Rachel'].slice(0, Number(count))) {
		const p = await this.person(name);
		await supportByLove(this, this.me, p);
		this.supported.push(p);
	}
});
Then(/^my Supporting list shows exactly those (\d+) accounts$/, async function (count) {
	const page = await openAs(this, `/u/${this.me.handle}/supporting`);
	const shown = await page.locator('[data-support-row]').evaluateAll((els) => els.map((e) => e.dataset.supportRow));
	assert.equal(shown.length, Number(count));
	assert.deepEqual(shown.sort(), this.supported.map((p) => p.handle).sort());
	assert.equal((await page.locator('h1').innerText()).trim(), `💛 Supporting (${count})`);
});

// ── Featuring accounts in numbered slots ──
Given(/^I have pinned accounts in slots 1 to (\d+) of my Supporting list$/, async function (n) {
	const db = await this.db();
	this.pinnedBefore = [];
	for (let i = 1; i <= Number(n); i++) {
		const p = await this.person(`Friend${i}`, `friend_${i}`);
		await supportByLove(this, this.me, p);
		await pinAt(db, { accountId: this.me.id, list: 'supporting', type: 'person', id: p.id, slot: i });
		this.pinnedBefore.push(p);
	}
});
async function pinInBrowser(world, list, who, slot) {
	const page = await openAs(world, `/u/${world.me.handle}/${list}`);
	const editor = await openRowOptions(page, who.name);
	await editor.getByRole('spinbutton').fill(String(slot));
	await editor.getByRole('button', { name: /^(Pin|Move)$/ }).click();
	await page.locator(`[data-featured] [data-support-row="${who.handle}"][data-slot="${slot}"]`).waitFor();
}
When(/^I pin (\w+) into slot (\d+)$/, async function (name, slot) {
	const p = await this.person(name);
	await supportByLove(this, this.me, p);
	await pinInBrowser(this, 'supporting', p, slot);
	this.acted = true;
});
const slotOf = async (page, handle) => page.locator(`[data-featured] [data-support-row="${handle}"]`).getAttribute('data-slot');
Then(/^(\w+) is in slot (\d+)$/, async function (name, slot) {
	assert.equal(await slotOf(this._page, (await this.person(name)).handle), String(slot));
});
Then(/^the accounts that were in slots (\d+) and (\d+) move to slots (\d+) and (\d+)$/, async function (a, b, c, d) {
	assert.equal(await slotOf(this._page, this.pinnedBefore[Number(a) - 1].handle), String(c));
	assert.equal(await slotOf(this._page, this.pinnedBefore[Number(b) - 1].handle), String(d));
	assert.equal(await slotOf(this._page, this.pinnedBefore[0].handle), '1');
});
When(/^I pin one of my supporters into slot (\d+)$/, async function (slot) {
	const a = await this.person('Priya'), b = await this.person('Rachel');
	await supportByLove(this, a, this.me);
	await supportByLove(this, b, this.me);
	await pinAt(this._db, { accountId: this.me.id, list: 'supporters', type: 'person', id: a.id, slot: 1 });
	this.pinnedSupporter = b;
	await pinInBrowser(this, 'supporters', b, slot);
	this.acted = true;
});
Then('they show first in my featured Supporters', async function () {
	const first = await this._page.locator('[data-featured] [data-support-row]').first().getAttribute('data-support-row');
	assert.equal(first, this.pinnedSupporter.handle);
	assert.equal((await supportList(this._db, this.me.id, 'supporters')).pinned[0].id, this.pinnedSupporter.id);
});
Given(/^I pinned (\w+) in my Supporting list$/, async function (name) {
	const p = await this.person(name);
	await supportByLove(this, this.me, p);
	await pinAt(await this.db(), { accountId: this.me.id, list: 'supporting', type: 'person', id: p.id, slot: 1 });
});
Then(/^(\w+) drops out of my pins$/, async function (name) {
	const p = await this.person(name);
	assert.ok(!(await supportList(this._db, this.me.id, 'supporting')).pinned.some((e) => e.id === p.id));
	assert.equal(await this._page.locator(`[data-featured] [data-support-row="${p.handle}"]`).count(), 0);
	assert.equal((await this._db.query(`select count(*)::int as n from support_pins where account_id = $1`, [this.me.id])).rows[0].n, 0);
});
Given(/^I have pinned (\d+) accounts$/, async function (n) {
	const db = await this.db();
	const ids = Array.from({ length: Number(n) }, () => crypto.randomUUID());
	await db.query(`insert into organizations (id, kind, name) select unnest($1::uuid[]), 'church', 'Pinned church'`, [ids]);
	for (const [i, id] of ids.entries()) {
		await db.query(`insert into supports (supporter_id, target_type, target_id) values ($1, 'church', $2)`, [this.me.id, id]);
		await db.query(`insert into support_pins (account_id, list, slot, pinned_type, pinned_id) values ($1, 'supporting', $2, 'church', $3)`, [this.me.id, i + 1, id]);
	}
	this.extra = await this.person('Marcus');
	await supportByLove(this, this.me, this.extra);
});
Then("I can't pin another one", async function () {
	const page = await openAs(this, `/u/${this.me.handle}/supporting`);
	assert.match(await page.locator('h2.sec').first().innerText(), new RegExp(`${PIN_MAX}/${PIN_MAX}`));
	const editor = await openRowOptions(page, this.extra.name);
	assert.equal(await editor.getByRole('button', { name: 'Pin' }).isDisabled(), true);
	await editor.getByText(/Featured is full/).waitFor();
	await assert.rejects(pinAt(this._db, { accountId: this.me.id, list: 'supporting', type: 'person', id: this.extra.id, slot: 1 }), (e) => e.code === 'full');
});

// File 03: blocked accounts' posts stay out of my feed (the feed's Offers and Needs tabs come with file 03)
Then("none of Marcus's posts appear in any feed tab", async function () {
	const priya = await this.person('Priya');
	for (const [type, content] of [['post', 'Marcus here: worship night Friday'], ['offer', 'Marcus offers free guitar lessons'], ['need', 'Marcus needs car rides to church']]) {
		await createPost(this._db, { actorId: this.blockedOne.id, type, content });
	}
	await createPost(this._db, { actorId: priya.id, content: 'Priya here: potluck after service' });
	// Marcus would show in every tab: I support him, he supports me, we share a church and a city, and his need fits my offer
	const db = this._db, church = await this.org('Grace Community Church');
	await setLocation(db, this.me.id, HONOLULU); await setLocation(db, this.blockedOne.id, HONOLULU); await setLocation(db, priya.id, HONOLULU);
	await setChurches(db, this.me.id, [church.id]); await setChurches(db, this.blockedOne.id, [church.id]);
	await addSupport(db, this.me.id, 'person', this.blockedOne.id); await addSupport(db, this.blockedOne.id, 'person', this.me.id);
	await setItems(db, { actorId: this.me.id, kind: 'offer', items: ['car rides'] });
	this.acted = true;
	for (const tab of FEED_TABS) {
		const page = await openAs(this, tab.id === 'foryou' ? '/feed' : `/feed?tab=${tab.id}`);
		if (['foryou', 'nearby'].includes(tab.id)) await page.getByText('Priya here: potluck after service').waitFor();
		assert.equal(await page.getByText(/^Marcus (here|offers|needs)/).count(), 0, `the ${tab.label} tab`);
		assert.equal(await page.locator(`article.post a[href="/u/${this.blockedOne.handle}"]`).count(), 0, `the ${tab.label} tab`);
	}
});

// ── The more-options menu: blocking (file 23) and reporting fraud (file 20) ──
async function moreOptions(page) {
	await page.getByRole('button', { name: 'More options' }).click();
	const menu = page.getByRole('menu', { name: 'More options' });
	await menu.waitFor();
	return menu;
}
When(/^I open the "More options" menu on (\w+)'s profile$/, async function (name) {
	this.them = await this.person(name);
	const page = await openAs(this, `/u/${this.them.handle}`);
	this.acted = true;
	this.menu = await moreOptions(page);
});
When('I open the "More options" menu on my own profile', async function () {
	// Two accounts blocked beforehand, so the count means something
	for (const n of ['Marcus', 'Priya']) {
		const p = await this.person(n);
		await block(await this.db(), { meId: this.me.id, type: 'person', id: p.id });
	}
	const page = await openAs(this, `/u/${this.me.handle}`);
	this.acted = true;
	this.menu = await moreOptions(page);
});
Then(/^I can block (?:him|her|them)$/, async function () {
	const page = this._page;
	await this.menu.getByRole('menuitem', { name: '🚫 Block' }).click();
	await this.menu.getByRole('menuitem', { name: 'Confirm Block' }).click();
	await page.getByRole('status').filter({ hasText: `Blocked ${this.them.name}` }).waitFor();
	assert.equal(await isBlocked(this._db, { meId: this.me.id, type: 'person', id: this.them.id }), true);
	// …and undo it from the same menu
	this.menu = await moreOptions(page);
	await this.menu.getByRole('menuitem', { name: '🚫 Blocked — Tap to Unblock' }).click();
	await page.getByRole('status').filter({ hasText: `Unblocked ${this.them.name}` }).waitFor();
	assert.equal(await isBlocked(this._db, { meId: this.me.id, type: 'person', id: this.them.id }), false);
	this.menu = await moreOptions(page);
});
Then('I can choose "🚩 Report time or money fraud"', async function () {
	const page = this._page;
	await this.menu.getByRole('menuitem', { name: '🚩 Report time or money fraud' }).click();
	await page.waitForURL(new RegExp(`/u/${this.them.handle}/report$`));
	await page.waitForSelector('html[data-ready]');
	await page.getByText(`This goes to the Kingdom Connect review team, not to ${this.them.name}.`).waitFor();
	await page.getByLabel('🤝 Fake or friendly witnessing').check();
	await page.getByLabel(/^Details/).fill('He signed off on 8 hours for a friend who was at the beach all day.');
	await page.getByRole('button', { name: '🚩 Send report' }).click();
	await page.getByRole('status').filter({ hasText: REPORT_SENT }).waitFor();
	const { rows } = await this._db.query(`select reason, status from fraud_reports where reporter_id = $1 and subject_id = $2`, [this.me.id, this.them.id]);
	assert.deepEqual(rows, [{ reason: 'witness', status: 'open' }]);
});
Then('I see "🚫 Blocked accounts" with how many I\'ve blocked', async function () {
	const item = this.menu.getByRole('menuitem', { name: /🚫 Blocked accounts/ });
	assert.equal((await item.locator('.count').innerText()).trim(), String(await blockCount(this._db, this.me.id)));
	assert.equal((await item.locator('.count').innerText()).trim(), '2');
	await item.click();
	await this._page.waitForURL(/\/account\/blocked$/);
	await this._page.locator('[data-blocked="Marcus T."]').waitFor();
});

// ── File 01: setting up a profile after joining ──
Given(/^I joined as "([^"]+)" with username "([^"]+)"$/, async function (name, handle) {
	const page = await this.open('/signup');
	await page.getByLabel('Your name').fill(name);
	await page.getByText(`@${handle}.tru is available`).waitFor();
	await page.getByLabel('Email').fill(`${handle}@example.com`);
	await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
	await page.getByLabel('Confirm password').fill('correct horse battery');
	await page.getByLabel(/I agree to the Terms of Service/).check();
	await page.getByRole('button', { name: /^Join the Community/ }).click();
	await page.waitForURL(/\/welcome$/);
	await page.waitForSelector('html[data-ready]');
	const id = (await this._db.query(`select owner_id from handles where handle = $1`, [handle])).rows[0].owner_id;
	const token = (await this._ctx.cookies()).find((c) => c.name === 'kc_session').value;
	this.me = { id, name, handle, token };
});
When('I enter my bio, job title, website and location', async function () {
	const page = this._page;
	await page.getByLabel('Bio (optional)').fill('New here — looking for a church family in town.');
	await page.getByLabel('Job title').fill('Nurse');
	await page.getByLabel('Website (optional)').fill('kaleo.example');
	await page.getByLabel('Country').selectOption('US');
	await page.getByLabel('State or region').selectOption('HI');
	await page.getByLabel('City').fill('Honolulu');
	this.acted = true;
});
When(/^I choose up to (\d+) churches to join$/, async function (max) {
	this.chosen = [];
	for (const name of ['Grace Community Church', 'New Hope Fellowship', 'Kaimuki Christian Church']) this.chosen.push(await this.org(name));
	for (const c of this.chosen) await churchSearchPick(this._page, c.name);
	assert.match(await this._page.locator('[data-church-count]').innerText(), new RegExp(`/${max}$`));
});
When('I tap "Enter Community"', async function () {
	await this._page.getByRole('button', { name: 'Enter Community' }).click();
	await this._page.waitForURL(/\/match$/);
});
When('I tap "Skip for now"', async function () {
	await this._page.getByRole('button', { name: 'Skip for now' }).click();
	await this._page.waitForURL(/\/match$/);
	this.acted = true;
});
Then('I become a member of each church I chose', async function () {
	assert.deepEqual((await churchesOf(this._db, this.me.id)).map((c) => c.id), this.chosen.map((c) => c.id));
	const p = await profileByHandle(this._db, this.me.handle, this.me.id);
	assert.equal(p.jobTitle, 'Nurse');
	assert.equal(p.city, 'Honolulu');
});
Then('I land on the Match page', async function () {
	assert.equal(new URL(this._page.url()).pathname, '/match');
	await this._page.waitForSelector('html[data-ready]');
});
When(/^I type a (\d+)-character bio$/, async function (n) {
	this.typed = 'Grace '.repeat(Math.ceil(Number(n) / 6)).slice(0, Number(n));
	await this._page.getByLabel(/^Bio/).fill(this.typed);
});
Then(/^only the first (\d+) characters are kept$/, async function (n) {
	if (this.lengthCheck) return this.lengthCheck(Number(n));
	const page = this._page;
	assert.equal(await page.getByLabel(/^Bio/).inputValue(), this.typed.slice(0, Number(n)));
	assert.equal((await page.locator('[data-bio-count]').innerText()).trim(), `${n}/${n}`);
	await page.getByRole('button', { name: 'Enter Community' }).click();
	await page.waitForURL(/\/match$/);
	assert.equal((await profileByHandle(this._db, this.me.handle, this.me.id)).bio, this.typed.slice(0, Number(n)).trim());
});
When(/^I type a bio containing "([^"]+)"$/, async function (word) {
	await this._page.getByLabel(/^Bio/).fill(`Saved by grace, no ${word}`);
});
Given('my bio contains a filtered word', async function () {
	await this._page.getByLabel(/^Bio/).fill('Life was bullshit before Jesus');
	await this._page.getByLabel('Job title').fill('Mechanic');
});
Then('my bio is saved empty', async function () {
	const p = await profileByHandle(this._db, this.me.handle, this.me.id);
	assert.equal(p.bio, '');
	assert.equal(p.jobTitle, 'Mechanic'); // the clean fields are kept
});
When(/^I can't find my church and create "([^"]+)" with its city and state$/, async function (name) {
	const page = this._page;
	await page.getByLabel('Find your church').fill(name);
	await page.getByText(`No church page called “${name}” yet`).waitFor();
	await page.getByRole('button', { name: `+ Create “${name}”` }).click();
	const box = page.getByRole('group', { name: 'New church page' });
	assert.equal(await box.getByLabel('Church name').inputValue(), name);
	await box.getByLabel('Country').selectOption('US');
	await box.getByLabel('State or region').selectOption('HI');
	await box.getByLabel('City').fill('Honolulu');
	await box.getByRole('button', { name: 'Create church page' }).click();
	await page.locator('[data-church-slot]').filter({ hasText: name }).waitFor();
	this.newChurch = name;
	this.acted = true;
});
Then('the church page is created with me as its admin', async function () {
	const { rows } = await this._db.query(
		`select o.id, o.city, o.region, r.role from organizations o join org_roles r on r.org_id = o.id where o.name = $1 and o.kind = 'church' and r.account_id = $2`, [this.newChurch, this.me.id]);
	assert.equal(rows.length, 1);
	assert.deepEqual([rows[0].role, rows[0].city, rows[0].region], ['admin', 'Honolulu', 'HI']);
	this.newChurchId = rows[0].id;
});
Then('I am a member of it', async function () {
	assert.ok((await churchesOf(this._db, this.me.id)).some((c) => c.id === this.newChurchId));
});
