// Posts and TRUgv loves (Gherkin files 03 and 04, foundation slice).
import { textIsClean, blockedWordsInAll, filterMessage } from '../wordfilter.js';
import { LedgerError, ownerWalletId, postTransaction } from './ledger.js';

export const POST_TYPES = ['post', 'offer', 'need', 'testimony'];
export const LOVE_AMOUNTS = [1n, 5n, 10n, 25n];

export class PostError extends Error {
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

export async function createPost(db, { actorId, type = 'post', content }) {
	content = String(content || '').trim();
	if (!POST_TYPES.includes(type)) throw new PostError('type', 'Pick a post type');
	if (!content) throw new PostError('empty', 'Write something first');
	if (content.length > 5000) throw new PostError('long', 'Posts can be up to 5,000 characters');
	if (!textIsClean(content)) throw new PostError('filtered', filterMessage(blockedWordsInAll(content)));
	const { rows } = await db.query(
		`insert into posts (author_type, author_id, actor_id, type, content) values ('person', $1, $1, $2, $3) returning id, created_at`,
		[actorId, type, content]
	);
	return rows[0];
}

/** The newest posts, with each author's name and .tru name and the TRUgv loved so far */
export async function listFeed(db, { viewerId, limit = 50, authorId = null, postId = null }) {
	const { rows } = await db.query(
		`select p.id, p.type, p.content, p.created_at, p.author_id, a.display_name as author_name, h.handle as author_handle, a.photo_version,
		        coalesce(sum(l.amount), 0)::text as loved, count(l.id)::int as love_count,
		        coalesce(sum(l.amount) filter (where l.account_id = $1), 0)::text as my_love
		 from posts p
		 join accounts a on a.id = p.author_id and a.deleted_at is null
		 left join handles h on h.owner_type = 'person' and h.owner_id = p.author_id
		 left join loves l on l.post_id = p.id
		 where p.deleted_at is null and p.group_id is null and ($3::uuid is null or p.author_id = $3) and ($4::uuid is null or p.id = $4)
		   -- the feed leaves out accounts I've blocked (files 02, 23)
		   and ($3::uuid is not null or $4::uuid is not null or not exists (
		     select 1 from blocks b where b.blocker_id = $1 and b.blocked_type = p.author_type and b.blocked_id = p.author_id))
		 group by p.id, a.display_name, a.photo_version, h.handle
		 order by p.created_at desc limit $2`,
		[viewerId || null, limit, authorId, postId]
	);
	return rows.map((r) => ({
		id: r.id, type: r.type, content: r.content, at: new Date(r.created_at).toISOString(),
		authorId: r.author_id, authorName: r.author_name, authorHandle: r.author_handle, authorPhoto: r.photo_version > 0 ? `/photo/${r.author_id}?v=${r.photo_version}` : null,
		loved: r.loved, loveCount: r.love_count, myLove: r.my_love, mine: r.author_id === viewerId
	}));
}

/** One post as the feed shows it, or null if it doesn't exist (any more) */
export async function getPost(db, { postId, viewerId }) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(postId))) return null;
	return (await listFeed(db, { viewerId, limit: 1, postId }))[0] ?? null;
}

/** Love a post with TRUgv: it moves from your TRUg wallet to the author's */
export async function lovePost(db, { actorId, postId, amount, idempotencyKey = null }) {
	if (typeof amount !== 'bigint' || amount <= 0n) throw new LedgerError('bad_amount', 'Pick an amount');
	const post = (await db.query(
		`select p.author_id, p.author_type, coalesce(a.display_name, o.name) as author_name from posts p
		 left join accounts a on p.author_type = 'person' and a.id = p.author_id
		 left join organizations o on p.author_type in ('church', 'business') and o.id = p.author_id
		 where p.id = $1 and p.deleted_at is null`, [postId])).rows[0];
	if (!post) throw new PostError('missing', 'That post is gone');
	if (post.author_id === actorId) throw new PostError('own', "You can't love your own post");
	const from = await ownerWalletId(db, 'person', actorId, 'main', 'TRUG');
	const to = await ownerWalletId(db, post.author_type, post.author_id, 'main', 'TRUG');
	return postTransaction(db, {
		type: 'love', actorId, memo: `💛 Loved ${post.author_name}'s post`, ref: { type: 'post', id: postId }, idempotencyKey,
		entries: [{ walletId: from, amount: -amount }, { walletId: to, amount }],
		within: async (q, tx) => {
			await q.query(`insert into loves (post_id, account_id, amount, ledger_tx) values ($1, $2, $3, $4)`, [postId, actorId, amount.toString(), tx.id]);
			// Sending a love makes you a supporter of the post's author (file 02)
			await q.query(`insert into supports (supporter_id, target_type, target_id) values ($1, $2, $3) on conflict do nothing`, [actorId, post.author_type, post.author_id]);
		}
	});
}
