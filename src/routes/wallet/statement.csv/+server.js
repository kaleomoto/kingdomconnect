// Download my statement as a spreadsheet (file 13)
import { error } from '@sveltejs/kit';
import { statementCsv, statementRows } from '#lib/server/statement.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ locals }) {
	if (!locals.user) error(401, 'Sign in to download your statement');
	const csv = statementCsv(await statementRows(locals.db, locals.user.id));
	const day = new Date().toISOString().slice(0, 10);
	return new Response(csv, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="kingdom-connect-statement-${day}.csv"`,
			'cache-control': 'private, no-store'
		}
	});
}
