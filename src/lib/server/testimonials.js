// Testimonials (Gherkin file 11): members vouch for people, churches and businesses. A testimonial may be
// marked favorable or unfavorable, gets replies, and can be pinned by the page's owner — as many as the
// owner's own Kingdom Pro plan allows (a church's or business's admin pins with their own plan). The
// writer can delete it any time; the owner can delete it once it's 6 months old.
import { textIsClean, blockedWordsInAll, filterMessage } from '../wordfilter.js';
import { photoUrl } from './profiles.js';
import { notify } from './tags.js';

export class TestimonialError extends Error {
	/** @param {string} code @param {string} message */
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

/** Pins each plan allows: Kingdom Free, Kingdom Pro ("basic"), Kingdom Pro+ ("pro") */
export const PIN_LIMIT = { free: 0, basic: 1, pro: 3 };
export const PLAN_LABEL = { free: 'Kingdom Free', basic: 'Kingdom Pro', pro: 'Kingdom Pro+' };
export const OWNER_DELETE_DAYS = 180;
export const TESTIMONIAL_TEXT = {
	posted: 'Testimonial posted!',
	removed: 'Testimonial removed',
	pinned: 'Testimonial pinned!',
	unpinned: 'Testimonial unpinned',
	replied: 'Reply posted',
	upgrade: 'Subscribe to Kingdom Pro to pin testimonials'
};
const TYPES = ['person', 'church', 'business'];

function clean(text, max, what) {
	const t = String(text ?? '').trim();
	if (!t) throw new TestimonialError('empty', `Write your ${what} first`);
	if (t.length > max) throw new TestimonialError('too_long', `Use up to ${max.toLocaleString('en-US')} characters`);
	if (!textIsClean(t)) throw new TestimonialError('filtered', filterMessage(blockedWordsInAll(t)));
	return t;
}

/** Does the target exist? Its name, for notices */
async function targetOf(q, { type, id }) {
	if (!TYPES.includes(type)) throw new TestimonialError('target', 'Testimonials go on profiles, churches and businesses');
	const r = type === 'person'
		? (await q.query(`select display_name as name from accounts where id = $1 and deleted_at is null`, [id])).rows[0]
		: (await q.query(`select name from organizations where id = $1 and kind = $2 and deleted_at is null`, [id, type])).rows[0];
	if (!r) throw new TestimonialError('target', 'That page no longer exists');
	return r;
}

/** Is this member the target's owner: the person, or one of the church's or business's admins? */
export async function ownsTarget(q, accountId, { type, id }) {
	if (type === 'person') return accountId === id;
	return (await q.query(`select 1 from org_roles where org_id = $1 and account_id = $2 and role = 'admin'`, [id, accountId])).rows.length > 0;
}

/** How many testimonials this member can pin on the target: 0 unless they own it, then their plan's number */
export async function pinLimitFor(q, accountId, target) {
	if (!(await ownsTarget(q, accountId, target))) return 0;
	const plan = (await q.query(`select plan from accounts where id = $1`, [accountId])).rows[0]?.plan ?? 'free';
	return PIN_LIMIT[plan] ?? 0;
}

export async function writeTestimonial(db, { authorId, target, content, sentiment = null }) {
	const t = clean(content, 2000, 'testimonial');
	if (sentiment !== null && !['favorable', 'unfavorable'].includes(sentiment)) throw new TestimonialError('sentiment', 'Pick favorable, unfavorable or neither');
	await targetOf(db, target);
	if (await ownsTarget(db, authorId, target)) throw new TestimonialError('own', target.type === 'person' ? "You can't leave a testimonial on your own profile" : "You can't leave a testimonial on a page you run");
	const { rows } = await db.query(
		`insert into testimonials (target_type, target_id, author_id, content, sentiment) values ($1, $2, $3, $4, $5) returning id`,
		[target.type, target.id, authorId, t, sentiment]);
	if (target.type === 'person') {
		await notify(db, { recipientId: target.id, kind: 'testimonial', actor: { type: 'person', id: authorId }, text: 'left a testimonial on your profile', snippet: t });
	}
	return { id: rows[0].id, message: TESTIMONIAL_TEXT.posted };
}

async function testimonial(q, id) {
	const r = (await q.query(`select * from testimonials where id = $1 and deleted_at is null`, [id])).rows[0];
	if (!r) throw new TestimonialError('gone', 'That testimonial was removed');
	return r;
}
const targetOfRow = (r) => ({ type: r.target_type, id: r.target_id });

export async function replyToTestimonial(db, { authorId, testimonialId, content }) {
	const t = clean(content, 1000, 'reply');
	const row = await testimonial(db, testimonialId);
	const { rows } = await db.query(`insert into testimonial_replies (testimonial_id, author_id, content) values ($1, $2, $3) returning id`, [testimonialId, authorId, t]);
	await notify(db, { recipientId: row.author_id, kind: 'reply', actor: { type: 'person', id: authorId }, text: 'replied to your testimonial', snippet: t });
	return { id: rows[0].id, message: TESTIMONIAL_TEXT.replied };
}

/** Can this member delete it now? The writer always; the owner once it's 6 months old. */
export async function canDelete(q, accountId, row, now = Date.now()) {
	if (row.author_id === accountId) return true;
	return now - new Date(row.created_at).getTime() >= OWNER_DELETE_DAYS * 86_400_000 && (await ownsTarget(q, accountId, targetOfRow(row)));
}

export async function deleteTestimonial(db, { actorId, testimonialId, now = Date.now() }) {
	const row = await testimonial(db, testimonialId);
	if (!(await canDelete(db, actorId, row, now))) {
		throw new TestimonialError('forbidden', (await ownsTarget(db, actorId, targetOfRow(row))) ? `You can delete testimonials on your page once they're ${OWNER_DELETE_DAYS / 30} months old` : 'Only its writer can delete this testimonial');
	}
	await db.query(`update testimonials set deleted_at = now(), pinned_at = null where id = $1`, [testimonialId]);
	return { message: TESTIMONIAL_TEXT.removed };
}

export async function pinTestimonial(db, { actorId, testimonialId }) {
	return db.transaction(async (q) => {
		const row = await testimonial(q, testimonialId);
		const target = targetOfRow(row);
		if (!(await ownsTarget(q, actorId, target))) throw new TestimonialError('forbidden', 'Only the page’s owner can pin testimonials');
		const limit = await pinLimitFor(q, actorId, target);
		if (limit === 0) throw new TestimonialError('upgrade', TESTIMONIAL_TEXT.upgrade);
		if (row.pinned_at) return { message: TESTIMONIAL_TEXT.pinned };
		// Lock the target's testimonials so two pins at once can't pass the limit together
		const pinned = (await q.query(
			`select id from testimonials where target_type = $1 and target_id = $2 and deleted_at is null and pinned_at is not null for update`, [target.type, target.id])).rows.length;
		if (pinned >= limit) throw new TestimonialError('full', `You can pin up to ${limit} ${limit === 1 ? 'testimonial' : 'testimonials'} — unpin one first`);
		await q.query(`update testimonials set pinned_at = now() where id = $1`, [testimonialId]);
		return { message: TESTIMONIAL_TEXT.pinned };
	});
}

export async function unpinTestimonial(db, { actorId, testimonialId }) {
	const row = await testimonial(db, testimonialId);
	if (!(await ownsTarget(db, actorId, targetOfRow(row)))) throw new TestimonialError('forbidden', 'Only the page’s owner can unpin testimonials');
	await db.query(`update testimonials set pinned_at = null where id = $1`, [testimonialId]);
	return { message: TESTIMONIAL_TEXT.unpinned };
}

/**
 * A target's testimonials for a viewer: pinned first (in the order they were pinned), then newest. Each
 * with its writer, replies and what the viewer may do. Testimonials by people the viewer blocked are left out.
 */
export async function testimonialsFor(db, { target, viewerId, now = Date.now() }) {
	const { rows } = await db.query(
		`select t.*, a.display_name as author_name, a.photo_version, h.handle as author_handle
		 from testimonials t join accounts a on a.id = t.author_id
		 left join handles h on h.owner_type = 'person' and h.owner_id = t.author_id
		 where t.target_type = $1 and t.target_id = $2 and t.deleted_at is null
		   and not exists (select 1 from blocks b where b.blocker_id = $3 and b.blocked_type = 'person' and b.blocked_id = t.author_id)
		 order by t.pinned_at asc nulls last, t.created_at desc`, [target.type, target.id, viewerId]);
	const ids = rows.map((r) => r.id);
	const replies = ids.length ? (await db.query(
		`select r.id, r.testimonial_id, r.content, r.created_at, a.display_name as name, h.handle
		 from testimonial_replies r join accounts a on a.id = r.author_id
		 left join handles h on h.owner_type = 'person' and h.owner_id = r.author_id
		 where r.testimonial_id = any($1::uuid[])
		   and not exists (select 1 from blocks b where b.blocker_id = $2 and b.blocked_type = 'person' and b.blocked_id = r.author_id)
		 order by r.created_at`, [ids, viewerId])).rows : [];
	const isOwner = await ownsTarget(db, viewerId, target);
	const limit = isOwner ? await pinLimitFor(db, viewerId, target) : 0;
	const list = rows.map((r) => {
		const age = now - new Date(r.created_at).getTime();
		const mine = r.author_id === viewerId;
		return {
			id: r.id, content: r.content, sentiment: r.sentiment, pinned: !!r.pinned_at, createdAt: r.created_at,
			author: { id: r.author_id, name: r.author_name, handle: r.author_handle, photo: photoUrl(r.author_id, r.photo_version) },
			mine, canDelete: mine || (isOwner && age >= OWNER_DELETE_DAYS * 86_400_000),
			ownerCanDeleteIn: mine ? null : Math.max(0, OWNER_DELETE_DAYS - Math.floor(age / 86_400_000)),
			replies: replies.filter((x) => x.testimonial_id === r.id).map((x) => ({ id: x.id, content: x.content, createdAt: x.created_at, name: x.name, handle: x.handle }))
		};
	});
	const pinned = list.filter((t) => t.pinned).length;
	return { list, isOwner, limit, pinned, canWrite: !isOwner };
}
