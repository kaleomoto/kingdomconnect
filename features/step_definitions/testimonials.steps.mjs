// File 11: testimonials, prayer requests and the Today row. Writing, replying, deleting and pinning
// testimonials, sharing and praying, and the Today row and viewer run in a real browser; plan limits and
// the 5-to-280-character rule are also checked on the server.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { createPost } from '../../src/lib/server/posts.js';
import { setOrgLocation } from '../../src/lib/server/match.js';
import { addService, dayAndMinutes, goLive, joinChurch } from '../../src/lib/server/churches.js';
import { zoneOf } from '../../src/lib/time-zones.js';
import { pinTestimonial, writeTestimonial } from '../../src/lib/server/testimonials.js';
import { sharePrayer, todayRow } from '../../src/lib/server/today.js';

const PLAN = { 'Kingdom Free': 'free', 'Kingdom Pro': 'basic', 'Kingdom Pro+': 'pro' };

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const profileTab = (p) => `/u/${p.handle}?tab=testimonials`;
const card = (page, author) => page.locator(`[data-testimonial="${author}"]`);
async function setPlan(world, who, plan) { await world._db.query(`update accounts set plan = $2 where id = $1`, [who.id, plan]); }
/** Several members each leave one testimonial on a target; returns their ids, oldest first */
async function testimonialsOn(world, target, n) {
	const ids = [];
	for (const name of ['Rachel', 'Marcus', 'Priya', 'Aiko', 'Deshawn'].slice(0, n)) {
		const who = await world.person(name);
		ids.push((await writeTestimonial(world._db, { authorId: who.id, target, content: `${who.name} vouches for this.` })).id);
	}
	return ids;
}
async function canPinExactly(world, actor, target, n) {
	const ids = await testimonialsOn(world, target, n + 1);
	for (const id of ids.slice(0, n)) await pinTestimonial(world._db, { actorId: actor.id, testimonialId: id });
	await assert.rejects(pinTestimonial(world._db, { actorId: actor.id, testimonialId: ids[n] }), (e) => e.code === (n === 0 ? 'upgrade' : 'full'));
	return ids;
}

// ── Writing testimonials ──

async function writeOnPage(world, path, firstName, mark) {
	const page = await openAs(world, path);
	await page.getByLabel(`Leave a testimonial for ${firstName}`).fill(`${firstName} has been a blessing to our family.`);
	await page.getByRole('radio', { name: mark === 'favorable' ? '👍 Favorable' : '👎 Unfavorable' }).click();
	await page.getByRole('button', { name: 'Post Testimonial' }).click();
	await page.getByText('Testimonial posted!').waitFor();
	world.testimonialPath = path;
}
When(/^I write a testimonial on Marcus's profile and mark it favorable$/, async function () {
	this.marcus = await this.person('Marcus');
	await writeOnPage(this, profileTab(this.marcus), 'Marcus', 'favorable');
});
Then(/^it appears in his Testimonials with a favorable mark$/, async function () {
	// Marcus sees it on his own profile
	const page = await openAs(this, profileTab(this.marcus), this.marcus);
	await card(page, this.me.name).locator('[data-mark="favorable"]', { hasText: '👍 Favorable' }).waitFor();
	assert.equal(await card(page, this.me.name).getAttribute('data-sentiment'), 'favorable');
});
When(/^I write a testimonial on a business page and mark it unfavorable$/, async function () {
	const o = await this.org('Kaino Boat Repair');
	await writeOnPage(this, `/org/${o.handle}?tab=testimonials`, 'Kaino', 'unfavorable');
});
Then(/^it appears with an unfavorable mark$/, async function () {
	const page = await openAs(this, this.testimonialPath, await this.person('Marcus'));
	await card(page, this.me.name).locator('[data-mark="unfavorable"]', { hasText: '👎 Unfavorable' }).waitFor();
	assert.equal(await card(page, this.me.name).getAttribute('data-sentiment'), 'unfavorable');
});

Given(/^Rachel wrote a testimonial on Marcus's profile$/, async function () {
	this.marcus = await this.person('Marcus');
	this.rachel = await this.person('Rachel');
	await writeTestimonial(this._db, { authorId: this.rachel.id, target: { type: 'person', id: this.marcus.id }, content: 'Marcus fixed our roof for free.' });
});
When(/^I reply "([^"]+)"$/, async function (text) {
	const page = await openAs(this, profileTab(this.marcus));
	const c = card(page, this.rachel.name);
	await c.getByRole('button', { name: 'Reply', exact: true }).click();
	await c.getByLabel(`Reply to ${this.rachel.name}`).fill(text);
	await c.getByRole('button', { name: 'Reply', exact: true }).click();
	this.replied = text;
});
Then(/^my reply appears under hers$/, async function () {
	const page = await openAs(this, profileTab(this.marcus), this.rachel);
	await card(page, this.rachel.name).locator(`[data-reply="${this.me.name}"]`, { hasText: this.replied }).waitFor();
});

Given(/^I wrote a testimonial$/, async function () {
	this.marcus = await this.person('Marcus');
	this.testimonialId = (await writeTestimonial(this._db, { authorId: this.me.id, target: { type: 'person', id: this.marcus.id }, content: 'A faithful friend.' })).id;
});
When(/^I delete it$/, async function () {
	const page = await openAs(this, profileTab(this.marcus));
	await page.getByRole('button', { name: 'Delete my testimonial' }).click();
	await page.getByText('Testimonial removed').waitFor();
});
Then(/^it disappears$/, async function () {
	const page = await openAs(this, profileTab(this.marcus), this.marcus);
	await page.locator('[data-testimonial-list]').waitFor();
	assert.equal(await card(page, this.me.name).count(), 0);
	assert.ok((await this._db.query(`select deleted_at from testimonials where id = $1`, [this.testimonialId])).rows[0].deleted_at);
});

When(/^I write a testimonial with a filtered word$/, async function () {
	const marcus = await this.person('Marcus');
	const page = await openAs(this, profileTab(marcus));
	await page.getByLabel('Leave a testimonial for Marcus').fill('This guy is full of bullshit');
	await page.getByRole('button', { name: 'Post Testimonial' }).click();
	await page.getByRole('alert').filter({ hasText: 'Kingdom Connect doesn\'t allow profanity or slurs' }).waitFor();
	await this.attempt(() => writeTestimonial(this._db, { authorId: this.me.id, target: { type: 'person', id: marcus.id }, content: 'What bullshit' }));
});
Then(/^I can't post it$/, async function () {
	assert.equal(this.error?.code, 'filtered', this.message);
	assert.equal((await this._db.query(`select count(*)::int as n from testimonials`)).rows[0].n, 0);
});

// ── Pinning ──

Given(/^I am on the (Kingdom Free|Kingdom Pro|Kingdom Pro\+) plan( with no pins)?$/, async function (plan, noPins) {
	await setPlan(this, this.me, PLAN[plan]);
	if (noPins) {
		// Rachel wrote first, Marcus since, so Rachel's is not first until it's pinned
		await testimonialsOn(this, { type: 'person', id: this.me.id }, 2);
		return;
	}
	await openAs(this, profileTab(this.me));
});
Then(/^I can pin up to (\d+) testimonials on my profile$/, async function (n) {
	await canPinExactly(this, this.me, { type: 'person', id: this.me.id }, Number(n));
	const page = await openAs(this, profileTab(this.me));
	await page.locator('[data-pin-plan]', { hasText: Number(n) === 0 ? 'Subscribe to Kingdom Pro to pin testimonials' : `${n}/${n} pinned` }).waitFor();
	assert.equal(await page.locator('[data-pinned="true"]').count(), Number(n));
	assert.equal(await page.getByRole('button', { name: /^Pin / }).count(), 0, 'no more Pin buttons');
});
When(/^I pin Rachel's testimonial$/, async function () {
	const page = await openAs(this, profileTab(this.me));
	await page.getByRole('button', { name: "Pin Rachel K.'s testimonial" }).click();
});
Then(/^it shows first$/, async function () {
	const first = this._page.locator('[data-testimonial]').first();
	await first.locator('text=📌 Pinned Testimonial').waitFor();
	assert.equal(await first.getAttribute('data-testimonial'), 'Rachel K.');
});

Given(/^I am an admin of "([^"]+)" on the (Kingdom Free|Kingdom Pro|Kingdom Pro\+) plan$/, async function (name, plan) {
	this.myOrg = await this.giveRole(name, this.me, 'admin');
	await setPlan(this, this.me, PLAN[plan]);
});
Then(/^I can pin up to (\d+) testimonials on the church page$/, async function (n) {
	const o = this.myOrg;
	const ids = await canPinExactly(this, this.me, { type: 'church', id: o.id }, Number(n));
	// The other admin is on Kingdom Free, so they can't pin there at all
	await this._db.query(`update testimonials set pinned_at = null where id = $1`, [ids[0]]);
	await assert.rejects(pinTestimonial(this._db, { actorId: o.adminId, testimonialId: ids[0] }), (e) => e.code === 'upgrade');
	await pinTestimonial(this._db, { actorId: this.me.id, testimonialId: ids[0] });
	const page = await openAs(this, `/org/${o.handle}`);
	await page.locator('[data-pin-plan]', { hasText: `${n}/${n} pinned · Kingdom Pro+` }).waitFor();
	assert.equal(await page.locator('[data-testimonials] [data-pinned="true"]').count(), Number(n));
});

// ── Prayer requests ──

async function shareInBrowser(world, text, { anonymous = false } = {}) {
	const page = await openAs(world, '/feed');
	await page.getByRole('button', { name: 'Share a prayer request' }).click();
	await page.getByRole('textbox', { name: 'Prayer request' }).fill(text);
	if (anonymous) await page.getByLabel('Share without my name').check();
	await page.getByRole('button', { name: '🙏 Share for 24 hours' }).click();
	await page.locator('[data-today-message]').waitFor();
	world.prayerText = text;
	return page;
}
When(/^I share the prayer request "([^"]+)"$/, async function (text) { await shareInBrowser(this, text); });
Then(/^it appears in the Today row$/, async function () {
	const bubble = this._page.getByRole('button', { name: 'Prayer request from you' });
	await bubble.waitFor();
	await bubble.click();
	await this._page.locator('[data-today-content]', { hasText: this.prayerText }).waitFor();
});
When(/^I share a prayer request anonymously$/, async function () {
	await shareInBrowser(this, 'Pray for wisdom with a hard decision at work', { anonymous: true });
});
Then(/^others see it without my name$/, async function () {
	const page = await openAs(this, '/feed', await this.person('Rachel'));
	const bubble = page.getByRole('button', { name: 'Prayer request from Anonymous' });
	await bubble.waitFor();
	await bubble.click();
	const viewer = page.locator('[data-today-viewer]');
	await viewer.locator('[data-today-content]', { hasText: this.prayerText }).waitFor();
	await viewer.getByText('Anonymous member').waitFor();
	assert.ok(!(await page.locator('[data-today]').innerText()).includes('Kaleo'), 'no name in the Today row');
	assert.ok(!(await viewer.innerText()).includes('Kaleo'), 'no name in the viewer');
	assert.equal(await viewer.getByRole('link', { name: /profile/ }).count(), 0, 'no profile link');
});

When(/^I write (?:a prayer request|one) of (\d+) characters$/, async function (n) {
	const text = 'p'.repeat(Number(n));
	const page = await openAs(this, '/feed');
	await page.getByRole('button', { name: 'Share a prayer request' }).click();
	await page.getByRole('textbox', { name: 'Prayer request' }).fill(text);
	this.shareDisabled = await page.getByRole('button', { name: '🙏 Share for 24 hours' }).isDisabled();
	await this.attempt(() => sharePrayer(this._db, { authorId: this.me.id, text }));
});
Then(/^I can't share it$/, async function () {
	assert.equal(this.shareDisabled, true, 'the Share button is off');
	assert.ok(['too_short', 'too_long'].includes(this.error?.code), this.message);
	assert.equal((await this._db.query(`select count(*)::int as n from prayer_requests`)).rows[0].n, 0);
});

Given(/^Rachel shared a prayer request( 25 hours ago)?$/, async function (ago) {
	this.rachel = await this.person('Rachel');
	const { id } = await sharePrayer(this._db, { authorId: this.rachel.id, text: 'Please pray for my job interview tomorrow' });
	if (ago) await this._db.query(`update prayer_requests set created_at = now() - interval '25 hours' where id = $1`, [id]);
	this.rachelPrayer = id;
});
When(/^I tap that I prayed$/, async function () {
	const page = await openAs(this, '/feed');
	await page.getByRole('button', { name: 'Prayer request from Rachel' }).click();
	await page.getByRole('button', { name: /^🙏 I prayed for this/ }).click();
	await page.getByRole('button', { name: /^🙏 You prayed · 1 praying/ }).waitFor();
	const { rows } = await this._db.query(`select account_id from prayers where request_id = $1`, [this.rachelPrayer]);
	assert.deepEqual(rows.map((r) => r.account_id), [this.me.id]);
});
Given(/^I shared a prayer request$/, async function () {
	this.myPrayer = (await sharePrayer(this._db, { authorId: this.me.id, text: 'Pray for my mom’s recovery' })).id;
});
When(/^I remove it$/, async function () {
	const page = await openAs(this, '/feed');
	await page.getByRole('button', { name: 'Prayer request from you' }).click();
	await page.getByRole('button', { name: 'Remove my request' }).click();
	await page.locator('[data-today-message]').waitFor();
	assert.equal(await page.getByRole('button', { name: 'Prayer request from you' }).count(), 0);
});
Then(/^it is no longer in the Today row$/, async function () {
	const page = await openAs(this, '/feed');
	await page.locator('[data-today]').waitFor();
	assert.equal(await page.locator('[data-today-item="prayer"]').count(), 0);
	assert.equal((await todayRow(this._db, { viewerId: this.me.id })).length, 0);
});

// ── The Today row ──

Given(/^a church is streaming live$/, async function () {
	const o = await this.org('Lighthouse Fellowship');
	await goLive(this._db, { actorId: o.adminId, orgId: o.id, streamUrl: 'https://youtube.com/live/abc' });
});
Given(/^"([^"]+)" is live$/, async function (name) {
	const o = await this.org(name);
	await goLive(this._db, { actorId: o.adminId, orgId: o.id, streamUrl: 'https://youtube.com/live/abc' });
	this.liveChurch = o;
});
Given(/^one of my churches has a service later today$/, async function () {
	const o = await this.org('Evening Chapel');
	await joinChurch(this._db, { meId: this.me.id, orgId: o.id });
	// A place where it's still early enough today for a service 90 minutes from now
	const places = [{ city: 'Honolulu', region: 'HI', country: 'US' }, { city: 'New York', region: 'NY', country: 'US' }, { city: 'London', region: '', country: 'GB' }, { city: 'Tokyo', region: '', country: 'JP' }];
	const now = Date.now();
	const place = places.find((p) => dayAndMinutes(now, zoneOf(p)).minutes < 1200);
	await setOrgLocation(this._db, o.id, place);
	const { day, minutes } = dayAndMinutes(now, zoneOf(place));
	await addService(this._db, { actorId: o.adminId, orgId: o.id, day, startsAt: minutes + 90, endsAt: minutes + 150, name: 'Evening Worship' });
});
Given(/^there is an event today$/, async function () {
	const marcus = await this.person('Marcus');
	const day = new Date().toISOString().slice(0, 10); // my time zone is unset, so today is UTC's today
	await createPost(this._db, { actorId: marcus.id, type: 'event', content: 'Come one, come all', event: { title: 'Beach Cleanup', date: day, start: '11:59 PM' } });
});
const KIND_OF = {
	'live churches': (b) => b.kind === 'live',
	'my services later today': (b) => b.kind === 'service',
	'my prayer requests': (b) => b.kind === 'prayer' && b.aria === 'Prayer request from you',
	"today's events": (b) => b.kind === 'event',
	"other people's prayers": (b) => b.kind === 'prayer' && b.aria !== 'Prayer request from you'
};
Then(/^the Today row shows them in this order:$/, async function (table) {
	const page = await openAs(this, '/feed');
	await page.locator('[data-today]').waitFor();
	const bubbles = await page.locator('[data-today-item]').evaluateAll((els) => els.map((el) => ({ kind: el.getAttribute('data-today-item'), aria: el.querySelector('button')?.getAttribute('aria-label') })));
	const want = table.raw().map((r) => r[0].trim());
	assert.equal(bubbles.length, want.length, JSON.stringify(bubbles));
	want.forEach((w, i) => assert.ok(KIND_OF[w](bubbles[i]), `#${i + 1} should be ${w}: ${JSON.stringify(bubbles[i])}`));
});
Then(/^its bubble in the Today row has a red LIVE ring$/, async function () {
	const page = await openAs(this, '/feed');
	const item = page.locator('[data-today-item="live"]').filter({ has: page.getByRole('button', { name: `${this.liveChurch.name}, live now` }) });
	const ring = item.locator('[data-live-ring]');
	await ring.waitFor();
	await ring.getByText('LIVE', { exact: true }).waitFor();
	const bg = await ring.evaluate((el) => getComputedStyle(el).backgroundImage);
	assert.match(bg, /rgb\(239, 68, 68\)/, bg);
});

Given(/^I opened the Today viewer$/, async function () {
	for (const name of ['Rachel', 'Marcus', 'Priya']) await sharePrayer(this._db, { authorId: (await this.person(name)).id, text: `${name} asks for prayer today` });
	const page = await openAs(this, '/feed');
	this.order = await page.locator('[data-today-item]').evaluateAll((els) => els.map((el) => el.getAttribute('data-today-id')));
	assert.equal(this.order.length, 3);
	await page.locator('[data-today-item] button').first().click();
	await page.locator(`[data-today-viewer="${this.order[0]}"]`).waitFor();
});
const showing = (world, i) => world._page.locator(`[data-today-viewer="${world.order[i]}"]`).waitFor();
When(/^I tap the right side of the screen or press →$/, async function () {
	await this._page.getByRole('button', { name: 'Next' }).click();
	await showing(this, 1);
	await this._page.keyboard.press('ArrowRight');
	this.at = 2;
});
Then(/^the next item shows$/, async function () { await showing(this, this.at); });
When(/^I tap the left side or press ←$/, async function () {
	await this._page.getByRole('button', { name: 'Previous' }).click();
	await showing(this, 1);
	await this._page.keyboard.press('ArrowLeft');
	this.at = 0;
});
Then(/^the previous item shows$/, async function () { await showing(this, this.at); });
