// Married couples: linking, couple Connect and posts from the marriage (file 08)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp } from '../src/lib/server/accounts.js';
import { block } from '../src/lib/server/safety.js';
import { createPost, listFeed } from '../src/lib/server/posts.js';
import {
	MarriageError, confirmMarriage, coupleTarget, endRequest, marriageOf, openCoupleChat, requestMarriage, searchSpouse, setCoupleConnect, unlinkMarriage
} from '../src/lib/server/marriages.js';
import { coupleChatName, couplePostName } from '../src/lib/marriage.js';

let db, n = 0;
const person = async (name) => {
	const handle = `m${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const link = async (h, w) => {
	await requestMarriage(db, { meId: h.id, spouseId: w.id, role: 'husband' });
	await confirmMarriage(db, { meId: w.id });
};
const refused = (code) => (e) => e instanceof MarriageError && e.code === code;

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('names: the chat is "Marcus & Rachel"; posts are signed with the husband’s surname', () => {
	assert.equal(coupleChatName({ name: 'Marcus T.' }, { name: 'Rachel K.' }), 'Marcus & Rachel');
	assert.equal(couplePostName({ name: 'Marcus T.' }, { name: 'Rachel K.' }), 'Marcus & Rachel T.');
	assert.equal(couplePostName({ name: 'Marcus' }, { name: 'Rachel K.' }), 'Marcus & Rachel');
});

test('a request waits for the other person; only they can confirm, and the requester hears once', async () => {
	const [a, b] = [await person('Kai A.'), await person('Lani B.')];
	const r = await requestMarriage(db, { meId: a.id, spouseId: b.id, role: 'husband' });
	assert.equal(r.message, '💍 Request sent to Lani');
	assert.equal((await marriageOf(db, a.id)).status, 'pending');
	await assert.rejects(confirmMarriage(db, { meId: a.id }), refused('none'));
	await confirmMarriage(db, { meId: b.id });
	const m = await marriageOf(db, a.id);
	assert.ok(m.linked && m.announce);
	assert.equal(m.husband.id, a.id);
	assert.equal((await marriageOf(db, b.id)).myRole, 'wife');
	const note = (await db.query(`select text from notifications where recipient_id = $1 and kind = 'marriage'`, [a.id])).rows[0];
	assert.equal(note.text, 'confirmed your marriage link');
});

test('one marriage each: taken, blocked and cancelled requests', async () => {
	const [h, w, me, x] = [await person('Marcus T.'), await person('Rachel K.'), await person('Kaleo T.'), await person('Ana X.')];
	await link(h, w);
	await assert.rejects(requestMarriage(db, { meId: me.id, spouseId: h.id, role: 'wife' }), { message: 'Marcus T. is already linked to a spouse' });
	assert.ok((await searchSpouse(db, { meId: me.id, text: 'Marcus' })).find((p) => p.id === h.id).taken);
	await block(db, { meId: me.id, type: 'person', id: x.id });
	await assert.rejects(requestMarriage(db, { meId: me.id, spouseId: x.id, role: 'husband' }), { message: "You've blocked this person — unblock them first" });
	assert.equal((await searchSpouse(db, { meId: me.id, text: 'Ana' })).length, 0, 'blocked people aren’t offered');
	const y = await person('Bea Y.');
	await requestMarriage(db, { meId: me.id, spouseId: y.id, role: 'husband' });
	await assert.rejects(requestMarriage(db, { meId: me.id, spouseId: y.id, role: 'husband' }), refused('mine'));
	await endRequest(db, { meId: me.id });
	assert.equal(await marriageOf(db, me.id), null);
	assert.equal(await marriageOf(db, y.id), null);
});

test('couple Connect: one chat per member, husband first, never with a blocked spouse', async () => {
	const [h, w, me] = [await person('Noa H.'), await person('Mele W.'), await person('Iko M.')];
	await link(h, w);
	assert.equal(await coupleTarget(db, { meId: me.id, personId: w.id }), null, 'off by default');
	await setCoupleConnect(db, { meId: w.id, on: true });
	const t = await coupleTarget(db, { meId: me.id, personId: w.id });
	assert.equal(t.name, 'Noa & Mele');
	const chat = await openCoupleChat(db, { meId: me.id, target: t });
	assert.equal(await openCoupleChat(db, { meId: me.id, target: await coupleTarget(db, { meId: me.id, personId: h.id }) }), chat);
	assert.equal(await coupleTarget(db, { meId: h.id, personId: w.id }), null, 'not for the spouses themselves');
	await block(db, { meId: me.id, type: 'person', id: w.id });
	assert.equal(await coupleTarget(db, { meId: me.id, personId: h.id }), null);
});

test('posts from the marriage show on both profiles; unlinking turns them back into the poster’s', async () => {
	const [h, w] = [await person('Ike T.'), await person('Ana P.')];
	await assert.rejects(createPost(db, { actorId: h.id, couple: true, content: 'Hi' }), { code: 'couple' });
	await link(h, w);
	const { id } = await createPost(db, { actorId: w.id, couple: true, content: 'Our anniversary!' });
	const [post] = await listFeed(db, { viewerId: h.id, postId: id });
	assert.equal(post.couple.name, 'Ike & Ana T.');
	assert.equal(post.couple.husband.id, h.id);
	assert.equal(post.authorId, w.id, 'the poster stays the author');
	assert.ok((await listFeed(db, { viewerId: h.id, authorId: h.id })).some((p) => p.id === id));
	await unlinkMarriage(db, { meId: h.id });
	assert.equal((await listFeed(db, { viewerId: h.id, postId: id }))[0].couple, null);
	assert.ok(!(await listFeed(db, { viewerId: h.id, authorId: h.id })).some((p) => p.id === id));
});
