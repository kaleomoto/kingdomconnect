// File 01: joining and signing in with Google or Apple, in a real browser against the SvelteKit app.
// Google and Apple are played by features/support/fake-providers.mjs.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { signUp } from '../../src/lib/server/accounts.js';
import { finishJoining, resolveIdentity } from '../../src/lib/server/oauth.js';
import { slugifyHandle } from '../../src/lib/units.js';
import { fake } from '../support/fake-providers.mjs';
import { APP_URL } from '../support/world.mjs';

const subFor = (provider, email) => `${provider}-${createHash('sha256').update(email).digest('hex').slice(0, 16)}`;
const relayEmail = 'x7k2m9q4pd@privaterelay.appleid.com';

/** Press "Continue with Google/Apple" on the sign-in page and wait until we're back on our site */
async function continueWith(world, provider, path = '/signin') {
	const page = await world.open(path);
	await page.getByRole('link', { name: `Continue with ${provider === 'google' ? 'Google' : 'Apple'}` }).click();
	await page.waitForURL((u) => u.origin === APP_URL && !u.pathname.startsWith('/auth/'), { timeout: 15000 });
	await page.waitForSelector('html[data-ready]');
	return page;
}
async function connectOnAccountPage(world, provider) {
	const page = await world.open('/account');
	await page.getByRole('link', { name: `Connect ${provider === 'google' ? 'Google' : 'Apple'}` }).click();
	await page.waitForURL((u) => u.origin === APP_URL && !u.pathname.startsWith('/auth/'), { timeout: 15000 });
	await page.waitForSelector('html[data-ready]');
}
/** Make an account the way joining with Google or Apple does, on the server */
async function joinedWith(world, provider, identity, handle) {
	const db = await world.db();
	const r = await resolveIdentity(db, { provider, emailVerified: true, privateEmail: false, ...identity });
	const { accountId } = await finishJoining(db, { pendingId: r.pendingId, name: identity.name || 'Leilani Kahale', handle });
	return { accountId, handle };
}
async function signedInBrowser(world, token) {
	await world.page();
	await world._ctx.addCookies([{ name: 'kc_session', value: token, url: APP_URL }]);
}
const headerHandle = async (page) => (await page.locator('nav[aria-label="Main"] a[href^="/u/"]').innerText()).trim();

// ── Choosing a provider ──
When(/^I choose "Continue with Google" and Google confirms I'm "([^"]+)" at "([^"]+)"$/, async function (name, email) {
	fake.google = { sub: subFor('google', email), email, name, emailVerified: true };
	await continueWith(this, 'google');
});
When(/^I choose "Continue with Apple" and Apple confirms I'm "([^"]+)" with a private relay email$/, async function (name) {
	const [firstName, ...rest] = name.split(' ');
	fake.apple = { sub: 'apple-001234.abcd', email: relayEmail, firstName, lastName: rest.join(' '), privateEmail: true, sendName: true };
	await continueWith(this, 'apple');
});
When('I choose "Continue with Google" and Google confirms it\'s me again', async function () {
	fake.google = { ...this.google };
	await continueWith(this, 'google');
});
When('I choose "Continue with Apple" again and Apple sends no name', async function () {
	fake.apple = { ...this.apple, sendName: false };
	await continueWith(this, 'apple');
});
When('I choose "Continue with Google" and then cancel at Google', async function () {
	fake.cancel = true;
	await continueWith(this, 'google');
});
When('a Google sign-in reply arrives with a state that doesn\'t match the one we sent', async function () {
	fake.google = { sub: subFor('google', 'leilani@gmail.com'), email: 'leilani@gmail.com', name: 'Leilani Kahale' };
	fake.wrongState = true;
	await continueWith(this, 'google');
});
When(/^Google's reply carries an identity token (signed by someone else|issued for another app|that has expired|for a different sign-in)$/, async function (problem) {
	fake.google = { sub: subFor('google', 'leilani@gmail.com'), email: 'leilani@gmail.com', name: 'Leilani Kahale' };
	fake.tamper = problem;
	await continueWith(this, 'google');
});

// ── Joining ──
Then(/^I'm asked to choose my name and .tru username, with "([^"]+)" and "([^"]+)" suggested$/, async function (name, handle) {
	const page = this._page;
	assert.equal(new URL(page.url()).pathname, '/join/finish');
	assert.equal(await page.getByLabel('Your name').inputValue(), name);
	assert.equal(await page.getByLabel('Your .tru name').inputValue(), handle);
});
When('I finish joining', async function () {
	const page = this._page;
	const join = page.getByRole('button', { name: /^Join the Community/ });
	await page.waitForFunction(() => !document.querySelector('button.btn.block')?.disabled);
	await page.getByLabel(/I agree to the Terms of Service/).check();
	await join.click();
	await page.waitForURL(/\/welcome$/); // new members can set up their profile first (file 01)
	await page.waitForSelector('html[data-ready]');
});
Then(/^I'm signed in as @(\w+)\.tru$/, async function (handle) {
	assert.equal(await headerHandle(this._page), `@${handle}`);
});
Then('my account has no password, so I sign in with Google', async function () {
	const page = await this.open('/account');
	await page.locator('[data-method="password"]').filter({ hasText: 'Not set' }).waitFor();
	await page.locator('[data-method="google"]').filter({ hasText: 'Connected' }).waitFor();
});
Then('my account uses Apple\'s private relay email', async function () {
	const page = await this.open('/account');
	assert.equal((await page.locator('[data-account="email"]').innerText()).trim(), relayEmail);
	await page.locator('[data-method="apple"]').filter({ hasText: 'Connected' }).waitFor();
});

// ── Coming back ──
Given(/^I joined with Google as "([^"]+)"$/, async function (email) {
	this.google = { sub: subFor('google', email), email, name: 'Leilani Kahale', emailVerified: true };
	this.joined = await joinedWith(this, 'google', { subject: this.google.sub, email, name: 'Leilani Kahale' }, 'leilanikahale');
});
Given('I joined with Apple', async function () {
	this.apple = { sub: 'apple-001234.abcd', email: relayEmail, privateEmail: true };
	this.joined = await joinedWith(this, 'apple', { subject: this.apple.sub, email: relayEmail, name: 'Leilani Kahale' }, 'leilanikahale');
});
Then('I\'m signed in to the same account, without being asked for a username', async function () {
	assert.equal(new URL(this._page.url()).pathname, '/feed');
	assert.equal(await headerHandle(this._page), `@${this.joined.handle}`);
});

// ── Accounts found by email, and connecting ──
Given(/^a member joined with a password using "([^"]+)"$/, async function (email) {
	await signUp(await this.db(), { name: 'Leilani K.', handle: slugifyHandle(email.split('@')[0]) + '_pw', email, password: 'correct horse battery' });
});
Given(/^I joined with a password using "([^"]+)"$/, async function (email) {
	const handle = slugifyHandle(email.split('@')[0]);
	const r = await signUp(await this.db(), { name: 'Leilani Kahale', handle, email, password: 'correct horse battery' });
	this.joined = { accountId: r.accountId, handle, email };
	await signedInBrowser(this, r.token);
});
Given(/^another member connected Google as "([^"]+)"$/, async function (email) {
	const db = await this.db();
	const r = await signUp(db, { name: 'Someone Else', handle: 'someoneelse', email: 'someone@example.com', password: 'correct horse battery' });
	this.google = { sub: subFor('google', email), email, name: 'Leilani Kahale', emailVerified: true };
	await resolveIdentity(db, { provider: 'google', subject: this.google.sub, email, emailVerified: true, name: 'Leilani Kahale' }, { currentAccountId: r.accountId });
});
When(/^I connect Google on my Account page and Google confirms I'm "([^"]+)" at "([^"]+)"$/, async function (name, email) {
	this.google = { sub: subFor('google', email), email, name, emailVerified: true };
	fake.google = this.google;
	await connectOnAccountPage(this, 'google');
});
When('I connect Google on my Account page and Google confirms it\'s that same Google account', async function () {
	fake.google = { ...this.google };
	await connectOnAccountPage(this, 'google');
});
Then('my Account page shows Google as connected', async function () {
	const page = this._page;
	assert.equal(new URL(page.url()).pathname, '/account');
	await page.getByText('✓ Google is connected. You can sign in with it now.').waitFor();
	await page.locator('[data-method="google"]').filter({ hasText: 'Connected' }).waitFor();
	await page.locator('[data-method="password"]').filter({ hasText: 'Set' }).waitFor();
});
Then('I can sign in with Google or with my password', async function () {
	const page = this._page;
	await page.getByRole('button', { name: 'Sign out' }).click();
	await page.waitForURL((u) => !u.pathname.startsWith('/account'));
	fake.google = { ...this.google };
	await continueWith(this, 'google');
	assert.equal(await headerHandle(page), `@${this.joined.handle}`);
	await page.getByRole('button', { name: 'Sign out' }).click();
	await page.waitForURL((u) => !u.pathname.startsWith('/feed'));
	await this.open('/signin');
	await page.getByLabel('Email').fill(this.joined.email);
	await page.getByLabel('Password').fill('correct horse battery');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await page.waitForURL(/\/feed$/);
	assert.equal(await headerHandle(page), `@${this.joined.handle}`);
});

// ── Not signed in ──
Then('I\'m not signed in', async function () {
	const page = this._page;
	assert.equal(await page.getByRole('button', { name: 'Sign out' }).count(), 0);
	const r = await page.request.get('/wallet', { maxRedirects: 0 });
	assert.equal(r.status(), 303, 'members-only pages still send me to sign in');
});
Then('I\'m back on the sign-in page and not signed in', async function () {
	const page = this._page;
	assert.equal(new URL(page.url()).pathname, '/signin');
	assert.equal(await page.getByRole('button', { name: 'Sign out' }).count(), 0);
	await page.getByText('Sign-in was cancelled.').waitFor();
});
