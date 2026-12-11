// Stand-ins for Google and Apple sign-in, so the spec can run the real pages and server code offline.
// - In the browser, the trip to Google's or Apple's sign-in page is intercepted and answered the way
//   they answer: Google redirects back with a code; Apple posts a form back.
// - On the server, calls to their token endpoints and public-key endpoints are answered here, with
//   identity tokens signed by test keys. The server checks those tokens exactly as it checks real ones.
import { createHash, generateKeyPairSync, randomBytes, sign, verify } from 'node:crypto';

function rsaKey(kid) {
	const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	return { kid, privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' } };
}
const KEYS = { google: rsaKey('google-test-1'), apple: rsaKey('apple-test-1'), rogue: rsaKey('google-test-1') };

// Apple's client secret is a JWT the server signs with your Sign in with Apple key
const appleKey = generateKeyPairSync('ec', { namedCurve: 'P-256' });
export const TEST_ENV = {
	PAYMENTS_TEST_MODE: 'true', // file 14: purchases complete without a card
	GOOGLE_CLIENT_ID: 'kingdom-connect-test.apps.googleusercontent.com',
	GOOGLE_CLIENT_SECRET: 'test-google-secret',
	APPLE_CLIENT_ID: 'app.kingdomconnect.test',
	APPLE_TEAM_ID: 'TESTTEAM01',
	APPLE_KEY_ID: 'TESTKEY001',
	APPLE_PRIVATE_KEY: appleKey.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
};

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
function idToken(keyName, claims) {
	const k = KEYS[keyName];
	const head = b64({ alg: 'RS256', kid: k.kid, typ: 'JWT' }), body = b64(claims);
	return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), k.privateKey).toString('base64url')}`;
}

/** What Google and Apple will say next, and any trouble to make. Reset before each scenario. */
export const fake = {
	google: null, // { sub, email, name, emailVerified }
	apple: null, // { sub, email, firstName, lastName, privateEmail, sendName }
	cancel: false,
	wrongState: false,
	tamper: null, // 'signed by someone else' | 'issued for another app' | 'that has expired' | 'for a different sign-in'
	codes: new Map(),
	reset() { Object.assign(this, { google: null, apple: null, cancel: false, wrongState: false, tamper: null }); this.codes.clear(); }
};

/** What Google's sign-in page does: send the browser back with a code, or with an error */
function answerGoogle(u) {
	const back = new URL(u.searchParams.get('redirect_uri'));
	const state = fake.wrongState ? 'a-state-we-never-made' : u.searchParams.get('state');
	if (fake.cancel) {
		back.search = new URLSearchParams({ error: 'access_denied', state }).toString();
	} else {
		const code = randomBytes(16).toString('hex');
		fake.codes.set(code, { provider: 'google', nonce: u.searchParams.get('nonce'), challenge: u.searchParams.get('code_challenge'), clientId: u.searchParams.get('client_id'), who: fake.google });
		back.search = new URLSearchParams({ code, state, scope: 'openid email profile' }).toString();
	}
	return back.toString();
}

// ── The browser's side ──
/** Answer the browser's visits to Google's and Apple's sign-in pages */
export async function routeProviders(page) {
	// Chromium won't let a test intercept accounts.google.com (it treats Google's account pages
	// specially), so catch the app's own redirect to Google and answer for Google there.
	await page.route((url) => url.pathname === '/auth/google', async (route) => {
		const res = await route.fetch({ maxRedirects: 0 });
		const location = res.headers()['location'];
		if (!location || new URL(location).hostname !== 'accounts.google.com') return route.fulfill({ response: res });
		const headers = { location: answerGoogle(new URL(location)) };
		if (res.headers()['set-cookie']) headers['set-cookie'] = res.headers()['set-cookie'];
		await route.fulfill({ status: 302, headers });
	});
	await page.route('https://appleid.apple.com/auth/authorize**', async (route) => {
		const u = new URL(route.request().url());
		const fields = { state: fake.wrongState ? 'a-state-we-never-made' : u.searchParams.get('state') };
		if (fake.cancel) fields.error = 'user_cancelled_authorize';
		else {
			const code = randomBytes(16).toString('hex');
			fake.codes.set(code, { provider: 'apple', nonce: u.searchParams.get('nonce'), clientId: u.searchParams.get('client_id'), who: fake.apple });
			fields.code = code;
			if (fake.apple?.sendName) fields.user = JSON.stringify({ name: { firstName: fake.apple.firstName, lastName: fake.apple.lastName }, email: fake.apple.email });
		}
		const inputs = Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`).join('');
		await route.fulfill({
			status: 200, contentType: 'text/html',
			body: `<!doctype html><form method="POST" action="${u.searchParams.get('redirect_uri')}">${inputs}</form><script>document.forms[0].submit()</script>`
		});
	});
}

// ── The server's side ──
function claimsFor(entry, provider) {
	const now = Math.floor(Date.now() / 1000);
	const who = entry.who || {};
	const base = { iss: provider === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com', aud: entry.clientId, sub: who.sub, iat: now, exp: now + 3600, nonce: entry.nonce, email: who.email };
	if (provider === 'google') Object.assign(base, { email_verified: who.emailVerified ?? true, name: who.name });
	else Object.assign(base, { email_verified: 'true', is_private_email: who.privateEmail ? 'true' : 'false' });
	if (fake.tamper === 'issued for another app') base.aud = 'some-other-app.apps.googleusercontent.com';
	if (fake.tamper === 'that has expired') Object.assign(base, { iat: now - 7200, exp: now - 3600 });
	if (fake.tamper === 'for a different sign-in') base.nonce = 'a-nonce-from-another-sign-in';
	return base;
}

function checkAppleClientSecret(jwt) {
	const [h, p, s] = String(jwt).split('.');
	const head = JSON.parse(Buffer.from(h, 'base64url')), body = JSON.parse(Buffer.from(p, 'base64url'));
	const ok = head.alg === 'ES256' && head.kid === TEST_ENV.APPLE_KEY_ID && body.iss === TEST_ENV.APPLE_TEAM_ID && body.sub === TEST_ENV.APPLE_CLIENT_ID
		&& verify('SHA256', Buffer.from(`${h}.${p}`), { key: appleKey.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));
	if (!ok) throw new Error('Apple would refuse this client secret');
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const realFetch = globalThis.fetch;
globalThis.fetch = async function fakeProviderFetch(input, init) {
	const req = input instanceof Request ? input : new Request(input, init);
	const url = req.url.split('?')[0];
	if (url === 'https://www.googleapis.com/oauth2/v3/certs') return json(200, { keys: [KEYS.google.jwk] });
	if (url === 'https://appleid.apple.com/auth/keys') return json(200, { keys: [KEYS.apple.jwk] });
	if (url === 'https://oauth2.googleapis.com/token' || url === 'https://appleid.apple.com/auth/token') {
		const provider = url.includes('google') ? 'google' : 'apple';
		const form = new URLSearchParams(await req.text());
		const entry = fake.codes.get(form.get('code'));
		fake.codes.delete(form.get('code'));
		if (!entry || entry.provider !== provider) return json(400, { error: 'invalid_grant' });
		if (provider === 'google') {
			const basic = Buffer.from((req.headers.get('authorization') || '').replace(/^Basic /, ''), 'base64').toString();
			const secretOk = basic === `${TEST_ENV.GOOGLE_CLIENT_ID}:${TEST_ENV.GOOGLE_CLIENT_SECRET}` || form.get('client_secret') === TEST_ENV.GOOGLE_CLIENT_SECRET;
			const pkceOk = createHash('sha256').update(form.get('code_verifier') || '').digest('base64url') === entry.challenge;
			if (!secretOk || !pkceOk) return json(400, { error: 'invalid_grant' });
		} else {
			try { checkAppleClientSecret(form.get('client_secret')); } catch { return json(400, { error: 'invalid_client' }); }
		}
		const keyName = fake.tamper === 'signed by someone else' ? 'rogue' : provider;
		return json(200, { access_token: 'test-access-token', token_type: 'Bearer', expires_in: 3600, id_token: idToken(keyName, claimsFor(entry, provider)) });
	}
	return realFetch(input, init);
};
