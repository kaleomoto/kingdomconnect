// Runs on every request: starts the services once, reads the session cookie, pays any daily grant owed,
// keeps signed-out visitors out of members' pages, and adds security headers.
import { redirect } from '@sveltejs/kit';
import { env } from '#lib/server/env.js';
import { getApp } from '#lib/server/app.js';
import { sessionAccount } from '#lib/server/accounts.js';
import { payDailyGrants } from '#lib/server/money.js';

// The SQL migrations are bundled into the server so they're there on Vercel too
const migrations = Object.entries(import.meta.glob('/db/migrations/*.sql', { query: '?raw', import: 'default', eager: true }))
	.map(([file, sql]) => ({ name: file.split('/').pop(), sql: /** @type {string} */ (sql) }));

const MEMBERS_ONLY = ['/feed', '/match', '/connect', '/wallet', '/u/', '/account', '/profile', '/welcome', '/photo/', '/post-photo/', '/store-photo/', '/business', '/api/churches', '/api/views', '/api/ads', '/api/mentions', '/api/share', '/activity', '/org/', '/calendar', '/discover', '/admin', '/search', '/me', '/chain', '/market', '/projectpool', '/membership'];

/** @type {import('@sveltejs/kit').Handle} */
export async function handle({ event, resolve }) {
	// Apple is trusted to post a form to its own callback (vite.config.js), and nowhere else
	if (event.request.method !== 'GET' && event.request.headers.get('origin') === 'https://appleid.apple.com' && event.url.pathname !== '/auth/apple/callback') {
		return new Response('Cross-site POST form submissions are forbidden', { status: 403 });
	}
	const { db } = await getApp({ databaseUrl: env.DATABASE_URL, dataDir: env.PGLITE_DIR || './.data/pglite', migrations });
	event.locals.db = db;
	const token = event.cookies.get('kc_session') || null;
	event.locals.sessionToken = token;
	event.locals.user = token ? await sessionAccount(db, token) : null;
	event.locals.grant = null;
	if (event.locals.user && event.request.method === 'GET') {
		event.locals.grant = await payDailyGrants(db, event.locals.user.id).catch(() => null);
	}
	if (!event.locals.user && MEMBERS_ONLY.some((p) => event.url.pathname.startsWith(p))) {
		redirect(303, `/signin?next=${encodeURIComponent(event.url.pathname)}`);
	}
	const response = await resolve(event);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	return response;
}
