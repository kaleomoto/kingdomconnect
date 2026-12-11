// The calendar (file 05): a month of days with events, the upcoming events by day, or one day's events
import { listFeed } from '#lib/server/posts.js';
import { eventsBetween } from '#lib/server/events.js';
import { isIsoDay } from '#lib/projects.js';

const iso = (d) => d.toISOString().slice(0, 10);

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, url }) {
	const today = iso(new Date());
	const dayParam = url.searchParams.get('day');
	const day = isIsoDay(dayParam) ? dayParam : null;
	const monthParam = url.searchParams.get('month');
	const month = /^\d{4}-\d{2}$/.test(monthParam ?? '') ? monthParam : (day ?? today).slice(0, 7);
	const [y, m] = month.split('-').map(Number);
	const first = new Date(Date.UTC(y, m - 1, 1)), last = new Date(Date.UTC(y, m, 0));
	const viewerId = locals.user.id;

	const inMonth = await eventsBetween(locals.db, { from: iso(first), to: iso(last), viewerId });
	const shown = day
		? await eventsBetween(locals.db, { from: day, to: day, viewerId })
		: (await eventsBetween(locals.db, { from: today, to: iso(new Date(Date.now() + 366 * 86400000)), viewerId })).slice(0, 60);
	const posts = new Map((await listFeed(locals.db, { viewerId, postIds: shown.map((e) => e.postId), limit: 60 })).map((p) => [p.id, p]));
	// Upcoming events, grouped by day in date order
	const groups = [];
	for (const e of shown) {
		const post = posts.get(e.postId);
		if (!post) continue;
		if (groups.at(-1)?.day !== e.day) groups.push({ day: e.day, posts: [] });
		groups.at(-1).posts.push(post);
	}
	return { today, month, day, eventDays: [...new Set(inMonth.map((e) => e.day))], groups };
}
