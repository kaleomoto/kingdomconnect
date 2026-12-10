// Blocking (files 02, 23) and reports of time or money fraud (files 02, 20)

export class SafetyError extends Error {
	constructor(code, message) { super(message); this.code = code; }
}

const KINDS = ['person', 'church', 'business'];

/** The account a .tru name belongs to: { type, id, name, handle } or null */
export async function accountByHandle(db, handle) {
	const { rows } = await db.query(
		`select h.owner_type as type, h.owner_id as id, h.handle, coalesce(a.display_name, o.name) as name
		 from handles h
		 left join accounts a on h.owner_type = 'person' and a.id = h.owner_id and a.deleted_at is null
		 left join organizations o on h.owner_type in ('church', 'business') and o.id = h.owner_id and o.deleted_at is null
		 where h.handle = $1 and coalesce(a.display_name, o.name) is not null`, [String(handle || '').toLowerCase()]);
	return rows[0] ?? null;
}

export async function block(db, { meId, type, id }) {
	if (!KINDS.includes(type)) throw new SafetyError('type', 'That can’t be blocked');
	if (type === 'person' && id === meId) throw new SafetyError('self', 'You can’t block yourself');
	await db.query(`insert into blocks (blocker_id, blocked_type, blocked_id) values ($1, $2, $3) on conflict do nothing`, [meId, type, id]);
}

export async function unblock(db, { meId, type, id }) {
	await db.query(`delete from blocks where blocker_id = $1 and blocked_type = $2 and blocked_id = $3`, [meId, type, id]);
}

export async function isBlocked(db, { meId, type, id }) {
	return (await db.query(`select 1 from blocks where blocker_id = $1 and blocked_type = $2 and blocked_id = $3`, [meId, type, id])).rows.length > 0;
}

export async function blockCount(db, meId) {
	return (await db.query(`select count(*)::int as n from blocks where blocker_id = $1`, [meId])).rows[0].n;
}

/** Everyone I've blocked, newest first, with what kind of account each is */
export async function blockedList(db, meId) {
	const { rows } = await db.query(
		`select b.blocked_type as type, b.blocked_id as id, coalesce(a.display_name, o.name, 'Deleted account') as name, h.handle,
		        a.photo_version
		 from blocks b
		 left join accounts a on b.blocked_type = 'person' and a.id = b.blocked_id
		 left join organizations o on b.blocked_type <> 'person' and o.id = b.blocked_id
		 left join handles h on h.owner_type = b.blocked_type and h.owner_id = b.blocked_id
		 where b.blocker_id = $1 order by b.created_at desc`, [meId]);
	return rows.map((r) => ({ type: r.type, id: r.id, name: r.name, handle: r.handle, photo: r.photo_version > 0 ? `/photo/${r.id}?v=${r.photo_version}` : null }));
}

/** A set of "type:id" keys I've blocked, for filtering lists in code */
export async function blockedKeys(db, meId) {
	const { rows } = await db.query(`select blocked_type, blocked_id from blocks where blocker_id = $1`, [meId]);
	return new Set(rows.map((r) => `${r.blocked_type}:${r.blocked_id}`));
}

// ── Reporting time or money fraud ──

export const FRAUD_REASONS = [
	{ id: 'time', label: '⏱ Logged time they didn’t work' },
	{ id: 'job', label: '🎭 Claimed a job they don’t really do' },
	{ id: 'witness', label: '🤝 Fake or friendly witnessing' },
	{ id: 'payment', label: '💸 Took payment and didn’t deliver' },
	{ id: 'other', label: '⚠️ Other money concern' }
];
export const REPORT_SENT = '🚩 Report sent to the review team. Thank you for looking out for the community.';

export async function reportFraud(db, { reporterId, subjectId, reason, details }) {
	if (reporterId === subjectId) throw new SafetyError('self', 'You can’t report yourself');
	if (!FRAUD_REASONS.some((r) => r.id === reason)) throw new SafetyError('reason', 'Pick what happened');
	const text = String(details || '').trim();
	if (!text) throw new SafetyError('details', 'Add some details: when, what, and how you know');
	if (text.length > 2000) throw new SafetyError('details', 'Details can be up to 2,000 characters');
	const open = await db.query(`select 1 from fraud_reports where reporter_id = $1 and subject_id = $2 and status = 'open'`, [reporterId, subjectId]);
	if (open.rows.length) throw new SafetyError('open', 'You already have an open report about them — the team will review it');
	try {
		const { rows } = await db.query(
			`insert into fraud_reports (reporter_id, subject_id, reason, details) values ($1, $2, $3, $4) returning id`,
			[reporterId, subjectId, reason, text]);
		return rows[0].id;
	} catch (e) {
		// Two reports sent at the same moment: the one-open-report index turns the second away
		if (e?.code === '23505') throw new SafetyError('open', 'You already have an open report about them — the team will review it');
		throw e;
	}
}
