// What waits for a Kingdom Connect admin (file 12 shows the count in Me; the full panel comes with file 25)
import { hasStaffRole } from './accounts.js';

/** Items waiting for review, by queue, and their total */
export async function reviewCounts(db) {
	const { rows } = await db.query(
		`select (select count(*)::int from church_claims where status = 'pending') as claims,
		        (select count(*)::int from church_petitions where status = 'pending') as petitions,
		        (select count(*)::int from store_orders where status = 'disputed') as disputes`);
	const c = rows[0];
	return { churches: c.claims + c.petitions, disputes: c.disputes, total: c.claims + c.petitions + c.disputes };
}

/** The review counts if this member is an admin, otherwise null */
export async function adminCountsFor(db, accountId) {
	return (await hasStaffRole(db, accountId, 'admin')) ? reviewCounts(db) : null;
}
