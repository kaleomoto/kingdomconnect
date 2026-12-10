/** @type {import('./$types').LayoutServerLoad} */
export function load({ locals }) {
	return {
		user: locals.user,
		grant: locals.grant ? { days: locals.grant.days, amount: locals.grant.amount.toString() } : null
	};
}
