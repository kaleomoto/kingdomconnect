import { error } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
/** Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". Anything else is refused. */
export function requireCron(request, secret) {
	const got = Buffer.from(request.headers.get('authorization') || '');
	const want = Buffer.from(`Bearer ${secret || ''}`);
	if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) error(401, 'Not allowed');
}
