// Profiles, Supporters and Supporting (Gherkin file 02) and profile setup (file 01), on a fresh in-memory Postgres
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization, AccountError } from '../src/lib/server/accounts.js';
import { createPost, lovePost } from '../src/lib/server/posts.js';
import { payDailyGrants } from '../src/lib/server/money.js';
import {
	ProfileError, checkAbout, createChurchPage, finishSetup, jpegSize, pinAt, profileByHandle, setPhoto, skipSetup,
	stopSupporting, supportList, supportersOf, supportingOf, unpin, updateProfile, churchesOf, churchMembers, photoBytes
} from '../src/lib/server/profiles.js';
import { bioLength, clampBio, cleanWebsite } from '../src/lib/profile-rules.js';
import { zoneOf } from '../src/lib/time-zones.js';

let db, n = 0;
const person = async (name) => {
	const handle = `p${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
/** Ten TRUgv from today's daily grant: enough for ten 1-TRUgv loves */
const fund = (who) => payDailyGrants(db, who.id);
const love = async (from, author) => {
	const post = await createPost(db, { actorId: author.id, content: `A post by ${author.name} ${++n}` });
	await lovePost(db, { actorId: from.id, postId: post.id, amount: 1n });
};

before(async () => {
	db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations());
});
after(() => db.close());

test('a bio keeps 150 characters, an emoji counting as one, and a website is a plain address', () => {
	assert.equal(bioLength('🙏👨‍👩‍👧'), 2);
	assert.equal(bioLength(clampBio('a'.repeat(200))), 150);
	assert.equal(bioLength(clampBio('👨‍👩‍👧'.repeat(160))), 150);
	assert.equal(cleanWebsite('https://Grace.org/About/'), 'grace.org/About');
	assert.equal(cleanWebsite('javascript:alert(1)'), null);
	assert.equal(cleanWebsite(''), '');
	assert.throws(() => checkAbout({ bio: 'this is bullshit' }), (e) => e instanceof ProfileError && e.code === 'filtered');
});

test('time zone comes from the profile place unless one is chosen', () => {
	assert.equal(zoneOf({ timeZone: 'auto', region: 'HI', country: 'US' }), 'Pacific/Honolulu');
	assert.equal(zoneOf({ timeZone: 'Asia/Tokyo', region: 'HI', country: 'US' }), 'Asia/Tokyo');
	assert.equal(zoneOf({ timeZone: 'auto', region: '', country: 'US' }), null);
});

test('loving a post makes you a supporter, and Supporting is read from the same rows', async () => {
	const me = await person('Kaleo Test'), marcus = await person('Marcus T.'), priya = await person('Priya S.');
	await fund(me);
	await love(me, marcus);
	await love(me, marcus); // twice is still one supporter
	await love(me, priya);
	assert.deepEqual((await supportersOf(db, 'person', marcus.id)).map((e) => e.id), [me.id]);
	assert.deepEqual((await supportingOf(db, me.id)).map((e) => e.id).sort(), [marcus.id, priya.id].sort());
	const profile = await profileByHandle(db, marcus.handle, me.id);
	assert.equal(profile.counts.supporters, 1);
	assert.equal(profile.iSupport, true);
	await stopSupporting(db, { supporterId: me.id, targetType: 'person', targetId: marcus.id });
	assert.equal((await supportersOf(db, 'person', marcus.id)).length, 0);
	await assert.rejects(stopSupporting(db, { supporterId: marcus.id, targetType: 'person', targetId: me.id }), (e) => e.code === 'not_supporting');
});

test('pinning into a slot moves the others down, stopping support drops the pin, and 100 is the most', async () => {
	const me = await person('Pinner');
	await fund(me);
	const others = [];
	for (let i = 0; i < 6; i++) { const p = await person(`Friend ${i}`); await love(me, p); others.push(p); }
	for (let i = 0; i < 4; i++) await pinAt(db, { accountId: me.id, list: 'supporting', type: 'person', id: others[i].id, slot: i + 1 });
	await pinAt(db, { accountId: me.id, list: 'supporting', type: 'person', id: others[4].id, slot: 3 });
	let l = await supportList(db, me.id, 'supporting');
	assert.deepEqual(l.pinned.map((e) => e.id), [others[0].id, others[1].id, others[4].id, others[2].id, others[3].id]);
	assert.deepEqual(l.rest.map((e) => e.id), [others[5].id]);
	await stopSupporting(db, { supporterId: me.id, targetType: 'person', targetId: others[4].id });
	l = await supportList(db, me.id, 'supporting');
	assert.deepEqual(l.pinned.map((e) => [e.id, e.slot]), [[others[0].id, 1], [others[1].id, 2], [others[2].id, 3], [others[3].id, 4]]);
	await unpin(db, { accountId: me.id, list: 'supporting', type: 'person', id: others[0].id });
	assert.equal((await supportList(db, me.id, 'supporting')).pinned[0].id, others[1].id);
	await assert.rejects(pinAt(db, { accountId: me.id, list: 'supporting', type: 'person', id: me.id, slot: 1 }), (e) => e.code === 'not_listed');
	// Fill 100 pins straight into the table, then one more is refused
	const extra = [];
	for (let i = 0; i < 100; i++) extra.push(crypto.randomUUID());
	await db.query(`delete from support_pins where account_id = $1`, [me.id]);
	for (const [i, id] of extra.entries()) {
		await db.query(`insert into supports (supporter_id, target_type, target_id) values ($1, 'church', $2)`, [me.id, id]);
		await db.query(`insert into support_pins (account_id, list, slot, pinned_type, pinned_id) values ($1, 'supporting', $2, 'church', $3)`, [me.id, i + 1, id]);
	}
	await db.query(`insert into organizations (id, kind, name) select unnest($1::uuid[]), 'church', 'Church'`, [extra]);
	await assert.rejects(pinAt(db, { accountId: me.id, list: 'supporting', type: 'person', id: others[5].id, slot: 1 }), (e) => e.code === 'full');
});

test('editing a profile saves everything, keeps .tru names unique, and lists up to 10 churches', async () => {
	const me = await person('Editor'), taken = await person('Taken');
	const churches = [];
	for (let i = 0; i < 11; i++) churches.push(await createOrganization(db, { kind: 'church', name: `Church ${i}`, handle: `church_ed_${i}`, creatorId: taken.id }));
	await updateProfile(db, me.id, { name: 'Edited Name', handle: 'edited_me', bio: 'Hi', jobTitle: 'Carpenter', website: 'https://me.org', city: 'Honolulu', region: 'HI', country: 'US', timeZone: 'auto', churchIds: churches.slice(0, 3) });
	const p = await profileByHandle(db, 'edited_me', me.id);
	assert.equal(p.name, 'Edited Name');
	assert.equal(p.website, 'me.org');
	assert.equal(p.zone, 'Pacific/Honolulu');
	assert.deepEqual(p.churches.map((c) => c.id), churches.slice(0, 3));
	await assert.rejects(updateProfile(db, me.id, { name: 'X', handle: taken.handle }), (e) => e instanceof AccountError && e.field === 'handle');
	await assert.rejects(updateProfile(db, me.id, { name: 'X', handle: 'edited_me', churchIds: churches }), (e) => e.code === 'churches');
});

test('setup: Enter Community joins churches; Skip keeps only clean words; a church page can be made', async () => {
	const me = await person('Joiner'), admin = await person('Church Admin');
	const grace = await createOrganization(db, { kind: 'church', name: 'Grace Setup Church', handle: 'gracesetup', creatorId: admin.id });
	const made = await createChurchPage(db, { creatorId: me.id, name: 'Kaimuki Fellowship', city: 'Honolulu', region: 'HI', country: 'US' });
	assert.deepEqual((await churchesOf(db, me.id)).map((c) => c.name), ['Kaimuki Fellowship']); // a member as soon as it's made
	await finishSetup(db, me.id, { bio: 'Hello', jobTitle: 'Nurse', website: '', city: 'Honolulu', region: 'HI', country: 'US', churchIds: [grace, made.id] });
	assert.deepEqual((await churchesOf(db, me.id)).map((c) => c.name), ['Grace Setup Church', 'Kaimuki Fellowship']);
	assert.equal((await db.query(`select role from org_roles where org_id = $1 and account_id = $2`, [made.id, me.id])).rows[0].role, 'admin');
	await assert.rejects(finishSetup(db, me.id, { bio: 'bullshit' }), (e) => e.code === 'filtered');
	await createChurchPage(db, { creatorId: me.id, name: 'Second Church', city: 'Honolulu', region: 'HI', country: 'US' });
	await createChurchPage(db, { creatorId: me.id, name: 'Third Church', city: 'Honolulu', region: 'HI', country: 'US' });
	await assert.rejects(createChurchPage(db, { creatorId: me.id, name: 'Fourth Church', city: 'Honolulu', region: 'HI', country: 'US' }), (e) => e.code === 'too_many');
	await skipSetup(db, me.id, { bio: 'total bullshit', jobTitle: 'Teacher' });
	const p = await profileByHandle(db, me.handle, me.id);
	assert.equal(p.bio, '');
	assert.equal(p.jobTitle, 'Teacher');
});

test('photos must be square JPEGs and show on church member lists', async () => {
	const me = await person('Photo Person'), admin = await person('Photo Admin');
	// The smallest valid frame header: SOI, then SOF0 with 100×100
	const jpeg = (w, h) => new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
	assert.deepEqual(jpegSize(jpeg(100, 80)), { width: 100, height: 80 });
	await assert.rejects(setPhoto(db, me.id, jpeg(100, 80)), (e) => e.code === 'photo');
	await assert.rejects(setPhoto(db, me.id, new Uint8Array([0x89, 0x50, 0x4e, 0x47])), (e) => e.code === 'photo');
	await setPhoto(db, me.id, jpeg(128, 128));
	assert.equal((await photoBytes(db, me.id)).length, 23);
	const church = await createOrganization(db, { kind: 'church', name: 'Photo Church', handle: 'photochurch', creatorId: admin.id });
	await finishSetup(db, me.id, { churchIds: [church] });
	assert.match((await churchMembers(db, church))[0].photo, /^\/photo\/.+\?v=1$/);
});
