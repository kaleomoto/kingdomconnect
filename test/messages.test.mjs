// Connect: messages, group chats and chatgroups (Gherkin file 07), on a fresh in-memory Postgres
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization } from '../src/lib/server/accounts.js';
import { setLocation } from '../src/lib/server/match.js';
import {
	ChatError, chatList, chatView, createChatgroup, deleteChatgroup, groupTitle, leaveGroup, messageChatgroup, messageTime,
	openDirect, openDirectByHandle, removeFromList, renameGroup, replyRate, replyRateColor, searchConnect, sendMessage,
	sendNotice, setFavorite, startConversation
} from '../src/lib/server/messages.js';

let db, n = 0;
const person = async (name) => {
	const handle = `p${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const rejects = (p, code) => assert.rejects(p, (e) => e instanceof ChatError && e.code === code);

before(async () => {
	db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations());
});
after(() => db.close());

test('a group without a name is called after its people', () => {
	assert.equal(groupTitle(null, ['Aiko R.', 'DeShawn W.', 'Priya S.']), 'Aiko, DeShawn & Priya');
	assert.equal(groupTitle(null, ['Aiko R.', 'DeShawn W.', 'Priya S.', 'Sam K.', 'Lena P.']), 'Aiko, DeShawn & 3 others');
	assert.equal(groupTitle('Youth leaders', ['Aiko R.']), 'Youth leaders');
});

test('both clocks show when the time zones differ, sender first; one time otherwise', () => {
	const at = Date.UTC(2026, 11, 10, 20, 0); // 10:00 AM in Honolulu
	assert.equal(messageTime(at, 'Pacific/Honolulu', 'America/Los_Angeles'), '10:00 AM > 12:00 PM');
	assert.equal(messageTime(at, 'Pacific/Honolulu', 'Pacific/Honolulu'), '10:00 AM');
	assert.equal(messageTime(at, 'Pacific/Honolulu', null), '10:00 AM');
});

test('reply-rate colors', () => {
	assert.deepEqual([85, 70, 55, 40, 39].map(replyRateColor), ['green', 'green', 'yellow', 'yellow', 'red']);
});

test('one-to-one chats: one per pair, with people, churches and businesses', async () => {
	const me = await person('Kaleo Test'), marcus = await person('Marcus T.');
	const a = await openDirect(db, { meId: me.id, type: 'person', id: marcus.id });
	const b = await openDirect(db, { meId: marcus.id, type: 'person', id: me.id });
	assert.equal(a, b);
	const v = await chatView(db, { chatId: a, meId: me.id });
	assert.equal(v.title, 'Marcus T.');
	assert.equal(v.messages.length, 0);
	await rejects(openDirect(db, { meId: me.id, type: 'person', id: me.id }), 'self');

	const church = await createOrganization(db, { kind: 'church', name: 'Grace Community Church', handle: `gcc${n}`, creatorId: marcus.id });
	const c = await openDirectByHandle(db, { meId: me.id, handle: `@gcc${n}.tru` });
	assert.equal((await chatView(db, { chatId: c, meId: me.id })).tag, 'CHURCH');
	assert.ok(church);
	const found = await searchConnect(db, marcus.handle, me.id);
	assert.equal(found[0].name, 'Marcus T.');
});

test('messages carry no filtered words, and a sender sees both clocks', async () => {
	const me = await person('Kaleo Test'), marcus = await person('Marcus T.');
	await setLocation(db, me.id, { city: 'Honolulu', region: 'HI', country: 'US' });
	await setLocation(db, marcus.id, { city: 'Los Angeles', region: 'CA', country: 'US' });
	const chatId = await openDirect(db, { meId: me.id, type: 'person', id: marcus.id });
	await rejects(sendMessage(db, { chatId, senderId: me.id, body: 'what the fuck' }), 'filtered');
	await rejects(sendMessage(db, { chatId, senderId: me.id, body: '   ' }), 'empty');
	await sendMessage(db, { chatId, senderId: me.id, body: 'Aloha Marcus!' });
	const [m] = (await chatView(db, { chatId, meId: me.id })).messages;
	assert.match(m.time, /^\d{1,2}:\d\d [AP]M > \d{1,2}:\d\d [AP]M$/);
	const [seen] = (await chatView(db, { chatId, meId: marcus.id })).messages;
	assert.equal(seen.from, 'Kaleo Test');
	assert.equal(seen.time, m.time);
	// Someone who isn't in the chat can't read or write it
	const stranger = await person('Stranger');
	await rejects(chatView(db, { chatId, meId: stranger.id }), 'chat');
	await rejects(sendMessage(db, { chatId, senderId: stranger.id, body: 'hi' }), 'chat');
});

test('group chats: up to 50 others, names of 40 characters, notes, renaming and leaving', async () => {
	const me = await person('Kaleo Test');
	const [aiko, deshawn, priya] = [await person('Aiko R.'), await person('DeShawn W.'), await person('Priya S.')];
	const g = await startConversation(db, { meId: me.id, picked: [aiko.id, deshawn.id, priya.id], name: 'Youth leaders' });
	assert.equal(g.kind, 'group');
	let v = await chatView(db, { chatId: g.chatId, meId: me.id });
	assert.equal(v.title, 'Youth leaders');
	assert.equal(v.tag, 'GROUP · 4 PEOPLE');
	assert.equal(v.messages[0].note, 'You started “Youth leaders” with Aiko, DeShawn and Priya');
	assert.equal((await chatView(db, { chatId: g.chatId, meId: aiko.id })).messages[0].note, 'Kaleo started “Youth leaders” with you, DeShawn and Priya');

	await sendMessage(db, { chatId: g.chatId, senderId: me.id, body: 'Meeting moved to 7' });
	for (const p of [aiko, deshawn, priya]) assert.ok((await chatView(db, { chatId: g.chatId, meId: p.id })).messages.some((m) => m.body === 'Meeting moved to 7'));

	await renameGroup(db, { chatId: g.chatId, meId: me.id, name: 'Youth team' });
	v = await chatView(db, { chatId: g.chatId, meId: me.id });
	assert.equal(v.title, 'Youth team');
	assert.equal(v.messages.at(-1).note, 'You named the group “Youth team”');

	await leaveGroup(db, { chatId: g.chatId, meId: me.id });
	await sendMessage(db, { chatId: g.chatId, senderId: aiko.id, body: 'After you left' });
	v = await chatView(db, { chatId: g.chatId, meId: me.id });
	assert.equal(v.tag, 'YOU LEFT THIS GROUP');
	assert.equal(v.canSend, false);
	assert.equal(v.messages.at(-1).note, 'You left the group');
	assert.ok(!v.messages.some((m) => m.body === 'After you left'), 'nothing said after I left');
	assert.ok(v.messages.some((m) => m.body === 'Meeting moved to 7'), 'what came before is still there');
	await rejects(sendMessage(db, { chatId: g.chatId, senderId: me.id, body: 'hello?' }), 'left');
	assert.equal((await chatView(db, { chatId: g.chatId, meId: aiko.id })).messages.at(-2).note, 'Kaleo left the group');

	await removeFromList(db, { chatId: g.chatId, meId: me.id });
	assert.ok(!(await chatList(db, me.id)).everything.some((c) => c.id === g.chatId));

	const many = [];
	for (let i = 0; i < 60; i++) many.push((await person(`Member ${i}`)).id);
	const big = await startConversation(db, { meId: me.id, picked: many, name: 'x'.repeat(60) });
	assert.equal(big.added.length, 50);
	assert.deepEqual(big.added, many.slice(0, 50));
	assert.equal((await chatView(db, { chatId: big.chatId, meId: me.id })).title, 'x'.repeat(40));
	await rejects(startConversation(db, { meId: me.id, picked: [aiko.id, deshawn.id], name: 'shit crew' }), 'filtered');

	const unnamed = await startConversation(db, { meId: me.id, picked: [aiko.id, deshawn.id, priya.id] });
	assert.equal((await chatView(db, { chatId: unnamed.chatId, meId: me.id })).title, 'Aiko, DeShawn & Priya');
	const one = await startConversation(db, { meId: me.id, picked: [aiko.id] });
	assert.equal(one.kind, 'direct');
});

test('favorites and chatgroups, and messaging a whole chatgroup', async () => {
	const me = await person('Kaleo Test');
	const [aiko, deshawn, priya] = [await person('Aiko R.'), await person('DeShawn W.'), await person('Priya S.')];
	const withAiko = await openDirect(db, { meId: me.id, type: 'person', id: aiko.id });
	const withDeshawn = await openDirect(db, { meId: me.id, type: 'person', id: deshawn.id });
	const group = (await startConversation(db, { meId: me.id, picked: [aiko.id, priya.id], name: 'Youth leaders' })).chatId;

	await setFavorite(db, { chatId: withAiko, meId: me.id, on: true });
	assert.deepEqual((await chatList(db, me.id)).favorites.map((c) => c.id), [withAiko]);

	const cg = await createChatgroup(db, { meId: me.id, name: 'Prayer team', chatIds: [withAiko, withDeshawn, group] });
	let list = await chatList(db, me.id);
	assert.deepEqual(list.chatgroups.map((g) => [g.name, g.chats.length]), [['Prayer team', 3]]);
	assert.ok(!list.all.some((c) => c.id === withAiko));

	assert.equal(await messageChatgroup(db, { meId: me.id, chatgroupId: cg, body: 'Pray at 8 tonight' }), 3);
	for (const [chatId, who] of [[withAiko, aiko], [withDeshawn, deshawn]]) {
		const msgs = (await chatView(db, { chatId, meId: who.id })).messages.filter((m) => m.body === 'Pray at 8 tonight');
		assert.equal(msgs.length, 1);
	}
	const inGroup = (await chatView(db, { chatId: group, meId: priya.id })).messages.filter((m) => m.body === 'Pray at 8 tonight');
	assert.equal(inGroup.length, 1, 'a group chat gets it once');

	const other = await person('Someone Else');
	await rejects(messageChatgroup(db, { meId: other.id, chatgroupId: cg, body: 'hi' }), 'chatgroup');
	await deleteChatgroup(db, { meId: me.id, chatgroupId: cg });
	list = await chatList(db, me.id);
	assert.equal(list.chatgroups.length, 0);
	assert.ok(list.all.some((c) => c.id === withDeshawn));
});

test('notices arrive in their own chat from Kingdom Connect Admin', async () => {
	const me = await person('Kaleo Test');
	const a = await sendNotice(db, { toId: me.id, body: 'Your claim was reviewed.' });
	const b = await sendNotice(db, { toId: me.id, body: 'A second notice.' });
	assert.equal(a, b);
	const v = await chatView(db, { chatId: a, meId: me.id });
	assert.equal(v.title, 'Kingdom Connect Admin');
	assert.equal(v.messages[0].from, 'Kingdom Connect Admin');
	assert.equal(v.canSend, false);
});

test('reply rate: answered chats others started, with unanswered ones counted after 24 hours', async () => {
	const marcus = await person('Marcus T.');
	assert.equal(await replyRate(db, marcus.id), 100);
	const old = new Date(Date.now() - 2 * 86400000).toISOString();
	for (let i = 0; i < 10; i++) {
		const p = await person(`Asker ${i}`);
		const chatId = await openDirect(db, { meId: p.id, type: 'person', id: marcus.id });
		await sendMessage(db, { chatId, senderId: p.id, body: 'Hi Marcus' });
		await db.query(`update messages set sent_at = $2 where chat_id = $1`, [chatId, old]);
		if (i < 7) await sendMessage(db, { chatId, senderId: marcus.id, body: 'Hi!' });
	}
	assert.equal(await replyRate(db, marcus.id), 70);
	// One still inside its first day doesn't count yet
	const fresh = await person('Fresh Asker');
	const chatId = await openDirect(db, { meId: fresh.id, type: 'person', id: marcus.id });
	await sendMessage(db, { chatId, senderId: fresh.id, body: 'Hello' });
	assert.equal(await replyRate(db, marcus.id), 70);
	// Chats he started himself don't count
	const mine = await openDirect(db, { meId: marcus.id, type: 'person', id: (await person('Quiet One')).id });
	await sendMessage(db, { chatId: mine, senderId: marcus.id, body: 'Hey' });
	assert.equal(await replyRate(db, marcus.id), 70);
});

test('Favorites lists the longest chats first; a tie goes to the newest', async () => {
	const me = await person('Fav Owner');
	const [a, b, c, d] = await Promise.all(['Ana', 'Ben', 'Cal', 'Dee'].map(person));
	const chat = {};
	for (const p of [a, b, c, d]) {
		chat[p.name] = await openDirect(db, { meId: me.id, type: 'person', id: p.id });
		await setFavorite(db, { chatId: chat[p.name], meId: me.id, on: true });
	}
	const send = async (p, times) => { for (let i = 0; i < times; i++) await sendMessage(db, { chatId: chat[p.name], senderId: i % 2 ? p.id : me.id, body: `Hi ${i}` }); };
	await send(b, 5); // longest
	await send(a, 2);
	await send(c, 2); // ties with Ana but is newer
	// Dee's chat has no messages: last
	const { favorites, chatgroups } = await chatList(db, me.id);
	assert.deepEqual(favorites.map((f) => f.title), ['Ben', 'Cal', 'Ana', 'Dee']);
	assert.deepEqual(favorites.map((f) => f.length), [5, 2, 2, 0]);
	assert.deepEqual(chatgroups, []);
});
