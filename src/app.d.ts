declare global {
	namespace App {
		interface Locals {
			db: import('#lib/server/db.js').Database;
			sessionToken: string | null;
			user: { id: string; name: string; email: string; handle: string; plan: string; idVerified: boolean; tradingOpen: boolean; staffRoles: string[] } | null;
			grant: { days: number; amount: bigint } | null;
		}
	}
}
export {};
