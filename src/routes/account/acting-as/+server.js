// The header picker: comment as yourself or as a church or business you speak for (file 04)
import { redirect, error } from '@sveltejs/kit';
import { ACTING_COOKIE } from '#lib/server/acting.js';
import { voicesOf } from '#lib/server/comments.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals, cookies, url }) {
	if (!locals.user) error(401, 'Sign in first');
	const f = await request.formData();
	const pick = String(f.get('as') || '');
	const voices = await voicesOf(locals.db, locals.user.id);
	if (voices.some((v) => `${v.type}:${v.id}` === pick)) {
		cookies.set(ACTING_COOKIE, pick, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365 });
	} else {
		cookies.delete(ACTING_COOKIE, { path: '/' });
	}
	const back = String(f.get('back') || '/feed');
	redirect(303, back.startsWith('/') && !back.startsWith('//') ? back : '/feed');
}
