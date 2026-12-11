// Posts that come into view are reported in small batches; the server counts each person once per post
const seen = new Set();
let queue = [], timer = null;

function flush() {
	timer = null;
	const ids = queue;
	queue = [];
	if (ids.length) fetch('/api/views', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }), keepalive: true }).catch(() => {});
}

/** Watch a post's element; once at least half of it has been on screen, report it once */
export function watchView(el, id) {
	if (seen.has(id) || typeof IntersectionObserver === 'undefined') return () => {};
	const io = new IntersectionObserver((entries) => {
		if (!entries.some((e) => e.isIntersecting)) return;
		io.disconnect();
		if (seen.has(id)) return;
		seen.add(id);
		queue.push(id);
		timer ??= setTimeout(flush, 500);
	}, { threshold: 0.5 });
	io.observe(el);
	return () => io.disconnect();
}
