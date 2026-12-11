// Gherkin file 05: events, RSVPs, the calendar and community projects
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL, coins } from '../support/world.mjs';
import { createPost } from '../../src/lib/server/posts.js';
import { rsvp, setRsvpList, backProject, pledgeProject, projectOf } from '../../src/lib/server/events.js';
import { historyFor, ownerWalletId, verifyHashChain } from '../../src/lib/server/ledger.js';
import { eventDate, formatIn } from '../../src/lib/projects.js';

const me = (w) => ({ type: 'person', id: w.me.id });
const whole = (s) => BigInt(String(s).replace(/[,$\s]/g, ''));
const UNIT = { TRUgv: 'trugv', TRUtyu: 'trutyu', TRUcys: 'trucys' };
const TOKEN = { TRUgv: 'TRUG', TRUtyu: 'TRUT', TRUcys: 'TRUC' };

/** Open a page as me (and, when I'm spending from a church's wallet, with that chosen in the header) */
async function openAs(world, path, who = world.me) {
	const page = await world.page();
	await world._ctx.clearCookies();
	const cookies = [{ name: 'kc_session', value: who.token, url: APP_URL }];
	if (world.spendAs && who === world.me) cookies.push({ name: 'kc_as', value: `${world.spendAs.kind}:${world.spendAs.id}`, url: APP_URL });
	await world._ctx.addCookies(cookies);
	world.acted = true;
	return world.open(path);
}
const card = (page, title) => page.locator('article.post').filter({ has: page.locator('[data-event-title], [data-project-title]', { hasText: title }) }).first();
const compose = (page) => page.locator('#compose');
const sheet = (page) => page.getByRole('dialog');

// ── Events ──

async function postEvent(world, { by, title = 'Youth night', date = '2026-12-11', dateText, start = '6:00 PM', end = '9:00 PM', venue, address, capacity, content = 'All are welcome — bring a friend.' }) {
	const author = by ?? world.me;
	const r = await createPost(await world.db(), { actorId: author.id, type: 'event', content, event: { title, date: dateText ? null : date, dateText, start, end, venue, address, capacity } });
	world.event = { id: r.id, title };
	return world.event;
}
async function fillEvent(world, { title, date, start, end }) {
	const page = await openAs(world, '/feed');
	const form = compose(page);
	await form.getByRole('radio', { name: 'Event' }).click();
	await form.getByLabel('Event title').fill(title);
	if (date) await form.getByLabel('Date').fill(date);
	if (start) await form.getByLabel('Start time').fill(start);
	if (end) await form.getByLabel('End time').fill(end);
	await form.getByLabel('Share with the community').fill('All are welcome — bring a friend.');
	world.event = { title };
	return form;
}

When(/^I create an event "([^"]+)" on (\d{4}-\d{2}-\d{2}) from "([^"]+)" to "([^"]+)"$/, async function (title, date, start, end) {
	this.eventForm = await fillEvent(this, { title, date, start, end });
	this.eventWants = { title, date, start, end };
});
When('I set the venue {string} at {string}', async function (venue, address) {
	await this.eventForm.getByLabel('Venue name').fill(venue);
	await this.eventForm.getByLabel('Address').fill(address);
	Object.assign(this.eventWants, { venue, address });
});
When(/^I set a maximum of (\d+) attendees$/, async function (n) {
	await this.eventForm.getByLabel('Capacity').fill(String(n));
	this.eventWants.capacity = Number(n);
});
Then('the event card shows {string}, the times and the venue', async function (date) {
	const w = this.eventWants;
	await this.eventForm.getByRole('button', { name: 'Post', exact: true }).click();
	const c = card(this._page, w.title);
	await c.waitFor();
	assert.equal(await c.locator('[data-event-date]').innerText(), date);
	assert.equal(await c.locator('[data-event-time]').innerText(), `${w.start} – ${w.end}`);
	assert.equal(await c.locator('[data-event-venue]').innerText(), `${w.venue} · ${w.address}`);
	assert.match(await c.locator('[data-event-capacity]').innerText(), new RegExp(`^0/${w.capacity} spots`));
});

When('I create an event without a date', async function () {
	this.eventForm = await fillEvent(this, { title: 'Prayer walk', start: '7:00 AM' });
});
Then("the event can't be posted", async function () {
	assert.equal(await this.eventForm.getByRole('button', { name: 'Post', exact: true }).isDisabled(), true);
	// The server refuses it too, if the page's check is skipped
	await assert.rejects(createPost(this._db, { actorId: this.me.id, type: 'event', content: 'Walk with us', event: { title: 'Prayer walk', start: '7:00 AM' } }), /date/);
	assert.equal((await this._db.query(`select count(*)::int as n from posts where type = 'event'`)).rows[0].n, 0);
});

Given('an event was saved with the date {string}', async function (text) {
	await postEvent(this, { by: await this.person('Marcus'), title: 'Mother’s Day brunch', dateText: text });
});
Then('its card shows {string}', async function (text) {
	const page = await openAs(this, '/feed');
	assert.equal(await card(page, this.event.title).locator('[data-event-date]').innerText(), text);
});

// ── RSVPs ──

const rsvpCount = async (w) => (await w._db.query(`select count(*)::int as n from event_rsvps where post_id = $1`, [w.event.id])).rows[0].n;
const rsvpButton = (w) => card(w._page, w.event.title).locator('[data-rsvp]');

When(/^I tap "📅 RSVP" on (\w+)'s event$/, async function (who) {
	await postEvent(this, { by: await this.person(who), title: `${who}'s worship night` });
	this.rsvpBefore = await rsvpCount(this);
	const page = await openAs(this, '/feed');
	const b = rsvpButton(this);
	assert.equal((await b.innerText()).trim(), '📅 RSVP');
	await b.click();
	await page.getByRole('status').filter({ hasText: "✅ You're going!" }).waitFor();
});
Then('the button reads {string}', async function (text) {
	await rsvpButton(this).filter({ hasText: text }).waitFor();
	assert.equal(await rsvpButton(this).isDisabled(), true);
});
Then(/^the RSVP count goes up by (\d+)$/, async function (n) {
	assert.equal(await rsvpCount(this), this.rsvpBefore + Number(n));
	assert.equal(await card(this._page, this.event.title).locator('[data-rsvp-count]').getAttribute('data-rsvp-count'), String(this.rsvpBefore + Number(n)));
});

Given("I already RSVP'd to an event", async function () {
	await postEvent(this, { by: await this.person('Marcus'), title: 'Men’s breakfast' });
	await rsvp(this._db, { actorId: this.me.id, postId: this.event.id });
	this.rsvpBefore = await rsvpCount(this);
});
When('I RSVP again', async function () {
	await openAs(this, '/feed');
	assert.equal(await rsvpButton(this).isDisabled(), true, 'the button is off once I’m going');
	await this.attempt(() => rsvp(this._db, { actorId: this.me.id, postId: this.event.id }));
});
Then("the RSVP count doesn't change", async function () {
	assert.equal(await rsvpCount(this), this.rsvpBefore);
});

Given(/^an event has a capacity of (\d+) and (\d+) people going$/, async function (cap, going) {
	const host = await this.person('Marcus');
	await postEvent(this, { by: host, title: 'Small group retreat', capacity: Number(cap) });
	for (let i = 0; i < Number(going); i++) {
		const p = await this.person(`Guest${i}`, `guest${i}`);
		await rsvp(this._db, { actorId: p.id, postId: this.event.id });
	}
});
Then(/^its RSVP button reads "([^"]+)"$/, async function (text) {
	await openAs(this, '/feed');
	await rsvpButton(this).filter({ hasText: text }).waitFor();
	assert.equal(await rsvpButton(this).isDisabled(), true);
});
Then("I can't RSVP", async function () {
	const before = await rsvpCount(this);
	await assert.rejects(rsvp(this._db, { actorId: this.me.id, postId: this.event.id }), (e) => e.code === 'full');
	assert.equal(await rsvpCount(this), before);
});

Given('I posted an event', async function () {
	await postEvent(this, { title: 'Neighborhood cookout' });
});
When(/^I switch its RSVP list to (public|private)$/, async function (setting) {
	// The switch flips the list, so start from the other setting
	await setRsvpList(this._db, { actorId: this.me.id, postId: this.event.id, isPublic: setting === 'private' });
	await openAs(this, '/feed');
	const toggle = card(this._page, this.event.title).locator('[data-rsvp-visibility]');
	await toggle.click();
	await card(this._page, this.event.title).locator(`[data-rsvp-visibility="${setting}"]`).waitFor();
});

// ── The calendar ──

When('I open the calendar from Discover', async function () {
	const host = await this.person('Marcus');
	const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
	this.calendar = [
		await postEvent(this, { by: host, title: 'Bible study', date: day(3), start: '7:00 PM' }),
		await postEvent(this, { by: host, title: 'Food drive', date: day(1), start: '9:00 AM' }),
		await postEvent(this, { by: host, title: 'Choir practice', date: day(3), start: '5:00 PM' })
	].map((e, i) => ({ ...e, day: day([3, 1, 3][i]) }));
	const page = await openAs(this, '/discover');
	await page.getByRole('link', { name: /Calendar/ }).click();
	await page.waitForURL('**/calendar');
	await page.getByRole('heading', { name: 'Upcoming Events' }).waitFor();
});
Then('I see upcoming events grouped by day', async function () {
	const page = this._page;
	const blocks = page.locator('section[data-day]');
	const days = await blocks.evaluateAll((els) => els.map((e) => e.dataset.day));
	assert.deepEqual(days, [...new Set(this.calendar.map((e) => e.day))].sort());
	for (const d of days) {
		await blocks.filter({ has: page.getByRole('heading', { name: eventDate(d) }) }).first().waitFor();
		const titles = await page.locator(`section[data-day="${d}"] [data-event-title]`).allInnerTexts();
		assert.deepEqual(titles.sort(), this.calendar.filter((e) => e.day === d).map((e) => e.title).sort());
	}
});

When('I pick a day with no events', async function () {
	const page = await openAs(this, '/calendar');
	const empty = page.locator('a[data-day-cell]:not(.has)').first();
	const d = await empty.getAttribute('data-day-cell');
	await empty.click();
	await page.waitForURL(`**/calendar?day=${d}`);
	await page.locator('[data-selected-day]', { hasText: eventDate(d) }).waitFor();
});

// ── Projects: creating ──

async function postProject(world, { by = null, org = null, title, goal = '50,000', currency = 'TRUgv' }) {
	const actorId = org ? org.adminId : (by ?? world.me).id;
	const as = org ? { type: org.kind, id: org.id } : null;
	const r = await createPost(await world.db(), { actorId, as, type: 'project', content: `Help us with ${title}`, project: { title, goal: String(goal).replace(/,/g, ''), currency } });
	world.project = { id: r.id, title, currency, owner: org ? { type: org.kind, id: org.id } : { type: 'person', id: actorId }, ownerName: org?.name };
	return world.project;
}
const totals = async (w) => (await projectOf(w._db, w.project.id));

When(/^I create a project "([^"]+)" with a funding goal of ([\d,]+) (TRUgv|TRUgac|TRUtyu|TRUcys)$/, async function (title, goal, currency) {
	const page = await openAs(this, '/feed');
	const form = compose(page);
	await form.getByRole('radio', { name: 'Project' }).click();
	await form.getByLabel('Project title').fill(title);
	await form.getByLabel('Funding goal').fill(goal);
	await form.getByLabel('Currency').selectOption(currency);
	await form.getByLabel('Share with the community').fill('Tools and a roof for the whole neighborhood');
	await form.getByRole('button', { name: 'Post', exact: true }).click();
	await card(page, title).waitFor();
	this.project = { title, goal, currency };
});
Then('the project card shows the goal, the amount raised and the number of backers', async function () {
	const c = card(this._page, this.project.title);
	assert.equal(await c.locator('[data-raised]').innerText(), `0 ${this.project.currency} raised of ${this.project.goal} ${this.project.currency}`);
	assert.equal(await c.locator('[data-pct]').innerText(), '0.0%');
	assert.equal(await c.locator('[data-backers]').innerText(), '0 backers');
});

When(/^I create a project with a goal of ([\d,]+) (TRUgv|TRUgac|TRUtyu|TRUcys|USD)$/, async function (goal, currency) {
	const page = await openAs(this, '/feed');
	const form = compose(page);
	await form.getByRole('radio', { name: 'Project' }).click();
	await form.getByLabel('Project title').fill('Food pantry shelves');
	await form.getByLabel('Funding goal').fill(goal);
	await form.getByLabel('Currency').selectOption(currency);
});
Then('the form says {string}', async function (text) {
	await compose(this._page).locator('[data-goal-counts]', { hasText: text }).waitFor();
});

// ── Projects: backing ──

Given(/^(\w+) posted the project "([^"]+)" with a goal of ([\d,]+) (TRUgv|TRUgac|TRUtyu|TRUcys)$/, async function (who, title, goal, currency) {
	await postProject(this, { by: await this.person(who), title, goal, currency });
});
Given(/^"([^"]+)" posted the project "([^"]+)"(?: with a goal of ([\d,]+) (TRUgv|TRUgac|TRUtyu|TRUcys))?$/, async function (orgName, title, goal, currency) {
	const org = await this.org(orgName);
	this.church = org;
	await postProject(this, { org, title, goal: goal ?? '50,000', currency: currency ?? 'TRUgv' });
});
Given(/^a project with a goal (?:in|of) (TRUgv|USD|\$[\d,]+)$/, async function (goal) {
	const usd = goal.startsWith('$') || goal === 'USD';
	await postProject(this, { by: await this.person('Marcus'), title: usd ? 'Youth camp scholarships' : 'Church van', goal: usd && goal.startsWith('$') ? goal.slice(1) : usd ? '100' : '50,000', currency: usd ? 'USD' : 'TRUgv' });
});
Given(/^a project has raised ([\d,]+) of its ([\d,]+) TRUgv goal$/, async function (raised, goal) {
	await postProject(this, { by: await this.person('Marcus'), title: 'Church van', goal });
	const friend = await this.person('Priya');
	await this.setBalance({ type: 'person', id: friend.id }, 'TRUG', whole(raised));
	await backProject(this._db, { actorId: friend.id, postId: this.project.id, unit: 'trugv', amount: whole(raised) });
});
Given(/^a project has raised \$([\d,]+) of its \$([\d,]+) goal$/, async function (raised, goal) {
	await postProject(this, { by: await this.person('Marcus'), title: 'Youth camp scholarships', goal, currency: 'USD' });
	await pledgeProject(this._db, { actorId: (await this.person('Priya')).id, postId: this.project.id, dollars: whole(raised) });
});
Given(/^I'm spending from "([^"]+)"'s wallet$/, async function (name) {
	const org = await this.giveRole(name, this.me, 'admin');
	await this.setBalance({ type: org.kind, id: org.id }, 'TRUG', 5000n);
	this.church = org;
	this.spendAs = org;
});

/** Open the Back sheet on the scenario's project (making one first if there isn't one) */
async function openBack(world) {
	if (!world.project) await postProject(world, { by: await world.person('Marcus'), title: 'Church van' });
	if (world.backSheetOpen) return sheet(world._page);
	const page = await openAs(world, '/feed');
	await card(page, world.project.title).getByRole('button', { name: '🚀 Back This Project' }).click();
	await sheet(page).waitFor();
	world.backSheetOpen = true;
	return sheet(page);
}
/** Make sure my wallet holds enough of a unit for a gift, before the page opens */
async function haveEnough(world, unit, amount) {
	const token = TOKEN[unit];
	if ((await world.balance(me(world), token)) < amount) await world.setBalance(me(world), token, amount);
}
async function choose(world, unit, text) {
	const s = await openBack(world);
	await s.getByRole('radio', { name: unit }).click();
	await s.getByLabel(new RegExp(`^${unit} AMOUNT`)).fill(text);
	return s;
}
/** Back the project from the open sheet: notes what the sheet said and the balances before */
async function back(world) {
	const s = sheet(world._page);
	world.sheetText = await s.innerText();
	const project = world.project;
	world.before = { mine: {}, owner: {}, totals: await totals(world) };
	for (const t of ['TRUG', 'TRUT', 'TRUC']) {
		world.before.mine[t] = await world.balance(me(world), t);
		world.before.owner[t] = await world.balance(project.owner, t);
	}
	world.sent = { to: project.owner, toBefore: world.before.owner.TRUG };
	await s.getByRole('button', { name: /^🚀 Back This Project/ }).click();
	await s.waitFor({ state: 'detached' });
	world.backSheetOpen = false;
}

When(/^I back (?:"([^"]+)"|it) with ([\d,]+) (TRUgv|TRUtyu|TRUcys)$/, async function (title, n, unit) {
	if (title) assert.equal(this.project.title, title);
	await haveEnough(this, unit, coins(unit, n));
	await choose(this, unit, n);
	await back(this);
});
When(/^I choose (TRUtyu|TRUcys) and (?:enter|type) ([\d,.]+)$/, async function (unit, text) {
	if (/^[\d,]+$/.test(text)) await haveEnough(this, unit, coins(unit, text));
	this.amountInput = (await choose(this, unit, text)).getByLabel(new RegExp(`^${unit} AMOUNT`));
});
When('I back the project', async function () { await back(this); });

Then(/^([\d,]+) (TRUgv|TRUtyu|TRUcys) moves from my wallet to (\w+)$/, async function (n, unit, who) {
	const t = TOKEN[unit], amount = coins(unit, n);
	await this._page.getByRole('status').filter({ hasText: '🚀 Backed with' }).waitFor();
	assert.equal(await this.balance(me(this), t), this.before.mine[t] - amount);
	const owner = await this.owner(who);
	assert.deepEqual(owner, this.project.owner);
	assert.equal(await this.balance(owner, t), this.before.owner[t] + amount);
});
Then(/^the project's raised amount goes up by ([\d,]+) and its backers by (\d+)$/, async function (n, b) {
	const now = await totals(this);
	assert.equal(now.totals.raisedBase - this.before.totals.totals.raisedBase, whole(n));
	assert.equal(now.backers - this.before.totals.backers, Number(b));
	const c = card(this._page, this.project.title);
	await c.locator('[data-backers]', { hasText: `${now.backers} backer` }).waitFor();
});
Then("the project's raised amount doesn't change", async function () {
	const now = await totals(this);
	assert.equal(now.totals.raisedBase, this.before.totals.totals.raisedBase);
	await card(this._page, this.project.title).locator('[data-raised]', { hasText: `${formatIn(now.totals.raisedBase, now.currency)} ${now.currency} raised` }).waitFor();
});
Then('the backing is recorded on the chain as project funding', async function () {
	const tx = (await this._db.query(
		`select t.hash, t.prev_hash, t.type, t.memo from project_backings b join ledger_tx t on t.id = b.ledger_tx where b.post_id = $1 order by b.created_at desc limit 1`,
		[this.project.id])).rows[0];
	assert.equal(tx.type, 'project_backing');
	assert.equal(tx.memo, `🚀 Project backing: ${this.project.title}`);
	assert.ok(tx.hash && tx.prev_hash, 'the transaction carries its hash and the one before it');
	assert.equal((await verifyHashChain(this._db)).ok, true);
});

When('I open "Back This Project"', async function () {
	await openBack(this);
});
Then(/^I can give with (.+)$/, async function (list) {
	const want = list.split(/, | or /).map((s) => s.trim());
	const got = await sheet(this._page).getByRole('radiogroup', { name: 'Give with' }).getByRole('radio').allInnerTexts();
	assert.deepEqual(got.map((s) => s.trim()), want);
});

Then('the project card shows {string}', async function (text) {
	await card(this._page, this.project.title).getByText(text).waitFor();
});
Then('the amount becomes {int}', async function (n) {
	assert.equal(await this.amountInput.inputValue(), String(n));
});
Then('the label reads {string}', async function (text) {
	assert.equal((await sheet(this._page).locator('[data-amount-label]').textContent()).trim(), text);
});

Then(/^the church's wallet receives ([\d,]+) TRUcys$/, async function (n) {
	await this._page.getByRole('status').filter({ hasText: '🚀 Backed with' }).waitFor();
	assert.equal((await this.balance(this.project.owner, 'TRUC')) - this.before.owner.TRUC, coins('TRUcys', n));
});
Then(/^the church's wallet history shows "([^"]+)" from me$/, async function (memo) {
	const h = await historyFor(this._db, [await ownerWalletId(this._db, this.project.owner.type, this.project.owner.id, 'main', 'TRUC')], 20);
	assert.ok(h.some((r) => r.memo === memo && r.counterparty === this.me.name && BigInt(r.amount) > 0n), `history: ${h.map((r) => `${r.memo} from ${r.counterparty}`).join(' | ')}`);
});
Then(/^the project shows ([\d.]+%)$/, async function (pct) {
	await card(this._page, this.project.title).locator('[data-pct]', { hasText: pct }).waitFor();
});
Then('the project shows as funded', async function () {
	const c = card(this._page, this.project.title);
	await c.locator('[data-badge-funded-project]').waitFor();
	await c.getByText('🎉 Goal reached! This project is fully funded.').waitFor();
	assert.equal((await totals(this)).totals.funded, true);
});

When('I open "Back This Project" on a project the church posted', async function () {
	await postProject(this, { org: this.church, title: 'Fellowship hall chairs' });
	await openBack(this);
});
Then('the Back button is off', async function () {
	assert.equal(await sheet(this._page).getByRole('button', { name: /^🚀 Back This Project/ }).isDisabled(), true);
});

When(/^I enter ([\d,]+) TRUgv to back a project and I have less$/, async function (n) {
	assert.ok((await this.balance(me(this), 'TRUG')) < whole(n));
	await choose(this, 'TRUgv', n);
});

// ── Dollar pledges ──

When(/^I pledge \$([\d,]+)$/, async function (n) {
	const s = await openBack(this);
	await s.getByRole('radio', { name: 'USD $' }).click();
	await s.getByLabel('USD CONTRIBUTION AMOUNT').fill(n);
	this.pledge = whole(n);
});
When(/^I tick "([^"]+)" and tap "([^"]+)"$/, async function (tick, tap) {
	const s = sheet(this._page);
	this.before = { totals: await totals(this) };
	await s.getByRole('checkbox', { name: new RegExp(`^${tick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).check();
	await s.getByRole('button', { name: tap }).click();
	await s.waitFor({ state: 'detached' });
	this.backSheetOpen = false;
});
Then(/^the project card shows \$([\d,]+) raised of \$([\d,]+) and ([\d.]+%)$/, async function (raised, goal, pct) {
	const c = card(this._page, this.project.title);
	await c.locator('[data-raised]', { hasText: `$${raised} raised of $${goal}` }).waitFor();
	assert.equal(await c.locator('[data-pct]').innerText(), pct);
});
Then(/^my history notes the pledge as an external payment that counts as ([\d,]+) TRUgv$/, async function (n) {
	const page = await openAs(this, '/wallet');
	await page.locator('[data-tx]', { hasText: `🚀 Pledged $${this.pledge.toLocaleString('en-US')} USD to ${this.project.title} (external payment · counts as ${n} TRUgv)` }).waitFor();
});

Then(/^I see "([^"]+)" before I back it$/, async function (text) {
	assert.ok(this.sheetText.includes(text), `the Back sheet said: ${this.sheetText}`);
});
Then(/^the project card shows \$([\d,]+) raised, ([\d.]+%) and "([^"]+)"$/, async function (raised, pct, needed) {
	const c = card(this._page, this.project.title);
	await c.locator('[data-raised]', { hasText: `$${raised} raised` }).waitFor();
	assert.equal(await c.locator('[data-pct]').innerText(), pct);
	assert.equal(await c.locator('[data-remaining]').innerText(), needed);
});

// ── Sending to a project's owner ──

When(/^I use "Send TRUg", "Send TRUt" or "Send TRUc" on a project card$/, async function () {
	const owner = await this.person('Marcus');
	await postProject(this, { by: owner, title: 'Church van' });
	const page = await openAs(this, '/feed');
	this.sendLinks = {};
	for (const [label, token] of [['Send TRUg', 'TRUG'], ['Send TRUt', 'TRUT'], ['Send TRUc', 'TRUC']]) {
		this.sendLinks[token] = await card(page, 'Church van').getByRole('link', { name: label }).getAttribute('href');
	}
	this.sendOwner = owner;
});
Then("the matching Send window opens with the project's owner filled in", async function () {
	const words = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys' };
	for (const [token, href] of Object.entries(this.sendLinks)) {
		const page = await openAs(this, href);
		assert.equal(await page.locator('#to').inputValue(), `@${this.sendOwner.handle}.tru`);
		assert.equal(await page.getByRole('radio', { name: words[token] }).getAttribute('aria-checked'), 'true');
	}
});
