// The home feed (Gherkin file 03)
import { fail } from '@sveltejs/kit';
import { createPost, deletePost, feed, markFulfilled, PostError } from '#lib/server/posts.js';
import { LedgerError, balancesFor } from '#lib/server/ledger.js';
import { moneyMessage } from '#lib/server/money.js';
import { loveAction } from '#lib/server/love-action.js';
import { addComment, deleteComment, giftComment, giftSent, CommentError } from '#lib/server/comments.js';
import { actingAs, spendingAs } from '#lib/server/acting.js';
import { coupleOption } from '#lib/server/marriages.js';
import { rsvp, setRsvpList, backProject, pledgeProject, EventError } from '#lib/server/events.js';
import { parseEntry } from '#lib/units.js';
import { UNIT_TOKEN, GOING, RSVP_PUBLIC, RSVP_PRIVATE, backedMessage, pledgedMessage, unitName } from '#lib/projects.js';
import { PrayerError, prayFor, removePrayer, sharePrayer, todayRow } from '#lib/server/today.js';
import { photoUrl } from '#lib/server/profiles.js';
import { FULFILLED_NOTE, PHOTO_MAX, PHOTO_TOO_BIG, POST_DELETED } from '#lib/feed-rules.js';
import { boostPost, cancelBoost, cancelCampaign } from '#lib/server/ads.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const q = url.searchParams;
	const view = await feed(locals.db, { viewerId: locals.user.id, tab: q.get('tab') || 'foryou', sort: q.get('sort'), filter: q.get('filter') || 'all' });
	const b = await balancesFor(locals.db, 'person', locals.user.id);
	const pv = (await locals.db.query(`select photo_version from accounts where id = $1`, [locals.user.id])).rows[0]?.photo_version ?? 0;
	return {
		...view, trugv: b.TRUG.main.amount, couple: await coupleOption(locals.db, locals.user.id),
		today: await todayRow(locals.db, { viewerId: locals.user.id }), me: { name: locals.user.name, photo: photoUrl(locals.user.id, pv) }
	};
}

const whole = (v) => { const s = String(v ?? '').replace(/[,\s]/g, ''); return /^\d+$/.test(s) ? BigInt(s) : null; };

/** @type {import('./$types').Actions} */
/** Prayer requests from the Today row (file 11) */
const prayerAction = (name, fn) => async ({ request, locals }) => {
	const f = await request.formData();
	try {
		return { action: name, ...(await fn(locals, f)) };
	} catch (e) {
		if (e instanceof PrayerError) return fail(400, { action: name, error: e.message });
		throw e;
	}
};

/** A boost or campaign action: money mistakes come back as the Boost window's message (file 18) */
async function adAction(name, run) {
	try {
		return { action: name, message: (await run()).message };
	} catch (e) {
		if (e instanceof LedgerError) return fail(400, { action: name, error: e.code === 'insufficient_funds' ? '⚠ Not enough TRUgv' : e.message });
		throw e;
	}
}

export const actions = {
	boost: async (event) => {
		const f = await event.request.formData();
		const payer = await spendingAs(event);
		return adAction('boost', () => boostPost(event.locals.db, { actorId: event.locals.user.id, postId: String(f.get('postId') || ''), budget: String(f.get('budget') || ''), bid: String(f.get('bid') || ''), payer }));
	},
	cancelBoost: async ({ request, locals }) => {
		const f = await request.formData();
		const bid = String(f.get('bid') || '');
		return adAction('cancelBoost', () => cancelBoost(locals.db, { actorId: locals.user.id, postId: String(f.get('postId') || ''), bid: /^\d+$/.test(bid) ? bid : null }));
	},
	cancelCampaign: async ({ request, locals }) => {
		const f = await request.formData();
		return adAction('cancelCampaign', () => cancelCampaign(locals.db, { actorId: locals.user.id, campaignId: String(f.get('campaignId') || '') }));
	},
	prayer: prayerAction('prayer', (locals, f) => sharePrayer(locals.db, { authorId: locals.user.id, text: String(f.get('text') || ''), anonymous: f.get('anonymous') === 'on' })),
	pray: prayerAction('pray', (locals, f) => prayFor(locals.db, { actorId: locals.user.id, requestId: String(f.get('requestId') || '') })),
	unpray: prayerAction('unpray', (locals, f) => removePrayer(locals.db, { actorId: locals.user.id, requestId: String(f.get('requestId') || '') })),
	post: async ({ request, locals }) => {
		const f = await request.formData();
		const content = String(f.get('content') || '');
		const type = String(f.get('type') || 'post');
		const file = f.get('photo');
		let photo = null;
		if (file && typeof file === 'object' && file.size > 0) {
			if (file.size >= PHOTO_MAX) return fail(400, { action: 'post', content, type, error: PHOTO_TOO_BIG });
			photo = new Uint8Array(await file.arrayBuffer());
		}
		let boost = null;
		if (f.get('boost') === 'on') {
			const budget = whole(f.get('budget')), bid = whole(f.get('bid'));
			if (!budget || !bid) return fail(400, { action: 'post', content, type, error: 'Enter a boost budget and a price per view' });
			boost = { budget, bid };
		}
		const field = (k) => String(f.get(k) ?? '');
		const event = type === 'event'
			? { title: field('eventTitle'), date: field('eventDate'), start: field('eventStart'), end: field('eventEnd'), venue: field('venue'), address: field('address'), capacity: field('capacity') || null }
			: null;
		const project = type === 'project' ? { title: field('projectTitle'), goal: field('goal'), currency: field('currency') } : null;
		try {
			await createPost(locals.db, { actorId: locals.user.id, couple: f.get('postAs') === 'couple', type, content, photo, boost, event, project });
		} catch (e) {
			if (e instanceof PostError || e instanceof EventError) return fail(400, { action: 'post', content, type, error: e.message });
			if (e instanceof LedgerError) return fail(400, { action: 'post', content, type, error: e.code === 'insufficient_funds' ? '⚠ Exceeds balance' : moneyMessage(e, 'TRUG') });
			throw e;
		}
		return { action: 'post', posted: true };
	},
	delete: async ({ request, locals }) => {
		const f = await request.formData();
		try {
			await deletePost(locals.db, { postId: String(f.get('postId') || ''), actorId: locals.user.id });
		} catch (e) {
			if (e instanceof PostError) return fail(400, { action: 'delete', error: e.message });
			throw e;
		}
		return { action: 'delete', message: POST_DELETED };
	},
	fulfill: async ({ request, locals }) => {
		const f = await request.formData();
		const on = f.get('on') === 'true';
		try {
			await markFulfilled(locals.db, { postId: String(f.get('postId') || ''), actorId: locals.user.id, on });
		} catch (e) {
			if (e instanceof PostError) return fail(400, { action: 'fulfill', error: e.message });
			throw e;
		}
		return { action: 'fulfill', message: on ? FULFILLED_NOTE : 'Marked as still needed.' };
	},
	love: loveAction,

	// ── Events and projects (file 05) ──
	rsvp: async ({ request, locals }) => {
		const postId = String((await request.formData()).get('postId') || '');
		try {
			await rsvp(locals.db, { actorId: locals.user.id, postId });
		} catch (e) {
			if (e instanceof EventError) return fail(400, { action: 'rsvp', postId, error: e.message });
			throw e;
		}
		return { action: 'rsvp', postId, message: GOING };
	},
	rsvpList: async ({ request, locals }) => {
		const f = await request.formData();
		const postId = String(f.get('postId') || '');
		try {
			const on = await setRsvpList(locals.db, { actorId: locals.user.id, postId, isPublic: f.get('public') === 'true' });
			return { action: 'rsvpList', postId, message: on ? RSVP_PUBLIC : RSVP_PRIVATE };
		} catch (e) {
			if (e instanceof EventError) return fail(400, { action: 'rsvpList', postId, error: e.message });
			throw e;
		}
	},
	back: async (event) => {
		const { request, locals } = event;
		const f = await request.formData();
		const postId = String(f.get('postId') || ''), unit = String(f.get('unit') || '');
		const token = UNIT_TOKEN[unit];
		const amount = token ? parseEntry(token, String(f.get('amount') || '')) : null;
		if (!amount) return fail(400, { action: 'back', postId, error: token === 'TRUC' ? 'Only whole TRUcys can be given' : 'Enter an amount above zero' });
		const spend = await spendingAs(event);
		try {
			await backProject(locals.db, { actorId: locals.user.id, from: { type: spend.type, id: spend.id }, postId, unit, amount, idempotencyKey: String(f.get('key') || '') || null });
		} catch (e) {
			if (e instanceof EventError) return fail(400, { action: 'back', postId, error: e.message });
			if (e instanceof LedgerError) return fail(400, { action: 'back', postId, error: `⚠ ${moneyMessage(e, token).replace(/in your wallet$/, spend.type === 'person' ? 'in your wallet' : `in ${spend.name}`)}` });
			throw e;
		}
		return { action: 'back', postId, message: backedMessage(unit, amount) };
	},
	pledge: async ({ request, locals }) => {
		const f = await request.formData();
		const postId = String(f.get('postId') || '');
		const dollars = whole(f.get('dollars'));
		if (!dollars || f.get('promise') !== 'on') return fail(400, { action: 'pledge', postId, error: `Tick “I will send” to confirm your ${unitName('usd')} pledge` });
		try {
			await pledgeProject(locals.db, { actorId: locals.user.id, postId, dollars });
		} catch (e) {
			if (e instanceof EventError) return fail(400, { action: 'pledge', postId, error: e.message });
			throw e;
		}
		return { action: 'pledge', postId, message: pledgedMessage(dollars) };
	},

	// ── Comments (file 04): posted from any page that shows posts ──
	comment: async (event) => {
		const { request, locals } = event;
		const f = await request.formData();
		const postId = String(f.get('postId') || ''), parentId = String(f.get('parentId') || '') || null;
		try {
			await addComment(locals.db, { actorId: locals.user.id, as: await actingAs(event), postId, parentId, body: String(f.get('body') || '') });
		} catch (e) {
			if (e instanceof CommentError) return fail(400, { action: 'comment', postId, error: e.message });
			throw e;
		}
		return { action: 'comment', postId, commented: true };
	},
	deleteComment: async ({ request, locals }) => {
		const f = await request.formData();
		try {
			await deleteComment(locals.db, { actorId: locals.user.id, commentId: String(f.get('commentId') || '') });
		} catch (e) {
			if (e instanceof CommentError) return fail(400, { action: 'deleteComment', error: e.message });
			throw e;
		}
		return { action: 'deleteComment', message: 'Comment deleted.' };
	},
	gift: async ({ request, locals }) => {
		const f = await request.formData();
		const amount = whole(f.get('amount'));
		if (!amount) return fail(400, { action: 'gift', error: 'Pick an amount' });
		try {
			const r = await giftComment(locals.db, { actorId: locals.user.id, commentId: String(f.get('commentId') || ''), amount });
			return { action: 'gift', message: giftSent(amount, r.firstName) };
		} catch (e) {
			if (e instanceof CommentError) return fail(400, { action: 'gift', error: e.message });
			if (e instanceof LedgerError) return fail(400, { action: 'gift', error: `⚠ ${moneyMessage(e, 'TRUG')}` });
			throw e;
		}
	}
};
