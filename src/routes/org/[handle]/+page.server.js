// A church's or business's page. Churches (Gherkin file 09) have tabs for their feed, offers, needs,
// members, wallet and admin, plus joining, claims, going live, donations and recovery. Businesses
// (file 10) have a feed, a storefront, orders, their team and their wallet.
import { error, fail, redirect } from '@sveltejs/kit';
import { resolveHandle } from '#lib/server/accounts.js';
import { createPost, listFeed, PostError } from '#lib/server/posts.js';
import { loveAction } from '#lib/server/love-action.js';
import { spendingAs } from '#lib/server/acting.js';
import { LedgerError } from '#lib/server/ledger.js';
import { moneyMessage, send, withdrawFromOrg } from '#lib/server/money.js';
import { setOrgRole, AccountError } from '#lib/server/accounts.js';
import {
	ChurchError, CHURCH_TEXT, addService, churchPage, claimChurch, deleteChurch, donate, endLive, goLive, joinChurch, leaveChurch,
	petitionRecovery, removeService, restoreChurch, saveChurchItems, testimoniesFor
} from '#lib/server/churches.js';
import { parseEntry } from '#lib/units.js';
import { testimonialsFor } from '#lib/server/testimonials.js';
import { testimonialActions } from '#lib/server/testimonial-actions.js';
import {
	StoreError, acceptDelivery, addItem, businessOrders, businessPage, buyItem, confirmPayment, deleteItem, disputeOrder, markPaid,
	myOrders, parsePrices, storeItems, updateItem
} from '#lib/server/storefronts.js';

async function deletedChurch(db, handle) {
	const r = (await db.query(
		`select h.handle, o.id, o.name from handles h join organizations o on o.id = h.owner_id and o.kind = 'church' and o.deleted_at is not null
		 where h.owner_type = 'church' and h.handle = $1`, [String(handle || '').toLowerCase()])).rows[0];
	return r ? { handle: r.handle, ownerType: 'church', ownerId: r.id, name: r.name } : null;
}

const TABS = ['feed', 'offers', 'needs', 'members', 'wallet', 'admin'];
const BIZ_TABS = ['store', 'feed', 'orders', 'testimonials', 'team', 'wallet'];

async function whoIs(locals, handle) {
	// A deleted church's handle still opens its page for its admins (to petition) and Kingdom Connect admins
	const who = (await resolveHandle(locals.db, handle)) ?? (await deletedChurch(locals.db, handle));
	if (!who) error(404, 'No one has that .tru name');
	if (who.ownerType === 'person') redirect(307, `/u/${who.handle}`);
	if (!['church', 'business'].includes(who.ownerType)) error(404, 'No one has that .tru name');
	return who;
}

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
	const { params, locals, url } = event;
	const who = await whoIs(locals, params.handle);
	if (who.ownerType === 'business') {
		const biz = await businessPage(locals.db, { orgId: who.ownerId, viewerId: locals.user.id });
		if (!biz) error(404, 'No one has that .tru name');
		const tab = BIZ_TABS.includes(url.searchParams.get('tab') ?? '') ? url.searchParams.get('tab') : 'store';
		return {
			org: { type: 'business', name: biz.name, handle: biz.handle }, church: null, biz, tab,
			posts: tab === 'feed' ? await listFeed(locals.db, { viewerId: locals.user.id, authorId: who.ownerId, limit: 50 }) : [],
			items: tab === 'store' ? await storeItems(locals.db, who.ownerId) : [],
			mine: tab === 'orders' || tab === 'store' ? await myOrders(locals.db, { buyerId: locals.user.id, orgId: who.ownerId }) : [],
			sales: tab === 'orders' && biz.canSpend ? await businessOrders(locals.db, { orgId: who.ownerId }) : [],
			testimonialList: tab === 'testimonials' ? await testimonialsFor(locals.db, { target: { type: 'business', id: who.ownerId }, viewerId: locals.user.id }) : null,
			spend: await spendingAs(event)
		};
	}
	const church = await churchPage(locals.db, { orgId: who.ownerId, viewerId: locals.user.id });
	if (!church) error(404, 'No one has that .tru name');
	// A deleted church is gone for everyone but its admins (who can petition) and Kingdom Connect admins
	if (church.deleted && !church.isAdmin && !church.isStaff) error(404, 'This church page was removed');
	let tab = TABS.includes(url.searchParams.get('tab') ?? '') ? url.searchParams.get('tab') : 'feed';
	if (tab === 'admin' && !church.canEdit) tab = 'feed';
	const testimonyIds = await testimoniesFor(locals.db, church.handle);
	return {
		org: { type: 'church', name: church.name, handle: church.handle }, church, tab,
		posts: tab === 'feed' ? await listFeed(locals.db, { viewerId: locals.user.id, authorId: who.ownerId, limit: 50 }) : [],
		testimonies: testimonyIds.length ? await listFeed(locals.db, { viewerId: locals.user.id, postIds: testimonyIds }) : [],
		testimonialList: church.deleted ? null : await testimonialsFor(locals.db, { target: { type: 'church', id: who.ownerId }, viewerId: locals.user.id }),
		spend: await spendingAs(event)
	};
}

const TOKEN_OF = { TRUgv: 'TRUG', TRUtyu: 'TRUT', TRUcys: 'TRUC', TRUG: 'TRUG', TRUT: 'TRUT', TRUC: 'TRUC' };

/** Each church action: find the church, run, answer with its words or the reason it was refused */
const churchAction = (name, fn) => async (event) => {
	const who = await whoIs(event.locals, event.params.handle);
	const f = await event.request.formData();
	try {
		const r = await fn({ event, f, orgId: who.ownerId, kind: who.ownerType, db: event.locals.db, meId: event.locals.user.id });
		return { action: name, message: r?.message ?? null };
	} catch (e) {
		if (e instanceof ChurchError || e instanceof StoreError || e instanceof PostError || e instanceof AccountError) return fail(400, { action: name, error: e.message });
		if (e instanceof LedgerError) return fail(400, { action: name, error: e.code === 'insufficient_funds' && !/^(Not enough|Insufficient)/.test(e.message) ? moneyMessage(e, TOKEN_OF[String(f.get('token'))] || 'TRUG') : e.message });
		throw e;
	}
};
const amountOf = (f) => {
	const token = TOKEN_OF[String(f.get('token') || 'TRUgv')];
	const amount = token ? parseEntry(token, f.get('amount')) : null;
	if (!token || !amount) throw new ChurchError('amount', 'Enter an amount above zero');
	return { token, amount };
};

/** @type {import('./$types').Actions} */
export const actions = {
	love: loveAction,
	...testimonialActions(async ({ locals, params }) => { const who = await whoIs(locals, params.handle); return { type: who.ownerType, id: who.ownerId }; }),
	join: churchAction('join', ({ db, meId, orgId }) => joinChurch(db, { meId, orgId })),
	leave: churchAction('leave', ({ db, meId, orgId }) => leaveChurch(db, { meId, orgId })),
	claim: churchAction('claim', ({ db, meId, orgId, f }) => claimChurch(db, { meId, orgId, website: String(f.get('website') || '') })),
	golive: churchAction('golive', ({ db, meId, orgId, f }) => goLive(db, { actorId: meId, orgId, streamUrl: String(f.get('streamUrl') || '') })),
	endlive: churchAction('endlive', ({ db, meId, orgId }) => endLive(db, { actorId: meId, orgId })),
	post: churchAction('post', async ({ db, meId, orgId, kind, f }) => {
		await createPost(db, { actorId: meId, as: { type: kind, id: orgId }, type: String(f.get('type') || 'post'), content: String(f.get('content') || '') });
		return { message: `✅ Posted as the ${kind}!` };
	}),
	items: churchAction('items', ({ db, meId, orgId, f }) => {
		const list = (k) => String(f.get(k) || '').split(/[\n,]/);
		return saveChurchItems(db, { actorId: meId, orgId, offers: list('offers'), needs: list('needs') });
	}),
	service: churchAction('service', async ({ db, meId, orgId, f }) => {
		const min = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
		await addService(db, { actorId: meId, orgId, day: f.get('day'), startsAt: min(f.get('start')), endsAt: min(f.get('end')), name: String(f.get('name') || '') });
		return { message: '✓ Service added' };
	}),
	unservice: churchAction('unservice', async ({ db, meId, orgId, f }) => {
		await removeService(db, { actorId: meId, orgId, serviceId: String(f.get('serviceId') || '') });
		return { message: 'Service removed' };
	}),
	role: churchAction('role', async ({ db, meId, orgId, kind, f }) => {
		const who = await resolveHandle(db, String(f.get('handle') || '').trim().replace(/^@/, '').replace(/\.tru$/, ''));
		if (!who || who.ownerType !== 'person') throw new ChurchError('who', 'No member has that .tru name');
		const role = String(f.get('role') || '');
		if (!['admin', 'moderator', 'treasurer'].includes(role)) throw new ChurchError('role', 'Pick a role');
		const remove = f.get('remove') === 'true';
		if (remove && role === 'admin') {
			const n = (await db.query(`select count(*)::int as n from org_roles where org_id = $1 and role = 'admin'`, [orgId])).rows[0].n;
			if (n <= 1) throw new ChurchError('last_admin', `A ${kind} must have at least one admin`);
		}
		await setOrgRole(db, { byId: meId, orgId, accountId: who.ownerId, role, remove });
		return { message: remove ? `${who.name} is no longer a ${role}` : `${who.name} is now a ${role}` };
	}),
	donate: churchAction('donate', async ({ event, db, meId, orgId, f }) => {
		const { token, amount } = amountOf(f);
		const from = await spendingAs(event);
		await donate(db, { actorId: meId, from: { type: from.type, id: from.id }, orgId, token, amount, note: String(f.get('note') || '') });
		return { message: 'Donation sent!' };
	}),
	withdraw: churchAction('withdraw', async ({ db, meId, orgId, f }) => {
		const { token, amount } = amountOf(f);
		await withdrawFromOrg(db, { actorId: meId, orgId, token, amount });
		return { message: 'Withdrawal complete!' };
	}),
	sendfunds: churchAction('sendfunds', async ({ db, meId, orgId, kind, f }) => {
		const { token, amount } = amountOf(f);
		const to = String(f.get('to') || '').trim().replace(/^@/, '').replace(/\.tru$/, '');
		try {
			await send(db, { actorId: meId, from: { type: kind, id: orgId }, toHandle: to, token, amount });
		} catch (e) {
			if (e instanceof LedgerError && e.code === 'insufficient_funds') throw new ChurchError('funds', kind === 'church' ? CHURCH_TEXT.insufficient : 'Insufficient business funds');
			throw e;
		}
		return { message: `Sent ${String(f.get('amount'))} ${String(f.get('token'))} to @${to}.tru` };
	}),
	petition: churchAction('petition', ({ db, meId, orgId, f }) => petitionRecovery(db, { meId, orgId, message: String(f.get('message') || '') })),
	staffdelete: churchAction('staffdelete', ({ db, meId, orgId, f }) => deleteChurch(db, { adminId: meId, orgId, reason: String(f.get('reason') || ''), fundsToId: String(f.get('fundsTo') || '') })),
	staffrestore: churchAction('staffrestore', ({ db, meId, orgId }) => restoreChurch(db, { adminId: meId, orgId })),

	// ── Storefronts (file 10) ──
	additem: churchAction('additem', async ({ db, meId, orgId, f }) => addItem(db, { actorId: meId, orgId, ...itemFields(f), photo: await photoOf(f) })),
	edititem: churchAction('edititem', async ({ db, meId, f }) => updateItem(db, { actorId: meId, itemId: String(f.get('itemId') || ''), ...itemFields(f), photo: await photoOf(f) })),
	deleteitem: churchAction('deleteitem', ({ db, meId, f }) => deleteItem(db, { actorId: meId, itemId: String(f.get('itemId') || '') })),
	buy: churchAction('buy', async ({ event, db, meId, f }) => {
		const from = await spendingAs(event);
		return buyItem(db, { actorId: meId, from: { type: from.type, id: from.id }, itemId: String(f.get('itemId') || ''), qty: Number(f.get('qty') || 1), currency: TOKEN_OF[String(f.get('currency'))] || String(f.get('currency') || '') });
	}),
	accept: churchAction('accept', ({ db, meId, f }) => acceptDelivery(db, { actorId: meId, orderId: String(f.get('orderId') || '') })),
	dispute: churchAction('dispute', ({ db, meId, f }) => disputeOrder(db, { actorId: meId, orderId: String(f.get('orderId') || ''), reason: String(f.get('reason') || '') })),
	markpaid: churchAction('markpaid', ({ db, meId, f }) => markPaid(db, { actorId: meId, orderId: String(f.get('orderId') || '') })),
	confirmpaid: churchAction('confirmpaid', ({ db, meId, f }) => confirmPayment(db, { actorId: meId, orderId: String(f.get('orderId') || '') }))
};

/** The item form's fields: name, description, prices in each currency, and stock (empty for unlimited) */
function itemFields(f) {
	return {
		name: String(f.get('name') || ''), description: String(f.get('description') || ''), stock: String(f.get('stock') ?? ''),
		prices: parsePrices({ usd: f.get('usd'), trug: f.get('trug'), trut: f.get('trut'), truc: f.get('truc') })
	};
}
async function photoOf(f) {
	const file = f.get('photo');
	return file && typeof file === 'object' && file.size > 0 ? new Uint8Array(await file.arrayBuffer()) : null;
}
