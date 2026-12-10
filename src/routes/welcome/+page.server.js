// Setting up a profile after joining (Gherkin file 01). Optional: "Skip for now" goes straight in.
import { fail, redirect } from '@sveltejs/kit';
import { MatchError } from '#lib/server/match.js';
import { ProfileError, churchesOf, finishSetup, skipSetup } from '#lib/server/profiles.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	const a = (await locals.db.query(`select bio, job_title, website, city, region, country from accounts where id = $1`, [locals.user.id])).rows[0];
	return { me: { bio: a.bio, jobTitle: a.job_title, website: a.website, city: a.city ?? '', region: a.region ?? '', country: a.country ?? 'US' }, churches: await churchesOf(locals.db, locals.user.id) };
}

const fields = (f) => ({
	bio: String(f.get('bio') ?? ''), jobTitle: String(f.get('jobTitle') ?? ''), website: String(f.get('website') ?? ''),
	city: String(f.get('city') ?? ''), region: String(f.get('region') ?? ''), country: String(f.get('country') ?? ''), churchIds: f.getAll('church').map(String)
});

/** @type {import('./$types').Actions} */
export const actions = {
	enter: async ({ request, locals }) => {
		const input = fields(await request.formData());
		try {
			await finishSetup(locals.db, locals.user.id, input);
		} catch (e) {
			if (e instanceof ProfileError || e instanceof MatchError) return fail(400, { error: e.message, field: e.field });
			throw e;
		}
		redirect(303, '/match');
	},
	skip: async ({ request, locals }) => {
		await skipSetup(locals.db, locals.user.id, fields(await request.formData()));
		redirect(303, '/match');
	}
};
