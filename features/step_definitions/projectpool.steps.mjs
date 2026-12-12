// File 19: ProjectPool timers and Proof of Act. Timers are run on the ProjectPool page where the page is
// what's being checked (the counter, the one-timer rule, trimming, claiming, witnessing); long stretches of
// time (hours) are set up with the server's own timer functions, given the times.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { addCustomItem, setItems } from '../../src/lib/server/match.js';
import { openDirect } from '../../src/lib/server/messages.js';
import { exchangeTrutyu } from '../../src/lib/server/jubilee.js';
import {
	approveClaim, rejectClaim, requestClaim, sendToWitness, startTimer, pauseTimer, removeTime, timerBoard, weightOf, TRUTYS
} from '../../src/lib/server/projectpool.js';
import { categoryAverage, parseRemove } from '../../src/lib/job-weights.js';

const HOUR = 3_600_000;
const num = (s) => Number(String(s).replace(/,/g, ''));

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const card = (page, name) => page.locator(`article[data-timer="${name}"]`);
async function timerOf(world, name, who = world.me) {
	const b = await timerBoard(world._db ?? (await world.db()), who.id);
	return [...b.offers, ...b.personal].find((t) => t.name === name);
}
const trutyu = async (world, who = world.me) => (await world.balance({ type: 'person', id: who.id }, 'TRUT')) / TRUTYS;
const trucys = (world, who = world.me) => world.balance({ type: 'person', id: who.id }, 'TRUC');

/** A paused timer with some hours on it, ending now */
async function timed(world, hours, name = 'home repair') {
	const db = await world.db(), now = Date.now();
	await startTimer(db, { accountId: world.me.id, name, now: now - hours * HOUR });
	await pauseTimer(db, { accountId: world.me.id, name, now });
	world.timerName = name;
}
/** Marcus is someone I talk to, so he's among the witnesses I can choose */
async function marcusAsWitness(world) {
	const m = await world.person('Marcus');
	await openDirect(await world.db(), { meId: world.me.id, type: 'person', id: m.id });
	return m;
}
/** 2 hours of home repair (2,400 TRUtyu) sent to Marcus to witness */
async function claimSentTo(world, witness) {
	await timed(world, 2);
	await requestClaim(world._db, { accountId: world.me.id, name: 'home repair' });
	world.claim = await sendToWitness(world._db, { accountId: world.me.id, name: 'home repair', witness: witness.handle });
	world.witness = witness;
	world.before = { trutyu: await trutyu(world), trucys: await trucys(world) };
	return world.claim;
}

Given(/^I offer "([^"]+)", which earns (\d+) TRUtyu per minute$/, async function (item, rate) {
	const db = await this.db();
	await setItems(db, { actorId: this.me.id, kind: 'offer', items: [item] });
	assert.equal(await weightOf(db, item), rate);
});

// ── Timers earn one TRUtyu at a time ──

Given(/^a job earns (\d+) TRUtyu per minute$/, async function (rate) {
	await (await this.db()).query(`insert into job_weight_overrides (name, weight) values ('home repair', $1)`, [rate]);
});
Then('the timer shows {string}', async function (text) {
	const page = await openAs(this, '/projectpool');
	await card(page, 'home repair').getByText(text, { exact: true }).waitFor();
});

When(/^I run the "([^"]+)" timer for (\d+) seconds$/, async function (name, seconds) {
	const page = await openAs(this, '/projectpool');
	const c = card(page, name);
	await c.locator('[data-timer-earned]').evaluate((el) => {
		window.__counts = [];
		new MutationObserver(() => window.__counts.push(el.textContent)).observe(el, { characterData: true, childList: true, subtree: true });
	});
	await c.getByRole('button', { name: `Start ${name} timer` }).click();
	await page.locator(`article[data-timer="${name}"][data-running="true"]`).waitFor();
	await page.waitForTimeout(seconds * 1000 + 300);
	await c.getByRole('button', { name: `Pause ${name} timer` }).click();
	await page.locator(`article[data-timer="${name}"][data-running="false"]`).waitFor();
	this.counts = await page.evaluate(() => window.__counts);
});
Then(/^the counter shows (\d+) TRUtyu, having counted (\d+), (\d+), (\d+)$/, async function (total, a, b, c) {
	assert.equal(await card(this._page, 'home repair').locator('[data-timer-earned]').innerText(), String(total));
	const seen = [...new Set(this.counts.filter((x) => x !== '0'))];
	assert.deepEqual(seen, [a, b, c].map(String), `counted ${this.counts.join(', ')}`);
});

When(/^I run the timer for (\d+) seconds, pause, then run it (\d+) more second$/, async function (first, more) {
	const db = await this.db(), t0 = Date.now() - 60_000;
	await startTimer(db, { accountId: this.me.id, name: 'home repair', now: t0 });
	await pauseTimer(db, { accountId: this.me.id, name: 'home repair', now: t0 + first * 1000 });
	assert.equal((await timerOf(this, 'home repair')).earned, 0, 'two thirds of a TRUtyu so far');
	await startTimer(db, { accountId: this.me.id, name: 'home repair', now: t0 + 10_000 });
	await pauseTimer(db, { accountId: this.me.id, name: 'home repair', now: t0 + 10_000 + more * 1000 });
});
Then(/^I have earned (\d+) TRUtyu$/, async function (n) {
	assert.equal((await timerOf(this, 'home repair')).earned, n);
});

Given(/^my "([^"]+)" timer is running$/, async function (name) {
	await startTimer(await this.db(), { accountId: this.me.id, name });
	this.timerName = name;
});
Given('my timer is running', async function () {
	await startTimer(await this.db(), { accountId: this.me.id, name: 'home repair' });
	this.timerName = 'home repair';
});
When('I start another timer', async function () {
	const page = await openAs(this, '/projectpool');
	await card(page, 'prayer').getByRole('button', { name: 'Start prayer timer' }).click();
	await card(page, 'prayer').getByRole('alert').waitFor();
	assert.equal((await timerOf(this, 'prayer')).running, false);
});

When(/^a timer runs for (\d+) hours$/, async function (hours) {
	await startTimer(await this.db(), { accountId: this.me.id, name: 'home repair', now: Date.now() - hours * HOUR - 5 * 60_000 });
});
Then('it stops by itself', async function () {
	const page = await openAs(this, '/projectpool');
	const c = card(page, 'home repair');
	await c.getByText('10h MAX').waitFor();
	assert.equal(await c.getAttribute('data-running'), 'false');
	assert.match(await c.locator('[data-timer-clock]').innerText(), /^10:00:00/);
	await assert.rejects(startTimer(this._db, { accountId: this.me.id, name: 'home repair' }), { message: '⏱ Session limit reached — claim to continue' });
});
Then(/^earnings are capped at (\d+) hours' worth$/, async function (hours) {
	const t = await timerOf(this, 'home repair');
	assert.equal(t.ms, hours * HOUR);
	assert.equal(t.earned, hours * 60 * 20);
	assert.equal(await card(this._page, 'home repair').locator('[data-timer-earned]').innerText(), '12000');
});

When(/^I switch to another app for (\d+) minutes and come back$/, async function (minutes) {
	const page = await this.page();
	await page.clock.install();
	await openAs(this, '/projectpool');
	const clock = card(page, 'home repair').locator('[data-timer-clock]');
	this.clockBefore = await clock.innerText();
	await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
	await page.clock.fastForward(minutes * 60_000);
	await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
	this.minutes = minutes;
});
Then(/^the timer shows (\d+) more minutes, read from the clock$/, async function (minutes) {
	const clock = card(this._page, 'home repair').locator('[data-timer-clock]');
	const secs = (t) => t.split(':').reduce((a, x) => a * 60 + Number(x), 0);
	assert.ok(secs(this.clockBefore) < 30, this.clockBefore);
	const after = secs(await clock.innerText());
	assert.ok(after >= minutes * 60 && after < minutes * 60 + 30, `${this.clockBefore} → ${await clock.innerText()}`);
});

// ── Personal timers ──

Then(/^the personal timer "([^"]+)" earns (\d+) TRUtyu per minute$/, async function (activity, rate) {
	assert.equal(await weightOf(await this.db(), activity), rate);
	const page = await openAs(this, '/projectpool');
	await card(page, activity).getByText(`${rate} TRUtyu/min`, { exact: true }).waitFor();
});
When('I add a personal timer named {string}', async function (name) {
	const page = await openAs(this, '/projectpool');
	await page.getByLabel('New personal timer').fill(name);
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('status').filter({ hasText: `⏱ Added “${name}”` }).waitFor();
	this.added = name;
});
Then('it appears among my timers', async function () {
	await card(this._page, this.added).getByRole('button', { name: `Start ${this.added} timer` }).waitFor();
	await this._page.reload();
	await card(this._page, this.added).waitFor();
});

Given('I added the custom offer {string} under Music', async function (item) {
	await addCustomItem(await this.db(), { actorId: this.me.id, kind: 'offer', item, category: 'music' });
	this.custom = item;
});
Then('its timer earns Music\'s average weight, not ×1', async function () {
	const avg = categoryAverage('music');
	assert.equal(avg, 25);
	assert.equal(await weightOf(this._db, this.custom), avg);
	const page = await openAs(this, '/projectpool');
	await card(page, this.custom).getByText(`×${avg}`, { exact: true }).waitFor();
});

// ── Trimming time ──

Given(/^I paused my timer at (\d+) hours$/, async function (hours) {
	await timed(this, hours);
});
When('I remove {string} from it', async function (typed) {
	const page = await openAs(this, '/projectpool');
	const c = card(page, 'home repair');
	await c.getByRole('button', { name: '✂️ Accidentally tracked a break? Adjust time' }).click();
	await c.getByLabel('Time to remove').fill(typed);
	await c.getByRole('button', { name: 'Apply' }).click();
	await c.getByRole('status').filter({ hasText: '✂️ Removed' }).waitFor();
});
Then(/^the timer shows (\d+) hour (\d+) minutes$/, async function (h, m) {
	assert.equal(await card(this._page, 'home repair').locator('[data-timer-clock]').innerText(), `${h}:${String(m).padStart(2, '0')}:00`);
});
Then(/^my earnings are worked out again for (\d+) hour (\d+) minutes$/, async function (h, m) {
	const want = (h * 60 + m) * 20;
	assert.equal((await timerOf(this, 'home repair')).earned, want);
	assert.equal(await card(this._page, 'home repair').locator('[data-timer-earned]').innerText(), String(want));
});
Then("I can't remove time from it", async function () {
	const page = await openAs(this, '/projectpool');
	const c = card(page, 'home repair');
	await page.locator('article[data-timer="home repair"][data-running="true"]').waitFor();
	assert.equal(await c.getByRole('button', { name: /Adjust time/ }).count(), 0);
	await assert.rejects(removeTime(this._db, { accountId: this.me.id, name: 'home repair', text: '15' }), { message: '⚠ Pause the timer before removing time' });
});

When('I enter {string} to remove', async function (typed) {
	await timed(this, 5);
	this.typed = typed;
	this.removed = await removeTime(this._db, { accountId: this.me.id, name: 'home repair', text: typed });
});
Then(/^(\d+) minutes are removed$/, async function (minutes) {
	assert.equal(parseRemove(this.typed), minutes);
	assert.equal(this.removed.minutes, minutes);
	assert.equal((await timerOf(this, 'home repair')).ms, 5 * HOUR - minutes * 60_000);
});

// ── Claims and witnesses ──

Given(/^I timed (\d+) hours of "([^"]+)" and earned ([\d,]+) TRUtyu$/, async function (hours, name, earned) {
	await timed(this, hours, name);
	assert.equal((await timerOf(this, name)).earned, num(earned));
	await marcusAsWitness(this);
});
When('I request a claim', async function () {
	const page = await openAs(this, '/projectpool');
	await card(page, this.timerName).getByRole('button', { name: `Claim ${this.timerName}` }).click();
	await page.getByRole('dialog', { name: 'Before you claim' }).waitFor();
});
Then('the timer stops', async function () {
	const t = await timerOf(this, this.timerName);
	assert.deepEqual([t.running, t.claiming], [false, true]);
});
Then('I see the verse {string}', async function (verse) {
	await this._page.getByRole('dialog', { name: 'Before you claim' }).locator('[data-verse]').filter({ hasText: verse }).waitFor();
});
Then('then I choose a witness from the community', async function () {
	const page = this._page;
	await page.getByRole('button', { name: 'Proceed to Claim →' }).click();
	const sheet = page.getByRole('dialog', { name: 'Request a Witness' });
	await sheet.getByText('2,400 TRUtyu').waitFor();
	await sheet.getByLabel('Select witness').selectOption({ label: 'Marcus T. · Community member' });
	await sheet.getByRole('button', { name: 'Send to Witness →' }).click();
	await card(page, this.timerName).getByRole('status').filter({ hasText: '🤝 Sent to Marcus T. to witness' }).waitFor();
	await page.locator('[data-claim="pending"]').filter({ hasText: 'Awaiting Marcus T.' }).waitFor();
});

Given('I sent my claim to Marcus as my witness', async function () {
	await claimSentTo(this, await this.person('Marcus'));
});
/** The witness opens the claim on their ProjectPool page and acts on it */
async function review(world, button, note = '') {
	const page = await openAs(world, '/projectpool', world.witness);
	const req = page.locator(`[data-witness-request="${world.me.name}"]`);
	await req.getByRole('button', { name: 'Review & Verify' }).click();
	if (note) await req.getByLabel('Witness note (optional)').fill(note);
	await req.getByRole('button', { name: button }).click();
	await req.waitFor({ state: 'detached' });
}
When('Marcus approves it', async function () {
	await review(this, '✅ Approve & Release', 'Fixed the porch steps with him');
	await this._page.getByRole('status').filter({ hasText: '✅ Verified' }).waitFor();
});
Then(/^([\d,]+) TRUtyu are minted to me$/, async function (n) {
	assert.equal(await trutyu(this) - this.before.trutyu, BigInt(num(n)));
});
Then("I'm told Marcus {string}", async function (text) {
	const page = await openAs(this, '/activity');
	await page.locator('[data-notification="work"]').filter({ hasText: `Marcus T. ${text}` }).waitFor();
});

When('my claim is approved', async function () {
	await claimSentTo(this, await this.person('Marcus'));
	await approveClaim(this._db, { witnessId: this.witness.id, claimId: this.claim.id });
});
Then('I receive TRUtyu', async function () {
	assert.equal(await trutyu(this) - this.before.trutyu, 2400n);
	assert.equal(await trucys(this), this.before.trucys, 'no TRUcys from a claim');
});
Then('TRUcys only come from exchanging TRUtyu through the Jubilee Supply', async function () {
	const tokens = (await this._db.query(
		`select distinct w.token from ledger_entries e join wallets w on w.id = e.wallet_id join ledger_tx t on t.seq = e.tx_seq where t.type = 'proof_of_act'`)).rows.map((r) => r.token);
	assert.deepEqual(tokens, ['TRUT']);
	await exchangeTrutyu(this._db, { accountId: this.me.id, trutyu: 100n });
	assert.ok(await trucys(this) > this.before.trucys, 'exchanging TRUtyu mints TRUcys');
});

When('my witness rejects my claim with a note', async function () {
	await claimSentTo(this, await this.person('Marcus'));
	this.note = "I wasn't there that day, so I can't confirm it";
	await review(this, '✗ Reject', this.note);
});
Then('no TRUtyu is minted', async function () {
	assert.equal(await trutyu(this), this.before.trutyu);
	assert.equal((await this._db.query(`select status from time_claims where id = $1`, [this.claim.id])).rows[0].status, 'rejected');
});
Then('I see the note', async function () {
	const page = await openAs(this, '/projectpool');
	await page.locator('[data-claim="rejected"]').filter({ hasText: 'Rejected by Marcus T.' }).locator('[data-claim-note]').filter({ hasText: this.note }).waitFor();
});

When("my witness says the work didn't happen", async function () {
	await claimSentTo(this, await this.person('Marcus'));
	await review(this, "🚩 Reject & report — this work didn't happen as claimed");
	await this._page.getByRole('status').filter({ hasText: '🚩 Rejected and reported to the review team' }).waitFor();
});
Then('the claim is rejected', async function () {
	const c = (await this._db.query(`select status, reported from time_claims where id = $1`, [this.claim.id])).rows[0];
	assert.deepEqual(c, { status: 'rejected', reported: true });
	assert.equal(await trutyu(this), this.before.trutyu);
});
Then('a report goes to the review team', async function () {
	const r = (await this._db.query(`select reporter_id, reason, details, status from fraud_reports where subject_id = $1`, [this.me.id])).rows;
	assert.equal(r.length, 1);
	assert.deepEqual([r[0].reporter_id, r[0].reason, r[0].status], [this.witness.id, 'time', 'open']);
	assert.match(r[0].details, /didn't happen as claimed: home repair, 2:00:00/);
});

Given(/^I owe ([\d,]+) TRUtyu from a reversed claim$/, async function (n) {
	await (await this.db()).query(`insert into time_debts (account_id, trutyu) values ($1, $2)`, [this.me.id, num(n)]);
});
When(/^a new claim for ([\d,]+) TRUtyu is approved$/, async function (n) {
	const c = await claimSentTo(this, await this.person('Marcus'));
	assert.equal((await this._db.query(`select earned::int from time_claims where id = $1`, [c.id])).rows[0].earned, num(n));
	this.approved = await approveClaim(this._db, { witnessId: this.witness.id, claimId: c.id });
});
Then(/^I receive ([\d,]+) TRUtyu and my debt is cleared$/, async function (n) {
	assert.equal(await trutyu(this) - this.before.trutyu, BigInt(num(n)));
	assert.equal(this.approved.debtPaid, 500n);
	assert.equal((await this._db.query(`select trutyu::int from time_debts where account_id = $1`, [this.me.id])).rows[0].trutyu, 0);
	const page = await openAs(this, '/projectpool');
	assert.equal(await page.locator('[data-time-debt]').count(), 0);
	await page.locator('[data-claim="approved"]').filter({ hasText: '500 kept for what you owed' }).waitFor();
});

// ── Admins set job weights ──

async function setWeightOnPage(world, name, value) {
	const page = await openAs(world, `/admin/weights?q=${encodeURIComponent(name)}`);
	const row = page.locator(`form[data-job="${name}"]`);
	await row.getByLabel(`Weight for ${name}`).fill(String(value));
	await row.getByRole('button', { name: 'Save' }).click();
	await row.locator('[role="status"], [role="alert"]').waitFor();
	return row;
}
When(/^I change "([^"]+)" from (\d+) to (\d+) TRUtyu per minute$/, async function (name, from, to) {
	// My own timer was already running before the change
	await startTimer(this._db, { accountId: this.me.id, name });
	assert.equal((await timerOf(this, name)).weight, from);
	const row = await setWeightOnPage(this, name, to);
	await row.getByRole('status').filter({ hasText: `${from} → ${to}` }).waitFor();
	this.job = name;
});
Then(/^timers started after the change earn (\d+) per minute$/, async function (w) {
	const priya = await this.person('Priya');
	await setItems(this._db, { actorId: priya.id, kind: 'offer', items: [this.job] });
	await startTimer(this._db, { accountId: priya.id, name: this.job });
	assert.equal((await timerOf(this, this.job, priya)).weight, w);
});
Then(/^timers already running keep (\d+)$/, async function (w) {
	const t = await timerOf(this, this.job);
	assert.deepEqual([t.running, t.weight], [true, w]);
});
Then('the change is kept in the weight change log', async function () {
	const log = (await this._db.query(`select name, old_weight, new_weight, changed_by from job_weight_log`)).rows;
	assert.deepEqual(log, [{ name: this.job, old_weight: 20, new_weight: 25, changed_by: this.me.id }]);
	await this._page.locator(`[data-weight-log="${this.job}"]`).filter({ hasText: '20 → 25' }).waitFor();
});

When('I try to set a weight of {float}', async function (value) {
	this.row = await setWeightOnPage(this, 'home repair', value);
});
Then('the change is refused', async function () {
	await this.row.getByRole('alert').filter({ hasText: '⚠ Weights are whole numbers from 1 to 100' }).waitFor();
	assert.equal((await this._db.query(`select count(*)::int as c from job_weight_overrides`)).rows[0].c, 0);
});
Then('the change is saved', async function () {
	await this.row.getByRole('status').waitFor();
	const w = Number(await this.row.getByLabel('Weight for home repair').inputValue());
	assert.equal(await weightOf(this._db, 'home repair'), w);
});

