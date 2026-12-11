// The form actions every page with Testimonials shares (profiles, churches, businesses; file 11).
// `targetOf(event)` says whose page it is: { type, id }.
import { fail } from '@sveltejs/kit';
import {
	TestimonialError, deleteTestimonial, pinTestimonial, replyToTestimonial, unpinTestimonial, writeTestimonial
} from './testimonials.js';

/** @param {(event: any) => Promise<{type: string, id: string}>} targetOf */
export function testimonialActions(targetOf) {
	const run = (fn) => async (event) => {
		const f = await event.request.formData();
		const meId = event.locals.user.id;
		const field = (k) => String(f.get(k) ?? '');
		try {
			const r = await fn({ event, f, field, meId, db: event.locals.db });
			return { action: 'testimonial', message: r?.message ?? null };
		} catch (e) {
			if (e instanceof TestimonialError) return fail(400, { action: 'testimonial', error: e.message, draft: field('content') });
			throw e;
		}
	};
	return {
		testify: run(async ({ event, field, meId, db }) => {
			const s = field('sentiment');
			return writeTestimonial(db, { authorId: meId, target: await targetOf(event), content: field('content'), sentiment: s === 'favorable' || s === 'unfavorable' ? s : null });
		}),
		treply: run(({ field, meId, db }) => replyToTestimonial(db, { authorId: meId, testimonialId: field('testimonialId'), content: field('content') })),
		tdelete: run(({ field, meId, db }) => deleteTestimonial(db, { actorId: meId, testimonialId: field('testimonialId') })),
		tpin: run(({ field, meId, db }) => pinTestimonial(db, { actorId: meId, testimonialId: field('testimonialId') })),
		tunpin: run(({ field, meId, db }) => unpinTestimonial(db, { actorId: meId, testimonialId: field('testimonialId') }))
	};
}
