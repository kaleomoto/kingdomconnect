// File 01 runs in a real browser against the SvelteKit app (which runs in this process on the scenario's database)
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { signUp, createOrganization } from '../../src/lib/server/accounts.js';
import { createPost } from '../../src/lib/server/posts.js';

Given('I am on the Kingdom Connect front page', async function () {
	await this.open('/');
});
Given('I am not signed in', async function () {
	assert.equal(await this._page.getByRole('button', { name: 'Sign out' }).count(), 0);
});

/** The sign-up form, reached from the front page's Join button */
async function form(world) {
	const page = await world.page();
	if (!new URL(page.url()).pathname.startsWith('/signup')) {
		await page.getByRole('link', { name: /join/i }).first().click();
		await page.waitForURL(/\/signup/);
		await page.waitForSelector('html[data-ready]');
	}
	return page;
}
const settle = (page) => page.waitForTimeout(450); // the availability check waits 250 ms after typing

When(/^I type "([^"]*)" as my name$/, async function (name) {
	const page = await form(this);
	await page.getByLabel('Your name').fill(name);
	await settle(page);
});
When(/^I change my name to "([^"]*)"$/, async function (name) {
	const page = await form(this);
	await page.getByLabel('Your name').fill(name);
});
When(/^I type "([^"]*)" as my username$/, async function (handle) {
	const page = await form(this);
	await page.getByLabel('Your .tru name').fill(handle);
	await settle(page);
});
Given(/^I typed "([^"]*)" as my username$/, async function (handle) {
	const page = await form(this);
	await page.getByLabel('Your .tru name').fill(handle);
});

Then(/^my username (?:is suggested as|stays|becomes) "([^"]*)"$/, async function (handle) {
	assert.equal(await this._page.getByLabel('Your .tru name').inputValue(), handle);
});

Given(/^a (member|church|business) already uses the username "([^"]+)"$/, async function (kind, handle) {
	const db = await this.db();
	if (kind === 'member') await signUp(db, { name: 'Marcus T.', handle, email: `${handle}@example.com`, password: 'password123' });
	else {
		const owner = await signUp(db, { name: 'Page Owner', handle: `owner_${kind}`, email: `owner_${kind}@example.com`, password: 'password123' });
		await createOrganization(db, { kind, name: kind === 'church' ? 'Grace Community Church' : 'Kaino Boat Repair', handle, creatorId: owner.accountId });
	}
});

const joinButton = (page) => page.getByRole('button', { name: /^Join the Community/ });
Then("I can't join", async function () {
	assert.equal(await joinButton(this._page).isDisabled(), true);
});
Then(/^the "Join the Community →" button is (enabled|disabled)$/, async function (state) {
	assert.equal(await joinButton(this._page).isDisabled(), state === 'disabled');
	assert.equal((await joinButton(this._page).innerText()).trim(), 'Join the Community →');
});
// ── The password, typed twice ──
const PASSWORD = 'correct horse battery';
Given('I filled in the form to join', async function () {
	const page = await form(this);
	await page.getByLabel('Your name').fill('Kaleo Test');
	await page.getByText('@kaleotest.tru is available').waitFor();
	await page.getByLabel('Email').fill('kaleo@example.com');
	await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
});
When(/^I type (a different|the same) password in "Confirm password"$/, async function (which) {
	await this._page.getByLabel('Confirm password').fill(which === 'the same' ? PASSWORD : 'correct horse batteries');
});
Then('joining signs me in', async function () {
	await this._page.getByLabel(/I agree to the Terms of Service/).check();
	await joinButton(this._page).click();
	await this._page.waitForURL(/\/welcome$/);
	const { rows } = await this._db.query(`select owner_id from handles where handle = 'kaleotest'`);
	assert.equal(rows.length, 1);
});
When('someone sends the join form with two different passwords', async function () {
	// Straight to the server, as a browser with the page's checks turned off would
	const page = await this.page();
	await this.open('/signup');
	this.response = await page.request.post(`${new URL(page.url()).origin}/signup`, {
		form: { name: 'Kaleo Test', handle: 'kaleotest', email: 'kaleo@example.com', password: PASSWORD, confirm: 'something else entirely', agree: 'yes' },
		headers: { origin: new URL(page.url()).origin, 'x-sveltekit-action': 'true' }
	});
});
Then('no account is made', async function () {
	const { rows } = await this._db.query(`select 1 from handles where handle = 'kaleotest'`);
	assert.equal(rows.length, 0);
});
Then(/^they see "([^"]+)"$/, async function (text) {
	if (!this.response && this._page) return this._page.getByText(text, { exact: false }).first().waitFor({ timeout: 5000 }); // on screen (file 17)
	const body = await this.response.json();
	assert.equal(body.type, 'failure');
	assert.ok(body.data.includes(text), body.data);
});

Then(/^I see a note asking me to reword "([^"]+)"$/, async function (masked) {
	const note = this._page.getByRole('alert').filter({ hasText: 'reword' });
	await note.waitFor({ timeout: 5000 });
	assert.match(await note.innerText(), new RegExp(masked.replace(/\*/g, '\\*')));
});

// ── Shared posts: hidden until the visitor joins ──
async function sharedPost(world) {
	if (world.shared) return world.shared;
	const marcus = await world.person('Marcus');
	const post = await createPost(await world.db(), { actorId: marcus.id, content: 'Our youth group is packing food boxes Saturday, come help!' });
	world.shared = { id: post.id, marcus, content: 'Our youth group is packing food boxes Saturday, come help!' };
	return world.shared;
}
const linkFor = (template, id) => template.replace('<postId>', id);
async function openShared(world, hash) {
	const page = await world.open(`/${hash}`);
	await page.waitForURL((u) => u.pathname === `/p/${world.shared.id}`);
	await page.waitForSelector('html[data-ready]');
	return page;
}

Given('someone shared a post with the link {string}', async function (template) {
	const { id } = await sharedPost(this);
	this.link = linkFor(template, id);
});
When('I open that link while signed out', async function () {
	await openShared(this, this.link);
});
Then(/^I see that (\w+) shared a post with me$/, async function (name) {
	const p = await this.person(name);
	assert.equal((await this._page.locator('h1').innerText()).trim(), `${p.name} shared a post with you`);
});
Then('the post itself is hidden', async function () {
	await this._page.locator('[data-post-hidden]').waitFor();
	assert.equal(await this._page.getByText(this.shared.content).count(), 0);
	assert.equal(await this._page.locator('[data-post-id]').count(), 0);
});
Then('I can choose {string} or {string}', async function (a, b) {
	for (const name of [a, b]) {
		const href = await this._page.getByRole('link', { name, exact: true }).getAttribute('href');
		assert.match(href, new RegExp(`next=${encodeURIComponent(`/p/${this.shared.id}?from=marcust`).replace(/[?]/g, '\\?')}$`));
	}
});

Given('I opened a shared post link while signed out', async function () {
	const { id } = await sharedPost(this);
	await openShared(this, `#p.${id}.marcust`);
});
When('I join', async function () {
	const page = this._page;
	await page.getByRole('link', { name: 'Sign up', exact: true }).click();
	await page.waitForURL(/\/signup\?next=/);
	await page.waitForSelector('html[data-ready]');
	await page.getByLabel('Your name').fill('Kaleo Test');
	await page.getByText('@kaleotest.tru is available').waitFor();
	await page.getByLabel('Email').fill('kaleo@example.com');
	await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await page.getByLabel('Confirm password').fill(PASSWORD);
	await page.getByLabel(/I agree to the Terms of Service/).check();
	await joinButton(page).click();
});
Then('the shared post opens inside the app', async function () {
	const page = this._page;
	await page.waitForURL((u) => u.pathname === `/p/${this.shared.id}`);
	await page.locator(`[data-post-id="${this.shared.id}"]`).getByText(this.shared.content).waitFor();
	await page.getByText('Shared with you by Marcus T.').waitFor();
	await page.getByRole('button', { name: 'Sign out' }).waitFor(); // signed in, inside the app
});

When('I open a link in the older form {string}', async function (template) {
	const { id } = await sharedPost(this);
	const page = await openShared(this, linkFor(template, id));
	this.older = { url: page.url(), heading: await page.locator('h1').innerText() };
});
Then('it is treated the same as the newer {string} form', async function (template) {
	const page = await openShared(this, linkFor(template, this.shared.id));
	assert.equal(page.url(), this.older.url);
	assert.equal(await page.locator('h1').innerText(), this.older.heading);
	assert.equal(this.older.heading, 'Marcus T. shared a post with you');
});

