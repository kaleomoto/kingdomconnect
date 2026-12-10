// File 01 runs in a real browser against the SvelteKit app (which runs in this process on the scenario's database)
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { signUp, createOrganization } from '../../src/lib/server/accounts.js';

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
Then(/^I see a note asking me to reword "([^"]+)"$/, async function (masked) {
	const note = this._page.getByRole('alert').filter({ hasText: 'reword' });
	await note.waitFor({ timeout: 5000 });
	assert.match(await note.innerText(), new RegExp(masked.replace(/\*/g, '\\*')));
});
