import { env } from '#lib/server/env.js';
import { oauthConfig } from '#lib/server/oauth.js';
import { actingChoices, spendingAs } from '#lib/server/acting.js';
import { unreadCount } from '#lib/server/tags.js';

/** @type {import('./$types').LayoutServerLoad} */
export async function load(event) {
	const { locals, url } = event;
	const providers = oauthConfig(env, url.origin);
	return {
		user: locals.user,
		grant: locals.grant ? { days: locals.grant.days, amount: locals.grant.amount.toString() } : null,
		oauth: { google: !!providers.google, apple: !!providers.apple },
		acting: locals.user ? await actingChoices(event) : null,
		unread: locals.user ? await unreadCount(locals.db, locals.user.id) : 0,
		spend: locals.user ? await spendingAs(event) : null
	};
}
