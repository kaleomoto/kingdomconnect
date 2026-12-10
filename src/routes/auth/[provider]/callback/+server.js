// Google sends the browser back here with a GET; Apple with a form POST. Either way: check that the reply
// belongs to the sign-in this browser started, swap the code for a checked identity, then sign in,
// connect, or start joining.
import { error, redirect } from '@sveltejs/kit';
import { env } from '#lib/server/env.js';
import { createSession } from '#lib/server/accounts.js';
import { PROVIDERS, SignInError, finishSignIn, oauthConfig, resolveIdentity, takeFlow } from '#lib/server/oauth.js';
import { setSessionCookie } from '#lib/server/session.js';
import { FLOW_COOKIE, PENDING_COOKIE, flowCookieOptions } from '../../cookies.js';

/** @param {import('./$types').RequestEvent} event @param {(k: string) => string | null} field */
async function callback({ params, url, locals, cookies }, field) {
	const provider = params.provider;
	if (!PROVIDERS[provider]) error(404, 'Not found');
	const cfg = oauthConfig(env, url.origin)[provider];
	if (!cfg) error(404, `${PROVIDERS[provider].name} sign-in isn't set up yet`);
	const cookieState = cookies.get(FLOW_COOKIE);
	cookies.delete(FLOW_COOKIE, flowCookieOptions(provider, url));
	const flow = await takeFlow(locals.db, provider, { cookieState, replyState: field('state') });
	const back = flow?.connectAccountId ? '/account' : '/signin';
	const to = (path, notice) => `${path}?notice=${notice}&provider=${provider}`;
	if (field('error')) redirect(303, to(back, 'cancelled')); // the person said no at Google or Apple
	if (!flow) redirect(303, to('/signin', 'failed'));
	let appleUser = null;
	try { appleUser = field('user') ? JSON.parse(String(field('user'))) : null; } catch { /* the name is optional */ }
	let result;
	try {
		const identity = await finishSignIn(provider, cfg, { code: String(field('code') || ''), verifier: flow.verifier, nonce: flow.nonce, appleUser });
		result = await resolveIdentity(locals.db, identity, { currentAccountId: flow.connectAccountId });
	} catch (e) {
		if (e instanceof SignInError) redirect(303, to(back, e.code));
		throw e;
	}
	switch (result.kind) {
		case 'signed_in':
			setSessionCookie(cookies, await createSession(locals.db, result.accountId), url);
			redirect(303, flow.next);
		case 'connected':
		case 'already_connected':
			redirect(303, `/account?connected=${provider}`);
		case 'email_in_use':
			redirect(303, `${to('/signin', 'email_in_use')}&email=${encodeURIComponent(result.email)}`);
		case 'needs_profile':
			cookies.set(PENDING_COOKIE, result.pendingId, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 1800 });
			redirect(303, flow.next && flow.next !== '/feed' ? `/join/finish?next=${encodeURIComponent(flow.next)}` : '/join/finish');
	}
}

/** @type {import('./$types').RequestHandler} */
export const GET = (event) => callback(event, (k) => event.url.searchParams.get(k));

/** @type {import('./$types').RequestHandler} */
export async function POST(event) {
	const form = await event.request.formData();
	return callback(event, (k) => (form.get(k) == null ? null : String(form.get(k))));
}
