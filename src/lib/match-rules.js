// Practices that can't be offered or requested on Kingdom Connect (Gherkin file 06).
// Shared by the page (so it never offers them) and the server (which refuses them).
const BLOCKED = ['yoga', 'astrology', 'tarot', 'palm reading', 'séance', 'seance', 'witchcraft', 'occult'];
const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** True for a blocked practice, on its own or as a whole word inside an item ("tarot readings") */
export function isBlockedItem(item) {
	const t = norm(item);
	if (t === 'medium' || /\b(psychic|spirit) medium\b/.test(t)) return true; // "medium" alone is also a size
	return BLOCKED.some((b) => new RegExp(`(^|[^\\p{L}])${b}([^\\p{L}]|$)`, 'u').test(t));
}
