// Search, places on the built-in map and wallet addresses (file 12)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization } from '../src/lib/server/accounts.js';
import { setLocation, setOrgLocation } from '../src/lib/server/match.js';
import { block } from '../src/lib/server/safety.js';
import { baseAddress, search, walletOwner } from '../src/lib/server/search.js';
import { distanceFrom, formatDistance, nearnessTier, resolvePlace } from '../src/lib/geo.js';

let db, n = 0;
const person = async (name) => {
	const handle = `s${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const church = async (name, by, [city, region, country]) => {
	const id = await createOrganization(db, { kind: 'church', name, handle: `church_${++n}`, creatorId: by.id });
	await setOrgLocation(db, id, { city, region, country });
	return id;
};

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('places resolve from cities, ZIP and postal codes, states and countries', () => {
	assert.equal(resolvePlace('Billings, MT').label, 'Billings, MT');
	assert.equal(resolvePlace('honolulu').city, 'Honolulu');
	assert.equal(resolvePlace('96813').label, '96813 · Honolulu, HI');
	assert.equal(resolvePlace('59001').kind, 'zip'); // a Montana ZIP with no listed city: the state's centre
	assert.equal(resolvePlace('59001').approx, true);
	assert.equal(resolvePlace('m5v2t6').city, 'Toronto');
	assert.deepEqual([resolvePlace('Kenya').kind, resolvePlace('Kenya').lat], ['country', -1.29]);
	assert.deepEqual([resolvePlace('Montana').kind, resolvePlace('Montana').region], ['region', 'MT']);
	assert.equal(resolvePlace('Lame Deer, MT').approx, true);
	assert.equal(resolvePlace('Atlantis'), null);
});

test('distances are rounded, in miles or km, and marked ≈ when approximate', () => {
	const honolulu = resolvePlace('Honolulu');
	assert.equal(formatDistance(distanceFrom(honolulu, { city: 'Honolulu', region: 'HI', country: 'US' })), 'Here');
	assert.match(formatDistance(distanceFrom(honolulu, { city: 'Billings', region: 'MT', country: 'US' })), /^3,2\d\d mi$/);
	assert.match(formatDistance(distanceFrom(resolvePlace('Lame Deer, MT'), { city: 'Billings', region: 'MT', country: 'US' })), /^≈ \d+ mi$/);
	assert.match(formatDistance(distanceFrom(resolvePlace('Nairobi'), { city: 'Mombasa', country: 'KE' }), 'km'), /^4\d\d km$/);
	const me = { city: 'Honolulu', region: 'HI', country: 'US' };
	assert.deepEqual([me, { city: 'Hilo', region: 'HI', country: 'US' }, { city: 'Boise', region: 'ID', country: 'US' }, { country: 'KE' }, {}]
		.map((p) => nearnessTier(me, p)), [0, 1, 2, 3, 3]);
});

test('search ranks by nearness, skips blocked accounts, and asks for a location', async () => {
	const [me, pastor, blocked] = [await person('Viewer'), await person('Pastor'), await person('Tidewalker Blocked')];
	await setLocation(db, me.id, { city: 'Honolulu', region: 'HI', country: 'US' });
	await church('Tidewalker Nairobi', pastor, ['Nairobi', '', 'KE']);
	await church('Tidewalker Hilo', pastor, ['Hilo', 'HI', 'US']);
	await church('Tidewalker Boise', pastor, ['Boise', 'ID', 'US']);
	await church('Tidewalker Honolulu', pastor, ['Honolulu', 'HI', 'US']);
	await block(db, { meId: me.id, type: 'person', id: blocked.id });
	const r = await search(db, { viewerId: me.id, q: 'tidewalker' });
	assert.deepEqual(r.groups.find((g) => g.kind === 'churches').results.map((x) => x.title),
		['Tidewalker Honolulu', 'Tidewalker Hilo', 'Tidewalker Boise', 'Tidewalker Nairobi']);
	assert.equal(r.groups.find((g) => g.kind === 'people'), undefined);
	// Near You: my city and state only
	const near = await search(db, { viewerId: me.id, only: 'churches' });
	assert.deepEqual(near.groups[0].results.map((x) => x.title), ['Tidewalker Honolulu', 'Tidewalker Hilo']);
	// A state search lists only what's inside it; a place that isn't on the map says so
	const idaho = await search(db, { viewerId: me.id, near: 'Idaho', only: 'churches' });
	assert.deepEqual(idaho.groups[0].results.map((x) => x.title), ['Tidewalker Boise']);
	assert.match((await search(db, { viewerId: me.id, near: 'Atlantis' })).placeError, /couldn’t find that place/);
	await db.query(`update accounts set city = null, region = null, country = null where id = $1`, [me.id]);
	const none = await search(db, { viewerId: me.id });
	assert.equal(none.needsLocation, true);
	assert.equal(none.total, 0);
});

test('every member has a wallet address, found in any form', async () => {
	const ana = await person('Ana');
	const { wallet_address: a } = (await db.query(`select wallet_address from accounts where id = $1`, [ana.id])).rows[0];
	assert.match(a, /^[a-z0-9]{17}$/);
	for (const form of [a, `TRUg-${a}`, `trut-${a}`, `TRUc-${a.toUpperCase()}`]) assert.equal((await walletOwner(db, form))?.id, ana.id, form);
	assert.equal(baseAddress('TRUx-abc'), null);
	assert.equal(await walletOwner(db, 'zzzzzzzzzzzzzzzzz'), null);
});
