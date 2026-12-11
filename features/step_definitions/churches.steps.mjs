// File 09: church pages. Joining, the page's tabs, claiming, the wallet tab, going live and recovery run
// in a real browser; roles, donations and admin decisions are also checked on the server.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL, coins, TOKEN_BY_UNIT } from '../support/world.mjs';
import { grantStaffRole, setOrgRole } from '../../src/lib/server/accounts.js';
import { setItems, setOrgLocation } from '../../src/lib/server/match.js';
import { churchesOf, searchChurches, setChurches } from '../../src/lib/server/profiles.js';
import { verifyHashChain } from '../../src/lib/server/ledger.js';
import { withdrawFromOrg } from '../../src/lib/server/money.js';
import {
	addService, churchReviewQueue, claimChurch, decideClaim, decidePetition, deleteChurch, donate, joinChurch, listChurch, liveStatus,
	petitionRecovery, rolesIn, servicesOf
} from '../../src/lib/server/churches.js';
import { slugifyHandle } from '../../src/lib/units.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The browser, signed in as someone (me unless told otherwise), on a path */
async function openAs(world, path, who = world.me) {
	const page = await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const churchUrl = (o, tab) => `/org/${o.handle}${tab ? `?tab=${tab}` : ''}`;
async function church(world, name) { return (world.church = await world.org(name)); }

/** A church Kingdom Connect lists with no admin yet, so it can be claimed */
async function listed(world, name) {
	if (world.orgs.has(name)) return (world.church = world.orgs.get(name));
	const handle = slugifyHandle(name);
	const id = await listChurch(await world.db(), { name, handle });
	const o = { id, kind: 'church', name, handle, adminId: null };
	world.orgs.set(name, o);
	world.claimOrg = o;
	return (world.church = o);
}
async function staff(world) {
	const admin = await world.person('KC Admin', 'kcadmin');
	await grantStaffRole(await world.db(), { accountId: admin.id, role: 'admin' });
	return admin;
}
async function notices(world, who) {
	return (await world._db.query(
		`select m.body from messages m join chats c on c.id = m.chat_id and c.kind = 'notice'
		 join chat_members cm on cm.chat_id = c.id and cm.member_type = 'person' and cm.member_id = $1 order by m.sent_at`, [who.id])).rows.map((r) => r.body);
}

// ── Members join and leave ──

When(/^I join "([^"]+)"$/, async function (name) {
	const o = await church(this, name);
	const page = await openAs(this, churchUrl(o));
	await page.getByRole('button', { name: '+ Join This Church' }).click();
	await page.getByRole('button', { name: 'Leave' }).waitFor();
});
Then(/^I am listed under the church's Members$/, async function () {
	const page = await openAs(this, churchUrl(this.church, 'members'));
	await page.locator(`[data-member="${this.me.name}"]`).waitFor();
});
Then('the church appears on my profile', async function () {
	const page = await openAs(this, `/u/${this.me.handle}`);
	await page.locator('[data-profile-where]', { hasText: this.church.name }).waitFor();
});
Given(/^I belong to (\d+) churches$/, async function (n) {
	const ids = [];
	for (let i = 1; i <= Number(n); i++) ids.push((await this.org(`Church Number ${i}`)).id);
	await setChurches(this._db, this.me.id, ids);
});
When('I try to join another', async function () {
	const o = await church(this, 'One More Church');
	await this.attempt(() => joinChurch(this._db, { meId: this.me.id, orgId: o.id }));
});
Then('I am not added', async function () {
	assert.equal(this.error?.code, 'too_many', this.message);
	const mine = await churchesOf(this._db, this.me.id);
	assert.equal(mine.length, 10);
	assert.ok(!mine.some((c) => c.id === this.church.id));
});
Given(/^I belong to "([^"]+)"$/, async function (name) {
	const o = await church(this, name);
	await joinChurch(this._db, { meId: this.me.id, orgId: o.id });
});
When('I leave it', async function () {
	const page = await openAs(this, churchUrl(this.church));
	await page.getByRole('button', { name: 'Leave' }).click();
	await page.getByText(`Left ${this.church.name}`).waitFor();
});
Then('I am no longer listed under its Members', async function () {
	const page = await openAs(this, churchUrl(this.church, 'members'));
	await page.locator('[data-members]').waitFor();
	assert.equal(await page.locator(`[data-member="${this.me.name}"]`).count(), 0);
});

// ── The page ──

When(/^I open "([^"]*(?:Church|Baptist|Chapel)[^"]*)"$/, async function (name) {
	const o = await church(this, name);
	// Someone supports it, so the Supporters list has a face
	const marcus = await this.person('Marcus');
	await this._db.query(`insert into supports (supporter_id, target_type, target_id) values ($1, 'church', $2) on conflict do nothing`, [marcus.id, o.id]);
	await joinChurch(this._db, { meId: marcus.id, orgId: o.id });
	await openAs(this, churchUrl(o));
});
Then('I see tabs for the Feed, Members, Offers and Needs with their counts', async function () {
	const tabs = this._page.getByRole('tablist', { name: 'Church sections' });
	for (const [k, label] of [['feed', 'Feed'], ['members', 'Members'], ['offers', 'Offers'], ['needs', 'Needs']]) {
		assert.match((await tabs.locator(`[data-tab="${k}"]`).innerText()).trim(), new RegExp(`^${label} \\(\\d+\\)$`));
	}
	assert.equal((await tabs.locator('[data-tab="members"]').innerText()).trim(), 'Members (1)');
});
Then(/^the church's Supporters and Testimonials$/, async function () {
	await this._page.locator('[data-supporters]', { hasText: 'Supporters (1)' }).waitFor();
	await this._page.locator('[data-testimonials]').getByRole('heading', { name: 'Testimonials' }).waitFor();
});

Given(/^members of "([^"]+)" offer "([^"]+)" and need "([^"]+)"$/, async function (name, offer, need) {
	const o = await church(this, name);
	const [marcus, priya] = [await this.person('Marcus'), await this.person('Priya')];
	for (const p of [marcus, priya]) await joinChurch(this._db, { meId: p.id, orgId: o.id });
	await setItems(this._db, { actorId: marcus.id, kind: 'offer', items: [offer] });
	await setItems(this._db, { actorId: priya.id, kind: 'need', items: [need] });
});
When(/^I open the church's Offers and Needs tabs$/, async function () {
	this.tabText = {};
	for (const tab of ['offers', 'needs']) {
		const page = await openAs(this, churchUrl(this.church, tab));
		this.tabText[tab] = await page.locator(`[data-items="${tab}"]`).innerText();
	}
});
Then(/^I see "([^"]+)" under Offers and "([^"]+)" under Needs$/, function (offer, need) {
	assert.ok(this.tabText.offers.includes(offer), this.tabText.offers);
	assert.ok(this.tabText.needs.includes(need), this.tabText.needs);
	assert.ok(!this.tabText.offers.includes(need) && !this.tabText.needs.includes(offer));
});

When('I create a post as the church', async function () {
	const page = await openAs(this, churchUrl(this.myOrg));
	this.postText = 'Food pantry is open Saturday from 9 to noon. Everyone welcome!';
	await page.locator('#church-post').fill(this.postText);
	await page.getByRole('button', { name: 'Post as the church' }).click();
	await page.locator('article.post', { hasText: this.postText }).waitFor();
});
Then(/^it is shown as written by "([^"]+)"$/, async function (name) {
	const card = this._page.locator('article.post', { hasText: this.postText });
	assert.equal((await card.locator('header strong').first().innerText()).trim(), name);
	const row = (await this._db.query(`select author_type, author_id, actor_id from posts where content = $1`, [this.postText])).rows[0];
	assert.deepEqual([row.author_type, row.author_id, row.actor_id], ['church', this.myOrg.id, this.me.id]);
});

When(/^I change the church's offers and needs and save$/, async function () {
	const page = await openAs(this, churchUrl(this.myOrg, 'admin'));
	await page.getByLabel('Church offers').fill('meal prep\nchildcare');
	await page.getByLabel('Church needs').fill('van driver');
	await page.getByRole('button', { name: 'Save offers and needs' }).click();
	await page.getByText('✓ Offers and needs saved').waitFor();
});
Then('the changes are saved together', async function () {
	const rows = (await this._db.query(`select kind, item from offers_needs where owner_type = 'church' and owner_id = $1 order by kind, item`, [this.myOrg.id])).rows;
	assert.deepEqual(rows.map((r) => `${r.kind}:${r.item}`), ['need:van driver', 'offer:childcare', 'offer:meal prep']);
});

// ── Claims ──

When(/^I tap "Claim This Church" on "([^"]+)" and give its website$/, async function (name) {
	const o = await listed(this, name);
	const page = await openAs(this, churchUrl(o));
	await page.getByRole('button', { name: 'Claim This Church' }).click();
	await page.getByLabel('Church website').fill('cornerstonebaptist.org');
	await page.getByRole('button', { name: 'Submit Claim' }).click();
	await page.locator('[data-claim-pending]').waitFor();
});
Then('I am not an admin yet', async function () {
	assert.deepEqual(await rolesIn(this._db, this.church.id, this.me.id), []);
});
Given(/^(?:I already have a pending claim|my claim) on "([^"]+)"(?: is pending)?$/, async function (name) {
	const o = await listed(this, name);
	await claimChurch(this._db, { meId: this.me.id, orgId: o.id, website: 'cornerstonebaptist.org' });
});
When('I claim it again', async function () {
	await this.attempt(() => claimChurch(this._db, { meId: this.me.id, orgId: this.church.id, website: 'cornerstonebaptist.org' }));
});
When(/^a Kingdom Connect admin (approves|denies) it$/, async function (decision) {
	const admin = await staff(this);
	const approve = decision === 'approves';
	if (this.petitionOrg) {
		const p = (await this._db.query(`select id from church_petitions where org_id = $1 and status = 'pending'`, [this.petitionOrg.id])).rows[0];
		await decidePetition(this._db, { adminId: admin.id, petitionId: p.id, approve });
	} else {
		const c = (await this._db.query(`select id from church_claims where org_id = $1 and status = 'pending'`, [this.church.id])).rows[0];
		await decideClaim(this._db, { adminId: admin.id, claimId: c.id, approve });
	}
	this.acted = true;
});
Then(/^a notice in Connect tells me my claim was approved and I'm now an admin$/, async function () {
	const all = await notices(this, this.me);
	assert.ok(all.includes(`✅ Your claim on "${this.church.name}" was approved! You're now an admin.`), all.join(' | '));
});
Given('my claim was denied', async function () {
	const o = await listed(this, 'Cornerstone Baptist');
	await claimChurch(this._db, { meId: this.me.id, orgId: o.id, website: 'cornerstonebaptist.org' });
	const c = (await this._db.query(`select id from church_claims where org_id = $1 and status = 'pending'`, [o.id])).rows[0];
	await decideClaim(this._db, { adminId: (await staff(this)).id, claimId: c.id, approve: false, reason: 'We couldn’t confirm the website' });
});
Then(/^I see "Claim Again" on the church page$/, async function () {
	const page = await openAs(this, churchUrl(this.church));
	await page.getByRole('button', { name: 'Claim Again', exact: true }).waitFor();
});

// ── Roles ──

Then(/^I (can|can't) manage the church's team$/, async function (can) {
	const marcus = await this.person('Marcus');
	const add = setOrgRole(this._db, { byId: this.me.id, orgId: this.myOrg.id, accountId: marcus.id, role: 'moderator' });
	if (can === 'can') await add; else await assert.rejects(add, (e) => e.code === 'forbidden');
	const page = await openAs(this, churchUrl(this.myOrg, 'admin'));
	assert.equal(await page.locator('[data-team]').count(), can === 'can' ? 1 : 0, 'the Team section');
});
Then(/^I (can|can't) move the church's wallet funds$/, async function (can) {
	const go = withdrawFromOrg(this._db, { actorId: this.me.id, orgId: this.myOrg.id, token: 'TRUG', amount: 1n });
	if (can === 'can') assert.ok((await go).tx); else await assert.rejects(go, { message: 'Church wallet balances are visible to admins and treasurers only.' });
});
When(/^I open the church's Wallet tab$/, async function () {
	await openAs(this, churchUrl(this.myOrg, 'wallet'));
});
Then(/^I see the church's balances and history$/, async function () {
	await this._page.locator('[data-church-balances] [data-bal="TRUG"]', { hasText: '1,000' }).waitFor();
	assert.ok((await this._page.locator('[data-church-history] li').count()) >= 1);
});
Then(/^I don't see the church's Admin tab$/, async function () {
	const page = await openAs(this, churchUrl(this.myOrg));
	await page.locator('[data-tab="wallet"]').waitFor();
	assert.equal(await page.locator('[data-tab="admin"]').count(), 0);
});

// ── Donations ──

Given(/^I have enough (TRUgv|TRUtyu|TRUcys)$/, async function (unit) {
	await this.setBalance({ type: 'person', id: this.me.id }, TOKEN_BY_UNIT[unit], coins(unit, '1000'));
});
When(/^I donate (\d+) (TRUgv|TRUtyu|TRUcys) to "([^"]+)" with the note "([^"]+)"$/, async function (n, unit, name, note) {
	const o = await church(this, name);
	const token = TOKEN_BY_UNIT[unit];
	this.before = await this.balance({ type: 'church', id: o.id }, token);
	await this.attempt(() => donate(this._db, { actorId: this.me.id, orgId: o.id, token, amount: coins(unit, String(n)), note }));
	assert.equal(this.error, null, this.message);
});
Then(/^(\d+) (TRUgv|TRUtyu|TRUcys) goes straight into the church's wallet$/, async function (n, unit) {
	const token = TOKEN_BY_UNIT[unit];
	assert.equal(await this.balance({ type: 'church', id: this.church.id }, token) - this.before, coins(unit, String(n)));
	assert.equal(await this.balance({ type: 'person', id: this.me.id }, token), coins(unit, '950'));
});
Then('the donation is recorded on the chain', async function () {
	const tx = (await this._db.query(`select type, memo, hash, prev_hash from ledger_tx where id = $1`, [this.result.tx.id])).rows[0];
	assert.equal(tx.type, 'donation');
	assert.equal(tx.memo, 'For the food pantry');
	assert.ok(tx.hash && tx.prev_hash);
	assert.equal((await verifyHashChain(this._db)).ok, true);
});
When('I try to donate more TRUgv than I have', async function () {
	const o = await church(this, 'Grace Community Church');
	await this.attempt(() => donate(this._db, { actorId: this.me.id, orgId: o.id, token: 'TRUG', amount: coins('TRUgv', '1000000') }));
});
Given(/^I'm paying from the church's own wallet$/, async function () {
	const o = await this.giveRole('Grace Community Church', this.me, 'admin');
	this.paying = { type: 'church', id: o.id };
	this.church = o;
});
When('I try to donate to the same church', async function () {
	await this.attempt(() => donate(this._db, { actorId: this.me.id, from: this.paying, orgId: this.church.id, token: 'TRUG', amount: 1n }));
});
When('I withdraw more than the church wallet holds', async function () {
	const held = await this.balance({ type: 'church', id: this.myOrg.id }, 'TRUG');
	await this.attempt(() => withdrawFromOrg(this._db, { actorId: this.me.id, orgId: this.myOrg.id, token: 'TRUG', amount: held + 1n }));
});

// ── Live ──

When('I go live with a stream link', async function () {
	const o = this.myOrg;
	// A member and a supporter to tell
	const [priya, marcus] = [await this.person('Priya'), await this.person('Marcus')];
	await joinChurch(this._db, { meId: priya.id, orgId: o.id });
	await this._db.query(`insert into supports (supporter_id, target_type, target_id) values ($1, 'church', $2) on conflict do nothing`, [marcus.id, o.id]);
	const page = await openAs(this, churchUrl(o));
	await page.getByLabel('Stream link').fill('youtube.com/live/gracecommunity');
	await page.getByRole('button', { name: '🔴 Go Live' }).click();
	await page.getByRole('button', { name: '⏹ End live' }).waitFor();
});
Then(/^everyone sees the church's LIVE banner$/, async function () {
	const page = await this.browserAs(await this.person('Rachel'));
	await page.goto(churchUrl(this.myOrg));
	const banner = page.locator('[data-live-banner]');
	await banner.waitFor();
	assert.equal(await banner.getByRole('link', { name: 'Watch' }).getAttribute('href'), 'https://youtube.com/live/gracecommunity');
});
Then('members and supporters are told the church went live', async function () {
	for (const name of ['Priya', 'Marcus']) {
		const p = await this.person(name);
		const n = (await this._db.query(`select text from notifications where recipient_id = $1 and kind = 'live' and actor_id = $2`, [p.id, this.myOrg.id])).rows;
		assert.equal(n.length, 1, `${name} was told`);
	}
	assert.equal((await this._db.query(`select 1 from notifications where recipient_id = $1 and kind = 'live'`, [(await this.person('Rachel')).id])).rowCount, 0, 'not people who neither belong nor support');
});
When('I end the live stream', async function () {
	const o = await this.giveRole('Grace Community Church', this.me, 'admin');
	this.myOrg = o;
	await this._db.query(`update organizations set live_started_at = now() where id = $1`, [o.id]);
	const page = await openAs(this, churchUrl(o));
	await page.getByRole('button', { name: '⏹ End live' }).click();
	await page.getByRole('button', { name: '🔴 Go Live' }).waitFor();
});
Given(/^a church in Lagos holds a service Sunday at 9:00 AM Lagos time$/, async function () {
	const o = await church(this, 'Lagos Grace Church');
	await setOrgLocation(this._db, o.id, { city: 'Lagos', region: 'LA', country: 'NG' });
	await addService(this._db, { actorId: o.adminId, orgId: o.id, day: 0, startsAt: 9 * 60, endsAt: 10 * 60 + 30, name: 'Sunday Worship' });
});
Then(/^it shows as live at 9:00 AM in Lagos, not at 9:00 AM in Honolulu$/, async function () {
	const row = (await this._db.query(`select * from organizations where id = $1`, [this.church.id])).rows[0];
	const services = await servicesOf(this._db, this.church.id);
	// Sunday 13 December 2026: 9:00 AM in Lagos is 08:00 UTC; 9:00 AM in Honolulu is 19:00 UTC (8:00 PM in Lagos)
	const lagos = liveStatus(row, services, Date.UTC(2026, 11, 13, 8, 0));
	assert.equal(lagos.live, true);
	assert.equal(lagos.name, 'Sunday Worship');
	assert.equal(lagos.tz, 'Africa/Lagos');
	assert.equal(liveStatus(row, services, Date.UTC(2026, 11, 13, 19, 0)).live, false);
});

// ── Deleting and restoring ──

Given('I am a Kingdom Connect admin', async function () {
	await grantStaffRole(await this.db(), { accountId: this.me.id, role: 'admin' });
});
When(/^I delete "([^"]+)" with a reason and choose one of its admins to receive its funds$/, async function (name) {
	const o = await church(this, name);
	await this.setBalance({ type: 'church', id: o.id }, 'TRUG', 500n);
	this.fundsTo = { type: 'person', id: o.adminId };
	this.before = await this.balance(this.fundsTo, 'TRUG');
	const page = await openAs(this, churchUrl(o));
	await page.getByText('Kingdom Connect admin: delete this page').click();
	await page.getByLabel('Reason').fill('Impersonating a real congregation');
	await page.getByLabel('Send its funds to').selectOption(o.adminId);
	await page.getByRole('button', { name: 'Delete church' }).click();
	await page.locator('[data-church-deleted]').waitFor();
});
Then('its wallet balance moves to that admin', async function () {
	assert.equal(await this.balance(this.fundsTo, 'TRUG') - this.before, 500n);
	assert.equal(await this.balance({ type: 'church', id: this.church.id }, 'TRUG'), 0n);
});
Then('the church is hidden from search', async function () {
	assert.equal((await searchChurches(this._db, 'River')).length, 0);
});
Then(/^the church's admins are warned in Connect with a way to petition for recovery$/, async function () {
	const all = await notices(this, { id: this.church.adminId });
	assert.ok(all.some((b) => b.includes(`deleted the church page "${this.church.name}"`) && b.includes('petition for recovery') && b.includes(`/org/${this.church.handle}`)), all.join(' | '));
});
async function deletedWithMe(world, name) {
	const o = await world.giveRole(name, world.me, 'admin');
	const admin = await staff(world);
	await deleteChurch(world._db, { adminId: admin.id, orgId: o.id, reason: 'Duplicate page', fundsToId: world.me.id });
	world.church = o;
	world.petitionOrg = o;
	return o;
}
Given(/^"([^"]+)" was deleted and I was one of its admins$/, async function (name) {
	await deletedWithMe(this, name);
});
When('I petition for recovery with a message', async function () {
	const page = await openAs(this, churchUrl(this.church));
	await page.locator('#petition').fill('This is our real church page. We were set up by mistake as a duplicate.');
	await page.getByRole('button', { name: 'Send petition' }).click();
	await page.getByText('🙏 Petition sent').waitFor();
});
Then('the petition goes to the Kingdom Connect admins', async function () {
	const q = await churchReviewQueue(this._db);
	assert.ok(q.petitions.some((p) => p.church === this.church.name && p.name === this.me.name));
	const page = await openAs(this, '/admin/churches', await this.person('KC Admin', 'kcadmin'));
	await page.locator(`[data-petition="${this.church.name}"]`).waitFor();
});
Given(/^a recovery petition for "([^"]+)" is pending$/, async function (name) {
	const o = await deletedWithMe(this, name);
	await petitionRecovery(this._db, { meId: this.me.id, orgId: o.id, message: 'Please bring us back' });
});
Then(/^the church page is (restored|still deleted)$/, async function (result) {
	const row = (await this._db.query(`select deleted_at from organizations where id = $1`, [this.church.id])).rows[0];
	assert.equal(row.deleted_at === null, result === 'restored');
	assert.equal((await searchChurches(this._db, 'River')).length, result === 'restored' ? 1 : 0);
});
Then('the petitioner is told in Connect', async function () {
	const all = await notices(this, this.me);
	assert.ok(all.some((b) => b.includes(`Your petition to recover "${this.church.name}"`)), all.join(' | '));
});
When('I restore a deleted church', async function () {
	const o = await church(this, 'The River Church');
	await deleteChurch(this._db, { adminId: this.me.id, orgId: o.id, reason: 'Spam', fundsToId: o.adminId });
	const page = await openAs(this, '/admin/churches');
	await page.locator('.row', { hasText: o.name }).getByRole('button', { name: 'Restore' }).click();
	await page.getByText(`"${o.name}" restored!`).waitFor();
});
Then('its page is back without a petition', async function () {
	assert.equal((await this._db.query(`select deleted_at from organizations where id = $1`, [this.church.id])).rows[0].deleted_at, null);
	assert.equal((await this._db.query(`select count(*)::int as n from church_petitions where org_id = $1`, [this.church.id])).rows[0].n, 0);
	const page = await openAs(this, churchUrl(this.church), await this.person('Marcus'));
	await page.locator(`[data-church="${this.church.name}"]`).waitFor();
});
