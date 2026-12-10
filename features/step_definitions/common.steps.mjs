// Steps shared across feature files
import { Given, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { coins, TOKEN_BY_UNIT } from '../support/world.mjs';

Given('I am signed in as {string} with username {string}', function (name, handle) {
	this.signedInAs(name, handle);
});

// Before anything happens this sets my balance; after an action it checks it (Cucumber ignores Given/Then)
Given(/^I have (?:enough )?([\d,.]+) (TRUgv|TRUtyu|TRUcys|TRUt|TRUc)(?: in my wallet)?$/, async function (n, unit) {
	const owner = { type: 'person', id: this.me.id };
	if (this.acted) return assert.equal(await this.balance(owner, TOKEN_BY_UNIT[unit]), coins(unit, n));
	this.balanceSet = true;
	await this.setBalance(owner, TOKEN_BY_UNIT[unit], coins(unit, n));
});

// On a page, look for the words on screen; otherwise check what the server said
const plain = (s) => String(s ?? '').replace(/^⚠\s*/, '').trim();
Then('I see {string}', async function (text) {
	if (this._page) {
		await this._page.getByText(text, { exact: false }).first().waitFor({ timeout: 5000 });
		return;
	}
	assert.equal(plain(this.message), plain(text), `the server said: ${this.message ?? '(nothing)'}`);
});
