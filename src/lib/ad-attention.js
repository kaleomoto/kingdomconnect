// A paid view needs real attention (file 18): at least half of the ad on screen — or, for a post taller
// than the screen, half the screen filled by it — for 2 seconds in a row, with the app in front.
// Scrolling away or switching apps resets the clock. The server still decides whether it's charged.

export const VIEW_MS = 2000;

/**
 * The clock for one ad. Call update() whenever what's on screen changes; onPaid runs once.
 * @param {{ onPaid: () => void, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout, ms?: number }} o
 */
export function attentionClock({ onPaid, setTimer = setTimeout, clearTimer = clearTimeout, ms = VIEW_MS }) {
	let timer = null, done = false;
	return {
		/** @param {{ ratio: number, screenShare: number, visible: boolean }} s */
		update({ ratio, screenShare, visible }) {
			if (done) return;
			const counts = visible && (ratio >= 0.5 || screenShare >= 0.5);
			if (counts && !timer) timer = setTimer(() => { timer = null; done = true; onPaid(); }, ms);
			else if (!counts && timer) { clearTimer(timer); timer = null; }
		},
		stop() { if (timer) clearTimer(timer); timer = null; done = true; },
		get paid() { return done; }
	};
}

const reported = new Set();
const THRESHOLDS = Array.from({ length: 21 }, (_, i) => i / 20);

/** Watch an ad's element in the page; once it has had 2 seconds of attention, report the view once */
export function watchAd(el, postId) {
	if (reported.has(postId) || typeof IntersectionObserver === 'undefined') return () => {};
	let last = { ratio: 0, screenShare: 0 };
	const clock = attentionClock({
		onPaid: () => {
			reported.add(postId);
			fetch('/api/ads/view', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ postId }), keepalive: true })
				.then(() => el.setAttribute('data-ad-reported', 'true')).catch(() => {});
		}
	});
	const visible = () => document.visibilityState === 'visible' && document.hasFocus();
	const push = () => clock.update({ ...last, visible: visible() });
	const io = new IntersectionObserver((entries) => {
		const e = entries[entries.length - 1];
		last = { ratio: e.intersectionRatio, screenShare: e.intersectionRect.height / (window.innerHeight || 1) };
		push();
	}, { threshold: THRESHOLDS });
	io.observe(el);
	document.addEventListener('visibilitychange', push);
	window.addEventListener('focus', push);
	window.addEventListener('blur', push);
	return () => {
		io.disconnect(); clock.stop();
		document.removeEventListener('visibilitychange', push);
		window.removeEventListener('focus', push);
		window.removeEventListener('blur', push);
	};
}
