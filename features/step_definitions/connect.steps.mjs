// File 07: Connect — messages, group chats and chatgroups. What the spec describes as taps and screens
// runs in a real browser; who received what is checked on the server.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { setLocation } from '../../src/lib/server/match.js';
import {
	ChatError, chatList, chatView, createChatgroup, setFavorite, leaveGroup, messageChatgroup, openDirect, replyRate, sendMessage, sendNotice, startConversation
} from '../../src/lib/server/messages.js';

const HONOLULU = { city: 'Honolulu', region: 'HI', country: 'US' };
const LOS_ANGELES = { city: 'Los Angeles', region: 'CA', country: 'US' };
const CHAT_URL = /\/connect\/[0-9a-f-]{36}$/;
/** "Aiko, DeShawn and Priya" → ["Aiko", "DeShawn", "Priya"] */
const names = (text) => text.split(/,\s*|\s+and\s+/).map((s) => s.trim()).filter(Boolean);

// ── Helpers ──
async function signedIn(world) {
	const page = await world.page();
	await world._ctx.addCookies([{ name: 'kc_session', value: world.me.token, url: APP_URL }]);
	return page;
}
async function openAsMe(world, path) {
	await signedIn(world);
	world.acted = true;
	return world.open(path);
}
/** The chat the browser is on, as the server sees it for me */
async function currentChat(world) {
	const id = new URL(world._page.url()).pathname.split('/').pop();
	return chatView(world._db, { chatId: id, meId: world.me.id });
}
async function direct(world, name) {
	const p = await world.person(name);
	return openDirect(await world.db(), { meId: world.me.id, type: 'person', id: p.id });
}
/** "Youth leaders" with Aiko, DeShawn and Priya, made on the server the first time it's needed */
async function groupChat(world, name) {
	world.groups ||= new Map();
	if (world.groups.has(name)) return world.groups.get(name);
	const people = await Promise.all(['Aiko', 'DeShawn', 'Priya'].map((n) => world.person(n)));
	const { chatId } = await startConversation(await world.db(), { meId: world.me.id, picked: people.map((p) => p.id), name });
	await sendMessage(world._db, { chatId, senderId: people[0].id, body: 'Welcome, everyone' });
	world.groups.set(name, chatId);
	return chatId;
}
async function chatgroup(world, name, chats) {
	world.chatgroups ||= new Map();
	if (world.chatgroups.has(name)) return world.chatgroups.get(name);
	const chatIds = chats ?? [await direct(world, 'Aiko'), await direct(world, 'DeShawn')];
	const id = await createChatgroup(await world.db(), { meId: world.me.id, name, chatIds });
	world.chatgroups.set(name, { id, chatIds });
	return world.chatgroups.get(name);
}
/** Make someone's reply rate come out to answered/counted: chats others started over a day ago */
async function withReplyRate(world, person, answered, counted) {
	const db = await world.db();
	const old = new Date(Date.now() - 2 * 86400000).toISOString();
	for (let i = 0; i < counted; i++) {
		const asker = await world.person(`Asker${i}`, `asker${i}_${person.handle}`.slice(0, 20));
		const chatId = await openDirect(db, { meId: asker.id, type: 'person', id: person.id });
		await sendMessage(db, { chatId, senderId: asker.id, body: `Question ${i}` });
		await db.query(`update messages set sent_at = $2 where chat_id = $1`, [chatId, old]);
		if (i < answered) await sendMessage(db, { chatId, senderId: person.id, body: 'Happy to help' });
	}
}
/** Send a message, then move it to a given clock time in the sender's zone today */
async function sendAt(world, chatId, body, clock, zone) {
	const db = await world.db();
	const id = await sendMessage(db, { chatId, senderId: world.me.id, body });
	const [h, m, ap] = clock.match(/(\d+):(\d+) (AM|PM)/).slice(1);
	const hour = (Number(h) % 12) + (ap === 'PM' ? 12 : 0);
	await db.query(
		`update messages set sent_at = (date_trunc('day', now() at time zone $2) + make_interval(hours => $3, mins => $4)) at time zone $2 where id = $1`,
		[id, zone, hour, Number(m)]);
	return id;
}
/** A chatgroup card on the Connect page; closed ones are opened first */
async function card(page, name) {
	const box = page.locator('section[aria-label="Chatgroups"]').getByRole('group', { name, exact: true });
	await box.waitFor();
	if (!(await box.locator(':scope > details').evaluate((d) => d.open))) await box.locator(':scope > details > summary').click();
	return box;
}
const optionsMenu = async (page, label = 'Chat options') => {
	await page.getByLabel(label).click();
};

// ── Starting conversations ──
When(/^I tap "Connect" on (\w+)'s profile$/, async function (name) {
	const p = await this.person(name);
	const page = await openAsMe(this, `/u/${p.handle}`);
	await page.getByRole('main').getByRole('link', { name: 'Connect', exact: true }).click();
	await page.waitForURL(CHAT_URL);
	await page.waitForSelector('html[data-ready]');
});
Then(/^my chat with (\w+) opens$/, async function (name) {
	const p = await this.person(name);
	assert.match(this._page.url(), CHAT_URL);
	const chat = await currentChat(this);
	assert.equal(chat.kind, 'direct');
	assert.equal(chat.title, p.name);
});
Then('an empty chat says {string}', async function (text) {
	await this._page.getByText(text, { exact: true }).waitFor();
});

When('I search Connect for {string}', async function (q) {
	await this.person('Marcus');
	await openAsMe(this, `/connect?q=${encodeURIComponent(q)}`);
});
Then(/^I can message (.+) "@([\w.]+)"$/, async function (name, handle) {
	const link = this._page.getByRole('link', { name: `Message ${name} @${handle}` });
	await link.waitFor();
	await link.click();
	await this._page.waitForURL(CHAT_URL);
	assert.equal((await currentChat(this)).title, name);
});

When('I message {string}', async function (orgName) {
	const o = await this.org(orgName);
	const page = await openAsMe(this, `/connect/to/${o.handle}`);
	await page.waitForURL(CHAT_URL);
});
Then('the chat shows a {string} tag', async function (tag) {
	assert.equal((await this._page.locator('[data-chat-tag]').innerText()).trim(), tag);
});

When('I choose one person in "New message"', async function () {
	const aiko = await this.person('Aiko');
	const page = await openAsMe(this, `/connect/new?q=${aiko.handle}`);
	await page.getByRole('checkbox').first().check();
	await page.getByRole('button', { name: `Message ${aiko.name}` }).click();
	await page.waitForURL(CHAT_URL);
	this.expected = aiko;
});
Then('a chat with just that person opens', async function () {
	const chat = await currentChat(this);
	assert.equal(chat.kind, 'direct');
	assert.equal(chat.title, this.expected.name);
	assert.equal(chat.people.length, 1);
});

// ── Both clocks ──
Given(/^I'm in Honolulu and (\w+) is in Los Angeles$/, async function (name) {
	const p = await this.person(name);
	await setLocation(await this.db(), this.me.id, HONOLULU);
	await setLocation(this._db, p.id, LOS_ANGELES);
});
Given(/^(\w+) and I are both in Honolulu$/, async function (name) {
	const p = await this.person(name);
	await setLocation(await this.db(), this.me.id, HONOLULU);
	await setLocation(this._db, p.id, HONOLULU);
});
When(/^I send (\w+) a message at (\d+:\d\d [AP]M)(?: my time)?$/, async function (name, clock) {
	const chatId = await direct(this, name);
	await sendAt(this, chatId, 'Aloha!', clock, 'Pacific/Honolulu');
	await openAsMe(this, `/connect/${chatId}`);
});
Then('the message shows {string}', async function (time) {
	assert.equal((await this._page.locator('[data-message-time]').last().innerText()).trim(), time);
});
Given(/^(\w+)'s profile doesn't say where (?:she|he|they) lives?$/, async function (name) {
	await this.person(name); // a new member's profile has no place until they add one
	await setLocation(await this.db(), this.me.id, HONOLULU);
});
Then(/^my messages to (\w+) show only one time$/, async function (name) {
	const chatId = await direct(this, name);
	await sendMessage(this._db, { chatId, senderId: this.me.id, body: 'Hello!' });
	const page = await openAsMe(this, `/connect/${chatId}`);
	const time = (await page.locator('[data-message-time]').last().innerText()).trim();
	assert.match(time, /^\d{1,2}:\d\d [AP]M$/);
});

// ── Reply rate ──
const RATES = { 85: [17, 20], 70: [7, 10], 55: [11, 20], 39: [7, 18] };
Given(/^a member's reply rate is (\d+)%$/, async function (rate) {
	const [answered, counted] = RATES[rate];
	this.member = await this.person('Marcus');
	await withReplyRate(this, this.member, answered, counted);
	assert.equal(await replyRate(this._db, this.member.id), Number(rate));
});
Then(/^their reply-rate badge is (green|yellow|red)$/, async function (color) {
	const page = await openAsMe(this, `/u/${this.member.handle}`);
	assert.equal(await page.locator('[data-reply-rate]').getAttribute('data-color'), color);
});
// The prototype's rule (decided): answered ÷ (answered + those waiting over 24 hours). Chats still inside
// their first 24 hours don't count either way yet.
Given(/^(\d+) people started conversations with (\w+)$/, async function (n, name) {
	const db = await this.db();
	this.member = await this.person(name);
	this.started = [];
	for (let i = 0; i < Number(n); i++) {
		const asker = await this.person(`Asker${i}`, `asker${i}_${this.member.handle}`.slice(0, 20));
		const chatId = await openDirect(db, { meId: asker.id, type: 'person', id: this.member.id });
		await sendMessage(db, { chatId, senderId: asker.id, body: `Question ${i}` });
		this.started.push(chatId);
	}
});
Given(/^(?:he|she|they) answered (\d+) of them$/, async function (n) {
	for (const chatId of this.started.slice(0, Number(n))) await sendMessage(this._db, { chatId, senderId: this.member.id, body: 'Happy to help' });
	this.unanswered = this.started.slice(Number(n));
});
Given(/^(\d+) more (?:has|have) waited over 24 hours without an answer$/, async function (n) {
	const old = new Date(Date.now() - 25 * 3600000).toISOString();
	for (const chatId of this.unanswered.slice(0, Number(n))) await this._db.query(`update messages set sent_at = $2 where chat_id = $1`, [chatId, old]);
});
Given('nobody has started a conversation with me', function () {});
Then(/^(my|his|her|their) reply rate is (\d+)%$/, async function (whose, rate) {
	const who = whose === 'my' ? this.me : this.member;
	assert.equal(await replyRate(await this.db(), who.id), Number(rate));
	const page = await openAsMe(this, `/u/${who.handle}`);
	await page.locator('[data-reply-rate]').filter({ hasText: `${rate}%` }).waitFor();
});

// ── Group chats ──
When(/^I choose (?!one person)(.+) in "New message"$/, async function (list) {
	const people = await Promise.all(names(list).map((n) => this.person(n)));
	const page = await openAsMe(this, '/connect/new');
	for (const p of people) {
		await page.getByLabel('Search people').fill(p.handle);
		await page.getByLabel('Search people').press('Enter');
		await page.waitForURL((u) => u.searchParams.get('q') === p.handle);
		await page.locator('label').filter({ hasText: `@${p.handle}.tru` }).locator('input').check();
	}
	this.picked = people;
});
When('I name the group {string}', async function (name) {
	const page = this._page;
	await page.locator('#gname').fill(name);
	await page.getByRole('button', { name: /^Start group chat/ }).click();
	await page.waitForURL(CHAT_URL);
	this.groups ||= new Map();
	this.groups.set(name, new URL(page.url()).pathname.split('/').pop());
});
Then(/^a group chat "([^"]+)" with the four of us opens$/, async function (name) {
	const chat = await currentChat(this);
	assert.equal(chat.kind, 'group');
	assert.equal(chat.title, name);
	assert.equal(chat.tag, 'GROUP · 4 PEOPLE');
	assert.equal(chat.people.length, 3);
});
Then('the chat notes {string}', async function (text) {
	await this._page.locator('[data-chat-note]').filter({ hasText: text }).first().waitFor();
});

When(/^I start a group chat with (.+?) and no name$/, async function (list) {
	const people = await Promise.all(names(list).map((n) => this.person(n)));
	this.chatId = (await startConversation(await this.db(), { meId: this.me.id, picked: people.map((p) => p.id) })).chatId;
});
Then('the group is called {string}', async function (name) {
	const chatId = this.chatId ?? [...(this.groups?.values() ?? [])].at(-1);
	assert.equal((await chatView(this._db, { chatId, meId: this.me.id })).title, name);
});

When(/^I start a group chat with (\d+) people$/, async function (n) {
	const people = [];
	for (let i = 0; i < Number(n); i++) people.push(await this.person(`Member${i}`, `member${i}`));
	this.picked = people;
	this.result = await startConversation(await this.db(), { meId: this.me.id, picked: people.map((p) => p.id), name: 'Big group' });
});
Then(/^only the first (\d+) are added$/, async function (n) {
	assert.deepEqual(this.result.added, this.picked.slice(0, Number(n)).map((p) => p.id));
	const chat = await chatView(this._db, { chatId: this.result.chatId, meId: this.me.id });
	assert.equal(chat.people.length, Number(n));
});

When(/^I type a (\d+)-character group name$/, async function (n) {
	const people = await Promise.all(['Aiko', 'DeShawn'].map((x) => this.person(x)));
	const page = await openAsMe(this, '/connect/new');
	for (const p of people) {
		await page.getByLabel('Search people').fill(p.handle);
		await page.getByLabel('Search people').press('Enter');
		await page.waitForURL((u) => u.searchParams.get('q') === p.handle);
		await page.locator('label').filter({ hasText: `@${p.handle}.tru` }).locator('input').check();
	}
	this.typed = 'Prayer and worship team for Sunday mornings at the church!!'.padEnd(Number(n), '!').slice(0, Number(n));
	await page.locator('#gname').pressSequentially(this.typed);
	// "only the first N characters are kept" lives in profiles.steps.mjs and hands over to this check
	this.lengthCheck = async (max) => {
		assert.equal(await page.locator('#gname').inputValue(), this.typed.slice(0, max));
		await page.getByRole('button', { name: /^Start group chat/ }).click();
		await page.waitForURL(CHAT_URL);
		assert.equal((await currentChat(this)).title, this.typed.slice(0, max).trim());
	};
});
When('I name a group with a filtered word', async function () {
	const people = await Promise.all(['Aiko', 'DeShawn'].map((x) => this.person(x)));
	this.acted = true;
	try {
		await startConversation(await this.db(), { meId: this.me.id, picked: people.map((p) => p.id), name: 'Holy shit crew' });
	} catch (e) {
		if (!(e instanceof ChatError)) throw e;
		this.error = e;
	}
});
Then("the group isn't created", async function () {
	assert.equal(this.error?.code, 'filtered');
	assert.equal((await chatList(this._db, this.me.id)).everything.filter((c) => c.kind === 'group').length, 0);
});

When(/^I send "([^"]+)" in "([^"]+)"$/, async function (body, group) {
	const chatId = await groupChat(this, group);
	const page = await openAsMe(this, `/connect/${chatId}`);
	await page.getByLabel('Message', { exact: true }).fill(body);
	await page.getByLabel('Message', { exact: true }).press('Enter');
	await page.locator('.msg.mine').filter({ hasText: body }).waitFor();
	this.sent = { chatId, body };
});
Then('everyone in the group sees it', async function () {
	for (const n of ['Aiko', 'DeShawn', 'Priya']) {
		const p = await this.person(n);
		const chat = await chatView(this._db, { chatId: this.sent.chatId, meId: p.id });
		assert.ok(chat.messages.some((m) => m.body === this.sent.body && m.from === this.me.name), `${n} sees it`);
	}
});

When(/^I rename "([^"]+)" to "([^"]+)" in "Group info"$/, async function (from, to) {
	const chatId = await groupChat(this, from);
	const page = await openAsMe(this, `/connect/${chatId}`);
	await optionsMenu(page);
	await page.getByRole('button', { name: 'Group info' }).click();
	await page.getByLabel('Group name').fill(to);
	await page.getByRole('button', { name: 'Rename' }).click();
	await page.locator('[data-chat-note]').filter({ hasText: to }).waitFor();
	this.chatId = chatId;
});

// ── Leaving ──
When(/^I choose "Leave group" in "([^"]+)"$/, async function (group) {
	const chatId = await groupChat(this, group);
	const page = await openAsMe(this, `/connect/${chatId}`);
	await optionsMenu(page);
	await page.getByRole('button', { name: 'Group info' }).click();
	await page.getByRole('button', { name: 'Leave group' }).click();
});
Then(/^the chat notes "([^"]+)" and shows "([^"]+)"$/, async function (note, tag) {
	await this._page.locator('[data-chat-note]').filter({ hasText: note }).first().waitFor();
	assert.equal((await this._page.locator('[data-chat-tag]').innerText()).trim(), tag);
});
Then("I can still read what was said before, but can't send", async function () {
	await this._page.getByText('Welcome, everyone').waitFor();
	assert.equal(await this._page.locator('textarea[name="body"]').count(), 0);
});

Given(/^I left "([^"]+)"$/, async function (group) {
	const chatId = await groupChat(this, group);
	await leaveGroup(this._db, { chatId, meId: this.me.id });
	this.chatId = chatId;
});
When('I remove it from my chats', async function () {
	const page = await openAsMe(this, `/connect/${this.chatId}`);
	await optionsMenu(page);
	await page.getByRole('button', { name: 'Remove from my chats' }).click();
	await page.waitForURL(/\/connect\?removed=1$/);
});
Then('it no longer appears in my chat list', async function () {
	assert.ok(!(await chatList(this._db, this.me.id)).everything.some((c) => c.id === this.chatId));
	assert.equal(await this._page.locator(`a[href="/connect/${this.chatId}"]`).count(), 0);
});

// ── Favorites and chatgroups ──
When(/^I choose "☆ Add to Favorites" from a chat's options$/, async function () {
	this.chatId = await direct(this, 'Marcus');
	const page = await openAsMe(this, '/connect');
	await optionsMenu(page, 'Options for Marcus T.');
	await page.getByRole('button', { name: '☆ Add to Favorites' }).click();
});
Then('the chat appears under "Favorites"', async function () {
	await (await card(this._page, 'Favorites')).getByText('Marcus T.', { exact: true }).waitFor();
});

When(/^I move my chats with (\w+) and (\w+) into a new chatgroup "([^"]+)"$/, async function (a, b, name) {
	const people = [await this.person(a), await this.person(b)];
	for (const p of people) await direct(this, p.name);
	const page = await openAsMe(this, '/connect');
	await page.getByRole('button', { name: 'New chatgroup' }).click();
	for (const p of people) await page.getByLabel(`Choose ${p.name}`).check();
	await page.getByLabel('Chatgroup name').fill(name);
	await page.getByRole('button', { name: /^Make chatgroup/ }).click();
	this.picked = people;
});
Then(/^"([^"]+)" appears under "CHATGROUPS" with both chats$/, async function (name) {
	const box = await card(this._page, name);
	for (const p of this.picked) await box.getByText(p.name, { exact: true }).waitFor();
});

When(/^I use "Message everyone in ([^"]+)" to send "([^"]+)"$/, async function (name, body) {
	const cg = await chatgroup(this, name);
	const page = await openAsMe(this, '/connect');
	await card(page, name);
	await page.getByRole('button', { name: `Message everyone in ${name}` }).click();
	await page.getByLabel(`Message everyone in ${name}`, { exact: true }).fill(body);
	await page.getByRole('button', { name: `Send to everyone in ${name}` }).click();
	await page.getByText(/Sent to \d+ chats?/).waitFor();
	this.sent = { body, cg };
});
Then(/^(\w+) and (\w+) each get it in their own chat with me$/, async function (a, b) {
	for (const n of [a, b]) {
		const p = await this.person(n);
		const chatId = await direct(this, n);
		const chat = await chatView(this._db, { chatId, meId: p.id });
		assert.equal(chat.kind, 'direct');
		assert.equal(chat.messages.filter((m) => m.body === this.sent.body).length, 1, `${n} gets it once`);
	}
});

Given(/^the chatgroup "([^"]+)" contains the group chat "([^"]+)"$/, async function (name, group) {
	const g = await groupChat(this, group);
	await chatgroup(this, name, [await direct(this, 'Aiko'), g]);
});
When(/^I message everyone in "([^"]+)"$/, async function (name) {
	this.acted = true;
	await messageChatgroup(await this.db(), { meId: this.me.id, chatgroupId: this.chatgroups.get(name).id, body: 'Pray at 8 tonight' });
});
Then(/^"([^"]+)" gets the message once, in the group$/, async function (group) {
	const chatId = this.groups.get(group);
	const priya = await this.person('Priya');
	const chat = await chatView(this._db, { chatId, meId: priya.id });
	assert.equal(chat.messages.filter((m) => m.body === 'Pray at 8 tonight').length, 1);
});

When(/^I rename the chatgroup "([^"]+)" to "([^"]+)"$/, async function (from, to) {
	const cg = await chatgroup(this, from);
	const page = await openAsMe(this, '/connect');
	const box = await card(page, from);
	await box.getByRole('button', { name: 'Rename' }).click();
	await box.getByLabel('Chatgroup name').fill(to);
	await box.getByRole('button', { name: 'Save' }).click();
	this.cg = { ...cg, name: to };
});
Then(/^it is called "([^"]+)"$/, async function (name) {
	await this._page.locator('section[aria-label="Chatgroups"]').getByRole('group', { name }).waitFor();
});
When('I delete the chatgroup', async function () {
	const box = await card(this._page, this.cg.name);
	await box.getByRole('button', { name: 'Delete' }).click();
	await box.waitFor({ state: 'detached' });
});
Then('its chats go back to "ALL CHATS"', async function () {
	const all = this._page.locator('section[aria-label="All chats"]');
	for (const n of ['Aiko', 'DeShawn']) await all.getByText((await this.person(n)).name, { exact: true }).waitFor();
});

Given(/^my chats with (.+) are in Favorites$/, async function (list) {
	const db = await this.db();
	this.favs = {};
	for (const n of names(list)) {
		this.favs[n] = await direct(this, n);
		await setFavorite(db, { chatId: this.favs[n], meId: this.me.id, on: true });
	}
	await chatgroup(this, 'Prayer team', [this.favs[names(list)[0]]]);
});
Given(/^(\w+)'s chat has the most messages, then (\w+)'s, then (\w+)'s$/, async function (first, second, third) {
	const order = [first, second, third];
	// Aiko's chat gets the newest message, so a tie-break by date alone would put it first
	for (const [i, n] of order.entries()) {
		for (let k = 0; k < 6 - 2 * i; k++) await sendMessage(this._db, { chatId: this.favs[n], senderId: this.me.id, body: `Message ${k}` });
	}
	this.expected = order;
});
When('I open Connect', async function () {
	await openAsMe(this, '/connect');
});
Then(/^"Favorites" is the first chatgroup, already open, marked "([^"]+)"$/, async function (mark) {
	const first = this._page.locator('section[aria-label="Chatgroups"] [role="group"]').first();
	assert.equal(await first.getAttribute('aria-label'), 'Favorites');
	assert.equal(await first.locator(':scope > details').evaluate((d) => d.open), true);
	assert.match(await first.locator('[data-chatgroup-count]').innerText(), new RegExp(`3 chats · ${mark}$`));
});
Then(/^it lists (.+) in that order$/, async function (list) {
	const favs = this._page.locator('section[aria-label="Chatgroups"] [role="group"][aria-label="Favorites"] .title');
	const want = await Promise.all(names(list).map(async (n) => (await this.person(n)).name));
	assert.deepEqual(await favs.allInnerTexts(), want);
});
Then(/^my other chatgroups are closed and marked "([^"]+)"$/, async function (mark) {
	const box = this._page.locator('section[aria-label="Chatgroups"]').getByRole('group', { name: 'Prayer team', exact: true });
	assert.equal(await box.locator(':scope > details').evaluate((d) => d.open), false);
	assert.match(await box.locator('[data-chatgroup-count]').innerText(), new RegExp(`1 chat · ${mark}$`));
});

// ── Notices ──
When('Kingdom Connect sends me a notice', async function () {
	this.acted = true;
	this.chatId = await sendNotice(await this.db(), { toId: this.me.id, body: 'Your Proof of Act claim was reviewed.' });
});
Then('it arrives in a chat from {string}', async function (from) {
	const page = await openAsMe(this, '/connect');
	await page.getByRole('link', { name: new RegExp(from) }).click();
	await page.waitForURL(CHAT_URL);
	assert.equal((await currentChat(this)).title, from);
	await page.getByText('Your Proof of Act claim was reviewed.').waitFor();
});

// ── Filtered words ──
When('I type a message containing a filtered word', async function () {
	this.chatId = await direct(this, 'Marcus');
	const page = await openAsMe(this, `/connect/${this.chatId}`);
	await page.getByLabel('Message', { exact: true }).fill('This is bullshit');
});
// "I see a note asking me to reword it" and "\"Send message\" is disabled" are shared steps in profiles.steps.mjs
Then("pressing Enter doesn't send it", async function () {
	await this._page.getByLabel('Message', { exact: true }).press('Enter');
	await this._page.waitForTimeout(300);
	assert.equal((await chatView(this._db, { chatId: this.chatId, meId: this.me.id })).messages.length, 0);
});

// ── The prototype's simulated replies ──
// The prototype answered for other members automatically. The real app has real people, so these stay pending.
When(/^I send (\w+) a message$/, function (_name) { return 'pending'; });
Then(/^(\w+) replies a moment later$/, function (_name) { return 'pending'; });
When('I send a message in a group chat', function () { return 'pending'; });
Then('one or two members answer a moment apart', function () { return 'pending'; });
