// The session cookie: httpOnly so page scripts can't read it, sent only to this site
export const SESSION_COOKIE = 'kc_session';
/** @param {import('@sveltejs/kit').Cookies} cookies @param {string} token @param {URL} url */
export function setSessionCookie(cookies, token, url) {
	cookies.set(SESSION_COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 30 });
}
/** @param {import('@sveltejs/kit').Cookies} cookies */
export function clearSessionCookie(cookies) {
	cookies.delete(SESSION_COOKIE, { path: '/' });
}
/** Only follow ?next= to pages on this site */
export const safeNext = (next) => (typeof next === 'string' && /^\/(?![\/\\])/.test(next) && !next.includes('\\') ? next : '/feed');
