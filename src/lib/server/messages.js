// Connect: messages, group chats and chatgroups (Gherkin file 07).
// One-to-one chats can include churches and businesses; group chats are people. Every member keeps
// their own view of each chat: favorite, chatgroup, left, removed.
import { blockedWordsInAll, filterMessage } from '../wordfilter.js';
import { clockIn, zoneOf } from '../time-zones.js';
import { resolveHandle } from './accounts.js';
import { photoUrl } from './profiles.js';
import { resolveTags, notifyTags } from './tags.js';

export class ChatError extends Error {
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

export const GROUP_MAX_OTHERS = 50; // people in a group chat besides its creator
export const GROUP_NAME_MAX = 40;
export const CHATGROUP_NAME_MAX = 40;
export const MESSAGE_MAX = 4000;
export const REPLY_WAIT_MS = 24 * 60 * 60 * 1000;
export const NOTICE_SENDER = 'Kingdom Connect Admin';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = ['person', 'church', 'business'];
const firstName = (name) => String(name || 'Member').trim().split(/\s+/)[0];
const key = (type, id) => `${type}:${id}`;
/** "Aiko", "Aiko and DeShawn", "Aiko, DeShawn and Priya" */
export const andList = (names) => (names.length <= 1 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** What a group without a name is called, by the people in it other than the reader */
export function groupTitle(name, otherNames) {
	if (name) return name;
	const f = otherNames.map(firstName);
	if (f.length === 0) return 'Group chat';
	if (f.length === 1) return f[0];
	if (f.length <= 3) return `${f.slice(0, -1).join(', ')} & ${f.at(-1)}`;
	return `${f.slice(0, 2).join(', ')} & ${f.length - 2} others`;
}

/** A group or chatgroup name: trimmed, cut to the limit, and free of filtered words */
export function cleanName(raw, max, what = 'name') {
	const name = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
	const hits = blockedWordsInAll(name);
	if (hits.length) throw new ChatError('filtered', filterMessage(hits));
	if (!name && what === 'chatgroup') throw new ChatError('name', 'Give the chatgroup a name.');
	return name;
}

/** A message's words: not empty, not too long, and free of filtered words */
export function cleanBody(raw) {
	const body = String(raw ?? '').trim();
	if (!body) throw new ChatError('empty', 'Write a message first.');
	if (body.length > MESSAGE_MAX) throw new ChatError('long', `Messages are ${MESSAGE_MAX.toLocaleString('en-US')} characters at most.`);
	const hits = blockedWordsInAll(body);
	if (hits.length) throw new ChatError('filtered', filterMessage(hits));
	return body;
}

/** The reply-rate badge's color: green from 70%, yellow from 40%, red below */
export const replyRateColor = (rate) => (rate >= 70 ? 'green' : rate >= 40 ? 'yellow' : 'red');

// ── Who's who ──

/** Names, handles, photos and time zones for a set of people, churches and businesses */
async function parties(q, list) {
	const out = new Map();
	const people = [...new Set(list.filter((p) => p.type === 'person').map((p) => p.id))];
	const orgs = [...new Set(list.filter((p) => p.type !== 'person' && p.type !== 'system').map((p) => p.id))];
	if (people.length) {
		const { rows } = await q.query(
			`select a.id, a.display_name, a.time_zone, a.region, a.country, a.photo_version, h.handle
			 from accounts a left join handles h on h.owner_type = 'person' and h.owner_id = a.id
			 where a.id = any($1::uuid[])`, [people]);
		for (const r of rows) out.set(key('person', r.id), {
			type: 'person', id: r.id, name: r.display_name, handle: r.handle, photo: photoUrl(r.id, r.photo_version),
			zone: zoneOf({ timeZone: r.time_zone, region: r.region, country: r.country })
		});
	}
	if (orgs.length) {
		const { rows } = await q.query(
			`select o.id, o.kind, o.name, o.region, o.country, h.handle
			 from organizations o left join handles h on h.owner_type = o.kind and h.owner_id = o.id
			 where o.id = any($1::uuid[])`, [orgs]);
		for (const r of rows) out.set(key(r.kind, r.id), {
			type: r.kind, id: r.id, name: r.name, handle: r.handle, photo: null, zone: zoneOf({ region: r.region, country: r.country })
		});
	}
	return out;
}

/** People, churches and businesses whose name or .tru name matches, for search and "New message" */
export async function searchConnect(db, text, viewerId, limit = 12) {
	const t = String(text || '').trim().replace(/^@/, '').replace(/\.tru$/i, '').toLowerCase();
	if (!t) return [];
	const like = `%${t.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
	const { rows } = await db.query(
		`select h.handle, h.owner_type, h.owner_id, coalesce(a.display_name, o.name) as name
		 from handles h
		 left join accounts a on h.owner_type = 'person' and a.id = h.owner_id and a.deleted_at is null
		 left join organizations o on h.owner_type in ('church', 'business') and o.id = h.owner_id and o.deleted_at is null
		 where h.owner_type in ('person', 'church', 'business')
		   and coalesce(a.display_name, o.name) is not null
		   and not (h.owner_type = 'person' and h.owner_id = $3)
		   and not exists (select 1 from blocks b where b.blocker_id = $3 and b.blocked_type = h.owner_type and b.blocked_id = h.owner_id)
		   and (h.handle like $1 or lower(coalesce(a.display_name, o.name)) like $1)
		 order by (h.handle = $2) desc, (h.handle like $2 || '%') desc, coalesce(a.display_name, o.name)
		 limit $4`,
		[like, t, viewerId, limit]);
	return rows.map((r) => ({ type: r.owner_type, id: r.owner_id, name: r.name, handle: r.handle }));
}

// ── Starting conversations ──

async function addMember(q, chatId, type, id) {
	await q.query(
		`insert into chat_members (chat_id, member_type, member_id) values ($1, $2, $3)
		 on conflict (chat_id, member_type, member_id) do update set removed_at = null`, [chatId, type, id]);
}

/** Open (or make) my one-to-one chat with a person, church or business. Returns the chat's id. */
export async function openDirect(db, { meId, type, id }) {
	if (!TYPES.includes(type) || !UUID.test(String(id))) throw new ChatError('who', 'That account wasn’t found.');
	if (type === 'person' && id === meId) throw new ChatError('self', 'You can’t message yourself.');
	const found = await parties(db, [{ type, id }]);
	if (!found.has(key(type, id))) throw new ChatError('who', 'That account wasn’t found.');
	const dk = [key('person', meId), key(type, id)].sort().join('|');
	return db.transaction(async (tx) => {
		const have = (await tx.query(`select id from chats where direct_key = $1`, [dk])).rows[0];
		const chatId = have?.id ?? (await tx.query(
			`insert into chats (kind, direct_key, created_by) values ('direct', $1, $2) returning id`, [dk, meId])).rows[0].id;
		// Opening it again puts it back in my list if I'd cleared it
		await addMember(tx, chatId, 'person', meId);
		await addMember(tx, chatId, type, id);
		return chatId;
	});
}

/** Open my chat with whoever owns a .tru name */
export async function openDirectByHandle(db, { meId, handle }) {
	const who = await resolveHandle(db, handle);
	if (!who || who.ownerType === 'group') throw new ChatError('who', 'That account wasn’t found.');
	return openDirect(db, { meId, type: who.ownerType, id: who.ownerId });
}

/**
 * "New message" with the people picked: one person opens a one-to-one chat; two or more make a group
 * chat with at most 50 of them, in the order picked. Returns { chatId, kind, added }.
 */
export async function startConversation(db, { meId, picked, name = '' }) {
	const ids = [...new Set((picked || []).map(String))].filter((id) => UUID.test(id) && id !== meId);
	if (ids.length === 0) throw new ChatError('nobody', 'Pick someone to message.');
	if (ids.length === 1) return { chatId: await openDirect(db, { meId, type: 'person', id: ids[0] }), kind: 'direct', added: ids };
	const groupName = cleanName(name, GROUP_NAME_MAX) || null;
	const known = await parties(db, ids.map((id) => ({ type: 'person', id })));
	const added = ids.filter((id) => known.has(key('person', id))).slice(0, GROUP_MAX_OTHERS);
	if (added.length < 2) throw new ChatError('nobody', 'Pick at least two people for a group chat.');
	const chatId = await db.transaction(async (tx) => {
		const id = (await tx.query(`insert into chats (kind, name, created_by) values ('group', $1, $2) returning id`, [groupName, meId])).rows[0].id;
		for (const m of [meId, ...added]) await addMember(tx, id, 'person', m);
		await note(tx, id, { type: 'started', by: meId, name: groupName, members: added });
		return id;
	});
	return { chatId, kind: 'group', added };
}

async function note(q, chatId, event) {
	await q.query(`insert into messages (chat_id, kind, event) values ($1, 'note', $2)`, [chatId, JSON.stringify(event)]);
	await q.query(`update chats set last_message_at = now() where id = $1`, [chatId]);
}

// ── Taking part ──

/** My membership row in a chat, or an error if I'm not in it */
async function myRow(q, chatId, meId) {
	if (!UUID.test(String(chatId))) throw new ChatError('chat', 'That chat wasn’t found.');
	const r = (await q.query(
		`select m.*, c.kind, c.name from chat_members m join chats c on c.id = m.chat_id
		 where m.chat_id = $1 and m.member_type = 'person' and m.member_id = $2`, [chatId, meId])).rows[0];
	if (!r) throw new ChatError('chat', 'That chat wasn’t found.');
	return r;
}

/** Send a message as a person, or share a post (with a note, or none). Returns the new message's id. */
export async function sendMessage(db, { chatId, senderId, body, postId = null }) {
	const text = postId && !String(body ?? '').trim() ? null : cleanBody(body);
	return db.transaction(async (tx) => {
		const me = await myRow(tx, chatId, senderId);
		if (me.kind === 'notice') throw new ChatError('notice', 'Notices from Kingdom Connect can’t be answered here.');
		if (me.left_at) throw new ChatError('left', 'You left this group, so you can’t send messages in it.');
		const id = (await tx.query(
			`insert into messages (chat_id, kind, sender_type, sender_id, body, post_id) values ($1, 'text', 'person', $2, $3, $4) returning id`,
			[chatId, senderId, text, postId])).rows[0].id;
		if (text) await notifyTags(tx, { text, actor: { type: 'person', id: senderId }, actorId: senderId, where: 'a message', chatId });
		await tx.query(`update chats set last_message_at = now() where id = $1`, [chatId]);
		// A new message brings the chat back for anyone who had cleared it but is still in it
		await tx.query(`update chat_members set removed_at = null where chat_id = $1 and left_at is null`, [chatId]);
		return id;
	});
}

export async function renameGroup(db, { chatId, meId, name }) {
	const clean = cleanName(name, GROUP_NAME_MAX);
	return db.transaction(async (tx) => {
		const me = await myRow(tx, chatId, meId);
		if (me.kind !== 'group') throw new ChatError('kind', 'Only group chats have names.');
		if (me.left_at) throw new ChatError('left', 'You left this group.');
		await tx.query(`update chats set name = $2 where id = $1`, [chatId, clean || null]);
		await note(tx, chatId, { type: 'renamed', by: meId, name: clean || null });
		return clean;
	});
}

export async function leaveGroup(db, { chatId, meId }) {
	return db.transaction(async (tx) => {
		const me = await myRow(tx, chatId, meId);
		if (me.kind !== 'group') throw new ChatError('kind', 'Only group chats can be left.');
		if (me.left_at) return;
		await note(tx, chatId, { type: 'left', by: meId });
		await tx.query(`update chat_members set left_at = now() where chat_id = $1 and member_type = 'person' and member_id = $2`, [chatId, meId]);
	});
}

/** Clear a chat out of my list. A group has to be left first; a one-to-one chat comes back with the next message. */
export async function removeFromList(db, { chatId, meId }) {
	const me = await myRow(db, chatId, meId);
	if (me.kind === 'group' && !me.left_at) throw new ChatError('in-group', 'Leave the group first.');
	await db.query(
		`update chat_members set removed_at = now(), favorite = false, chatgroup_id = null
		 where chat_id = $1 and member_type = 'person' and member_id = $2`, [chatId, meId]);
}

export async function setFavorite(db, { chatId, meId, on }) {
	await myRow(db, chatId, meId);
	await db.query(`update chat_members set favorite = $3 where chat_id = $1 and member_type = 'person' and member_id = $2`, [chatId, meId, !!on]);
}

// ── Chatgroups: my own folders of chats ──

async function myChatgroup(q, chatgroupId, meId) {
	if (!UUID.test(String(chatgroupId))) throw new ChatError('chatgroup', 'That chatgroup wasn’t found.');
	const r = (await q.query(`select * from chatgroups where id = $1 and owner_id = $2`, [chatgroupId, meId])).rows[0];
	if (!r) throw new ChatError('chatgroup', 'That chatgroup wasn’t found.');
	return r;
}

/** Make a chatgroup and move chats into it. Returns its id. */
export async function createChatgroup(db, { meId, name, chatIds = [] }) {
	const clean = cleanName(name, CHATGROUP_NAME_MAX, 'chatgroup');
	return db.transaction(async (tx) => {
		const id = (await tx.query(`insert into chatgroups (owner_id, name) values ($1, $2) returning id`, [meId, clean])).rows[0].id;
		for (const c of chatIds) {
			await myRow(tx, c, meId);
			await tx.query(`update chat_members set chatgroup_id = $3 where chat_id = $1 and member_type = 'person' and member_id = $2`, [c, meId, id]);
		}
		return id;
	});
}

/** Move a chat into one of my chatgroups, or back to All chats with chatgroupId null */
export async function moveToChatgroup(db, { meId, chatId, chatgroupId }) {
	await myRow(db, chatId, meId);
	if (chatgroupId) await myChatgroup(db, chatgroupId, meId);
	await db.query(`update chat_members set chatgroup_id = $3 where chat_id = $1 and member_type = 'person' and member_id = $2`, [chatId, meId, chatgroupId || null]);
}

export async function renameChatgroup(db, { meId, chatgroupId, name }) {
	const clean = cleanName(name, CHATGROUP_NAME_MAX, 'chatgroup');
	await myChatgroup(db, chatgroupId, meId);
	await db.query(`update chatgroups set name = $2 where id = $1`, [chatgroupId, clean]);
	return clean;
}

/** Delete a chatgroup; its chats go back to All chats */
export async function deleteChatgroup(db, { meId, chatgroupId }) {
	await myChatgroup(db, chatgroupId, meId);
	await db.query(`delete from chatgroups where id = $1`, [chatgroupId]);
}

/**
 * "Message everyone in …": each chat in the chatgroup gets the message as its own message from me.
 * People in one-to-one chats don't see who else got it; a group chat gets it once, for the whole group.
 * Chats I can't send in (a group I left, a notice) are skipped. Returns how many chats it went to.
 */
export async function messageChatgroup(db, { meId, chatgroupId, body }) {
	const text = cleanBody(body);
	await myChatgroup(db, chatgroupId, meId);
	const { rows } = await db.query(
		`select m.chat_id from chat_members m join chats c on c.id = m.chat_id
		 where m.member_type = 'person' and m.member_id = $1 and m.chatgroup_id = $2
		   and m.left_at is null and c.kind <> 'notice'`, [meId, chatgroupId]);
	for (const r of rows) await sendMessage(db, { chatId: r.chat_id, senderId: meId, body: text });
	return rows.length;
}

// ── Notices from Kingdom Connect ──

/** Send a member a notice. It arrives in their own chat from Kingdom Connect Admin. */
export async function sendNotice(db, { toId, body }) {
	const text = cleanBody(body);
	return db.transaction(async (tx) => {
		let chatId = (await tx.query(
			`select c.id from chats c join chat_members m on m.chat_id = c.id
			 where c.kind = 'notice' and m.member_type = 'person' and m.member_id = $1`, [toId])).rows[0]?.id;
		if (!chatId) {
			chatId = (await tx.query(`insert into chats (kind) values ('notice') returning id`)).rows[0].id;
			await addMember(tx, chatId, 'person', toId);
		}
		await tx.query(`insert into messages (chat_id, kind, sender_type, body) values ($1, 'text', 'system', $2)`, [chatId, text]);
		await tx.query(`update chats set last_message_at = now() where id = $1`, [chatId]);
		await tx.query(`update chat_members set removed_at = null where chat_id = $1`, [chatId]);
		return chatId;
	});
}

// ── Reply rate ──

/**
 * Of the one-to-one chats other people started with this person, the share they answered. A chat
 * still waiting counts against them only once it has waited 24 hours. Nobody yet: 100%.
 */
export async function replyRate(db, personId, now = new Date()) {
	const { rows } = await db.query(
		`with started as (
		   select c.id,
		          (select m.sent_at from messages m where m.chat_id = c.id and m.kind = 'text' order by m.sent_at, m.id limit 1) as first_at,
		          (select m.sender_type = 'person' and m.sender_id = $1 from messages m where m.chat_id = c.id and m.kind = 'text' order by m.sent_at, m.id limit 1) as i_started,
		          exists (select 1 from messages m where m.chat_id = c.id and m.kind = 'text' and m.sender_type = 'person' and m.sender_id = $1) as i_answered
		   from chats c join chat_members me on me.chat_id = c.id and me.member_type = 'person' and me.member_id = $1
		   where c.kind = 'direct')
		 select count(*) filter (where i_answered)::int as answered,
		        count(*) filter (where not i_answered and first_at <= $2::timestamptz - interval '24 hours')::int as overdue
		 from started where first_at is not null and not i_started`,
		[personId, now.toISOString()]);
	const { answered, overdue } = rows[0];
	const counted = answered + overdue;
	return counted ? Math.round((answered * 100) / counted) : 100;
}

// ── Reading ──

/** How a note reads for one reader */
function noteText(ev, meId, who) {
	const name = (id) => (id === meId ? 'you' : firstName(who.get(key('person', id))?.name));
	const actor = ev.by === meId ? 'You' : firstName(who.get(key('person', ev.by))?.name);
	if (ev.type === 'started') {
		const with_ = andList(ev.members.filter((m) => m !== ev.by).map(name));
		return ev.name ? `${actor} started “${ev.name}” with ${with_}` : `${actor} started a group with ${with_}`;
	}
	if (ev.type === 'renamed') return ev.name ? `${actor} named the group “${ev.name}”` : `${actor} removed the group’s name`;
	if (ev.type === 'left') return `${actor} left the group`;
	return '';
}

/** A message's time: the sender's clock, then the reader's other party's clock when it differs */
export function messageTime(ms, senderZone, otherZone) {
	const a = clockIn(ms, senderZone || otherZone || 'UTC');
	if (!senderZone || !otherZone) return a; // someone's profile doesn't say where they live: one time
	const b = clockIn(ms, otherZone);
	return a === b ? a : `${a} > ${b}`;
}

/** Everyone in a chat, with who they are */
async function membersOf(q, chatId) {
	const { rows } = await q.query(`select member_type, member_id, left_at from chat_members where chat_id = $1 order by joined_at`, [chatId]);
	return rows;
}

/** One chat as I see it: its title and tag, the people in it, and every message with its time */
export async function chatView(db, { chatId, meId }) {
	const me = await myRow(db, chatId, meId);
	const members = await membersOf(db, chatId);
	const msgs = (await db.query(
		`select id, kind, sender_type, sender_id, body, event, sent_at, post_id from messages
		 where chat_id = $1 and ($2::timestamptz is null or sent_at <= $2::timestamptz)
		 order by sent_at, id`, [chatId, me.left_at])).rows;
	const noteIds = msgs.filter((m) => m.kind === 'note').flatMap((m) => [m.event.by, ...(m.event.members || [])]);
	const who = await parties(db, [
		...members.map((m) => ({ type: m.member_type, id: m.member_id })),
		...msgs.filter((m) => m.sender_id).map((m) => ({ type: m.sender_type, id: m.sender_id })),
		...noteIds.map((id) => ({ type: 'person', id }))
	]);
	const others = members.filter((m) => !(m.member_type === 'person' && m.member_id === meId));
	const peer = me.kind === 'direct' ? who.get(key(others[0]?.member_type, others[0]?.member_id)) : null;
	const cards = await postCards(db, msgs.filter((m) => m.post_id).map((m) => m.post_id));
	const tags = await resolveTags(db, msgs.filter((m) => m.body).map((m) => m.body), meId);
	const meZone = who.get(key('person', meId))?.zone ?? null;
	const current = others.filter((m) => !m.left_at);
	const title = me.kind === 'notice' ? NOTICE_SENDER
		: me.kind === 'direct' ? peer?.name ?? 'Member'
		: groupTitle(me.name, current.map((m) => who.get(key(m.member_type, m.member_id))?.name));
	return {
		id: chatId,
		kind: me.kind,
		title,
		groupName: me.kind === 'group' ? me.name : null,
		tag: me.kind === 'notice' ? 'KINGDOM CONNECT'
			: me.kind === 'group' ? (me.left_at ? 'YOU LEFT THIS GROUP' : `GROUP · ${current.length + 1} PEOPLE`)
			: peer?.type === 'church' ? 'CHURCH' : peer?.type === 'business' ? 'BUSINESS' : null,
		peer: peer ? { type: peer.type, name: peer.name, handle: peer.handle, photo: peer.photo, firstName: firstName(peer.name) } : null,
		people: current.map((m) => who.get(key(m.member_type, m.member_id))).filter(Boolean).map((p) => ({ name: p.name, handle: p.handle })),
		left: !!me.left_at,
		favorite: me.favorite,
		canSend: me.kind !== 'notice' && !me.left_at,
		messages: msgs.map((m) => {
			const at = new Date(m.sent_at).getTime();
			if (m.kind === 'note') return { id: m.id, note: noteText(m.event, meId, who), time: clockIn(at, meZone || 'UTC') };
			if (m.sender_type === 'system') return { id: m.id, mine: false, from: NOTICE_SENDER, body: m.body, time: clockIn(at, meZone || 'UTC') };
			const mine = m.sender_type === 'person' && m.sender_id === meId;
			const sender = who.get(key(m.sender_type, m.sender_id));
			// One-to-one: the sender's clock and the receiver's. Groups: the sender's and mine.
			const receiverZone = me.kind === 'direct' ? (mine ? peer?.zone : meZone) : mine ? null : meZone;
			return {
				id: m.id, mine, from: mine ? 'You' : sender?.name ?? 'Member', body: m.body, time: messageTime(at, sender?.zone ?? null, receiverZone ?? null),
				post: m.post_id ? cards.get(m.post_id) ?? { gone: true } : null
			};
		}),
		tags
	};
}

/** My chats for the Connect page: Favorites, my chatgroups, and All chats, newest first */
export async function chatList(db, meId) {
	const { rows } = await db.query(
		`select c.id, c.kind, c.name, c.last_message_at, m.favorite, m.chatgroup_id, m.left_at,
		        (select row_to_json(x) from (select kind, sender_type, sender_id, body, event from messages
		           where chat_id = c.id and (m.left_at is null or sent_at <= m.left_at) order by sent_at desc, id desc limit 1) x) as last,
		        (select count(*)::int from messages where chat_id = c.id and kind = 'text'
		           and (m.left_at is null or sent_at <= m.left_at)) as length
		 from chat_members m join chats c on c.id = m.chat_id
		 where m.member_type = 'person' and m.member_id = $1 and m.removed_at is null
		 order by c.last_message_at desc`, [meId]);
	const chatIds = rows.map((r) => r.id);
	const all = chatIds.length ? (await db.query(
		`select chat_id, member_type, member_id, left_at from chat_members where chat_id = any($1::uuid[]) order by joined_at`, [chatIds])).rows : [];
	const who = await parties(db, all.map((m) => ({ type: m.member_type, id: m.member_id })));
	const chats = rows.map((r) => {
		const others = all.filter((m) => m.chat_id === r.id && !(m.member_type === 'person' && m.member_id === meId));
		const current = others.filter((m) => !m.left_at);
		const peer = r.kind === 'direct' ? who.get(key(others[0]?.member_type, others[0]?.member_id)) : null;
		const title = r.kind === 'notice' ? NOTICE_SENDER : r.kind === 'direct' ? peer?.name ?? 'Member'
			: groupTitle(r.name, current.map((m) => who.get(key(m.member_type, m.member_id))?.name));
		const l = r.last;
		const preview = !l ? '' : l.kind === 'note' ? noteText(l.event, meId, who)
			: (l.sender_type === 'person' && l.sender_id === meId ? 'You: ' : '') + (l.body ?? '↗ Shared a post');
		return {
			id: r.id, kind: r.kind, title, favorite: r.favorite, chatgroupId: r.chatgroup_id, left: !!r.left_at, preview, length: r.length,
			tag: r.kind === 'group' ? (r.left_at ? 'YOU LEFT THIS GROUP' : `GROUP · ${current.length + 1} PEOPLE`)
				: peer?.type === 'church' ? 'CHURCH' : peer?.type === 'business' ? 'BUSINESS' : null,
			handle: peer?.handle ?? null, photo: peer?.photo ?? null,
			initials: title.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
		};
	});
	const chatgroups = (await db.query(`select id, name from chatgroups where owner_id = $1 order by created_at`, [meId])).rows
		.map((g) => ({ id: g.id, name: g.name, chats: chats.filter((c) => c.chatgroupId === g.id) }));
	// Like the prototype: Favorites lists the longest threads first (most messages; newest breaks a tie).
	// Chatgroups and All chats list the newest first, as the query does.
	return {
		favorites: chats.filter((c) => c.favorite).sort((a, b) => b.length - a.length),
		chatgroups,
		all: chats.filter((c) => !c.chatgroupId),
		everything: chats
	};
}

// ── Sharing posts (file 04) ──

const POST_KIND = { post: 'post', offer: 'offer', need: 'need', testimony: 'testimony', event: 'event', project: 'project' };
/** A shared post as a chat shows it: who posted it, what kind, and the start of what it says */
async function postCards(q, ids) {
	const out = new Map();
	if (!ids.length) return out;
	const { rows } = await q.query(
		`select p.id, p.type, p.content, coalesce(a.display_name, o.name) as author_name
		 from posts p
		 left join accounts a on p.author_type = 'person' and a.id = p.author_id and a.deleted_at is null
		 left join organizations o on p.author_type <> 'person' and o.id = p.author_id and o.deleted_at is null
		 where p.id = any($1::uuid[]) and p.deleted_at is null`, [[...new Set(ids)]]);
	for (const r of rows) out.set(r.id, { id: r.id, kind: POST_KIND[r.type] ?? 'post', authorName: r.author_name ?? 'Member', snippet: r.content.slice(0, 280), href: `/p/${r.id}` });
	return out;
}

/**
 * Who I can share a post with: people (and pages) I support or have a one-to-one chat with, my chatgroups
 * with the people in them, and the group chats I'm in.
 */
export async function shareTargets(db, meId) {
	const { rows: people } = await db.query(
		`with mine as (
		   select m2.member_type as type, m2.member_id as id, c.last_message_at as last_at from chats c
		   join chat_members m1 on m1.chat_id = c.id and m1.member_type = 'person' and m1.member_id = $1
		   join chat_members m2 on m2.chat_id = c.id and not (m2.member_type = 'person' and m2.member_id = $1)
		   where c.kind = 'direct'
		   union all
		   select s.target_type, s.target_id, null from supports s where s.supporter_id = $1
		 )
		 select type, id, max(last_at) as last_at, bool_or(last_at is not null) as connected,
		        exists (select 1 from supports s where s.supporter_id = $1 and s.target_type = mine.type and s.target_id = mine.id) as supporting
		 from mine
		 where not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_type = mine.type and b.blocked_id = mine.id)
		 group by type, id`, [meId]);
	const who = await parties(db, people.map((p) => ({ type: p.type, id: p.id })));
	const list = people.map((p) => ({ ...who.get(key(p.type, p.id)), connected: p.connected, supporting: p.supporting, lastAt: p.last_at ? new Date(p.last_at).getTime() : 0 }))
		.filter((p) => p.name)
		.sort((a, b) => (b.supporting + b.connected) - (a.supporting + a.connected) || b.lastAt - a.lastAt || a.name.localeCompare(b.name))
		.map(({ zone, ...p }) => p);
	const { everything, chatgroups } = await chatList(db, meId);
	return {
		people: list,
		chatgroups: chatgroups.map((g) => ({ id: g.id, name: g.name, size: g.chats.filter((c) => c.kind !== 'notice' && !c.left).length })).filter((g) => g.size > 0),
		groupChats: everything.filter((c) => c.kind === 'group' && !c.left).map((c) => ({ id: c.id, name: c.title, size: Number(c.tag?.match(/\d+/)?.[0] ?? 0) }))
	};
}

/**
 * Share a post into Connect: to people (each in my one-to-one chat with them), to group chats (once, in
 * the group), and to chatgroups (to each of their chats). Each chat gets it once, with the note.
 * Returns how many chats it went to.
 */
export async function sharePost(db, { meId, postId, note = '', people = [], chatIds = [], chatgroupIds = [] }) {
	if (!UUID.test(String(postId))) throw new ChatError('post', 'That post is gone.');
	const cards = await postCards(db, [postId]);
	if (!cards.size) throw new ChatError('post', 'That post is gone.');
	const text = String(note ?? '').trim() ? cleanBody(note) : '';
	const chats = new Set();
	for (const p of people) chats.add(await openDirect(db, { meId, type: p.type, id: p.id }));
	for (const id of chatIds) {
		const me = await myRow(db, id, meId);
		if (me.kind !== 'group' || me.left_at) throw new ChatError('chat', 'You can’t send in that chat.');
		chats.add(id);
	}
	for (const g of chatgroupIds) {
		await myChatgroup(db, g, meId);
		const { rows } = await db.query(
			`select m.chat_id from chat_members m join chats c on c.id = m.chat_id
			 where m.member_type = 'person' and m.member_id = $1 and m.chatgroup_id = $2 and m.left_at is null and c.kind <> 'notice'`, [meId, g]);
		for (const r of rows) chats.add(r.chat_id);
	}
	if (!chats.size) throw new ChatError('nobody', 'Choose who to send it to.');
	for (const chatId of chats) await sendMessage(db, { chatId, senderId: meId, body: text, postId });
	return chats.size;
}
