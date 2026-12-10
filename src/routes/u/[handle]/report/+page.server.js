// Reporting time or money fraud from someone's profile (files 02, 20)
import { error, fail } from '@sveltejs/kit';
import { profileByHandle } from '#lib/server/profiles.js';
import { FRAUD_REASONS, REPORT_SENT, SafetyError, reportFraud } from '#lib/server/safety.js';

async function subject(locals, handle) {
	const p = await profileByHandle(locals.db, handle, locals.user.id);
	if (!p) error(404, 'No one has that .tru name');
	if (p.isOwn) error(400, 'You can’t report yourself');
	return p;
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, params }) {
	const p = await subject(locals, params.handle);
	return { who: { name: p.name, handle: p.handle }, reasons: FRAUD_REASONS };
}

/** @type {import('./$types').Actions} */
export const actions = {
	default: async ({ locals, params, request }) => {
		const p = await subject(locals, params.handle);
		const f = await request.formData();
		const values = { reason: String(f.get('reason') || ''), details: String(f.get('details') || '') };
		try {
			await reportFraud(locals.db, { reporterId: locals.user.id, subjectId: p.id, ...values });
		} catch (e) {
			if (e instanceof SafetyError) return fail(400, { ...values, error: e.message });
			throw e;
		}
		return { sent: REPORT_SENT };
	}
};
