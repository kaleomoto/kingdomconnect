// Finding a church to join, or making its page, from the setup and Edit profile church lists
import { error, json } from '@sveltejs/kit';
import { AccountError } from '#lib/server/accounts.js';
import { MatchError } from '#lib/server/match.js';
import { ProfileError, createChurchPage, searchChurches } from '#lib/server/profiles.js';

/** GET /api/churches?q=grace */
export async function GET({ url, locals }) {
	if (!locals.user) error(401, 'Sign in first');
	return json({ churches: await searchChurches(locals.db, url.searchParams.get('q') ?? '') });
}

/** POST /api/churches {name, city, region, country}: makes the page, with you as its admin and a member */
export async function POST({ request, url, locals }) {
	if (!locals.user) error(401, 'Sign in first');
	// Only this site's own pages may make a church page
	if (request.headers.get('origin') !== url.origin) error(403, 'Cross-site requests are not allowed');
	if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) error(415, 'Send JSON');
	const body = await request.json().catch(() => ({}));
	try {
		const church = await createChurchPage(locals.db, { creatorId: locals.user.id, name: body.name, city: body.city, region: body.region, country: body.country });
		return json({ church });
	} catch (e) {
		if (e instanceof ProfileError || e instanceof MatchError || e instanceof AccountError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
}
