// My statement, ready to print (file 13)
import { statementRows } from '#lib/server/statement.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	return { rows: await statementRows(locals.db, locals.user.id), printedAt: new Date().toISOString() };
}
