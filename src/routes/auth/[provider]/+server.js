// Start a Google or Apple sign-in: /auth/google, /auth/apple. ?connect=1 connects it to the signed-in account.
import { error, redirect } from '@sveltejs/kit';
import { env } from '#lib/server/env.js';
import { PROVIDERS, oauthConfig, saveFlow, startSignIn } from '#lib/server/oauth.js';
import { safeNext } from '#lib/server/session.js';
import { FLOW_COOKIE, flowCookieOptions } from '../cookies.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params, url, locals, cookies }) {
	const provider = params.provider;
	if (!PROVIDERS[provider]) error(404, 'Not found');
	const cfg = oauthConfig(env, url.origin)[provider];
	if (!cfg) error(404, `${PROVIDERS[provider].name} sign-in isn't set up yet`);
	const connect = url.searchParams.get('connect') === '1';
	if (connect && !locals.user) redirect(303, '/signin?next=/account');
	const { url: to, cookie } = startSignIn(provider, cfg);
	await saveFlow(locals.db, provider, cookie, { connectAccountId: connect ? locals.user.id : null, next: safeNext(url.searchParams.get('next')) });
	cookies.set(FLOW_COOKIE, cookie.state, flowCookieOptions(provider, url));
	redirect(302, to.toString(), { external: ['https://accounts.google.com', 'https://appleid.apple.com'] });
}
