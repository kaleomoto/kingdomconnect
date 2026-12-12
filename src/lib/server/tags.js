// @tags and notifications on the server (Gherkin file 04)
import { tagsIn, rankSuggestions } from '#lib/tags.js';

/**
 * Who the tags in some texts point at, for one reader: handle → { type, id, name, href }. A tag points at
 * whoever has the .tru name now. Unknown and deleted accounts, groups, and accounts the reader blocked
 * are left out, so they show as plain text.
 */
export async function resolveTags(q, texts, viewerId = null) {
	const handles = [...new Set(texts.flatMap((t) => tagsIn(t)))];
	const out = {};
	if (!handles.length) return out;
	const { rows } = await q.query(
		`select h.handle, h.owner_type, h.owner_id, coalesce(a.display_name, o.name) as name
		 from handles h
		 left join accounts a on h.owner_type = 'person' and a.id = h.owner_id and a.deleted_at is null
		 left join organizations o on h.owner_type in ('church', 'business') and o.id = h.owner_id and o.deleted_at is null
		 where h.handle = any($1::text[]) and h.owner_type in ('person', 'church', 'business')
		   and coalesce(a.display_name, o.name) is not null
		   and not exists (select 1 from blocks b where b.blocker_id = $2 and b.blocked_type = h.owner_type and b.blocked_id = h.owner_id)`,
		[handles, viewerId]);
	for (const r of rows) out[r.handle] = { type: r.owner_type, id: r.owner_id, name: r.name, href: r.owner_type === 'person' ? `/u/${r.handle}` : `/org/${r.handle}` };
	return out;
}

/**
 * Tell the people a text tags that they were tagged ("tagged you in a comment"). Not the writer, not
 * churches or businesses (their admins see their page), and not someone who blocked the writer.
 */
export async function notifyTags(q, { text, actor, actorId, where, postId = null, chatId = null }) {
	const tags = await resolveTags(q, [text]);
	for (const t of Object.values(tags)) {
		if (t.type !== 'person' || t.id === actorId || (actor.type === 'person' && t.id === actor.id)) continue;
		await q.query(
			`insert into notifications (recipient_id, kind, actor_type, actor_id, text, snippet, post_id, chat_id)
			 select $1, 'tag', $2, $3, $4, $5, $6, $7
			 where not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_type = $2 and b.blocked_id = $3)`,
			[t.id, actor.type, actor.id, `tagged you in ${where}`, String(text).slice(0, 140), postId, chatId]);
	}
}

/** A notification for one person (a reply to their comment) */
export async function notify(q, { recipientId, kind, actor, text, snippet, postId = null, chatId = null }) {
	if (actor.type === 'person' && actor.id === recipientId) return;
	await q.query(
		`insert into notifications (recipient_id, kind, actor_type, actor_id, text, snippet, post_id, chat_id)
		 select $1, $2, $3, $4, $5, $6, $7, $8
		 where not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_type = $3 and b.blocked_id = $4)`,
		[recipientId, kind, actor.type, actor.id, text, String(snippet ?? '').slice(0, 140), postId, chatId]);
}

/** My notifications, newest first, each with who did it and where it opens */
export async function notificationsFor(db, meId, limit = 50) {
	const { rows } = await db.query(
		`select n.id, n.kind, n.text, n.snippet, n.post_id, n.chat_id, n.created_at, n.read_at, n.actor_type,
		        coalesce(a.display_name, o.name) as actor_name, h.handle as actor_handle,
		        (select mh.handle from handles mh where mh.owner_type = 'person' and mh.owner_id = n.recipient_id) as my_handle
		 from notifications n
		 left join accounts a on n.actor_type = 'person' and a.id = n.actor_id
		 left join organizations o on n.actor_type <> 'person' and o.id = n.actor_id
		 left join handles h on h.owner_type = n.actor_type and h.owner_id = n.actor_id
		 where n.recipient_id = $1
		 order by n.created_at desc limit $2`, [meId, limit]);
	return rows.map((r) => ({
		id: r.id, kind: r.kind, text: r.text, snippet: r.snippet, at: new Date(r.created_at).toISOString(), unread: !r.read_at,
		actorName: r.actor_name ?? 'Someone', actorHandle: r.actor_handle,
		href: r.kind === 'marriage' ? '/account/marriage' : r.kind === 'work' ? '/projectpool' : r.kind === 'live' && r.actor_handle ? `/org/${r.actor_handle}` : r.kind === 'testimonial' ? `/u/${r.my_handle}?tab=testimonials` : r.kind === 'prayer' ? '/feed' : r.post_id ? `/p/${r.post_id}` : r.chat_id ? `/connect/${r.chat_id}` : '/feed'
	}));
}
export async function unreadCount(db, meId) {
	return (await db.query(`select count(*)::int as n from notifications where recipient_id = $1 and read_at is null`, [meId])).rows[0].n;
}
export async function markAllRead(db, meId) {
	await db.query(`update notifications set read_at = now() where recipient_id = $1 and read_at is null`, [meId]);
}

/**
 * Accounts to suggest for a tag being typed. People I support or have a chat with come first (an exact
 * .tru name always leads). Not me, not deleted accounts, not accounts I blocked.
 */
export async function suggestAccounts(db, viewerId, query, max = 8) {
	const q = String(query ?? '').toLowerCase().replace(/^@/, '').replace(/\.(?:t|tr|tru)?$/, '').replace(/[^a-z0-9_ ]/g, '');
	const like = `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
	const { rows } = await db.query(
		`select h.handle, h.owner_type, h.owner_id, coalesce(a.display_name, o.name) as name, a.photo_version,
		        exists (select 1 from supports s where s.supporter_id = $1 and s.target_type = h.owner_type and s.target_id = h.owner_id) as supporting,
		        (select max(c.last_message_at) from chats c
		           join chat_members m1 on m1.chat_id = c.id and m1.member_type = 'person' and m1.member_id = $1
		           join chat_members m2 on m2.chat_id = c.id and m2.member_type = h.owner_type and m2.member_id = h.owner_id
		         where c.kind = 'direct') as last_at
		 from handles h
		 left join accounts a on h.owner_type = 'person' and a.id = h.owner_id and a.deleted_at is null
		 left join organizations o on h.owner_type in ('church', 'business') and o.id = h.owner_id and o.deleted_at is null
		 where h.owner_type in ('person', 'church', 'business') and coalesce(a.display_name, o.name) is not null
		   and not (h.owner_type = 'person' and h.owner_id = $1)
		   and not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_type = h.owner_type and b.blocked_id = h.owner_id)
		   and ($2 = '' or h.handle like $3 or lower(coalesce(a.display_name, o.name)) like $3
		        or exists (select 1 from supports s where s.supporter_id = $1 and s.target_type = h.owner_type and s.target_id = h.owner_id))
		 limit 400`,
		[viewerId, q, like]);
	const accounts = rows.map((r) => ({
		type: r.owner_type, id: r.owner_id, handle: r.handle, name: r.name,
		photo: r.photo_version > 0 ? `/photo/${r.owner_id}?v=${r.photo_version}` : null,
		supporting: r.supporting, connected: !!r.last_at, lastAt: r.last_at ? new Date(r.last_at).getTime() : 0
	}));
	return rankSuggestions(accounts, q, max);
}
