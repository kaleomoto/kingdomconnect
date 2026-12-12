// Browser walk-through of the foundation screens: sign-up, feed, loves, wallet, sign-in.
// Run against a dev or preview server with a fresh database:
//   rm -rf .data && npm run dev            (in one terminal)
//   BASE_URL=http://127.0.0.1:5173 npm run test:e2e
// Set PLAYWRIGHT_CHROMIUM_PATH to use a Chromium that's already installed.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173';
const SHOTS = process.env.SHOTS_DIR || '';
const run = Date.now().toString(36).slice(-5);
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
if (SHOTS) await mkdir(SHOTS, { recursive: true });

let passed = 0;
const step = async (name, fn) => {
	try { await fn(); passed++; console.log(`  ✓ ${name}`); }
	catch (e) { console.log(`  ✗ ${name}\n    ${e.message.split('\n')[0]}`); await browser.close(); process.exit(1); }
};
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
const go = async (page, path) => { await page.goto(`${BASE}${path}`); await page.waitForSelector('html[data-ready]'); };
const balance = async (page, token) => (await page.locator(`[data-bal="${token}"]`).getAttribute('data-entry')).trim();

async function signUp(page, name, email) {
	await go(page, '/signup');
	await page.getByLabel('Your name').fill(name);
	await page.getByText(/is available/).waitFor();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
	await page.getByLabel('Confirm password').fill('correct horse battery');
	await page.getByLabel(/I agree to the Terms of Service/).check();
	await page.getByRole('button', { name: 'Join the Community' }).click();
	// New members can set up their profile first; the daily grant arrives on that first page
	await page.waitForURL(/\/welcome$/);
	await page.waitForSelector('html[data-ready]');
	const grant = await page.getByRole('status').filter({ hasText: '+10 TRUgv' }).innerText().catch(() => '');
	await shot(page, `02b-welcome-${name.split(' ')[0].toLowerCase()}`);
	await page.getByRole('button', { name: 'Skip for now' }).click();
	await page.waitForURL(/\/match$/);
	await go(page, '/feed');
	return grant;
}

const alice = { name: `Alice ${run}`, handle: `alice${run}`, email: `alice.${run}@example.com` };
const bob = { name: `Bob ${run}`, handle: `bob${run}`, email: `bob.${run}@example.com` };
const ctxA = await browser.newContext({ viewport: { width: 430, height: 900 } });
const ctxB = await browser.newContext({ viewport: { width: 430, height: 900 } });
const a = await ctxA.newPage();
const b = await ctxB.newPage();
const errors = [];
for (const p of [a, b]) p.on('pageerror', (e) => errors.push(e.message));

console.log(`Kingdom Connect browser walk-through (${BASE})`);

await step('home page shows the welcome and a Join button', async () => {
	await go(a, '/');
	await a.getByRole('link', { name: /join/i }).first().waitFor();
	await shot(a, '01-home');
});

await step('members-only pages send visitors to sign in', async () => {
	await a.goto(`${BASE}/wallet`);
	await a.waitForURL(/\/signin\?next=%2Fwallet/);
});

await step('sign-up suggests a .tru name from the name and checks it', async () => {
	await go(a, '/signup');
	await a.getByLabel('Your name').fill(alice.name);
	assert.equal(await a.getByLabel('Your .tru name').inputValue(), alice.handle);
	await a.getByText(`@${alice.handle}.tru is available`).waitFor();
	await shot(a, '02-signup');
});

await step('Alice joins, skips profile setup, and gets her daily grant', async () => {
	assert.match(await signUp(a, alice.name, alice.email), /\+10 TRUgv/);
});

await step('the word filter blocks a bad post before it is sent', async () => {
	await a.getByLabel('Share with the community').fill('this is bullshit');
	await a.getByText(/doesn't allow profanity/).waitFor();
	assert.equal(await a.getByRole('button', { name: 'Post', exact: true }).isDisabled(), true);
});

await step('Alice shares a testimony', async () => {
	await a.getByRole('radio', { name: /Testimony/ }).click();
	await a.getByLabel('Share with the community').fill(`God provided a car for our family this week. Thank you all for praying! (${run})`);
	await a.getByRole('button', { name: 'Post', exact: true }).click();
	const post = a.locator('article.post').filter({ hasText: `praying! (${run})` });
	await post.waitFor();
	await post.getByText('🙏 Testimony').waitFor();
	assert.equal(await post.getByRole('button', { name: /Love with/ }).count(), 0, 'no love buttons on your own post');
	await shot(a, '03-feed-alice');
});

await step('a taken .tru name is flagged on sign-up', async () => {
	await go(b, '/signup');
	await b.getByLabel('Your .tru name').fill(alice.handle);
	await b.getByText(`@${alice.handle}.tru is already taken`).waitFor();
});

await step('Bob joins and loves Alice’s testimony with 5 TRUgv', async () => {
	await signUp(b, bob.name, bob.email);
	const post = b.locator('article.post').filter({ hasText: `praying! (${run})` });
	await post.getByRole('button', { name: 'Love with 5 TRUgv' }).click();
	await b.getByRole('status').filter({ hasText: 'Loved with 5 TRUgv' }).waitFor();
	await post.locator('[data-loved]').filter({ hasText: '♥ 5 TRUgv · 1 love' }).waitFor();
	await shot(b, '04-feed-bob-loved');
});

await step('Bob’s wallet shows 10 − 5 = 5 TRUgv and the love in history', async () => {
	await b.getByRole('link', { name: 'Me', exact: true }).click();
	await b.getByRole('link', { name: /💰 Wallet/ }).click();
	await b.waitForURL(/\/wallet$/);
	assert.equal(await balance(b, 'TRUG'), '5 TRUgv');
	await b.locator('[data-tx]').filter({ hasText: 'Love' }).filter({ hasText: '−5 TRUgv' }).waitFor();
	await b.getByRole('button', { name: 'Send TRUg' }).click();
});

await step('sending more than the balance is refused', async () => {
	await b.getByLabel('To', { exact: true }).fill(`@${alice.handle}.tru`);
	await b.getByLabel(/^Amount/).fill('50');
	await b.getByRole('button', { name: 'Send', exact: true }).click();
	await b.getByRole('alert').filter({ hasText: /enough/i }).waitFor();
	assert.equal(await balance(b, 'TRUG'), '5 TRUgv');
});

await step('Bob sends Alice 3 TRUgv with a note', async () => {
	await b.getByLabel('To', { exact: true }).fill(`@${alice.handle}.tru`);
	await b.getByLabel(/^Amount/).fill('3');
	await b.getByLabel('Note (optional)').fill('For gas money');
	await b.getByRole('button', { name: 'Send', exact: true }).click();
	await b.getByRole('status').filter({ hasText: 'Sent 3 TRUgv' }).waitFor();
	assert.equal(await balance(b, 'TRUG'), '2 TRUgv');
	await shot(b, '05-wallet-bob');
});

await step('TRUcys only take whole numbers', async () => {
	await b.getByRole('radio', { name: 'TRUcys' }).click();
	await b.getByLabel('To', { exact: true }).fill(`@${alice.handle}.tru`);
	await b.getByLabel(/^Amount/).fill('1.5');
	await b.getByRole('button', { name: 'Send', exact: true }).click();
	await b.getByRole('alert').filter({ hasText: /whole/i }).waitFor();
});

await step('Alice signs out and back in, and sees 10 + 5 + 3 = 18 TRUgv', async () => {
	await a.getByRole('button', { name: 'Sign out' }).click();
	await a.waitForURL((u) => !u.pathname.startsWith('/feed'));
	await go(a, '/signin');
	await a.getByLabel('Email').fill(alice.email);
	await a.getByLabel('Password').fill('wrong password');
	await a.getByRole('button', { name: 'Sign in' }).click();
	await a.getByRole('alert').waitFor();
	await a.getByLabel('Password').fill('correct horse battery');
	await a.getByRole('button', { name: 'Sign in' }).click();
	await a.waitForURL(/\/feed$/);
	await go(a, '/wallet');
	assert.equal(await balance(a, 'TRUG'), '18 TRUgv');
	await a.locator('[data-tx]').filter({ hasText: `@${bob.handle}.tru` }).filter({ hasText: '+3 TRUgv' }).waitFor();
	await shot(a, '06-wallet-alice');
});

await step('profile pages show posts, Supporters, and send money', async () => {
	await go(b, `/u/${alice.handle}`);
	await b.getByText(`praying! (${run})`).waitFor();
	// Bob's love made him one of Alice's supporters
	assert.equal((await b.locator('[data-profile-count="Supporters"] strong').innerText()).trim(), '1');
	await shot(b, '08-profile-alice');
	await b.getByRole('button', { name: /Send money/ }).click();
	await b.getByRole('link', { name: 'Send TRUg' }).click();
	await b.waitForURL(/\/wallet\?to=/);
	assert.equal(await b.getByLabel('To', { exact: true }).inputValue(), `@${alice.handle}.tru`);
});

await step('Alice edits her profile and sees Bob among her supporters', async () => {
	await go(a, `/u/${alice.handle}`);
	await a.getByRole('link', { name: 'Edit profile' }).click();
	await a.waitForURL(/\/profile\/edit$/);
	await a.waitForSelector('html[data-ready]');
	await a.getByLabel('Bio').fill('Mom of three. I love to bake and help with tutoring.');
	await a.getByLabel('Job title').fill('Teacher');
	await a.getByRole('button', { name: 'Save Profile' }).click();
	await a.waitForURL(new RegExp(`/u/${alice.handle}\\?saved=1$`));
	await a.getByText('Mom of three.').waitFor();
	await shot(a, '09-profile-alice-own');
	await go(a, `/u/${alice.handle}/supporters`);
	await a.locator(`[data-support-row="${bob.handle}"]`).waitFor();
	await shot(a, '10-supporters-alice');
});

await step('the page never scrolls sideways on a phone', async () => {
	for (const p of [a, b]) {
		const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
		assert.equal(wide, false);
	}
});

await step('no script errors in the browser', async () => {
	assert.deepEqual(errors, []);
});

await browser.close();
console.log(`\n${passed} steps passed`);
