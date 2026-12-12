// Joining records which version of the Terms, Privacy Policy and Community Guidelines was agreed to (file 27)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp } from '../src/lib/server/accounts.js';
import { LEGAL_VERSION, LEGAL_DATE, MIN_AGE } from '../src/lib/legal.js';

let db;
before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('a new member who agreed has the version and time recorded', async () => {
	const { accountId } = await signUp(db, { name: 'Agreeing Member', handle: 'agreeing', email: 'agree@example.com', password: 'password123', termsVersion: LEGAL_VERSION });
	const r = (await db.query(`select terms_version, terms_accepted_at is not null as at from accounts where id = $1`, [accountId])).rows[0];
	assert.deepEqual(r, { terms_version: LEGAL_VERSION, at: true });
});

test('the legal pages share one date and minimum age', () => {
	assert.match(LEGAL_VERSION, /^\d{4}-\d{2}-\d{2}$/);
	assert.match(LEGAL_DATE, /^[A-Z][a-z]+ \d{1,2}, \d{4}$/);
	assert.ok([13, 18].includes(MIN_AGE));
});
