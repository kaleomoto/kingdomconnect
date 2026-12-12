// Signing in with Google or Apple (Gherkin file 01).
// The browser goes to Google or Apple, which sends it back with a one-time code. The server swaps the
// code for an identity token straight from Google or Apple, and only trusts that token after checking
// its signature against their published keys, that it was issued for this app, that it hasn't expired,
// and that it carries the nonce we made for this sign-in. Kingdom Connect never sees their passwords.
import * as arctic from 'arctic';
import { createPublicKey, randomBytes, timingSafeEqual, verify as verifySignature } from 'node:crypto';
import { AccountError, checkProfile, createSession, insertAccount, recordTermsAccepted } from './accounts.js';

export const PROVIDERS = {
	google: { name: 'Google', issuers: ['https://accounts.google.com', 'accounts.google.com'], keys: 'https://www.googleapis.com/oauth2/v3/certs' },
	apple: { name: 'Apple', issuers: ['https://appleid.apple.com'], keys: 'https://appleid.apple.com/auth/keys' }
};
const PENDING_MINUTES = 30;
const FLOW_MINUTES = 10;
const CLOCK_SKEW_SECONDS = 60;

export class SignInError extends Error {
	constructor(code, message = "That sign-in didn't work. Please try again.") {
		super(message);
		this.code = code;
	}
}

// ── Settings ──
/** Which providers are set up, with their keys. origin is this site, e.g. https://kingdomconnect.app */
export function oauthConfig(env, origin) {
	const base = (env.APP_ORIGIN || origin).replace(/\/$/, '');
	const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
		? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, redirectURI: `${base}/auth/google/callback` }
		: null;
	const apple = env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY
		? { clientId: env.APPLE_CLIENT_ID, teamId: env.APPLE_TEAM_ID, keyId: env.APPLE_KEY_ID, privateKey: pemToDer(env.APPLE_PRIVATE_KEY), redirectURI: `${base}/auth/apple/callback` }
		: null;
	return { google, apple };
}

/** Apple's .p8 key file (PEM, with real or escaped line breaks) → the raw key bytes */
function pemToDer(pem) {
	const b64 = String(pem).replace(/\\n/g, '\n').replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
	return new Uint8Array(Buffer.from(b64, 'base64'));
}

function client(provider, cfg) {
	if (provider === 'google') return new arctic.Google(cfg.clientId, cfg.clientSecret, cfg.redirectURI);
	return new arctic.Apple(cfg.clientId, cfg.teamId, cfg.keyId, cfg.privateKey, cfg.redirectURI);
}

// ── Step 1: send the browser to Google or Apple ──
/** @returns {{ url: URL, cookie: { state: string, verifier: string | null, nonce: string } }} */
export function startSignIn(provider, cfg) {
	const state = arctic.generateState();
	const nonce = randomBytes(24).toString('base64url');
	if (provider === 'google') {
		const verifier = arctic.generateCodeVerifier();
		const url = client('google', cfg).createAuthorizationURL(state, verifier, ['openid', 'email', 'profile']);
		url.searchParams.set('nonce', nonce);
		url.searchParams.set('prompt', 'select_account');
		return { url, cookie: { state, verifier, nonce } };
	}
	// Apple sends the answer back as a form POST when it shares the name or email
	const url = client('apple', cfg).createAuthorizationURL(state, ['name', 'email']);
	url.searchParams.set('response_mode', 'form_post');
	url.searchParams.set('nonce', nonce);
	return { url, cookie: { state, verifier: null, nonce } };
}

/** Keep a sign-in in progress on the server; the browser's cookie holds only its state */
export async function saveFlow(db, provider, cookie, { connectAccountId = null, next = '/feed' } = {}) {
	await db.query(`delete from oauth_flows where expires_at < now()`);
	await db.query(
		`insert into oauth_flows (state, provider, code_verifier, nonce, connect_account_id, next_path, expires_at) values ($1, $2, $3, $4, $5, $6, now() + make_interval(mins => $7))`,
		[cookie.state, provider, cookie.verifier, cookie.nonce, connectAccountId, next, FLOW_MINUTES]
	);
}

/** Take a sign-in in progress, once. The reply's state must match the browser's cookie and an unexpired flow. */
export async function takeFlow(db, provider, { cookieState, replyState }) {
	if (!stateMatches(cookieState, replyState)) return null;
	const r = (await db.query(`delete from oauth_flows where state = $1 and provider = $2 returning *, expires_at > now() as live`, [replyState, provider])).rows[0];
	return r?.live ? { verifier: r.code_verifier, nonce: r.nonce, connectAccountId: r.connect_account_id, next: r.next_path } : null;
}

/** The state Google or Apple sent back must be the one we made, or the reply isn't ours */
export function stateMatches(expected, got) {
	const a = Buffer.from(String(expected || '')), b = Buffer.from(String(got || ''));
	return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

// ── Step 2: swap the code for a checked identity ──
/**
 * @returns {Promise<{ provider: string, subject: string, email: string | null, emailVerified: boolean, name: string | null, privateEmail: boolean }>}
 */
export async function finishSignIn(provider, cfg, { code, verifier, nonce, appleUser = null }) {
	let tokens;
	try {
		tokens = provider === 'google' ? await client('google', cfg).validateAuthorizationCode(code, verifier) : await client('apple', cfg).validateAuthorizationCode(code);
	} catch {
		throw new SignInError('code_refused');
	}
	const claims = await verifyIdToken(provider, tokens.idToken(), { audience: cfg.clientId, nonce });
	const truthy = (v) => v === true || v === 'true';
	let name = typeof claims.name === 'string' ? claims.name : null;
	if (provider === 'apple' && appleUser?.name) {
		// Apple shares the name only the first time, in the form, never in the token
		name = [appleUser.name.firstName, appleUser.name.lastName].filter(Boolean).join(' ').trim() || null;
	}
	return {
		provider, subject: String(claims.sub),
		email: typeof claims.email === 'string' ? claims.email.toLowerCase() : null,
		emailVerified: truthy(claims.email_verified),
		privateEmail: truthy(claims.is_private_email),
		name
	};
}

// The providers' public keys, cached for an hour and fetched again when a new key appears
const keyCache = new Map();
async function publicKeys(provider, { refresh = false } = {}) {
	const hit = keyCache.get(provider);
	if (hit && !refresh && Date.now() - hit.at < 3600_000) return hit.keys;
	const res = await fetch(PROVIDERS[provider].keys);
	if (!res.ok) throw new SignInError('keys_unavailable');
	const keys = (await res.json()).keys || [];
	keyCache.set(provider, { keys, at: Date.now() });
	return keys;
}

/** Check an identity token: signature, issuer, audience, expiry and nonce. Returns its claims. */
export async function verifyIdToken(provider, token, { audience, nonce }) {
	const parts = String(token || '').split('.');
	if (parts.length !== 3) throw new SignInError('bad_token');
	let header, claims;
	try {
		header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
		claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
	} catch {
		throw new SignInError('bad_token');
	}
	if (header.alg !== 'RS256' || !header.kid) throw new SignInError('bad_token');
	let jwk = (await publicKeys(provider)).find((k) => k.kid === header.kid);
	if (!jwk) jwk = (await publicKeys(provider, { refresh: true })).find((k) => k.kid === header.kid);
	if (!jwk) throw new SignInError('unknown_key');
	const ok = verifySignature('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
	if (!ok) throw new SignInError('bad_signature');
	const now = Math.floor(Date.now() / 1000);
	if (!PROVIDERS[provider].issuers.includes(claims.iss)) throw new SignInError('wrong_issuer');
	const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
	if (!aud.includes(audience)) throw new SignInError('wrong_audience');
	if (typeof claims.exp !== 'number' || claims.exp < now - CLOCK_SKEW_SECONDS) throw new SignInError('token_expired');
	if (typeof claims.iat === 'number' && claims.iat > now + CLOCK_SKEW_SECONDS) throw new SignInError('not_yet_valid');
	if (!stateMatches(nonce, claims.nonce)) throw new SignInError('wrong_nonce');
	if (!claims.sub) throw new SignInError('bad_token');
	return claims;
}

// ── Step 3: what the identity means for Kingdom Connect ──
/**
 * Sign in, connect, or start joining. An account is never found by email and taken over: if the email
 * belongs to an account that hasn't connected this provider, its owner must sign in and connect it.
 * @returns {Promise<{ kind: 'signed_in' | 'connected' | 'already_connected' | 'email_in_use' | 'needs_profile', accountId?: string, pendingId?: string, email?: string }>}
 */
export async function resolveIdentity(db, identity, { currentAccountId = null } = {}) {
	const { provider, subject } = identity;
	const linked = (await db.query(`select account_id from account_identities where provider = $1 and subject = $2`, [provider, subject])).rows[0];
	const name = PROVIDERS[provider].name;
	if (currentAccountId) {
		if (linked && linked.account_id !== currentAccountId) throw new SignInError('identity_taken', `That ${name} account is already connected to another member.`);
		if (linked) return { kind: 'already_connected', accountId: currentAccountId };
		const other = (await db.query(`select 1 from account_identities where account_id = $1 and provider = $2`, [currentAccountId, provider])).rows.length;
		if (other) throw new SignInError('already_has_provider', `Your account is already connected to a different ${name} account.`);
		await db.query(`insert into account_identities (provider, subject, account_id, email) values ($1, $2, $3, $4)`, [provider, subject, currentAccountId, identity.email]);
		await db.query(`insert into audit_log (actor_id, action, detail) values ($1, 'connect_sign_in', $2)`, [currentAccountId, JSON.stringify({ provider })]);
		return { kind: 'connected', accountId: currentAccountId };
	}
	if (linked) return { kind: 'signed_in', accountId: linked.account_id };
	if (!identity.email) throw new SignInError('no_email', `${name} didn't share an email address, which Kingdom Connect needs to make an account.`);
	if (provider === 'google' && !identity.emailVerified) throw new SignInError('email_unverified', 'Google says that email address isn\'t verified yet.');
	const taken = (await db.query(`select 1 from accounts where email = $1`, [identity.email])).rows.length;
	if (taken) return { kind: 'email_in_use', email: identity.email };
	const row = (await db.query(
		`insert into pending_identities (provider, subject, email, suggested_name, expires_at) values ($1, $2, $3, $4, now() + make_interval(mins => $5)) returning id`,
		[provider, subject, identity.email, identity.name, PENDING_MINUTES]
	)).rows[0];
	return { kind: 'needs_profile', pendingId: row.id };
}

/** Someone confirmed by Google or Apple who still has to choose a name and .tru username */
export async function pendingIdentity(db, id) {
	if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return null;
	const r = (await db.query(`select id, provider, email, suggested_name from pending_identities where id = $1 and expires_at > now()`, [id])).rows[0];
	return r ? { id: r.id, provider: r.provider, providerName: PROVIDERS[r.provider].name, email: r.email, suggestedName: r.suggested_name } : null;
}

/** Make the account for a pending identity, with no password, and sign it in */
export async function finishJoining(db, { pendingId, name, handle, termsVersion = null }) {
	const profile = checkProfile({ name, handle });
	const accountId = await db.transaction(async (q) => {
		const p = (await q.query(`delete from pending_identities where id = $1 and expires_at > now() returning provider, subject, email`, [pendingId])).rows[0];
		if (!p) throw new AccountError('expired', 'That sign-in has expired. Please start again.');
		if ((await q.query(`select 1 from account_identities where provider = $1 and subject = $2`, [p.provider, p.subject])).rows.length) throw new AccountError('expired', 'That account already exists. Please sign in.');
		const id = await insertAccount(q, { email: p.email, name: profile.name, handle: profile.handle });
		await q.query(`insert into account_identities (provider, subject, account_id, email) values ($1, $2, $3, $4)`, [p.provider, p.subject, id, p.email]);
		await recordTermsAccepted(q, id, termsVersion);
		return id;
	});
	return { accountId, token: await createSession(db, accountId) };
}

/** How a member can sign in: a password, Google, Apple */
export async function signInMethods(db, accountId) {
	const a = (await db.query(`select password_hash is not null as has_password, email from accounts where id = $1`, [accountId])).rows[0];
	const ids = (await db.query(`select provider, email from account_identities where account_id = $1`, [accountId])).rows;
	return { password: !!a?.has_password, email: a?.email, google: ids.find((i) => i.provider === 'google') || null, apple: ids.find((i) => i.provider === 'apple') || null };
}
