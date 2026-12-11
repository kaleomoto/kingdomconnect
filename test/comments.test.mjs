// Comments, @tags, notifications and sharing posts (file 04)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization } from '../src/lib/server/accounts.js';
import { postTransaction, systemWalletId, ownerWalletId } from '../src/lib/server/ledger.js';
import { createPost, getPost } from '../src/lib/server/posts.js';
import { addComment, deleteComment, giftComment, commentsFor, CommentError } from '../src/lib/server/comments.js';
import { resolveTags, notificationsFor, suggestAccounts } from '../src/lib/server/tags.js';
import { openDirect, sendMessage, sharePost, shareTargets, chatView, createChatgroup, startConversation } from '../src/lib/server/messages.js';
import { block } from '../src/lib/server/safety.js';
import { addSupport } from '../src/lib/server/profiles.js';
import { tagsIn, splitTags, typingTag, rankSuggestions } from '../src/lib/tags.js';

let db, n = 0;
const person = async (name, handle) => {
	handle ||= `c${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	return { id: accountId, handle, name };
};
const give = async (id, amount) => postTransaction(db, {
	type: 'test_setup', memo: 'Test setup',
	entries: [{ walletId: await systemWalletId(db, 'mint', 'TRUG'), amount: -amount }, { walletId: await ownerWalletId(db, 'person', id, 'main', 'TRUG'), amount }]
});
const balance = async (type, id) => BigInt((await db.query(
	`select coalesce(sum(e.amount), 0)::text as n from ledger_entries e where e.wallet_id = $1`, [await ownerWalletId(db, type, id, 'main', 'TRUG')])).rows[0].n);

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('tags: @name and @name.tru are tags, email addresses are not', () => {
	assert.deepEqual(tagsIn('thanks @marcust and @Priya_S.tru!'), ['marcust', 'priya_s']);
	assert.deepEqual(tagsIn('email me at kaleo@example.com'), []);
	assert.deepEqual(tagsIn('@ab is too short'), []);
	assert.deepEqual(splitTags('hi @marcust.tru!'), [{ text: 'hi ' }, { text: '@marcust.tru', handle: 'marcust' }, { text: '!' }]);
	assert.deepEqual(typingTag('hello @mar'), { query: 'mar', start: 6 });
	assert.deepEqual(typingTag('hello @marcust.tr'), { query: 'marcust', start: 6 });
	assert.equal(typingTag('kaleo@exa'), null);
});

test('suggestions: an exact name leads, then people I know, then how well the name matches', () => {
	const a = (handle, name, extra = {}) => ({ type: 'person', id: handle, handle, name, ...extra });
	const list = [a('rachael', 'Rachael K.'), a('rachelk', 'Rachel K.', { supporting: true, connected: true }), a('rach', 'Rach Church', { type: 'church' })];
	assert.deepEqual(rankSuggestions(list, 'rach').map((x) => x.handle), ['rach', 'rachelk', 'rachael']);
	assert.deepEqual(rankSuggestions(list, 'rache').map((x) => x.handle), ['rachelk']);
});

test('comments, replies, deleting and who can delete', async () => {
	const me = await person('Commenter One'), other = await person('Other One'), author = await person('Post Author');
	const post = await createPost(db, { actorId: author.id, content: 'Help needed' });
	const c = await addComment(db, { actorId: me.id, postId: post.id, body: 'On my way' });
	const r = await addComment(db, { actorId: other.id, postId: post.id, parentId: c.id, body: 'Me too' });
	await addComment(db, { actorId: me.id, postId: post.id, parentId: r.id, body: 'Thanks' }); // a reply to a reply joins the same comment
	await assert.rejects(addComment(db, { actorId: me.id, postId: post.id, body: 'what the fuuuck' }), (e) => e.code === 'filtered');
	await assert.rejects(deleteComment(db, { actorId: other.id, commentId: c.id }), (e) => e.code === 'forbidden');
	const list = (await commentsFor(db, [post.id], me.id)).get(post.id);
	assert.equal(list.length, 1);
	assert.deepEqual(list[0].replies.map((x) => x.body), ['Me too', 'Thanks']);
	assert.equal(list[0].canDelete, true);
	assert.equal(list[0].replies[0].canGift, true);
	await deleteComment(db, { actorId: me.id, commentId: c.id });
	assert.equal((await commentsFor(db, [post.id], me.id)).get(post.id).length, 0);
	// The comment's writer is told about replies
	assert.ok((await notificationsFor(db, me.id)).some((x) => x.kind === 'reply' && x.text === 'replied to your comment'));
});

test('TRUgv to a comment goes to its writer, a person or a page, and never to your own', async () => {
	const me = await person('Giver One'), writer = await person('Writer One'), admin = await person('Org Admin One');
	await give(me.id, 100n);
	const post = await createPost(db, { actorId: writer.id, content: 'A post' });
	const c = await addComment(db, { actorId: writer.id, postId: post.id, body: 'A comment' });
	const r = await giftComment(db, { actorId: me.id, commentId: c.id, amount: 5n });
	assert.equal(r.firstName, 'Writer');
	assert.equal(await balance('person', writer.id), 5n);
	assert.ok((await db.query(`select 1 from supports where supporter_id = $1 and target_id = $2`, [me.id, writer.id])).rows.length);
	const mine = await addComment(db, { actorId: me.id, postId: post.id, body: 'Mine' });
	await assert.rejects(giftComment(db, { actorId: me.id, commentId: mine.id, amount: 1n }), (e) => e.message === "Can't send TRUgv to your own comment");
	await assert.rejects(giftComment(db, { actorId: me.id, commentId: c.id, amount: 1000n }), (e) => e.code === 'insufficient_funds');
	const orgId = await createOrganization(db, { kind: 'church', name: 'Gift Church', handle: 'giftchurch', creatorId: admin.id });
	const asChurch = await addComment(db, { actorId: admin.id, as: { type: 'church', id: orgId }, postId: post.id, body: 'From the church' });
	await assert.rejects(giftComment(db, { actorId: admin.id, commentId: asChurch.id, amount: 1n }), CommentError); // wrote it for the page
	await giftComment(db, { actorId: me.id, commentId: asChurch.id, amount: 10n });
	assert.equal(await balance('church', orgId), 10n);
	const row = (await db.query(`select author_type, actor_id from comments where id = $1`, [asChurch.id])).rows[0];
	assert.deepEqual(row, { author_type: 'church', actor_id: admin.id });
	await assert.rejects(addComment(db, { actorId: me.id, as: { type: 'church', id: orgId }, postId: post.id, body: 'pretend' }), (e) => e.code === 'forbidden');
});

test('tags point at the current owner and hide blocked or unknown accounts; tagged people are told', async () => {
	const me = await person('Tag Reader', 'tagreader'), marcus = await person('Marcus Tagged', 'marcustag'), rachel = await person('Rachel Tagger', 'racheltag');
	const post = await createPost(db, { actorId: rachel.id, content: 'thanks @marcustag.tru and @nobodyhere and kaleo@example.com' });
	let tags = await resolveTags(db, ['thanks @marcustag.tru and @nobodyhere'], me.id);
	assert.deepEqual(Object.keys(tags), ['marcustag']);
	assert.equal(tags.marcustag.href, '/u/marcustag');
	assert.ok((await notificationsFor(db, marcus.id)).some((x) => x.text === 'tagged you in a post' && x.href === `/p/${post.id}`));
	await block(db, { meId: me.id, type: 'person', id: marcus.id });
	tags = await resolveTags(db, ['@marcustag'], me.id);
	assert.deepEqual(tags, {});
	// The name moves to someone else: the tag follows the name
	await db.query(`update handles set handle = 'marcusold' where owner_id = $1`, [marcus.id]);
	const newOwner = await person('New Owner', 'newowner1');
	await db.query(`update handles set handle = 'marcustag' where owner_id = $1`, [newOwner.id]);
	tags = await resolveTags(db, ['@marcustag'], me.id);
	assert.equal(tags.marcustag.name, 'New Owner');
	const shown = await getPost(db, { postId: post.id, viewerId: me.id });
	assert.equal(shown.tags.marcustag.name, 'New Owner');
});

test('tag suggestions: people I support and talk with come first, blocked accounts never', async () => {
	const me = await person('Suggest Me'), close = await person('Zed Close', 'zzclose'), far = await person('Zed Far', 'zzfar'), blocked = await person('Zed Blocked', 'zzblocked');
	await addSupport(db, me.id, 'person', close.id);
	await block(db, { meId: me.id, type: 'person', id: blocked.id });
	const got = (await suggestAccounts(db, me.id, 'zz')).map((x) => x.handle);
	assert.deepEqual(got, ['zzclose', 'zzfar']);
	assert.equal((await suggestAccounts(db, me.id, 'zzfar'))[0].handle, 'zzfar');
});

test('sharing a post: to people, a group chat once, and each chat in a chatgroup', async () => {
	const me = await person('Sharer'), a = await person('Share A'), b = await person('Share B'), c = await person('Share C');
	const post = await createPost(db, { actorId: c.id, content: 'Worth sharing' });
	await addSupport(db, me.id, 'person', a.id);
	const chatB = await openDirect(db, { meId: me.id, type: 'person', id: b.id });
	const targets = await shareTargets(db, me.id);
	assert.deepEqual(targets.people.map((p) => p.name).sort(), ['Share A', 'Share B']);
	assert.equal(await sharePost(db, { meId: me.id, postId: post.id, note: 'Can anyone help?', people: [{ type: 'person', id: a.id }, { type: 'person', id: b.id }] }), 2);
	const view = await chatView(db, { chatId: chatB, meId: b.id });
	const m = view.messages.at(-1);
	assert.equal(m.post.id, post.id);
	assert.equal(m.body, 'Can anyone help?');
	const { chatId: group } = await startConversation(db, { meId: me.id, picked: [a.id, b.id], name: 'Youth leaders' });
	assert.equal(await sharePost(db, { meId: me.id, postId: post.id, chatIds: [group] }), 1);
	const cg = await createChatgroup(db, { meId: me.id, name: 'Prayer team', chatIds: [chatB, await openDirect(db, { meId: me.id, type: 'person', id: c.id })] });
	assert.equal(await sharePost(db, { meId: me.id, postId: post.id, chatgroupIds: [cg] }), 2);
	await assert.rejects(sharePost(db, { meId: me.id, postId: post.id, note: 'bullshit', people: [{ type: 'person', id: a.id }] }), (e) => e.code === 'filtered');
	await assert.rejects(sharePost(db, { meId: me.id, postId: post.id }), (e) => e.code === 'nobody');
	// A message can still be words only, and tags in it link
	await sendMessage(db, { chatId: chatB, senderId: me.id, body: `ask @${a.handle}` });
	assert.ok((await chatView(db, { chatId: chatB, meId: me.id })).tags[a.handle]);
});
