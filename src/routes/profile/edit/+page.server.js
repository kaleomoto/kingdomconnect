// Edit profile (Gherkin file 02): name, .tru name, photo, bio, job, website, place, time zone and churches
import { fail, redirect } from '@sveltejs/kit';
import { AccountError } from '#lib/server/accounts.js';
import { MatchError } from '#lib/server/match.js';
import { marriageOf } from '#lib/server/marriages.js';
import { firstName } from '#lib/marriage.js';
import { ProfileError, churchesOf, photoUrl, removePhoto, setPhoto, updateProfile } from '#lib/server/profiles.js';

/** "Married to Rachel K.", or a request that's waiting (file 08) */
async function marriageLine(db, meId) {
	const m = await marriageOf(db, meId);
	if (!m) return null;
	if (m.linked) return `Married to ${m.spouse?.name}`;
	return m.iRequested ? `Waiting for ${firstName(m.spouse?.name)} to confirm your marriage link` : `${m.spouse?.name} wants to link as married · Review`;
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	const a = (await locals.db.query(
		`select display_name, bio, job_title, website, city, region, country, time_zone, photo_version from accounts where id = $1`, [locals.user.id])).rows[0];
	return {
		me: {
			name: a.display_name, handle: locals.user.handle, bio: a.bio, jobTitle: a.job_title, website: a.website,
			city: a.city ?? '', region: a.region ?? '', country: a.country ?? 'US', timeZone: a.time_zone, photo: photoUrl(locals.user.id, a.photo_version)
		},
		churches: await churchesOf(locals.db, locals.user.id),
		marriageLine: await marriageLine(locals.db, locals.user.id)
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	save: async ({ request, locals }) => {
		const f = await request.formData();
		const input = {
			name: String(f.get('name') ?? ''), handle: String(f.get('handle') ?? ''), bio: String(f.get('bio') ?? ''),
			jobTitle: String(f.get('jobTitle') ?? ''), website: String(f.get('website') ?? ''),
			city: String(f.get('city') ?? ''), region: String(f.get('region') ?? ''), country: String(f.get('country') ?? ''),
			timeZone: String(f.get('timeZone') ?? 'auto'), churchIds: f.getAll('church').map(String)
		};
		let handle;
		try {
			({ handle } = await updateProfile(locals.db, locals.user.id, input));
		} catch (e) {
			if (e instanceof ProfileError || e instanceof AccountError || e instanceof MatchError) return fail(400, { error: e.message, field: e.field });
			throw e;
		}
		redirect(303, `/u/${handle}?saved=1`);
	},
	photo: async ({ request, locals }) => {
		const file = (await request.formData()).get('photo');
		if (!(file instanceof File)) return fail(400, { photoError: 'Choose a photo' });
		try {
			await setPhoto(locals.db, locals.user.id, new Uint8Array(await file.arrayBuffer()));
		} catch (e) {
			if (e instanceof ProfileError) return fail(400, { photoError: e.message });
			throw e;
		}
		return { photoSaved: true };
	},
	removePhoto: async ({ locals }) => {
		await removePhoto(locals.db, locals.user.id);
		return { photoRemoved: true };
	}
};
