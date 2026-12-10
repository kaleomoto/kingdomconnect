// Profile limits and clean-up shared by the browser and the server (Gherkin files 01 and 02).

export const BIO_MAX = 150;
export const JOB_MAX = 60;
export const WEBSITE_MAX = 100;
export const CHURCH_MAX = 10;
export const PIN_MAX = 100;

// An emoji counts as one character, even one made of several code points (👨‍👩‍👧)
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
export const graphemes = (s) => (segmenter ? Array.from(segmenter.segment(String(s ?? '')), (x) => x.segment) : Array.from(String(s ?? '')));
export const bioLength = (s) => graphemes(s).length;
/** Keeps the first 150 characters and at most one blank line in a row */
export const clampBio = (s) => graphemes(String(s ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n')).slice(0, BIO_MAX).join('');

const WEB_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(?::\d{2,5})?(?:\/[^\s<>"'`]*)?$/i;
/**
 * "https://Grace.org/about/" → "grace.org/about". Empty stays empty. Anything that isn't a plain web
 * address gives null, so a link on a profile can only ever be https:// plus a host name.
 */
export function cleanWebsite(s) {
	let w = String(s ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
	if (!w) return '';
	if (w.length > WEBSITE_MAX || !WEB_RE.test(w)) return null;
	const slash = w.indexOf('/');
	return slash < 0 ? w.toLowerCase() : w.slice(0, slash).toLowerCase() + w.slice(slash);
}
