// Married couples (Gherkin file 08): linking two profiles once both agree, couple Connect, and the
// names a couple's chat and posts carry. A request waits until the other person confirms; each person
// is in at most one marriage (pending or linked), which marriage_spouses enforces.
import { photoUrl } from './profiles.js';
import { notify } from './tags.js';
import { ROLES, MARRIAGE_TEXT, coupleChatName, couplePostName, firstName } from '../marriage.js';

export class MarriageError extends Error {
	constructor(code, message) { super(message); this.code = code; }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function personRow(q, id) {
	if (!UUID.test(String(id))) return null;
	const r = (await q.query(
		`select a.id, a.display_name as name, a.photo_version, h.handle from accounts a
		 left join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where a.id = $1 and a.deleted_at is null`, [id])).rows[0];
	return r ? { id: r.id, name: r.name, handle: r.handle, photo: photoUrl(r.id, r.photo_version) } : null;
}

async function iBlocked(q, meId, otherId) {
	return (await q.query(`select 1 from blocks where blocker_id = $1 and blocked_type = 'person' and blocked_id = $2`, [meId, otherId])).rowCount > 0;
}

async function rowFor(q, accountId, lock = false) {
	return (await q.query(
		`select m.* from marriage_spouses s join marriages m on m.id = s.marriage_id where s.account_id = $1 ${lock ? 'for update of m' : ''}`,
		[accountId])).rows[0] ?? null;
}

/**
 * My marriage as I see it, or null: { id, status, coupleConnect, myRole, iRequested, spouse, husband, wife,
 * chatName, postName }
 */
export async function marriageOf(db, meId) {
	const m = await rowFor(db, meId);
	if (!m) return null;
	const [husband, wife] = await Promise.all([personRow(db, m.husband_id), personRow(db, m.wife_id)]);
	return {
		id: m.id, status: m.status, linked: m.status === 'linked', coupleConnect: m.couple_connect,
		myRole: m.husband_id === meId ? 'husband' : 'wife', iRequested: m.requested_by === meId,
		spouse: m.husband_id === meId ? wife : husband, husband, wife,
		announce: m.status === 'linked' && m.requested_by === meId && !m.announced,
		chatName: coupleChatName(husband, wife), postName: couplePostName(husband, wife)
	};
}

/** The requester has now been told that the other person confirmed */
export async function markAnnounced(db, { meId, marriageId }) {
	await db.query(`update marriages set announced = true where id = $1 and requested_by = $2`, [marriageId, meId]);
}

/** People to pick as a spouse: by name or .tru name, never me or anyone I've blocked */
export async function searchSpouse(db, { meId, text, limit = 12 }) {
	const t = String(text || '').trim().toLowerCase().replace(/^@/, '').replace(/\.tru$/, '');
	if (!t) return [];
	const like = `%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
	const { rows } = await db.query(
		`select a.id, a.display_name as name, a.photo_version, h.handle,
		        exists (select 1 from marriage_spouses s where s.account_id = a.id) as taken
		 from accounts a join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where a.deleted_at is null and a.id <> $2
		   and not exists (select 1 from blocks b where b.blocker_id = $2 and b.blocked_type = 'person' and b.blocked_id = a.id)
		   and (lower(a.display_name) like $1 or h.handle like $1)
		 order by lower(a.display_name) = $3 desc, a.display_name limit $4`, [like, meId, t, limit]);
	return rows.map((r) => ({ id: r.id, name: r.name, handle: r.handle, photo: photoUrl(r.id, r.photo_version), taken: r.taken }));
}

/** Ask someone to link profiles as married; I say whether I'm the husband or the wife */
export async function requestMarriage(db, { meId, spouseId, role }) {
	if (!ROLES.includes(role)) throw new MarriageError('role', 'Choose husband or wife');
	if (spouseId === meId) throw new MarriageError('self', 'Choose your spouse');
	const spouse = await personRow(db, spouseId);
	if (!spouse) throw new MarriageError('who', 'Choose your spouse');
	if (await iBlocked(db, meId, spouse.id)) throw new MarriageError('blocked', MARRIAGE_TEXT.blocked);
	return db.transaction(async (tx) => {
		if (await rowFor(tx, meId)) throw new MarriageError('mine', 'You already have a marriage link. Unlink or cancel it first');
		if (await rowFor(tx, spouse.id)) throw new MarriageError('taken', MARRIAGE_TEXT.taken(spouse.name));
		const [h, w] = role === 'husband' ? [meId, spouse.id] : [spouse.id, meId];
		const id = (await tx.query(
			`insert into marriages (husband_id, wife_id, requested_by) values ($1, $2, $3) returning id`, [h, w, meId])).rows[0].id;
		// Someone else may have linked either of us a moment ago: the primary key turns that away
		try {
			await tx.query(`insert into marriage_spouses (account_id, marriage_id) values ($1, $3), ($2, $3)`, [meId, spouse.id, id]);
		} catch (e) {
			if (e.code === '23505') throw new MarriageError('taken', MARRIAGE_TEXT.taken(spouse.name));
			throw e;
		}
		await notify(tx, { recipientId: spouse.id, kind: 'marriage', actor: { type: 'person', id: meId }, text: 'wants to link your profiles as married' });
		return { marriageId: id, message: MARRIAGE_TEXT.sent(spouse.name) };
	});
}

/** The other person confirms my request (only they can) */
export async function confirmMarriage(db, { meId }) {
	return db.transaction(async (tx) => {
		const m = await rowFor(tx, meId, true);
		if (!m || m.status !== 'pending' || m.requested_by === meId) throw new MarriageError('none', 'There’s no marriage request to confirm');
		await tx.query(`update marriages set status = 'linked', linked_at = now() where id = $1`, [m.id]);
		await notify(tx, { recipientId: m.requested_by, kind: 'marriage', actor: { type: 'person', id: meId }, text: 'confirmed your marriage link' });
		const other = await personRow(tx, m.requested_by);
		return { marriageId: m.id, message: `💍 You and ${firstName(other?.name)} are linked as married` };
	});
}

/** Cancel my request, or decline one sent to me: nothing is linked */
export async function endRequest(db, { meId }) {
	const m = await rowFor(db, meId);
	if (!m || m.status !== 'pending') throw new MarriageError('none', 'There’s no marriage request');
	await db.query(`delete from marriages where id = $1`, [m.id]);
	return { message: m.requested_by === meId ? MARRIAGE_TEXT.cancelled : MARRIAGE_TEXT.declined };
}

/** Either spouse can unlink: "Married to" comes off both profiles and couple Connect stops */
export async function unlinkMarriage(db, { meId }) {
	const m = await rowFor(db, meId);
	if (!m || m.status !== 'linked') throw new MarriageError('none', 'You’re not linked to a spouse');
	await db.query(`delete from marriages where id = $1`, [m.id]);
	return { message: MARRIAGE_TEXT.unlinked };
}

/** Both spouses share this setting */
export async function setCoupleConnect(db, { meId, on }) {
	const m = await rowFor(db, meId);
	if (!m || m.status !== 'linked') throw new MarriageError('none', 'You’re not linked to a spouse');
	await db.query(`update marriages set couple_connect = $2 where id = $1`, [m.id, !!on]);
	return { message: on ? MARRIAGE_TEXT.coupleOn : MARRIAGE_TEXT.coupleOff };
}

/** The linked marriages of these people, by person id: { id, husbandId, wifeId, coupleConnect } */
export async function linkedMarriages(db, personIds) {
	const ids = [...new Set(personIds)].filter((id) => UUID.test(String(id)));
	const out = new Map();
	if (!ids.length) return out;
	const { rows } = await db.query(
		`select s.account_id, m.id, m.husband_id, m.wife_id, m.couple_connect from marriage_spouses s
		 join marriages m on m.id = s.marriage_id and m.status = 'linked' where s.account_id = any($1::uuid[])`, [ids]);
	for (const r of rows) out.set(r.account_id, { id: r.id, husbandId: r.husband_id, wifeId: r.wife_id, coupleConnect: r.couple_connect });
	return out;
}

/**
 * Who "Connect" on this person's profile reaches when couple Connect is on: both spouses, husband first.
 * Null when it's off, when I'm one of them, or when I've blocked either spouse (they're never brought in).
 */
export async function coupleTarget(db, { meId, personId }) {
	const m = (await linkedMarriages(db, [personId])).get(personId);
	if (!m || !m.coupleConnect || m.husbandId === meId || m.wifeId === meId) return null;
	if (await iBlocked(db, meId, m.husbandId) || await iBlocked(db, meId, m.wifeId)) return null;
	const [husband, wife] = await Promise.all([personRow(db, m.husbandId), personRow(db, m.wifeId)]);
	if (!husband || !wife) return null;
	return { marriageId: m.id, husband, wife, name: coupleChatName(husband, wife) };
}

/** Open (or reopen) my group chat with a couple: one per member per marriage, named "Marcus & Rachel" */
export async function openCoupleChat(db, { meId, target }) {
	const coupleKey = `${target.marriageId}|${meId}`;
	return db.transaction(async (tx) => {
		const have = (await tx.query(`select id from chats where couple_key = $1`, [coupleKey])).rows[0];
		const members = [meId, target.husband.id, target.wife.id];
		const chatId = have?.id ?? (await tx.query(
			`insert into chats (kind, name, created_by, couple_key) values ('group', $1, $2, $3) returning id`,
			[target.name, meId, coupleKey])).rows[0].id;
		for (const id of members) {
			await tx.query(
				`insert into chat_members (chat_id, member_type, member_id) values ($1, 'person', $2)
				 on conflict (chat_id, member_type, member_id) do update set removed_at = null`, [chatId, id]);
		}
		if (!have) {
			await tx.query(`insert into messages (chat_id, kind, event) values ($1, 'note', $2)`,
				[chatId, JSON.stringify({ type: 'started', by: meId, name: target.name, members: [target.husband.id, target.wife.id] })]);
			await tx.query(`update chats set last_message_at = now() where id = $1`, [chatId]);
		}
		return chatId;
	});
}

/** "Post as" in New Post: the couple's signature, or null if I'm not linked */
export async function coupleOption(db, meId) {
	const m = await marriageOf(db, meId);
	return m?.linked ? { name: m.postName, husbandFirst: firstName(m.husband?.name) } : null;
}
