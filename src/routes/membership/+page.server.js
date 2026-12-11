// ⭐ Kingdom Membership (file 14): the three plans, subscribing, changing plans mid-period, cancelling
import { fail } from '@sveltejs/kit';
import { env } from '#lib/server/env.js';
import { LedgerError } from '#lib/server/ledger.js';
import {
	paymentProvider, membershipFor, planChangeCredit, startMembershipOrder, completeMembershipOrder,
	cancelMembership, reactivateMembership, shortDate, NO_PROVIDER
} from '#lib/server/purchases.js';
import { PLANS, DAILY_GRANT_TRUGV, groupDigits, renewalTerms } from '#lib/units.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	const m = await membershipFor(locals.db, locals.user.id);
	const current = m?.active ? m : null;
	return {
		connected: !!paymentProvider(env),
		membership: current && { ...current, periodEndText: shortDate(current.periodEnd) },
		plans: Object.values(PLANS).map((p) => {
			const c = p.id === 'free' ? null : planChangeCredit(current, p.id);
			return { ...p, daily: DAILY_GRANT_TRUGV[p.id].toString(), credit: c && { ...c, trugv: c.trugv.toString() } };
		})
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	// Subscribe, upgrade or switch: the order is written down, the provider takes the first payment, and the
	// plan starts once it's confirmed (the test provider confirms at once)
	subscribe: async ({ request, locals }) => {
		const f = await request.formData();
		const plan = String(f.get('plan') || '');
		// California's automatic renewal law: the member agrees to the renewal terms before paying
		if (f.get('consent') !== 'yes') return fail(400, { error: 'Tick the box agreeing to automatic renewal first' });
		if (!PLANS[plan] || plan === 'free') return fail(400, { error: 'Choose Kingdom Pro or Kingdom Pro+' });
		const provider = paymentProvider(env);
		if (!provider) return fail(503, { error: NO_PROVIDER });
		try {
			const order = await startMembershipOrder(locals.db, { accountId: locals.user.id, plan, provider: provider.name });
			const done = await completeMembershipOrder(locals.db, { orderId: order.id, providerRef: `test_${order.id}` });
			const c = done.credit;
			const extra = !c ? '' : c.type === 'upgrade'
				? ` · +${groupDigits(c.trugv)} TRUgv credit for ${c.days} remaining days`
				: ` · +${groupDigits(c.trugv)} TRUgv paid out for ${c.days} remaining days`;
			return { message: `🎉 Welcome to ${PLANS[plan].label}!${extra}`, terms: renewalTerms(PLANS[plan]) };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { error: e.message });
			throw e;
		}
	},
	cancel: async ({ locals }) => {
		try {
			const { periodEnd } = await cancelMembership(locals.db, locals.user.id);
			return { message: `Plan cancelled — active until ${shortDate(periodEnd)}` };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { error: e.message });
			throw e;
		}
	},
	reactivate: async ({ locals }) => {
		try {
			await reactivateMembership(locals.db, locals.user.id);
			return { message: 'Subscription reactivated!' };
		} catch (e) {
			if (e instanceof LedgerError) return fail(400, { error: e.message });
			throw e;
		}
	}
};
