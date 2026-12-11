// The server's settings (SvelteKit 3 reads them from here; see .env.example for what each one does).
// None are sent to the browser. Each is optional here, and the code that uses it says what happens without it.
import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (description) => ({ description, schema: (/** @type {string | undefined} */ v) => (v ? v : undefined) });

export const variables = defineEnvVars({
	DATABASE_URL: optional('Postgres connection string (Supabase). Empty: the built-in PGlite database.'),
	PGLITE_DIR: optional('Where PGlite keeps its files when DATABASE_URL is empty. Default ./.data/pglite'),
	CRON_SECRET: optional('Vercel Cron sends this as a Bearer token to /api/cron/*. Without it the jobs refuse every call.'),
	CHAIN_RPC_URL: optional('BNB Smart Chain RPC URL. Empty: no chain connected.'),
	CHAIN_ID: optional('56 = BNB Smart Chain, 97 = testnet, 31337 = local'),
	TRUC_TOKEN_ADDRESS: optional('The TRUc contract'),
	LEDGER_ANCHOR_ADDRESS: optional('The LedgerAnchor contract'),
	DEPOSIT_XPUB: optional('Extended public key that members’ deposit addresses come from'),
	DEPOSIT_CONFIRMATIONS: optional('Blocks before a deposit counts. Default 15'),
	CHAIN_WEBHOOK_SECRET: optional('Shared secret the blockchain data provider sends as x-kc-webhook-secret'),
	WITHDRAW_REVIEW_LIMIT_TRUC: optional('Withdrawals above this many TRUc wait for an admin. Default 1000'),
	BNB_USD_FEED: optional('Chainlink BNB/USD price feed address, for withdrawal fees'),
	BNB_USD_PRICE: optional('A fixed BNB price for local or testnet use; ignored on BNB Smart Chain'),
	PRICE_MAX_AGE_SECONDS: optional('A BNB price older than this is not used. Default 3600'),
	LOCAL_UNLOCKED_SIGNERS: optional('true: sign with the local test chain’s unlocked accounts (chain 31337 only)'),
	DEV_BRIDGE_PRIVATE_KEY: optional('Testnet only. The live app signs through a key management service.'),
	DEV_ANCHOR_PRIVATE_KEY: optional('Testnet only. The live app signs through a key management service.'),
	PAYMENTS_TEST_MODE: optional('true: TRUgac and plans are paid by a test provider that confirms at once, with no card. Local use and the spec only; ignored on Vercel. Empty: purchases wait for a card payment provider.'),
	APP_ORIGIN: optional('This site’s address, e.g. https://kingdomconnect.app, used in Google and Apple redirect URLs. Default: the request’s own origin'),
	GOOGLE_CLIENT_ID: optional('Google sign-in: the OAuth client ID from Google Cloud'),
	GOOGLE_CLIENT_SECRET: optional('Google sign-in: the OAuth client secret'),
	APPLE_CLIENT_ID: optional('Sign in with Apple: the Services ID (e.g. app.kingdomconnect.signin)'),
	APPLE_TEAM_ID: optional('Sign in with Apple: your Apple Developer team ID'),
	APPLE_KEY_ID: optional('Sign in with Apple: the key ID of the Sign in with Apple key'),
	APPLE_PRIVATE_KEY: optional('Sign in with Apple: the contents of the .p8 key file')
});
