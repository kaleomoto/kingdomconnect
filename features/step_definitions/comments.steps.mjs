// Gherkin file 04: comments, replies, TRUgv to comments, commenting as a page, @tags and sharing posts
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { APP_URL } from '../support/world.mjs';
import { createPost } from '../../src/lib/server/posts.js';
import { addComment, giftComment } from '../../src/lib/server/comments.js';
import { openDirect, sendMessage, startConversation, createChatgroup } from '../../src/lib/server/messages.js';
import { addSupport, setPhoto } from '../../src/lib/server/profiles.js';
import { moneyMessage } from '../../src/lib/server/money.js';
import { LedgerError } from '../../src/lib/server/ledger.js';

const whole = (s) => BigInt(String(s).replace(/,/g, ''));
const card = (page, text) => page.locator('article.post').filter({ hasText: text });

async function openAs(world, path, who = world.me) {
	const page = await world.page();
	if (who !== world.me) await world._ctx.clearCookies(); // as me, keep my other cookies (the header picker's choice)
	await world._ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
	world.acted = true;
	return world.open(path);
}
/** A post by someone, made on the server */
async function postBy(world, name, content) {
	const author = name === 'me' ? world.me : await world.person(name);
	const text = content ?? `${author.name}: could use some help with groceries this week`;
	const post = await createPost(await world.db(), { actorId: author.id, content: text });
	world.post = { id: post.id, text, author };
	return world.post;
}
/** The feed with one post's comments open */
async function openComments(world, post = world.post) {
	const page = await openAs(world, '/feed');
	const c = card(page, post.text);
	await c.getByRole('button', { name: /comment/ }).first().click();
	await c.getByRole('combobox', { name: 'Write a comment' }).waitFor();
	return c;
}
const commentLi = (scope, text) => scope.locator('li[data-comment]').filter({ hasText: text });
const replyLi = (scope, text) => scope.locator('li[data-reply]').filter({ hasText: text });

// A real JPEG, drawn in the browser
async function jpeg(page) {
	const b64 = await page.evaluate(async () => {
		const c = document.createElement('canvas'); c.width = 120; c.height = 120;
		const g = c.getContext('2d'); g.fillStyle = '#0d9488'; g.fillRect(0, 0, 120, 120);
		const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
		const a = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s);
	});
	return new Uint8Array(Buffer.from(b64, 'base64'));
}

// ── Comments and replies ──
When(/^I comment "(.+)" on (\w+)'s post$/, async function (text, name) {
	await postBy(this, name);
	const page = await openAs(this, '/feed');
	await setPhoto(this._db, this.me.id, await jpeg(page)); // so "my picture" is a photo
	const c = await openComments(this);
	await c.getByRole('combobox', { name: 'Write a comment' }).fill(text);
	await c.getByRole('button', { name: 'Post', exact: true }).click();
	this.comment = text;
	await commentLi(c, text).waitFor();
});
Then('my comment appears under the post with my name and picture', async function () {
	const li = commentLi(card(this._page, this.post.text), this.comment);
	await li.getByRole('link', { name: this.me.name }).waitFor();
	await li.locator(`img[data-photo][src^="/photo/${this.me.id}"]`).waitFor();
});

Given(/^(\w+) commented on (\w+)'s post$/, async function (who, author) {
	await postBy(this, author);
	const p = await this.person(who);
	this.comment = `${p.name}: praying for this!`;
	const c = await addComment(this._db, { actorId: p.id, postId: this.post.id, body: this.comment });
	this.commentId = c.id;
	this.commenter = p;
});
When(/^I reply "(.+)" to (\w+)'s comment$/, async function (text, _who) {
	const c = await openComments(this);
	const li = commentLi(c, this.comment);
	await li.getByRole('button', { name: '↩ Reply' }).click();
	await li.getByRole('combobox', { name: `Reply to ${this.commenter.name}` }).fill(text);
	await li.getByRole('button', { name: 'Reply', exact: true }).click();
	this.reply = text;
	await replyLi(li, text).waitFor();
});
Then(/^my reply appears under (\w+)'s comment$/, async function (_who) {
	const li = commentLi(card(this._page, this.post.text), this.comment);
	await replyLi(li, this.reply).getByRole('link', { name: this.me.name }).waitFor();
	const row = (await this._db.query(`select parent_id from comments where body = $1`, [this.reply])).rows[0];
	assert.equal(row.parent_id, this.commentId);
});

Given('I commented on a post', async function () {
	await postBy(this, 'Marcus');
	this.comment = 'Count me in for Saturday';
	this.commentId = (await addComment(this._db, { actorId: this.me.id, postId: this.post.id, body: this.comment })).id;
});
When('I delete my comment', async function () {
	const c = await openComments(this);
	await commentLi(c, this.comment).getByRole('button', { name: 'Delete my comment' }).click();
	await commentLi(c, this.comment).waitFor({ state: 'detached' });
});
Then('it disappears from the post', async function () {
	assert.equal(await card(this._page, this.post.text).getByText(this.comment).count(), 0);
	assert.ok((await this._db.query(`select deleted_at from comments where id = $1`, [this.commentId])).rows[0].deleted_at);
});

When('I type a comment containing {string}', async function (word) {
	await postBy(this, 'Marcus');
	const c = await openComments(this);
	await c.getByRole('combobox', { name: 'Write a comment' }).fill(`What the ${word}`);
	this.commentBox = c;
});
Then(/^the comment's "Post" button is disabled$/, async function () {
	assert.equal(await this.commentBox.getByRole('button', { name: 'Post', exact: true }).isDisabled(), true);
});
Then("pressing Enter doesn't post it", async function () {
	await this.commentBox.getByRole('combobox', { name: 'Write a comment' }).press('Enter');
	await new Promise((r) => setTimeout(r, 600));
	assert.equal((await this._db.query(`select count(*)::int as n from comments`)).rows[0].n, 0);
	assert.match(this._page.url(), /\/feed$/);
});

// ── TRUgv to comments ──
Given(/^(?!I )(\w+) commented on a post$/, async function (who) {
	await postBy(this, 'Marcus');
	const p = await this.person(who);
	this.comment = `${p.name}: I can drive on Sunday`;
	this.commenter = p;
	this.commentId = (await addComment(this._db, { actorId: p.id, postId: this.post.id, body: this.comment })).id;
});
Given(/^(\w+) replied to a comment$/, async function (who) {
	await postBy(this, 'Marcus');
	const rachel = await this.person('Rachel'), p = await this.person(who);
	this.comment = 'Rachel K.: who can help?';
	const parent = await addComment(this._db, { actorId: rachel.id, postId: this.post.id, body: this.comment });
	this.reply = `${p.name}: I can!`;
	this.commenter = p;
	this.commentId = (await addComment(this._db, { actorId: p.id, postId: this.post.id, parentId: parent.id, body: this.reply })).id;
});
Given('"Grace Community Church" commented on a post', async function () {
	await postBy(this, 'Marcus');
	this.church = await this.org('Grace Community Church');
	this.comment = 'Grace Community Church: our pantry is open Tuesdays';
	this.commenter = { name: this.church.name };
	this.commentId = (await addComment(this._db, { actorId: this.church.adminId, as: { type: 'church', id: this.church.id }, postId: this.post.id, body: this.comment })).id;
});
async function giveInBrowser(world, amount, reply) {
	const c = await openComments(world);
	const li = reply ? replyLi(c, world.reply) : commentLi(c, world.comment);
	const target = world.church && !reply && world.commenter.name === world.church.name ? { type: 'church', id: world.church.id } : { type: 'person', id: world.commenter.id };
	world.sent = { meBefore: await world.balance({ type: 'person', id: world.me.id }, 'TRUG'), toBefore: await world.balance(target, 'TRUG'), to: target };
	if (target.type === 'church') world.churchBefore = world.sent.toBefore;
	await li.getByRole('button', { name: '💛 Send TRUgv' }).first().click();
	await li.getByRole('textbox', { name: `TRUgv to send to ${world.commenter.name}` }).fill(String(amount));
	await li.getByRole('button', { name: 'Send', exact: true }).click();
	await card(world._page, world.post.text).getByRole('status').filter({ hasText: '💛 Sent' }).waitFor();
}
When(/^I send ([\d,]+) TRUgv to (\w+)'s (comment|reply)$/, async function (n, _who, what) {
	await giveInBrowser(this, whole(n), what === 'reply');
});
When(/^I send ([\d,]+) TRUgv to that comment$/, async function (n) {
	await giveInBrowser(this, whole(n), false);
});
Then(/^([\d,]+) TRUgv moves from my wallet to (\w+)'s$/, async function (n, _who) {
	const amount = whole(n);
	assert.equal(await this.balance({ type: 'person', id: this.me.id }, 'TRUG'), this.sent.meBefore - amount);
	assert.equal(await this.balance(this.sent.to, 'TRUG'), this.sent.toBefore + amount);
});

Given('I wrote a comment', async function () {
	await postBy(this, 'Marcus');
	this.commentId = (await addComment(this._db, { actorId: this.me.id, postId: this.post.id, body: 'Happy to help' })).id;
});
When('I try to send TRUgv to it', async function () {
	await this.attempt(() => giftComment(this._db, { actorId: this.me.id, commentId: this.commentId, amount: 5n }));
	if (this.error instanceof LedgerError) this.message = moneyMessage(this.error, 'TRUG');
});

// ── Commenting as a church ──
Given(/^I chose "([^"]+)" in the header's paying and commenting picker$/, async function (name) {
	const org = await this.org(name);
	const page = await openAs(this, '/feed');
	await page.getByLabel('Paying & commenting as').selectOption(`${org.kind}:${org.id}`);
	await page.waitForURL(/\/feed/);
	await page.waitForSelector('html[data-ready]');
	await page.waitForFunction((v) => document.querySelector('#acting-as')?.value === v, `${org.kind}:${org.id}`);
	this.church = org;
});
When('I comment on a post', async function () {
	await postBy(this, 'Marcus');
	const c = await openComments(this);
	await c.locator('[data-commenting-as]').filter({ hasText: this.church.name }).waitFor();
	this.comment = 'Our food pantry can help — stop by Tuesday';
	await c.getByRole('combobox', { name: 'Write a comment' }).fill(this.comment);
	await c.getByRole('button', { name: 'Post', exact: true }).click();
	await commentLi(c, this.comment).waitFor();
});
Then('the comment shows as written by {string}', async function (name) {
	const li = commentLi(card(this._page, this.post.text), this.comment);
	assert.equal((await li.locator('.by').first().locator('span').first().innerText()).trim(), name);
	await li.getByText('⛪ CHURCH').waitFor();
	assert.equal(await li.getByRole('link', { name: this.me.name }).count(), 0);
});
Then('Kingdom Connect still records that I wrote it', async function () {
	const r = (await this._db.query(`select author_type, author_id, actor_id from comments where body = $1`, [this.comment])).rows[0];
	assert.deepEqual(r, { author_type: 'church', author_id: this.church.id, actor_id: this.me.id });
});

// ── @tags: suggestions ──
async function typeTag(world, text) {
	const db = await world.db();
	await world.person('Marcus');
	const tee = await world.person('Marcustee Smith', 'marcustee'); // close to me, but not an exact match for "@marcust"
	await addSupport(db, world.me.id, 'person', tee.id);
	await postBy(world, 'Priya');
	const c = await openComments(world);
	const box = c.getByRole('combobox', { name: 'Write a comment' });
	await box.click();
	await box.pressSequentially(text, { delay: 20 });
	world.tagBox = box;
	world.suggestions = c.getByRole('listbox', { name: 'Tag suggestions' });
	await world.suggestions.waitFor();
	await world._page.waitForTimeout(400); // the last keystroke's answer
	return c;
}
// Only typing a tag (text starting with @): file 23's other typing steps are its own
When(/^I type "(@[^"]*)"(?: in a comment)?$/, async function (text) { await typeTag(this, text); });
const options = (world) => world.suggestions.getByRole('option');
Then(/^I see suggestions that include (.+) "(@[\w.]+)"$/, async function (name, handle) {
	await options(this).filter({ hasText: name }).filter({ hasText: handle }).waitFor();
});
Given(/^I support (\w+) and have a chat with (?:her|him|them)$/, async function (name) {
	const p = await this.person(name);
	await addSupport(await this.db(), this.me.id, 'person', p.id);
	const chat = await openDirect(this._db, { meId: this.me.id, type: 'person', id: p.id });
	await sendMessage(this._db, { chatId: chat, senderId: this.me.id, body: 'See you Sunday!' });
});
Given(/^I don't know (.+)$/, async function (name) {
	await this.person(name);
});
Then(/^(\w+) is suggested before (.+)$/, async function (first, second) {
	const a = await this.person(first), b = await this.person(second);
	const texts = await options(this).allInnerTexts();
	const i = texts.findIndex((t) => t.includes(`@${a.handle}.tru`)), j = texts.findIndex((t) => t.includes(`@${b.handle}.tru`));
	assert.ok(i >= 0 && j >= 0, texts.join(' | '));
	assert.ok(i < j, texts.join(' | '));
});
Then('{string} is the first suggestion', async function (handle) {
	await this._page.waitForTimeout(200);
	const texts = await options(this).allInnerTexts();
	assert.match(texts[0], new RegExp(`${handle.replace(/\./g, '\\.')}\\b`), texts.join(' | '));
	assert.ok(texts.some((t) => t.includes('@marcustee.tru')), 'the closer account is suggested too, after');
});

Given('suggestions are showing', async function () {
	await typeTag(this, 'Hi @marcus');
	assert.ok((await options(this).count()) >= 2);
	this.before = { value: await this.tagBox.inputValue(), selected: await options(this).evaluateAll((os) => os.findIndex((o) => o.getAttribute('aria-selected') === 'true')) };
	this.highlighted = (await options(this).nth(this.before.selected).innerText()).match(/@(\w+)\.tru/)[1];
});
const KEYS = { '↓': 'ArrowDown', Enter: 'Enter', Tab: 'Tab', Esc: 'Escape' };
When('I press {string}', async function (key) {
	await this.tagBox.press(KEYS[key]);
});
Then('the next suggestion is highlighted', async function () {
	const now = await options(this).evaluateAll((os) => os.findIndex((o) => o.getAttribute('aria-selected') === 'true'));
	assert.equal(now, this.before.selected + 1);
	assert.equal(await this.tagBox.inputValue(), this.before.value);
});
Then('the highlighted account is tagged', async function () {
	assert.equal(await this.tagBox.inputValue(), `Hi @${this.highlighted}.tru `);
	await this.suggestions.waitFor({ state: 'detached' });
	assert.equal((await this._db.query(`select count(*)::int as n from comments`)).rows[0].n, 0); // tagging doesn't post
});
Then('the suggestions close', async function () {
	await this.suggestions.waitFor({ state: 'detached' });
	assert.equal(await this.tagBox.inputValue(), this.before.value);
});

// ── @tags: links ──
When('I tag {string} in a post, a comment, a reply and a message', async function (tag) {
	const db = await this.db();
	await this.person('Marcus');
	const rachel = await this.person('Rachel');
	const post = await postBy(this, 'me', `Thank you ${tag} for fixing the roof!`);
	await addComment(db, { actorId: this.me.id, postId: post.id, body: `Comment: ask ${tag}` });
	const theirs = await addComment(db, { actorId: rachel.id, postId: post.id, body: 'Who did it?' });
	await addComment(db, { actorId: this.me.id, postId: post.id, parentId: theirs.id, body: `Reply: it was ${tag}` });
	this.chatId = await openDirect(db, { meId: this.me.id, type: 'person', id: rachel.id });
	await sendMessage(db, { chatId: this.chatId, senderId: this.me.id, body: `Message: thank ${tag} too` });
});
Then(/^each tag links to (\w+)'s profile$/, async function (name) {
	const p = await this.person(name);
	const href = `/u/${p.handle}`;
	const c = await openComments(this);
	await c.locator('.content a[data-tag]').and(c.locator(`[href="${href}"]`)).waitFor();
	await commentLi(c, 'Comment: ask').locator('.text a[data-tag]').and(c.locator(`[href="${href}"]`)).first().waitFor();
	await replyLi(c, 'Reply: it was').locator(`a[data-tag][href="${href}"]`).waitFor();
	const page = await this.open(`/connect/${this.chatId}`);
	await page.locator('[data-message-body]').filter({ hasText: 'Message: thank' }).locator(`a[data-tag][href="${href}"]`).waitFor();
	await page.locator(`a[data-tag][href="${href}"]`).first().click();
	await page.waitForURL((u) => u.pathname === href);
});
When('I write {string}', async function (text) {
	await this.person('Marcus');
	await this.person('Example Person', 'example'); // someone named @example, so an email address would show it if it were tagged
	await postBy(this, 'me', text);
});
Then(/^"(@\w+)" links to (\w+)'s profile$/, async function (tag, name) {
	const p = await this.person(name);
	const page = await openAs(this, '/feed');
	const a = card(page, this.post.text).locator('.content a[data-tag]');
	await a.waitFor();
	assert.equal((await a.innerText()).trim(), tag);
	assert.equal(await a.getAttribute('href'), `/u/${p.handle}`);
});
Then('nothing in it becomes a tag', async function () {
	const page = await openAs(this, '/feed');
	await card(page, this.post.text).waitFor();
	assert.equal(await card(page, this.post.text).locator('a[data-tag]').count(), 0);
});

Given('a post tagged {string}', async function (tag) {
	const handle = tag.replace(/^@/, '').replace(/\.tru$/, '');
	this.church = await this.org('Grace Community Church', { handle });
	this.taggedHandle = handle;
	await postBy(this, 'Marcus', `Join us at ${tag} on Sunday`);
});
When('that username moves to a different account', async function () {
	const db = this._db;
	this.newOwner = await this.org('Grace Fellowship Hilo', { handle: 'gracehilo' });
	// The first church gives up the name; the second takes it
	await db.query(`update handles set handle = 'gracecommold' where owner_type = 'church' and owner_id = $1`, [this.church.id]);
	await db.query(`update handles set handle = $1 where owner_type = 'church' and owner_id = $2`, [this.taggedHandle, this.newOwner.id]);
});
Then('the tag links to the new owner', async function () {
	const page = await openAs(this, '/feed');
	const a = card(page, this.post.text).locator('.content a[data-tag]');
	await a.waitFor();
	assert.equal(await a.getAttribute('title'), 'Grace Fellowship Hilo');
	await a.click();
	await page.waitForURL((u) => u.pathname === `/org/${this.taggedHandle}`);
	await page.getByText('Grace Fellowship Hilo').first().waitFor();
});

When('I read a comment that tags {string}', async function (tag) {
	const rachel = await this.person('Rachel');
	await postBy(this, 'Rachel');
	this.comment = `Ask ${tag} about it`;
	await addComment(this._db, { actorId: rachel.id, postId: this.post.id, body: this.comment });
	this.commentBox = await openComments(this);
});
Then('{string} is shown as plain text, not a link', async function (tag) {
	const li = commentLi(this.commentBox, this.comment);
	await li.getByText(tag).waitFor();
	assert.equal(await li.locator('a[data-tag]').count(), 0);
});

When(/^(\w+) tags me in a comment$/, async function (name) {
	const p = await this.person(name);
	await postBy(this, 'Marcus');
	await addComment(this._db, { actorId: p.id, postId: this.post.id, body: `@${this.me.handle}.tru could you help with this?` });
	this.tagger = p;
});
Then(/^I get a "(.+)" notification that opens the post$/, async function (text) {
	const page = await openAs(this, '/feed');
	await page.locator('[data-unread]').filter({ hasText: '1' }).waitFor();
	await page.getByRole('link', { name: /^Activity/ }).click();
	await page.waitForURL(/\/activity$/);
	const n = page.locator('[data-notification="tag"]').filter({ hasText: text });
	await n.filter({ hasText: this.tagger.name }).waitFor();
	await n.click();
	await page.waitForURL((u) => u.pathname === `/p/${this.post.id}`);
	await page.locator(`[data-post-id="${this.post.id}"]`).getByText(this.post.text).waitFor();
});

// ── Sharing ──
async function openShare(world, post = world.post) {
	const page = await openAs(world, '/feed');
	await card(page, post.text).getByRole('button', { name: '↗ Share' }).click();
	const sheet = page.getByRole('dialog', { name: 'Share post' });
	await sheet.waitFor();
	await sheet.getByText('Loading…').waitFor({ state: 'detached' });
	world.sheet = sheet;
	return sheet;
}
const sharedIn = async (db, chatId, postId) => (await db.query(`select body from messages where chat_id = $1 and post_id = $2`, [chatId, postId])).rows;

When(/^I share (\w+)'s post with (\w+) and (\w+) with the note "(.+)"$/, async function (author, a, b, note) {
	const db = await this.db();
	const pa = await this.person(a), pb = await this.person(b);
	await addSupport(db, this.me.id, 'person', pa.id); // one I support
	await openDirect(db, { meId: this.me.id, type: 'person', id: pb.id }); // one I talk with
	await postBy(this, author);
	const sheet = await openShare(this);
	for (const p of [pa, pb]) await sheet.getByRole('checkbox', { name: new RegExp(`^${p.name}`) }).click();
	await sheet.getByRole('textbox', { name: 'Share note' }).fill(note);
	await sheet.getByRole('button', { name: 'Send to 2 people' }).click();
	await card(this._page, this.post.text).getByRole('status').filter({ hasText: '↗ Shared in 2 chats' }).waitFor();
	this.note = note;
	this.recipients = [pa, pb];
});
Then('the post arrives as a card in my Connect chat with each of them', async function () {
	for (const p of this.recipients) {
		const chatId = await openDirect(this._db, { meId: this.me.id, type: 'person', id: p.id });
		assert.equal((await sharedIn(this._db, chatId, this.post.id)).length, 1);
		// They see it in their chat with me
		const page = await this.browserAs(p);
		await page.goto(`/connect/${chatId}`);
		await page.waitForSelector('html[data-ready]');
		await page.locator(`a[data-shared-post="${this.post.id}"]`).filter({ hasText: this.post.text }).waitFor();
		this.lastChatPage = page;
	}
});
Then('the note arrives with it', async function () {
	await this.lastChatPage.locator('li.msg').filter({ has: this.lastChatPage.locator('[data-shared-post]') }).locator('[data-message-body]').filter({ hasText: this.note }).waitFor();
});

Given("I'm in the group chat {string}", async function (name) {
	const db = await this.db();
	const ids = await Promise.all(['Rachel', 'DeShawn'].map(async (n) => (await this.person(n)).id));
	this.groupChat = (await startConversation(db, { meId: this.me.id, picked: ids, name })).chatId;
});
Given(/^I made a chatgroup called "([^"]+)" with (\d+) people$/, async function (name, n) {
	const db = await this.db();
	const people = await Promise.all(['Marcus', 'Rachel', 'DeShawn', 'Priya', 'Aiko'].slice(0, Number(n)).map((x) => this.person(x)));
	const chats = [];
	for (const p of people) chats.push(await openDirect(db, { meId: this.me.id, type: 'person', id: p.id }));
	this.chatgroupChats = chats;
	await createChatgroup(db, { meId: this.me.id, name, chatIds: chats });
});
When('I share a post to {string}', async function (name) {
	await postBy(this, 'Marcus', 'Marcus: free firewood, come and get it');
	const sheet = await openShare(this);
	await sheet.getByRole('checkbox', { name: new RegExp(`^${name} (group chat|chatgroup)`) }).click();
	await sheet.getByRole('button', { name: `Send to ${name}` }).click();
	await card(this._page, this.post.text).getByRole('status').filter({ hasText: '↗ Shared in' }).waitFor();
});
Then('the post card arrives once, in the group chat', async function () {
	assert.equal((await sharedIn(this._db, this.groupChat, this.post.id)).length, 1);
	assert.equal((await this._db.query(`select count(*)::int as n from messages where post_id = $1`, [this.post.id])).rows[0].n, 1);
	const page = await this.open(`/connect/${this.groupChat}`);
	await page.locator(`a[data-shared-post="${this.post.id}"]`).waitFor();
});
Then('each person gets it in their own chat with me', async function () {
	for (const chatId of this.chatgroupChats) assert.equal((await sharedIn(this._db, chatId, this.post.id)).length, 1);
	assert.equal((await this._db.query(`select count(*)::int as n from messages where post_id = $1`, [this.post.id])).rows[0].n, this.chatgroupChats.length);
});

When(/^I copy the link to (\w+)'s post$/, async function (name) {
	await postBy(this, name);
	await (await this.page()).context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: APP_URL });
	const sheet = await openShare(this);
	await sheet.getByRole('button', { name: '🔗 Copy' }).click();
	await sheet.getByRole('button', { name: 'Copied ✓' }).waitFor();
	this.copied = await this._page.evaluate(() => navigator.clipboard.readText());
	assert.equal(this.copied, await sheet.getByRole('textbox', { name: 'Post link' }).inputValue());
});
Then('the link looks like {string}', async function (template) {
	const want = template.replace('<app address>', `${APP_URL}/`).replace('<postId>', this.post.id);
	assert.equal(this.copied, want);
});

const APP_HREF = {
	Messages: /^sms:\?&body=/, WhatsApp: /^https:\/\/wa\.me\/\?text=/, Email: /^mailto:\?subject=/,
	Facebook: /^https:\/\/www\.facebook\.com\/sharer\/sharer\.php\?u=/, X: /^https:\/\/x\.com\/intent\/post\?/, Telegram: /^https:\/\/t\.me\/share\/url\?url=/
};
When('I choose {string} in the share sheet', async function (app) {
	await postBy(this, 'Marcus');
	const sheet = await openShare(this);
	this.app = { name: app, link: sheet.getByRole('link', { name: `Share with ${app}` }), url: await sheet.getByRole('textbox', { name: 'Post link' }).inputValue() };
});
Then("that app opens with the post's link ready to send", async function () {
	const href = await this.app.link.getAttribute('href');
	assert.match(href, APP_HREF[this.app.name]);
	assert.ok(href.includes(encodeURIComponent(this.app.url)), href);
	assert.match(this.app.url, new RegExp(`#p\\.${this.post.id}\\.${this.me.handle}$`));
	if (!this.app.name.match(/Messages|Email/)) assert.equal(await this.app.link.getAttribute('target'), '_blank');
});

Given('I am signed in', function () {
	assert.ok(this.me || this.pendingMe);
});
When('I open a shared post link', async function () {
	await postBy(this, 'Marcus');
	const page = await openAs(this, '/feed');
	await page.goto(`/#p.${this.post.id}.marcust`);
	await page.waitForURL((u) => u.pathname === `/p/${this.post.id}`);
	await page.waitForSelector('html[data-ready]');
});
Then('the post opens inside the app', async function () {
	const page = this._page;
	await page.locator(`[data-post-id="${this.post.id}"]`).getByText(this.post.text).waitFor();
	await page.getByRole('button', { name: 'Sign out' }).waitFor();
});

When('I add a share note with a filtered word', async function () {
	const rachel = await this.person('Rachel');
	await addSupport(await this.db(), this.me.id, 'person', rachel.id);
	await postBy(this, 'Marcus');
	const sheet = await openShare(this);
	await sheet.getByRole('checkbox', { name: /^Rachel K\./ }).click();
	await sheet.getByRole('textbox', { name: 'Share note' }).fill('this is bullshit');
});
Then('the share button is disabled', async function () {
	const send = this.sheet.locator('[data-share-send]');
	assert.equal(await send.isDisabled(), true);
	await this.sheet.locator('[data-filter-note]').filter({ hasText: /reword/ }).waitFor();
});
