// @tags (Gherkin file 04): "@name" or "@name.tru" names an account by its .tru name. Shared by the
// browser and the server. An email address isn't a tag: the @ must not follow a letter, digit, _, . or @.

export const TAG_RE = /(^|[^a-z0-9_.@])@([a-z0-9_]{3,20})(?:\.tru)?(?![a-z0-9_])/gi;
// The tag being typed at the end of the text before the cursor ("@mar", "@marcust.t")
export const TYPING_RE = /(^|[^a-z0-9_.@])@([a-z0-9_]{0,20}(?:\.(?:t|tr|tru)?)?)$/i;

/** The handles a text tags, lower-case, each once */
export function tagsIn(text) {
	const out = new Set();
	for (const m of String(text ?? '').matchAll(new RegExp(TAG_RE.source, 'gi'))) out.add(m[2].toLowerCase());
	return [...out];
}

/** Text in pieces: { text } or { text, handle } for each tag, so a page can link the tags it knows */
export function splitTags(text) {
	const s = String(text ?? '');
	const parts = [];
	let last = 0;
	for (const m of s.matchAll(new RegExp(TAG_RE.source, 'gi'))) {
		const start = m.index + m[1].length;
		if (start > last) parts.push({ text: s.slice(last, start) });
		const end = m.index + m[0].length;
		parts.push({ text: s.slice(start, end), handle: m[2].toLowerCase() });
		last = end;
	}
	if (last < s.length) parts.push({ text: s.slice(last) });
	return parts;
}

/** The tag being typed just before the cursor: its search text (without "@" or ".tru") and where it starts */
export function typingTag(before) {
	const m = TYPING_RE.exec(before);
	if (!m) return null;
	return { query: m[2].toLowerCase().replace(/\.(?:t|tr|tru)?$/, ''), start: m.index + m[1].length };
}

const KIND_ORDER = { person: 0, church: 1, business: 2 };
const closeness = (a) => (a.supporting ? 1 : 0) + (a.connected ? 1 : 0);
/**
 * Rank accounts for a tag being typed, as the prototype does: an exact .tru name first, then people I
 * support or talk with, then how well the name matches, then who I talked with last, then people before
 * churches before businesses, then by name.
 */
export function rankSuggestions(accounts, query, max = 8) {
	const q = String(query ?? '').toLowerCase();
	const scored = [];
	for (const a of accounts) {
		const h = a.handle.toLowerCase(), n = (a.name || '').toLowerCase();
		let s = -1;
		if (!q) s = 0;
		else if (h === q) s = 5;
		else if (h.startsWith(q)) s = 4;
		else if (n.split(/[^a-z0-9]+/).some((w) => w && w.startsWith(q))) s = 3;
		else if (h.includes(q)) s = 2;
		else if (n.replace(/[^a-z0-9]/g, '').includes(q)) s = 1;
		if (s >= 0) scored.push([s, a]);
	}
	scored.sort(([sa, a], [sb, b]) =>
		(sb === 5) - (sa === 5) || closeness(b) - closeness(a) || sb - sa || (b.lastAt || 0) - (a.lastAt || 0)
		|| KIND_ORDER[a.type] - KIND_ORDER[b.type] || a.name.localeCompare(b.name));
	return scored.slice(0, max).map(([, a]) => a);
}
