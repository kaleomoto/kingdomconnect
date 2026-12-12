// File 17: credits mode and trading by state. Who can trade comes from the ID check (verified, and from
// a US state an admin has switched on); everyone else gets credits mode, which replaces the Market and
// the Chain. The ID check and the admin switches are driven on their pages.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { sessionAccount, grantStaffRole } from '../../src/lib/server/accounts.js';
import { LedgerError } from '../../src/lib/server/ledger.js';
import { placeSell } from '../../src/lib/server/market.js';
import { buyLimits, startPurchase, payDailyGrants } from '../../src/lib/server/purchases.js';
import { openStates, recordProviderResult, setStateOpen, tradingAccess, verifyId } from '../../src/lib/server/trading.js';
import { COUNTRIES, REGIONS_BY_COUNTRY } from '../../src/lib/places.js';
import { TRUTYS_PER_TRUTYU } from '../../src/lib/units.js';

async function openAs(world, path, who = world.me) {
	await world.page();
	await world._ctx.clearCookies();
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
const countryCode = (name) => COUNTRIES.find(([, n]) => n === name)?.[0] ?? assert.fail(`no country ${name}`);
const regionCode = (country, name) => (REGIONS_BY_COUNTRY[country] || []).find(([, n]) => n === name)?.[0] ?? assert.fail(`no region ${name}`);
const legalName = (who) => who.name;

/** Verify someone's ID with the prototype check, as the Verify ID form does */
async function verifiedIn(world, who, countryName, regionName) {
	const country = countryCode(countryName);
	return verifyId(await world.db(), { accountId: who.id, legalName: legalName(who), country, region: regionCode(country, regionName), adult: true });
}
/** An admin other than me, for the switches a scenario needs behind the scenes */
async function anAdmin(world) {
	const ruth = await world.person('Ruth');
	await grantStaffRole(await world.db(), { accountId: ruth.id, role: 'admin' });
	return ruth;
}

Given('trading is open in Montana and Hawaii', async function () {
	const db = await this.db();
	assert.deepEqual((await openStates(db)).map((s) => s.name), ['Montana', 'Hawaii']);
});

// ── Who can trade ──

Given(/^my ID check result is (?:not done|verified, ([^,]+), (.+))$/, async function (country, region) {
	if (!country) return; // not done
	this.access = await verifiedIn(this, this.me, country, region);
});
Then(/^trading is (on|off)$/, async function (state) {
	const db = await this.db();
	const access = await tradingAccess(db, this.me.id);
	assert.equal(access.on, state === 'on');
	// The session the pages and actions read says the same
	assert.equal((await sessionAccount(db, this.me.token)).tradingOpen, state === 'on');
});

Given('my verified ID is from Canada', async function () {
	await verifiedIn(this, this.me, 'Canada', 'Ontario');
});
Then("I'm told trading isn't offered in Canada yet", async function () {
	const page = await openAs(this, '/wallet');
	const card = page.locator('[data-credits-mode="country"]');
	assert.equal(await card.locator('strong').innerText(), 'Credits mode · Canada');
	assert.equal(await card.locator('[data-credits-message]').innerText(),
		"Trading isn't offered in Canada yet, so your tokens work as in-app credits: buy TRUgac (up to $2,000 a day), love, boost, give, send to members and earn TRUt. They can't be sold, cashed out or traded.");
	await card.getByRole('link', { name: 'Moved? Verify again' }).waitFor();
});

// ── Credits mode replaces the Market and the Chain ──

Given(/^I am in credits mode because I (haven't verified my ID|live in Texas)$/, async function (reason) {
	const db = await this.db();
	await db.query(`update accounts set id_verified = false, trading_open = false, id_country = null, id_region = null where id = $1`, [this.me.id]);
	if (reason === 'live in Texas') await verifiedIn(this, this.me, 'United States', 'Texas');
	assert.equal((await tradingAccess(db, this.me.id)).on, false);
});
When(/^I open the (Market|Chain)$/, async function (feature) {
	const page = await openAs(this, feature === 'Market' ? '/market' : '/chain');
	this.closedFeature = feature;
	await page.getByRole('region', { name: `${feature} unavailable` }).waitFor();
	// Nothing of the feature itself is there: no order book, no address search
	assert.equal(await page.locator('[data-order], [role=search]').count(), 0);
});

When('I buy TRUgac', async function () {
	const page = await openAs(this, '/wallet');
	await page.getByRole('button', { name: 'Buy TRUgac', exact: true }).click();
	await page.getByRole('dialog', { name: 'Buy TRUgac' }).waitFor();
});
Then('I can buy at most $2,000 a day', async function () {
	const note = this._page.getByRole('dialog', { name: 'Buy TRUgac' }).locator('[data-daily-limit]');
	assert.equal(await note.getAttribute('data-daily-limit'), '2000');
	const db = await this.db();
	const account = await sessionAccount(db, this.me.token);
	assert.deepEqual(await buyLimits(db, account), { dailyUsd: 2000, leftUsd: 2000 });
	await assert.rejects(startPurchase(db, { account, usdCents: 200001n, provider: 'test' }), LedgerError, 'a cent over $2,000 is refused');
});

Then('I can still check the ledger proof', async function () {
	const card = this._page.locator('[data-ledger-proof]');
	await card.getByRole('button', { name: 'Verify ledger' }).click();
	const result = card.locator('[data-proof-result]');
	await result.waitFor();
	assert.equal(await result.getAttribute('data-proof-result'), 'ok');
	assert.match(await result.innerText(), /^✅ All [\d,]+ entries check out$/);
});

// ── The ID check ──

When('I tap "Verify ID"', async function () {
	const page = await openAs(this, '/wallet');
	await Promise.all([page.waitForURL('**/account/verify'), page.locator('[data-credits-mode]').getByRole('link', { name: 'Verify ID' }).click()]);
	await page.getByRole('form', { name: 'Verify your ID' }).waitFor();
});
async function fillIdForm(page, { name, country, region }) {
	const f = page.getByRole('form', { name: 'Verify your ID' });
	if (name) await f.getByLabel('LEGAL NAME (AS ON YOUR ID)').fill(name);
	await f.getByLabel('Country').selectOption({ label: country });
	await f.getByLabel(/^State/).selectOption({ label: region });
	return f;
}
async function confirmAndVerify(page) {
	const f = page.getByRole('form', { name: 'Verify your ID' });
	await f.getByLabel("I'm 18 or older and this is the address on my ID").check();
	await f.getByRole('button', { name: 'Verify ID' }).click();
	await page.locator('p.ok[role=status], form p.bad[role=alert]').first().waitFor();
}
When('I give my legal name as on my ID, my country and my state', async function () {
	this.idState = { country: 'US', region: 'HI' };
	await fillIdForm(this._page, { name: 'Kaleo Makoa Test', country: 'United States', region: 'Hawaii' });
});
When(/^I confirm "I'm 18 or older and this is the address on my ID"$/, async function () {
	const f = this._page.getByRole('form', { name: 'Verify your ID' });
	assert.ok(await f.getByRole('button', { name: 'Verify ID' }).isDisabled(), 'the form waits for the confirmation');
	await f.getByLabel("I'm 18 or older and this is the address on my ID").check();
	await f.locator('[data-preview]').filter({ hasText: '✅ Trading opens for Hawaii' }).waitFor();
	await f.getByRole('button', { name: 'Verify ID' }).click();
	await this._page.locator('p.ok[role=status]').waitFor();
});
Then('my ID is verified with that state', async function () {
	const r = (await this._db.query(`select id_verified, id_legal_name, id_country, id_region, id_provider, id_verified_at from accounts where id = $1`, [this.me.id])).rows[0];
	assert.equal(r.id_verified, true);
	assert.equal(r.id_legal_name, 'Kaleo Makoa Test');
	assert.deepEqual({ country: r.id_country, region: r.id_region }, this.idState);
	assert.equal(r.id_provider, 'prototype');
	assert.ok(r.id_verified_at);
	await this._page.locator('[data-id-check][data-region="HI"]').waitFor();
});
Then('trading opens if that state is on the list', async function () {
	await this._page.getByText('✅ ID verified · Trading opens for Hawaii').waitFor();
	assert.equal((await tradingAccess(this._db, this.me.id)).on, true);
	// A state that isn't on the list leaves the member in credits mode
	const marcus = await this.person('Marcus');
	const access = await verifiedIn(this, marcus, 'United States', 'Texas');
	assert.deepEqual(access, { on: false, reason: 'state', where: 'Texas' });
});

Given('my ID was verified in Texas', async function () {
	await verifiedIn(this, this.me, 'United States', 'Texas');
	assert.equal((await tradingAccess(this._db, this.me.id)).on, false);
});
When('I move to Hawaii and choose "Moved? Verify again"', async function () {
	const page = await openAs(this, '/wallet');
	await page.locator('[data-credits-mode="state"]').getByText('Credits mode · Texas').waitFor();
	await Promise.all([page.waitForURL('**/account/verify?again'), page.getByRole('link', { name: 'Moved? Verify again' }).click()]);
	await fillIdForm(page, { country: 'United States', region: 'Hawaii' });
	await confirmAndVerify(page);
});
Then('I can verify again with my new state', async function () {
	await this._page.getByText('✅ ID verified · Trading opens for Hawaii').waitFor();
	const r = (await this._db.query(`select id_country, id_region, trading_open from accounts where id = $1`, [this.me.id])).rows[0];
	assert.deepEqual(r, { id_country: 'US', id_region: 'HI', trading_open: true });
	// The Market opens for me now
	const page = await openAs(this, '/market');
	await page.getByRole('button', { name: '+ Sell order' }).waitFor();
});

When('I verify my ID', async function () {
	// Even if an ID number were handed over, the check has nowhere to put it
	this.idNumber = 'D1234-5678-90';
	await verifyId(await this.db(), { accountId: this.me.id, legalName: 'Kaleo Test', country: 'US', region: 'MT', adult: true, idNumber: this.idNumber });
});
Then('only the result is kept: verified, legal name, country, state, when and which provider', async function () {
	const cols = (await this._db.query(
		`select column_name from information_schema.columns where table_name = 'accounts' and column_name like 'id\\_%' order by column_name`)).rows.map((r) => r.column_name);
	assert.deepEqual(cols, ['id_country', 'id_legal_name', 'id_provider', 'id_region', 'id_verified', 'id_verified_at']);
	const r = (await this._db.query(`select ${cols.join(', ')} from accounts where id = $1`, [this.me.id])).rows[0];
	assert.equal(r.id_verified, true);
	assert.deepEqual([r.id_legal_name, r.id_country, r.id_region, r.id_provider], ['Kaleo Test', 'US', 'MT', 'prototype']);
	assert.ok(r.id_verified_at instanceof Date);
});
Then('never the ID number', async function () {
	const suspicious = (await this._db.query(
		`select table_name, column_name from information_schema.columns where table_schema = 'public'
		 and (column_name ~ '(id|document|passport|licen[cs]e|ssn)_?(number|no|num)$' or column_name ~ 'ssn|passport')`)).rows;
	assert.deepEqual(suspicious, []);
	const account = JSON.stringify((await this._db.query(`select * from accounts where id = $1`, [this.me.id])).rows[0]);
	const audit = JSON.stringify((await this._db.query(`select detail from audit_log where actor_id = $1`, [this.me.id])).rows);
	assert.ok(!account.includes(this.idNumber) && !audit.includes(this.idNumber));
});

When('I verify my ID with the real provider', async function () {
	// The member typed Texas, but the ID the provider scanned is from Hawaii
	this.typed = { country: 'US', region: 'TX' };
	await recordProviderResult(await this.db(), {
		accountId: this.me.id, provider: 'persona',
		document: { legalName: 'Kaleo Test', country: 'US', region: 'HI', adult: true }, typed: this.typed
	});
});
Then('my state comes from the ID document, not from what I type', async function () {
	const r = (await this._db.query(`select id_region, id_provider, trading_open from accounts where id = $1`, [this.me.id])).rows[0];
	assert.deepEqual(r, { id_region: 'HI', id_provider: 'persona', trading_open: true });
});

// ── Admin → Trading by state ──

When('I switch on Texas under "Admin → Trading by state"', async function () {
	// Marcus is already verified in Texas, so he's in credits mode until Texas opens
	this.texan = await this.person('Marcus');
	await verifiedIn(this, this.texan, 'United States', 'Texas');
	assert.equal((await tradingAccess(this._db, this.texan.id)).on, false);
	const page = await openAs(this, '/admin');
	await Promise.all([page.waitForURL('**/admin/trading'), page.getByRole('link', { name: /Trading by state/ }).click()]);
	await page.getByRole('button', { name: 'Texas: trading off' }).click();
	await page.getByText('✅ Trading is on in Texas').waitFor();
	await page.getByRole('button', { name: 'Texas: trading on' }).waitFor();
});
Then('verified members in Texas can trade', async function () {
	assert.deepEqual((await openStates(this._db)).map((s) => s.region), ['MT', 'HI', 'TX']);
	assert.equal((await sessionAccount(this._db, this.texan.token)).tradingOpen, true, 'members already verified there');
	const naomi = await this.person('Naomi');
	assert.equal((await verifiedIn(this, naomi, 'United States', 'Texas')).on, true, 'and members who verify from now on');
	const page = await openAs(this, '/market', this.texan);
	await page.getByRole('button', { name: '+ Sell order' }).waitFor();
});

When('I switch off every state', async function () {
	const page = await openAs(this, '/admin/trading');
	for (const name of ['Montana', 'Hawaii']) {
		await page.getByRole('button', { name: `${name}: trading on` }).click();
		await page.getByRole('button', { name: `${name}: trading off` }).waitFor();
	}
	assert.deepEqual(await openStates(this._db), []);
});

Given('Texas was just switched off', async function () {
	const db = await this.db();
	const admin = await anAdmin(this);
	await setStateOpen(db, { byId: admin.id, region: 'TX', open: true });
	this.texan = await this.person('Marcus');
	await verifiedIn(this, this.texan, 'United States', 'Texas');
	await payDailyGrants(db, this.texan.id);
	await this.setBalance({ type: 'person', id: this.texan.id }, 'TRUT', 100n * TRUTYS_PER_TRUTYU);
	// Marcus has the Market open while Texas is still on…
	const page = await openAs(this, '/market?t=TRUT', this.texan);
	await page.getByRole('button', { name: '+ Sell order' }).waitFor();
	// …and then an admin switches Texas off
	await setStateOpen(db, { byId: admin.id, region: 'TX', open: false });
	this.response = null;
});
When('a Texas member taps a Market button on a screen that was already open', async function () {
	const page = this._page;
	await page.getByRole('button', { name: '+ Sell order' }).click();
	const sheet = page.getByRole('dialog');
	await sheet.getByLabel(/Amount to sell/).fill('10');
	await sheet.getByLabel(/Price per/).fill('1');
	await sheet.getByRole('button', { name: 'Place sell order' }).click();
	await sheet.locator('p.bad[role=alert]').waitFor();
	const orders = (await this._db.query(`select 1 from market_orders where account_id = $1`, [this.texan.id])).rows;
	assert.equal(orders.length, 0, 'nothing was listed');
	// The server functions refuse too, whatever screen they're called from
	const account = await sessionAccount(this._db, this.texan.token);
	await assert.rejects(placeSell(this._db, { account, token: 'TRUT', payIn: 'USD', price: '1', qty: 1n }), /Trading isn't available in Texas/);
});
