// File 06: MatchConnect. Picking and searching run in a real browser; scoring and groups on the server.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { catalog, categoryIndex, matchPage, pairScore, setItems, setLocation, setOrgLocation, setGroupAllowed, addCustomItem } from '../../src/lib/server/match.js';
import { APP_URL } from '../support/world.mjs';
import { block } from '../../src/lib/server/safety.js';
import { setChurches } from '../../src/lib/server/profiles.js';
import { linkCouple } from './marriages.steps.mjs';

const place = (text) => { const [city, region, country] = text.split(',').map((s) => s.trim()); return { city, region, country }; };
const quoted = (text) => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const me = (w) => w.me.id;
const groupOf = async (w, accountId, title) => (await matchPage(w._db, accountId)).groups.find((g) => g.title === title || g.key === title);

/** The browser, signed in as me, on the Match page */
async function matchPageInBrowser(world) {
	const page = await world.page();
	await world._ctx.addCookies([{ name: 'kc_session', value: world.me.token, url: APP_URL }]);
	if (new URL(page.url()).pathname !== '/match') await world.open('/match');
	return page;
}
const picker = (page, kind) => page.locator(`[data-picker="${kind}"]`);
async function openPicker(page, kind) {
	const p = picker(page, kind);
	const add = p.getByRole('button', { name: '+ Add' });
	if (await add.count()) await add.click();
	return p;
}
async function choose(page, kind, item) {
	const p = await openPicker(page, kind);
	await p.getByRole('searchbox').fill(item);
	await p.locator('label.opt').filter({ hasText: new RegExp(`^\\s*${item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).locator('input').check();
	await p.locator('label.chip').filter({ hasText: item }).waitFor();
	await p.getByRole('searchbox').fill('');
}
async function person(world, name, where, { offers = [], needs = [] } = {}) {
	const p = await world.person(name);
	if (where) await setLocation(world._db, p.id, place(where));
	if (offers.length) await setItems(world._db, { actorId: p.id, kind: 'offer', items: offers });
	if (needs.length) await setItems(world._db, { actorId: p.id, kind: 'need', items: needs });
	return p;
}

Given(/^I live in ([^,]+, \w+, \w+)$/, async function (where) {
	await setLocation(await this.db(), me(this), place(where));
});

// ── Picking ──
When(/^I open "WHAT YOU (OFFER|NEED)" and choose (.+)$/, async function (which, list) {
	const page = await matchPageInBrowser(this);
	this.acted = true;
	for (const item of quoted(list)) await choose(page, which.toLowerCase(), item);
	this.picked = { ...(this.picked || {}), [which.toLowerCase()]: quoted(list) };
});
When('I tap "Done ✓"', async function () {
	const page = this._page;
	const done = page.getByRole('button', { name: 'Done ✓' });
	while (await done.count()) await done.first().click();
});
Then('my profile lists those offers and needs', async function () {
	// The profile's Offers and Needs sections list them as rows
	for (const [tab, kind] of [['offers', 'offer'], ['needs', 'need']]) {
		const page = await this.open(`/u/${this.me.handle}?tab=${tab}`);
		for (const item of this.picked[kind]) await page.locator(`[data-profile-item="${kind}"]`).filter({ hasText: item }).waitFor();
	}
});

When(/^I search (offers|needs) for "([^"]+)"$/, async function (which, text) {
	const page = await matchPageInBrowser(this);
	this.acted = true;
	const p = await openPicker(page, which === 'offers' ? 'offer' : 'need');
	await p.getByRole('searchbox').fill(text);
	this.searchFor = text;
	this.searchKind = which === 'offers' ? 'offer' : 'need';
});
Then(/^I see every listed item containing "([^"]+)", grouped by category$/, async function (text) {
	const p = picker(this._page, this.searchKind);
	const want = (await catalog(this._db)).map((c) => ({ id: c.id, items: c.items.filter((i) => i.toLowerCase().includes(text)) })).filter((c) => c.items.length);
	const shown = await p.locator('section.cat').evaluateAll((els) => els.map((el) => ({ id: el.dataset.category, items: [...el.querySelectorAll('label.opt')].map((l) => l.textContent.trim()) })));
	assert.deepEqual(shown, want);
	assert.ok(want.length > 1, 'more than one category');
});

When(/^I can't find "([^"]+)" and add it as a custom (offer|need) under (\w+)$/, async function (item, kind, category) {
	const page = await matchPageInBrowser(this);
	this.acted = true;
	const p = await openPicker(page, kind);
	await p.getByRole('searchbox').fill(item);
	await p.getByRole('button', { name: `Add “${item}”` }).click();
	await p.locator('label.catpick').filter({ hasText: category }).click();
	assert.equal(await p.getByRole('radio', { name: new RegExp(category) }).isChecked(), true);
	await p.getByRole('button', { name: `Add to ${category}` }).click();
	await p.locator('label.chip').filter({ hasText: item }).waitFor();
});
Then(/^"([^"]+)" is one of my (offers|needs)$/, async function (item, which) {
	const page = await matchPage(this._db, me(this));
	assert.ok(page.me[which].includes(item), page.me[which].join(', '));
	await picker(this._page, which === 'offers' ? 'offer' : 'need').locator('label.chip').filter({ hasText: item }).waitFor();
});

When(/^I search for "([^"]+)"$/, async function (item) {
	const page = await matchPageInBrowser(this);
	this.acted = true;
	const p = await openPicker(page, 'offer');
	await p.getByRole('searchbox').fill(item);
	this.searchFor = item;
});
Then(/^"([^"]+)" isn't offered as a choice$/, async function (item) {
	const p = picker(this._page, 'offer');
	const options = await p.locator('label.opt').allTextContents();
	assert.equal(options.some((o) => o.trim().toLowerCase().includes(item)), false);
	await p.getByText(`“${item}” can’t be offered or requested on Kingdom Connect.`).waitFor();
});
Then("I can't add it as a custom item", async function () {
	const p = picker(this._page, 'offer');
	assert.equal(await p.getByRole('button', { name: /^Add “/ }).count(), 0, 'no button to add it');
	await assert.rejects(addCustomItem(this._db, { actorId: me(this), kind: 'offer', item: this.searchFor, category: 'education' }), (e) => e.code === 'blocked');
});

// ── Scoring ──
Given(/^someone offers "([^"]+)"$/, function (item) { this.pair = { ...(this.pair || {}), offer: item }; });
Given(/^I need "([^"]+)"$/, function (item) { this.pair = { ...(this.pair || {}), need: item }; });
Then(/^that pair scores (\d+)$/, async function (points) {
	const index = categoryIndex(await catalog(await this.db()));
	assert.equal(pairScore(this.pair.offer, this.pair.need, index), Number(points));
});

Given(/^Marcus offers "([^"]+)", which I need$/, async function (item) {
	await setItems(await this.db(), { actorId: me(this), kind: 'need', items: [item] });
	await person(this, 'Marcus', 'Honolulu, HI, US', { offers: [item] });
});
Given(/^Marcus needs "([^"]+)", which I offer$/, async function (item) {
	await setItems(this._db, { actorId: me(this), kind: 'offer', items: [item] });
	const marcus = await this.person('Marcus');
	await setItems(this._db, { actorId: marcus.id, kind: 'need', items: [item] });
});
Then(/^Marcus's match score is (\d+)$/, async function (n) {
	const city = await groupOf(this, me(this), 'city');
	assert.equal(city.members.find((m) => m.name === 'Marcus T.')?.score, Number(n));
});

When('I open MatchConnect', async function () {
	this.acted = true;
	if (!this.scored) {
		await setItems(await this.db(), { actorId: me(this), kind: 'need', items: ['tax prep', 'web design'] });
		await person(this, 'Marcus', 'Honolulu, HI, US', { offers: ['accounting'] }); // 1
		await person(this, 'Priya', 'Honolulu, HI, US', { offers: ['tax prep', 'logo design'] }); // 3 + 1
		await person(this, 'Rachel', 'Honolulu, HI, US', { offers: ['tax prep'] }); // 3
	}
	await matchPageInBrowser(this);
});
Then('each group lists people from the highest match score down', async function () {
	const page = await matchPage(this._db, me(this));
	for (const g of page.groups) {
		const scores = g.members.map((m) => m.score);
		assert.deepEqual(scores, [...scores].sort((a, b) => b - a), g.title);
	}
	const shown = await this._page.locator('[data-group="city"] [data-match]').evaluateAll((els) => els.map((e) => e.dataset.match));
	assert.deepEqual(shown, ['Priya S.', 'Rachel K.', 'Marcus T.']);
});

// ── Groups ──
const SETTING = {
	'Allow connections within your city': ['city', 'City: Honolulu'],
	'Allow connections across your state/province': ['region', 'Region: Hawaii'],
	'Allow connections across your country': ['country', 'Country: United States'],
	'Allow connections across Kingdom Connect': ['app_wide', 'App Wide']
};
When(/^I turn (on|off) "([^"]+)"$/, async function (onOff, setting) {
	await this.db();
	if (setting === 'Allow connections within your church') return turnChurch(this, onOff);
	const [key] = SETTING[setting];
	if (onOff === 'on') await setGroupAllowed(this._db, me(this), key, false); // start from off, then turn it on on the page
	const page = await matchPageInBrowser(this);
	this.acted = true;
	await page.reload();
	await page.waitForSelector('html[data-ready]');
	const sw = page.locator(`[data-group="${key}"]`).getByRole('switch');
	await sw.click();
	await page.locator(`[data-group="${key}"]`).getByRole('switch', { checked: onOff === 'on' }).waitFor();
});
// ── Church groups: one per church on my profile, people only ──
/** I list two churches on my profile; Marcus is in the first, Priya in the second */
async function joinChurches(world) {
	if (world.myChurches) return world.myChurches;
	const grace = await world.org('Grace Community Church'), kaimuki = await world.org('Kaimuki Fellowship');
	await setChurches(world._db, me(world), [grace.id, kaimuki.id]);
	const marcus = await person(world, 'Marcus', 'Honolulu, HI, US', { offers: ['tax prep'] });
	const priya = await person(world, 'Priya', 'Honolulu, HI, US', { offers: ['tutoring'] });
	await setChurches(world._db, marcus.id, [grace.id]);
	await setChurches(world._db, priya.id, [kaimuki.id]);
	world.myChurches = [grace, kaimuki];
	return world.myChurches;
}
async function turnChurch(world, onOff) {
	const churches = await joinChurches(world);
	if (onOff === 'on') for (const c of churches) await setGroupAllowed(world._db, me(world), `church:${c.id}`, false);
	const page = await matchPageInBrowser(world);
	world.acted = true;
	await page.reload();
	await page.waitForSelector('html[data-ready]');
	for (const c of churches) {
		const g = page.locator(`[data-group="church:${c.id}"]`);
		await g.getByRole('switch').click();
		await g.getByRole('switch', { checked: onOff === 'on' }).waitFor();
	}
}
Then('I see a "one group per church" group of matches', async function () {
	const want = { 'Grace Community Church': 'Marcus T.', 'Kaimuki Fellowship': 'Priya S.' };
	for (const c of this.myChurches) {
		const section = this._page.getByRole('region', { name: c.name, exact: true });
		await section.locator('[data-match]').first().waitFor();
		assert.deepEqual(await section.locator('[data-match]').evaluateAll((els) => els.map((e) => e.dataset.match)), [want[c.name]]);
	}
});
When("I open my church's group", async function () {
	await this.db();
	const [grace] = await joinChurches(this);
	// The church and a business list needs too, so they're in my location groups but not the church's
	await setOrgLocation(this._db, grace.id, place('Honolulu, HI, US'));
	await setItems(this._db, { actorId: grace.adminId, owner: { type: 'church', id: grace.id }, kind: 'need', items: ['home repair'] });
	const shop = await this.org('Island Repair');
	await setOrgLocation(this._db, shop.id, place('Honolulu, HI, US'));
	await setItems(this._db, { actorId: shop.adminId, owner: { type: 'business', id: shop.id }, kind: 'offer', items: ['home repair'] });
	const page = await matchPageInBrowser(this);
	await page.reload();
	await page.waitForSelector('html[data-ready]');
	this.churchGroup = page.locator(`[data-group="church:${grace.id}"]`);
	await this.churchGroup.locator('[data-match]').first().waitFor();
});
Then('only people are listed there, no churches or businesses', async function () {
	const kinds = await this.churchGroup.locator('[data-match]').evaluateAll((els) => els.map((e) => e.dataset.kind));
	assert.ok(kinds.length > 0);
	assert.deepEqual([...new Set(kinds)], ['person']);
	const city = this._page.locator('[data-group="city"] [data-match]');
	const cityKinds = await city.evaluateAll((els) => els.map((e) => e.dataset.kind));
	assert.ok(cityKinds.includes('church') && cityKinds.includes('business'), `the city group has pages: ${cityKinds}`);
});

Then(/^I see a "((?!one group per church)[^"]+)" group of matches$/, async function (group) {
	const title = { 'my state': 'Region: Hawaii', 'my country': 'Country: United States' }[group] || group;
	const section = this._page.getByRole('region', { name: title });
	await section.waitFor();
	assert.equal(await section.getByText('Matching turned off for this group').count(), 0);
});
Then(/^I see "Matching turned off for this group" for (.+)$/, async function (title) {
	await this._page.getByRole('region', { name: title }).getByText('Matching turned off for this group').waitFor();
});
Given(/^Marcus lives in ([^,]+, \w+, \w+) and offers "([^"]+)", which I need$/, async function (where, item) {
	await setItems(await this.db(), { actorId: me(this), kind: 'need', items: [item] });
	await person(this, 'Marcus', where, { offers: [item], needs: ['home repair'] });
	await setItems(this._db, { actorId: me(this), kind: 'offer', items: ['home repair'] });
	assert.ok((await groupOf(this, (await this.person('Marcus')).id, 'city')).members.some((m) => m.id === me(this)), 'I start out in his city group');
});
Then(/^I'm not in Marcus's (.+) group$/, async function (title) {
	const g = await groupOf(this, (await this.person('Marcus')).id, title);
	assert.equal(g.members.some((m) => m.id === me(this)), false);
});

Given(/^a member lives in "([^"]+)"$/, async function (where) {
	await this.db();
	this.springA = await person(this, 'Abe Springfield', where, { offers: ['tax prep'], needs: ['tax prep'] });
});
Given(/^another lives in "([^"]+)"$/, async function (where) {
	this.springB = await person(this, 'Bea Springfield', where, { offers: ['tax prep'], needs: ['tax prep'] });
});
Then("they are not in each other's city group", async function () {
	const a = await groupOf(this, this.springA.id, 'city'), b = await groupOf(this, this.springB.id, 'city');
	assert.equal(a.members.some((m) => m.id === this.springB.id), false);
	assert.equal(b.members.some((m) => m.id === this.springA.id), false);
	assert.ok((await groupOf(this, this.springA.id, 'country')).members.some((m) => m.id === this.springB.id), 'still in the same country group');
});

When('I open the "App Wide" group', async function () {
	await setItems(await this.db(), { actorId: me(this), kind: 'need', items: ['grant writing'] });
	for (let i = 0; i < 22; i++) await person(this, `Helper${i} Lagos`, 'Lagos, LA, NG', { offers: ['grant writing'] });
	await person(this, 'Nomatch Lagos', 'Lagos, LA, NG', { offers: ['car rides'] });
	this.acted = true;
	this.appWide = await groupOf(this, me(this), 'app_wide');
});
Then(/^I see at most (\d+) matches, all with a score above 0$/, function (n) {
	assert.ok(this.appWide.members.length <= Number(n) && this.appWide.members.length > 0);
	assert.equal(this.appWide.members.length, 20);
	assert.ok(this.appWide.members.every((m) => m.score > 0));
});

Given(/^"([^"]+)" lists the need "([^"]+)"$/, async function (name, item) {
	await this.db();
	const o = await this.org(name);
	await setOrgLocation(this._db, o.id, place('Honolulu, HI, US'));
	await setItems(this._db, { actorId: o.adminId, owner: { type: o.kind, id: o.id }, kind: 'need', items: [item] });
	this.orgName = name;
});
Then(/^it appears in my location groups with a "(CHURCH|BUSINESS)" tag$/, async function (tag) {
	const page = await matchPageInBrowser(this);
	for (const key of ['city', 'region', 'country']) {
		const card = page.locator(`[data-group="${key}"] [data-match="${this.orgName}"]`);
		await card.waitFor();
		assert.match(await card.innerText(), new RegExp(tag));
	}
});

Then(/^"([^"]+)" is shown in its own group at the top, tagged "YOURS"$/, async function (name) {
	const page = this._page;
	const first = page.locator('section.group').first();
	assert.match(await first.innerText(), /Your Churches & Businesses/);
	const card = first.locator(`[data-match="${name}"]`);
	assert.match(await card.innerText(), /YOURS/);
});

// Shared by files 03, 04, 06 and 23: blocking is one-directional and only about what I see
Given('I blocked Marcus', async function () {
	this.blockedOne = await this.person('Marcus');
	await block(await this.db(), { meId: me(this), type: 'person', id: this.blockedOne.id });
});
When(/^I tap "CONNECT" on (\w+)'s match card$/, async function (who) {
	await setItems(await this.db(), { actorId: me(this), kind: 'need', items: ['accounting'] });
	const p = await person(this, who, 'Honolulu, HI, US', { offers: ['accounting'] });
	const page = await matchPageInBrowser(this);
	this.acted = true;
	await page.locator(`[data-match="${p.name}"]`).first().getByRole('link', { name: `Connect with ${p.name}` }).click();
	await page.waitForURL(/\/connect\/[0-9a-f-]{36}$/);
	await page.waitForSelector('html[data-ready]');
});
Then('Marcus never appears in my matches', async function () {
	// Marcus would be a strong match: same city, offering what I need. Priya is the same, and isn't blocked.
	await setItems(this._db, { actorId: me(this), kind: 'need', items: ['accounting'] });
	await person(this, 'Marcus', 'Honolulu, HI, US', { offers: ['accounting'] });
	await person(this, 'Priya', 'Honolulu, HI, US', { offers: ['accounting'] });
	const { groups } = await matchPage(this._db, me(this));
	const names = groups.flatMap((g) => g.members.map((m) => m.name));
	assert.ok(names.includes('Priya S.'), 'Priya shows');
	assert.ok(!names.includes('Marcus T.'), 'Marcus never shows');
	const page = await matchPageInBrowser(this);
	this.acted = true;
	await page.locator('[data-match="Priya S."]').first().waitFor();
	assert.equal(await page.locator('[data-match="Marcus T."]').count(), 0);
});
Then(/^my Connect chat with (\w+) opens$/, async function (who) {
	const p = await this.person(who);
	assert.equal((await this._page.locator('.name').first().innerText()).trim(), p.name);
});
// Couple Connect (file 08): Marcus's card messages him and Rachel together
Given(/^Marcus and Rachel are married and turned on couple Connect$/, async function () {
	// Marcus is a match: in my city, offering what I need
	await setItems(await this.db(), { actorId: me(this), kind: 'need', items: ['accounting'] });
	const marcus = await person(this, 'Marcus', 'Honolulu, HI, US', { offers: ['accounting'] });
	await linkCouple(this, marcus, await this.person('Rachel'), { coupleConnect: true });
});
Then(/^Marcus's match card offers "([^"]+)"$/, async function (text) {
	const page = await matchPageInBrowser(this);
	this.acted = true;
	const link = page.locator('[data-match="Marcus T."]').first().getByRole('link', { name: text, exact: true });
	await link.waitFor();
	assert.equal((await link.innerText()).trim(), '💍 CONNECT');
});
