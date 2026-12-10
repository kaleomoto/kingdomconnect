// A member's profile photo. Only square JPEGs are ever stored (profiles.js), and the headers keep the
// browser from treating the bytes as anything but an image.
import { error } from '@sveltejs/kit';
import { photoBytes } from '#lib/server/profiles.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params, locals }) {
	const bytes = await photoBytes(locals.db, params.id);
	if (!bytes) error(404, 'No photo');
	return new Response(bytes, {
		headers: {
			'Content-Type': 'image/jpeg',
			'Content-Length': String(bytes.length),
			// The address changes (?v=) whenever the photo does, so it can be kept a long time
			'Cache-Control': 'private, max-age=31536000, immutable',
			'Content-Security-Policy': "default-src 'none'; sandbox",
			'Content-Disposition': 'inline'
		}
	});
}
