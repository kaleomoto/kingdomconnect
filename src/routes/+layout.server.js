import { env } from '#lib/server/env.js';
import { oauthConfig } from '#lib/server/oauth.js';

/** @type {import('./$types').LayoutServerLoad} */
export function load({ locals, url }) {
	const providers = oauthConfig(env, url.origin);
	return {
		user: locals.user,
		grant: locals.grant ? { days: locals.grant.days, amount: locals.grant.amount.toString() } : null,
		oauth: { google: !!providers.google, apple: !!providers.apple }
	};
}
