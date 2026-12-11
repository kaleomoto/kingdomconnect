// Comments and replies under posts, and TRUgv sent to their writers (Gherkin file 04)
import { textIsClean, blockedWordsInAll, filterMessage } from '#lib/wordfilter.js';
import { postTransaction, ownerWalletId, LedgerError } from './ledger.js';
import { notifyTags, notify } from './tags.js';

export const COMMENT_MAX = 2000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CommentError extends Error {
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

/** Can this person speak for a church or business page? */
async function speaksFor(q, actorId, orgId, roles = ['admin', 'moderator']) {
	if (!UUID.test(String(orgId))) return false;
	const { rows } = await q.query(
		`select 1 from org_roles r join organizations o on o.id = r.org_id
		 where r.org_id = $1 and r.account_id = $2 and r.role = any($3::text[]) and o.deleted_at is null`, [orgId, actorId, roles]);
	return rows.length > 0;
}

/** The pages a person can comment and post as: churches and businesses where they're an admin or moderator */
export async function voicesOf(db, actorId) {
	const { rows } = await db.query(
		`select distinct o.id, o.kind, o.name, h.handle from org_roles r
		 join organizations o on o.id = r.org_id and o.deleted_at is null
		 left join handles h on h.owner_type = o.kind and h.owner_id = o.id
		 where r.account_id = $1 and r.role in ('admin', 'moderator') order by o.name`, [actorId]);
	return rows.map((r) => ({ type: r.kind, id: r.id, name: r.name, handle: r.handle }));
}

/** Who a comment is written as: the person, or a page they speak for (else the person) */
export async function voiceFor(db, actorId, as) {
	if (as && ['church', 'business'].includes(as.type) && (await speaksFor(db, actorId, as.id))) return { type: as.type, id: as.id };
	return { type: 'person', id: actorId };
}

/** Comment on a post, or reply to a comment (replies to a reply go under the same comment) */
export async function addComment(db, { actorId, as = null, postId, parentId = null, body }) {
	const text = String(body ?? '').trim();
	if (!text) throw new CommentError('empty', 'Write something first');
	if (text.length > COMMENT_MAX) throw new CommentError('long', `Comments can be up to ${COMMENT_MAX.toLocaleString('en-US')} characters`);
	if (!textIsClean(text)) throw new CommentError('filtered', filterMessage(blockedWordsInAll(text)));
	if (!UUID.test(String(postId))) throw new CommentError('missing', 'That post is gone');
	const post = (await db.query(`select id from posts where id = $1 and deleted_at is null`, [postId])).rows[0];
	if (!post) throw new CommentError('missing', 'That post is gone');
	let parent = null;
	if (parentId) {
		if (!UUID.test(String(parentId))) throw new CommentError('missing', 'That comment is gone');
		parent = (await db.query(`select id, parent_id, author_type, author_id from comments where id = $1 and post_id = $2 and deleted_at is null`, [parentId, postId])).rows[0];
		if (!parent) throw new CommentError('missing', 'That comment is gone');
	}
	if (as && as.type !== 'person' && !(await speaksFor(db, actorId, as.id))) throw new CommentError('forbidden', 'Only the page’s admins and moderators can comment for it');
	const author = as && as.type !== 'person' ? { type: as.type, id: as.id } : { type: 'person', id: actorId };
	return db.transaction(async (q) => {
		const row = (await q.query(
			`insert into comments (post_id, parent_id, author_type, author_id, actor_id, body) values ($1, $2, $3, $4, $5, $6) returning id, created_at`,
			[postId, parent ? (parent.parent_id ?? parent.id) : null, author.type, author.id, actorId, text])).rows[0];
		if (parent?.author_type === 'person') {
			await notify(q, { recipientId: parent.author_id, kind: 'reply', actor: author, text: 'replied to your comment', snippet: text, postId });
		}
		await notifyTags(q, { text, actor: author, actorId, where: parent ? 'a reply' : 'a comment', postId });
		return row;
	});
}

/** Delete a comment: its writer, or for a page's comment the page's admins and moderators */
export async function deleteComment(db, { actorId, commentId }) {
	if (!UUID.test(String(commentId))) throw new CommentError('missing', 'That comment is gone');
	const c = (await db.query(`select author_type, author_id from comments where id = $1 and deleted_at is null`, [commentId])).rows[0];
	if (!c) throw new CommentError('missing', 'That comment is gone');
	const mine = c.author_type === 'person' ? c.author_id === actorId : await speaksFor(db, actorId, c.author_id);
	if (!mine) throw new CommentError('forbidden', 'You can only delete your own comments');
	await db.query(`update comments set deleted_at = now() where id = $1 or parent_id = $1`, [commentId]);
}

/**
 * Send TRUgv to a comment's or reply's writer, like a love: it goes to the person (who gains me as a
 * supporter) or to the church's or business's wallet. Not to my own comment, or one I wrote for a page.
 */
export async function giftComment(db, { actorId, commentId, amount, idempotencyKey = null }) {
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Pick an amount');
	if (!UUID.test(String(commentId))) throw new CommentError('missing', 'That comment is gone');
	const c = (await db.query(
		`select c.post_id, c.parent_id, c.author_type, c.author_id, c.actor_id, coalesce(a.display_name, o.name) as name
		 from comments c
		 left join accounts a on c.author_type = 'person' and a.id = c.author_id
		 left join organizations o on c.author_type <> 'person' and o.id = c.author_id
		 where c.id = $1 and c.deleted_at is null`, [commentId])).rows[0];
	if (!c) throw new CommentError('missing', 'That comment is gone');
	const what = c.parent_id ? 'reply' : 'comment';
	if ((c.author_type === 'person' && c.author_id === actorId) || c.actor_id === actorId) throw new CommentError('own', `Can't send TRUgv to your own ${what}`);
	const from = await ownerWalletId(db, 'person', actorId, 'main', 'TRUG');
	const to = await ownerWalletId(db, c.author_type, c.author_id, 'main', 'TRUG');
	await postTransaction(db, {
		type: 'comment_gift', actorId, memo: `💛 Sent TRUgv to ${c.name}'s ${what}`, ref: { type: 'comment', id: commentId }, idempotencyKey,
		entries: [{ walletId: from, amount: -amount }, { walletId: to, amount }],
		within: async (q, tx) => {
			await q.query(`insert into comment_gifts (comment_id, account_id, amount, ledger_tx) values ($1, $2, $3, $4)`, [commentId, actorId, amount.toString(), tx.id]);
			await q.query(`insert into supports (supporter_id, target_type, target_id) values ($1, $2, $3) on conflict do nothing`, [actorId, c.author_type, c.author_id]);
		}
	});
	return { name: c.name, firstName: c.author_type === 'person' ? c.name.split(/\s+/)[0] : c.name, what };
}

/** The words a member sees after sending TRUgv to a comment */
export const giftSent = (amount, name) => `💛 Sent ${Number(amount).toLocaleString('en-US')} TRUgv to ${name}!`;

/**
 * The comments under some posts, oldest first, each with its replies: postId → [comment]. Comments by
 * accounts the reader blocked are left out.
 */
export async function commentsFor(db, postIds, viewerId) {
	const out = new Map(postIds.map((id) => [id, []]));
	if (!postIds.length) return out;
	const { rows } = await db.query(
		`select c.id, c.post_id, c.parent_id, c.author_type, c.author_id, c.actor_id, c.body, c.created_at,
		        coalesce(a.display_name, o.name) as author_name, h.handle as author_handle, a.photo_version,
		        (select coalesce(sum(g.amount), 0) from comment_gifts g where g.comment_id = c.id)::text as gifted,
		        (c.author_type <> 'person' and exists (select 1 from org_roles r where r.org_id = c.author_id and r.account_id = $2
		           and r.role in ('admin', 'moderator'))) as i_speak
		 from comments c
		 left join accounts a on c.author_type = 'person' and a.id = c.author_id and a.deleted_at is null
		 left join organizations o on c.author_type <> 'person' and o.id = c.author_id and o.deleted_at is null
		 left join handles h on h.owner_type = c.author_type and h.owner_id = c.author_id
		 where c.post_id = any($1::uuid[]) and c.deleted_at is null and coalesce(a.id, o.id) is not null
		   and not exists (select 1 from blocks b where b.blocker_id = $2 and b.blocked_type = c.author_type and b.blocked_id = c.author_id)
		 order by c.created_at, c.id`, [postIds, viewerId]);
	const byId = new Map();
	for (const r of rows) {
		const mine = r.author_type === 'person' ? r.author_id === viewerId : r.i_speak;
		byId.set(r.id, {
			id: r.id, parentId: r.parent_id, body: r.body, at: new Date(r.created_at).toISOString(),
			authorType: r.author_type, authorName: r.author_name, authorHandle: r.author_handle,
			authorPhoto: r.photo_version > 0 ? `/photo/${r.author_id}?v=${r.photo_version}` : null,
			gifted: r.gifted, canDelete: !!mine, canGift: !mine && r.actor_id !== viewerId, replies: [], _post: r.post_id
		});
	}
	for (const c of byId.values()) {
		if (c.parentId) byId.get(c.parentId)?.replies.push(c);
		else out.get(c._post)?.push(c);
	}
	for (const c of byId.values()) delete c._post;
	return out;
}
