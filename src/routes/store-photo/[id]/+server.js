// A storefront item's photo, for signed-in members. The bytes were checked to be a JPEG, PNG, WebP or GIF
// (storefronts.js), and the headers keep the browser from treating them as anything but an image.
import { error } from '@sveltejs/kit';
import { itemPhoto } from '#lib/server/storefronts.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params, locals }) {
	const photo = await itemPhoto(locals.db, params.id);
	if (!photo) error(404, 'No photo');
	return new Response(photo.bytes, {
		headers: {
			'Content-Type': photo.mime,
			'Content-Length': String(photo.bytes.length),
			'Cache-Control': 'private, max-age=86400',
			'Content-Security-Policy': "default-src 'none'; sandbox",
			'Content-Disposition': 'inline'
		}
	});
}
