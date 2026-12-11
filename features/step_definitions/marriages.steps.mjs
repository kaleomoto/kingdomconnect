// File 08: married couples. Requests, couple Connect and couple posts run in a real browser; links,
// chats and money are also checked on the server.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL, coins } from '../support/world.mjs';
import { block } from '../../src/lib/server/safety.js';
import { confirmMarriage, coupleTarget, marriageOf, openCoupleChat, requestMarriage, setCoupleConnect } from '../../src/lib/server/marriages.js';
import { createPost, lovePost } from '../../src/lib/server/posts.js';
import { supportersOf } from '../../src/lib/server/profiles.js';

const CHAT_URL = /\/connect\/([0-9a-f-]{36})$/;
const DEEP_PINK = 'rgb(194, 24, 91)'; // #C2185B
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The browser, signed in as someone (me unless told otherwise), on a path */
async function openAs(world, path, who = world.me) {
	const page = await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}

/** Link two people as married, husband first, as if one asked and the other confirmed */
export async function linkCouple(world, husband, wife, { coupleConnect = false } = {}) {
	const db = await world.db();
	await requestMarriage(db, { meId: husband.id, spouseId: wife.id, role: 'husband' });
	await confirmMarriage(db, { meId: wife.id });
	if (coupleConnect) await setCoupleConnect(db, { meId: husband.id, on: true });
}
const someone = (world) => world.people.get('kaleo') ?? world.me;
async function leilani(world) { return (world.lastPerson = await world.person('Leilani K.', 'leilanik')); }
async function who(world, name) {
	return /^leilani/i.test(name) ? leilani(world) : (world.lastPerson = await world.person(name));
}
async function currentChat(world) {
	const id = world._page.url().match(CHAT_URL)?.[1];
	assert.ok(id, `a chat opened (at ${world._page.url()})`);
	const chat = (await world._db.query(`select id, kind, name, direct_key from chats where id = $1`, [id])).rows[0];
	const members = (await world._db.query(`select member_id from chat_members where chat_id = $1`, [id])).rows.map((r) => r.member_id);
	return { ...chat, members };
}

// ── Both spouses must agree ──

When(/^I open my marriage settings and search for my spouse "([^"]+)"$/, async function (name) {
	const p = await who(this, name);
	const page = await openAs(this, '/account/marriage');
	await page.getByRole('searchbox', { name: 'Search for your spouse' }).fill(name);
	await page.getByRole('radio', { name: p.name }).waitFor();
	await page.getByRole('radio', { name: p.name }).check({ force: true });
});
When(/^I choose "I'M THE" "(Husband|Wife)"$/, async function (role) {
	const group = this._page.getByRole('radiogroup', { name: "I'M THE" });
	await group.getByRole('radio', { name: role, exact: true }).check({ force: true });
});
When(/^I tap "(💍 Send request to [^"]+)"$/, async function (label) {
	await this._page.getByRole('button', { name: label, exact: true }).click();
	await this._page.locator('[data-marriage-status]').waitFor();
});
Then(/^my profile says "([^"]+)"$/, async function (text) {
	const page = await openAs(this, `/u/${this.me.handle}`);
	await page.getByRole('main').getByText(text).first().waitFor({ timeout: 5000 });
});

Given(/^I sent (Leilani|\w+) a marriage request$/, async function (name) {
	const p = await who(this, name);
	await requestMarriage(await this.db(), { meId: this.me.id, spouseId: p.id, role: 'husband' });
});
Given('I sent a marriage request', async function () {
	const p = await leilani(this);
	await requestMarriage(await this.db(), { meId: this.me.id, spouseId: p.id, role: 'husband' });
});
When(/^(Leilani|\w+) confirms$/, async function (name) {
	const p = await who(this, name);
	await confirmMarriage(this._db, { meId: p.id });
});
Then('we are linked as married', async function () {
	const m = await marriageOf(this._db, this.me.id);
	assert.ok(m?.linked, 'linked');
	assert.equal(m.spouse.id, this.lastPerson.id);
	const page = await openAs(this, '/account/marriage');
	await page.getByText('💍 Married · shown on both profiles').waitFor();
});

Given(/^(Leilani|\w+) sent me a marriage request$/, async function (name) {
	const p = await who(this, name);
	await requestMarriage(await this.db(), { meId: p.id, spouseId: this.me.id, role: 'wife' });
});
Then(/^I see that (?:she|he|they) "([^"]+)"$/, async function (text) {
	const page = await openAs(this, '/account/marriage');
	await page.locator('[data-marriage-status]').getByText(text).waitFor();
});
Then(/^I can "([^"]+)" or "([^"]+)"$/, async function (a, b) {
	for (const name of [a, b]) await this._page.getByRole('button', { name, exact: true }).waitFor();
});

When(/^I tap "(Cancel request)"$/, async function (label) {
	const page = await openAs(this, '/account/marriage');
	await page.getByRole('button', { name: label, exact: true }).click();
	await page.getByRole('searchbox', { name: 'Search for your spouse' }).waitFor();
});
Then('no link is made', async function () {
	assert.equal(await marriageOf(this._db, this.me.id), null);
	assert.equal(await marriageOf(this._db, this.lastPerson.id), null);
});

Given(/^(\w+) is already linked to (\w+)$/, async function (a, b) {
	await linkCouple(this, await this.person(a), await this.person(b));
});
When(/^I try to send (\w+) a marriage request$/, async function (name) {
	const p = /^(her|him|them)$/.test(name) ? this.lastPerson : await who(this, name);
	await this.attempt(() => requestMarriage(this._db, { meId: this.me.id, spouseId: p.id, role: 'husband' }));
	assert.equal(await marriageOf(this._db, this.me.id), null, 'no request was made');
});
Given(/^I blocked (Leilani|Rachel)$/, async function (name) {
	const p = await who(this, name);
	await block(await this.db(), { meId: this.me.id, type: 'person', id: p.id });
});

Given(/^(Leilani|\w+) and I are linked$/, async function (name) {
	await linkCouple(this, this.me, await who(this, name));
});
When(/^I tap "Unlink marriage" and confirm$/, async function () {
	const page = await openAs(this, '/account/marriage');
	await page.getByRole('button', { name: 'Unlink marriage', exact: true }).click();
	await page.locator('[data-unlink-confirm]').getByRole('button', { name: 'Unlink', exact: true }).click();
	await page.getByText('Marriage link removed from both profiles').waitFor();
});
Then('our profiles are no longer linked', async function () {
	assert.equal(await marriageOf(this._db, this.me.id), null);
	assert.equal(await marriageOf(this._db, this.lastPerson.id), null);
	for (const p of [this.me, this.lastPerson]) {
		const page = await openAs(this, `/u/${p.handle}`);
		assert.equal(await page.locator('[data-profile-married]').count(), 0, `${p.name}'s profile has no "Married to"`);
	}
});

// ── Couple Connect ──

Given(/^Marcus and Rachel are linked as married, with Marcus as the husband$/, async function () {
	await linkCouple(this, await this.person('Marcus'), await this.person('Rachel'));
});
When(/^they turn on "(Have the Connect button message our marriage)"$/, async function (label) {
	const marcus = await this.person('Marcus');
	const page = await this.browserAs(marcus);
	await page.goto('/account/marriage');
	await page.waitForSelector('html[data-ready]');
	await page.getByRole('checkbox', { name: label }).check();
	await page.getByText('💍 Your Connect buttons now message you both').waitFor();
	this.acted = true;
});
Then(/^the "Connect" button on both of their profiles is deep pink$/, async function () {
	assert.ok((await marriageOf(this._db, (await this.person('Marcus')).id)).coupleConnect, 'the setting is on');
	for (const name of ['Marcus', 'Rachel']) {
		const page = await openAs(this, `/u/${(await this.person(name)).handle}`);
		const link = page.getByRole('main').getByRole('link', { name: 'Connect', exact: true });
		assert.equal(await link.evaluate((el) => getComputedStyle(el).backgroundColor), DEEP_PINK, `${name}'s Connect is deep pink`);
	}
});
Given(/^they turned (on|off) couple Connect$|^they turned couple Connect (off|on)$/, async function (a, b) {
	await setCoupleConnect(await this.db(), { meId: (await this.person('Marcus')).id, on: (a || b) === 'on' });
});
Then(/^a group chat named "([^"]+)" opens with both of them$/, async function (name) {
	const chat = await currentChat(this);
	assert.equal(chat.kind, 'group');
	assert.equal(chat.name, name);
	const [marcus, rachel] = [await this.person('Marcus'), await this.person('Rachel')];
	assert.deepEqual(new Set(chat.members), new Set([this.me.id, marcus.id, rachel.id]));
	await this._page.getByText(name).first().waitFor();
});
Given(/^I already have the "([^"]+)" chat$/, async function (name) {
	const db = await this.db();
	await setCoupleConnect(db, { meId: (await this.person('Marcus')).id, on: true });
	const target = await coupleTarget(db, { meId: this.me.id, personId: (await this.person('Rachel')).id });
	assert.equal(target.name, name);
	this.coupleChatId = await openCoupleChat(db, { meId: this.me.id, target });
});
Then(/^the same "([^"]+)" chat opens, not a new one$/, async function (name) {
	const chat = await currentChat(this);
	assert.equal(chat.id, this.coupleChatId);
	assert.equal(chat.name, name);
	assert.equal((await this._db.query(`select count(*)::int as n from chats where name = $1`, [name])).rows[0].n, 1);
});
Then(/^my 1:1 chat with (\w+) opens$/, async function (name) {
	const p = await this.person(name);
	const chat = await currentChat(this);
	assert.equal(chat.kind, 'direct');
	assert.deepEqual(new Set(chat.members), new Set([this.me.id, p.id]));
});

// ── Posts from the marriage ──

Given(/^I am Marcus, linked as the husband to Rachel$/, async function () {
	this.me = await this.person('Marcus');
	await linkCouple(this, this.me, await this.person('Rachel'));
});
When('I create a post as our marriage', async function () {
	const page = await openAs(this, '/feed');
	await page.getByRole('radiogroup', { name: 'Post as' }).getByRole('radio', { name: /💍/ }).click();
	this.postText = 'Fifteen years married this weekend! Thank you all for walking with us.';
	await page.locator('#content').fill(this.postText);
	await page.getByRole('button', { name: 'Post', exact: true }).click();
	await page.locator('article.post', { hasText: this.postText }).waitFor();
	this.couplePostId = await page.locator('article.post', { hasText: this.postText }).getAttribute('data-post-id');
});
Then(/^the post is signed "([^"]+)"$/, async function (name) {
	const card = this._page.locator(`article[data-post-id="${this.couplePostId}"]`);
	assert.equal((await card.locator('[data-couple-name] strong').innerText()).trim(), name);
});
Then('it shows both our pictures overlapping, mine in front on the left', async function () {
	const pair = this._page.locator(`article[data-post-id="${this.couplePostId}"] [data-couple-avatar]`);
	const mine = pair.getByRole('link', { name: `${this.me.name}'s profile` });
	const hers = pair.getByRole('link', { name: `${(await this.person('Rachel')).name}'s profile` });
	const [a, b] = [await mine.boundingBox(), await hers.boundingBox()];
	assert.ok(a.x < b.x, 'mine is on the left');
	assert.ok(a.x + a.width > b.x, 'the pictures overlap');
	const z = (l) => l.evaluate((el) => Number(getComputedStyle(el).zIndex) || 0);
	assert.ok(await z(mine) > await z(hers), 'mine is in front');
});
Then('it appears on both of our profiles', async function () {
	for (const p of [this.me, await this.person('Rachel')]) {
		const page = await openAs(this, `/u/${p.handle}`);
		await page.locator(`article[data-post-id="${this.couplePostId}"] [data-byline-couple]`).waitFor();
	}
});

Given(/^Rachel posted from our marriage$/, async function () {
	const rachel = await this.person('Rachel');
	const r = await createPost(await this.db(), { actorId: rachel.id, couple: true, content: 'Praying for every couple in our church this week.' });
	this.couplePostId = r.id;
});
async function couplePost(world) {
	if (!world.couplePostId) world.couplePostId = (await createPost(world._db, { actorId: world.me.id, couple: true, content: 'Date night ideas, anyone?' })).id;
	return world.couplePostId;
}
When(/^someone taps the couple's name on that post$/, async function () {
	const page = await openAs(this, `/p/${await couplePost(this)}`, someone(this));
	await page.locator('[data-couple-name]').click();
	await page.waitForURL(/\/u\/[^/]+$/);
});
When(/^someone taps (\w+)'s picture on a couple post$/, async function (name) {
	const p = await this.person(name);
	const page = await openAs(this, `/p/${await couplePost(this)}`, someone(this));
	await page.locator('[data-couple-avatar]').getByRole('link', { name: `${p.name}'s profile` }).click();
	await page.waitForURL(/\/u\/[^/]+$/);
});
Then('my profile opens', async function () {
	assert.equal(new URL(this._page.url()).pathname, `/u/${this.me.handle}`);
});
Then(/^(\w+)'s profile opens$/, async function (name) {
	const p = await this.person(name);
	assert.equal(new URL(this._page.url()).pathname, `/u/${p.handle}`);
});

When(/^someone sends a love of (\d+) TRUgv to that post$/, async function (n) {
	const sender = someone(this);
	const rachel = await this.person('Rachel');
	await this.setBalance({ type: 'person', id: sender.id }, 'TRUG', coins('TRUgv', '1000'));
	this.before = await this.balance({ type: 'person', id: rachel.id }, 'TRUG');
	await this.attempt(() => lovePost(this._db, { actorId: sender.id, postId: this.couplePostId, amount: coins('TRUgv', String(n)) }));
	assert.equal(this.error, null, this.message);
});
Then(/^the (\d+) TRUgv goes to Rachel's wallet$/, async function (n) {
	const rachel = await this.person('Rachel');
	assert.equal(await this.balance({ type: 'person', id: rachel.id }, 'TRUG') - this.before, coins('TRUgv', String(n)));
});
Then(/^the sender becomes Rachel's supporter$/, async function () {
	const rachel = await this.person('Rachel');
	const ids = (await supportersOf(this._db, 'person', rachel.id)).map((s) => s.id);
	assert.ok(ids.includes(someone(this).id));
	const marcus = await this.person('Marcus');
	assert.ok(!(await supportersOf(this._db, 'person', marcus.id)).some((s) => s.id === someone(this).id), 'not Marcus');
});
