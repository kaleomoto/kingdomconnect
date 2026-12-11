// MatchConnect rules from Gherkin file 06, on a fresh in-memory Postgres
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization } from '../src/lib/server/accounts.js';
import { setChurches } from '../src/lib/server/profiles.js';
import { addCustomItem, catalog, categoryIndex, isBlockedItem, matchPage, pairScore, setGroupAllowed, setItems, setLocation, setOrgLocation, MatchError } from '../src/lib/server/match.js';

let db, me, n = 0;
const person = async (name, place, offers = [], needs = []) => {
	const handle = `p${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	if (place) await setLocation(db, accountId, place);
	if (offers.length) await setItems(db, { actorId: accountId, kind: 'offer', items: offers });
	if (needs.length) await setItems(db, { actorId: accountId, kind: 'need', items: needs });
	return accountId;
};
const HONOLULU = { city: 'Honolulu', region: 'HI', country: 'US' };
const group = async (key) => (await matchPage(db, me)).groups.find((g) => g.key === key);

before(async () => {
	db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations());
	me = await person('Kaleo Test', HONOLULU, ['home repair'], ['tax prep']);
});
after(() => db.close());

test('pairs score 3 for the same item, 1 for the same category, 0 otherwise, 2 for the same uncategorized item', async () => {
	const index = categoryIndex(await catalog(db));
	assert.equal(pairScore('tax prep', 'tax prep', index), 3);
	assert.equal(pairScore('accounting', 'tax prep', index), 1);
	assert.equal(pairScore('car rides', 'tax prep', index), 0);
	assert.equal(pairScore('my custom thing', 'my custom thing', index), 2);
});

test("a person's score adds up both directions, best first", async () => {
	await person('Marcus T.', HONOLULU, ['tax prep'], ['home repair']);
	await person('Priya S.', HONOLULU, ['accounting'], []);
	const city = await group('city');
	assert.deepEqual(city.members.map((m) => [m.name, m.score]), [['Marcus T.', 6], ['Priya S.', 1]]);
});

test('a city match needs the same city, state and country', async () => {
	await person('Il Springfield', { city: 'Springfield', region: 'IL', country: 'US' }, ['tax prep']);
	const other = await person('Mo Springfield', { city: 'Springfield', region: 'MO', country: 'US' }, ['tax prep']);
	const page = await matchPage(db, other);
	assert.equal(page.groups.find((g) => g.key === 'city').members.some((m) => m.name === 'Il Springfield'), false);
	assert.equal(page.groups.find((g) => g.key === 'country').members.some((m) => m.name === 'Il Springfield'), true);
});

test('App Wide shows at most 20, all above 0', async () => {
	for (let i = 0; i < 22; i++) await person(`Helper ${i}`, { city: 'Lagos', region: 'LA', country: 'NG' }, ['grant writing']);
	await person('No Match', { city: 'Lagos', region: 'LA', country: 'NG' }, ['car rides']);
	const wide = await group('app_wide');
	assert.equal(wide.members.length, 20);
	assert.ok(wide.members.every((m) => m.score > 0));
});

test('turning a group off hides it for me, and hides me from others in it', async () => {
	await setGroupAllowed(db, me, 'city', false);
	assert.deepEqual((await group('city')).members, []);
	const marcusView = await matchPage(db, (await db.query(`select id from accounts where display_name = 'Marcus T.'`)).rows[0].id);
	assert.equal(marcusView.groups.find((g) => g.key === 'city').members.some((m) => m.name === 'Kaleo Test'), false);
	await setGroupAllowed(db, me, 'city', true);
});

test('churches join matching once they list offers or needs; pages I run are at the top, tagged mine', async () => {
	const pastor = await person('Pastor K', HONOLULU);
	const church = await createOrganization(db, { kind: 'church', name: 'Kaimuki Fellowship', creatorId: pastor });
	await setOrgLocation(db, church, HONOLULU);
	assert.equal((await group('city')).members.some((m) => m.name === 'Kaimuki Fellowship'), false);
	await setItems(db, { actorId: pastor, owner: { type: 'church', id: church }, kind: 'need', items: ['home repair'] });
	const card = (await group('city')).members.find((m) => m.name === 'Kaimuki Fellowship');
	assert.equal(card.kind, 'church');
	assert.equal(card.score, 3);
	await assert.rejects(setItems(db, { actorId: me, owner: { type: 'church', id: church }, kind: 'need', items: [] }), (e) => e.code === 'forbidden');
	const mine = await createOrganization(db, { kind: 'church', name: 'Grace Community Church', creatorId: me });
	const page = await matchPage(db, me);
	assert.deepEqual(page.yours.map((o) => [o.name, o.mine]), [['Grace Community Church', true]]);
	void mine;
});

test('practices that can’t be offered or requested', async () => {
	for (const item of ['yoga', 'astrology', 'tarot', 'palm reading', 'medium', 'séance', 'witchcraft', 'occult', 'Tarot readings']) {
		assert.equal(isBlockedItem(item), true, item);
		await assert.rejects(addCustomItem(db, { actorId: me, kind: 'offer', item, category: 'music' }), (e) => e.code === 'blocked', item);
	}
	assert.equal(isBlockedItem('medium-sized moving truck'), false);
	const listed = (await catalog(db)).flatMap((c) => c.items);
	assert.equal(listed.some((i) => isBlockedItem(i)), false);
});

test('a custom item goes under its category for everyone, and must be clean and listed to be chosen', async () => {
	const r = await addCustomItem(db, { actorId: me, kind: 'offer', item: 'Ukulele Lessons', category: 'music' });
	assert.ok(r.offers.includes('ukulele lessons'));
	assert.ok((await catalog(db)).find((c) => c.id === 'music').items.includes('ukulele lessons'));
	await assert.rejects(setItems(db, { actorId: me, kind: 'need', items: ['made up thing'] }), (e) => e instanceof MatchError && e.code === 'unknown');
	await assert.rejects(addCustomItem(db, { actorId: me, kind: 'offer', item: 'bullshit help', category: 'music' }), (e) => e.code === 'filtered');
});

test('church groups: one per church on my profile, people only, each with its own switch', async () => {
	const pastor = await person('Pastor', HONOLULU);
	const church = await createOrganization(db, { kind: 'church', name: 'Hope Chapel', handle: `hope${n}`, creatorId: pastor });
	await setOrgLocation(db, church, HONOLULU);
	await setItems(db, { actorId: pastor, owner: { type: 'church', id: church }, kind: 'need', items: ['home repair'] });
	const fellow = await person('Fellow', null), outsider = await person('Outsider', HONOLULU, ['tax prep']);
	await setChurches(db, me, [church]);
	await setChurches(db, fellow, [church]);
	const key = `church:${church}`;
	let g = await group(key);
	assert.equal(g.title, 'Hope Chapel');
	assert.deepEqual(g.members.map((m) => m.id), [fellow], 'fellow members only: no pages, no one outside the church');
	assert.ok(!g.members.some((m) => m.id === outsider));
	// Turning it off hides the group from me and me from theirs
	await setGroupAllowed(db, me, key, false);
	assert.deepEqual((await group(key)).members, []);
	assert.ok(!(await matchPage(db, fellow)).groups.find((x) => x.key === key).members.some((m) => m.id === me));
	await setGroupAllowed(db, me, key, true);
	await assert.rejects(setGroupAllowed(db, outsider, key, false), (e) => e instanceof MatchError);
});
