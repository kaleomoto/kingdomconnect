// The cookie that ties Google's or Apple's reply to the browser that started the sign-in.
// Apple replies with a cross-site form POST, which only carries SameSite=None cookies.
export const FLOW_COOKIE = 'kc_oauth';
export const PENDING_COOKIE = 'kc_join';
/** @param {string} provider @param {URL} url */
export const flowCookieOptions = (provider, url) => ({
	path: '/auth', httpOnly: true, maxAge: 600,
	...(provider === 'apple' ? { sameSite: /** @type {const} */ ('none'), secure: true } : { sameSite: /** @type {const} */ ('lax'), secure: url.protocol === 'https:' })
});
