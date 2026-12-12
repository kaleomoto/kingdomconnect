// The Cucumber world: everything a scenario needs, created lazily so scenarios that aren't built yet stay cheap.
// - db():     a fresh Postgres (PGlite) for this scenario, cloned from a migrated template in ~0.2s
// - chain():  fresh TRUc and LedgerAnchor contracts on a shared local Hardhat chain
// - page():   a browser page on the real SvelteKit app, which runs in this process against db()
import { setWorldConstructor, World, Before, After, AfterAll, BeforeStep, setDefaultTimeout } from '@cucumber/cucumber';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { openDatabase, readMigrations } from '../../src/lib/server/db.js';
import { prepareDatabase } from '../../src/lib/server/app.js';
import { signUp, createOrganization, setOrgRole } from '../../src/lib/server/accounts.js';
import { postTransaction, ownerWalletId, systemWalletId, balancesFor } from '../../src/lib/server/ledger.js';
import { slugifyHandle, parseEntry, ENTRY_UNIT } from '../../src/lib/units.js';
import { TEST_ENV, fake, routeProviders } from './fake-providers.mjs';

setDefaultTimeout(90_000);

// ── Database ──
let template = null;
async function freshDatabase() {
	if (!template) {
		const db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations());
		template = await db.raw.dumpDataDir('none');
		await db.close();
	}
	return openDatabase({ dataDir: 'memory', loadDataDir: template });
}

// ── Local chain (started once, on first use) ──
const CHAIN_PORT = 8549;
let chainNode = null, chainReady = null;
function startChain() {
	chainReady ||= new Promise((ok, bad) => {
		chainNode = spawn('node_modules/.bin/hardhat', ['node', '--port', String(CHAIN_PORT)], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
		const t = setTimeout(() => bad(new Error('the local chain did not start')), 60_000);
		chainNode.stdout.on('data', (d) => { if (String(d).includes('Started HTTP')) { clearTimeout(t); ok(); } });
		chainNode.on('exit', (code) => bad(new Error(`hardhat exited with ${code}`)));
	});
	return chainReady;
}

// ── App and browser (started once, on first use) ──
const APP_PORT = 5179;
// localhost, not 127.0.0.1: browsers treat it as secure, so Apple's SameSite=None; Secure cookie works over http
export const APP_URL = `http://localhost:${APP_PORT}`;
let vite = null, appReady = null, browser = null;
function startApp() {
	appReady ||= (async () => {
		// Google and Apple sign-in, set up with test keys (see fake-providers.mjs)
		Object.assign(process.env, TEST_ENV);
		const { createServer } = await import('vite');
		vite = await createServer({ server: { port: APP_PORT, strictPort: true, hmr: false }, logLevel: 'error' });
		await vite.listen();
		const { chromium } = await import('playwright');
		browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
	})();
	return appReady;
}

const T = () => JSON.parse(readFileSync('contracts/artifacts/TRUc.json', 'utf8'));
const A = () => JSON.parse(readFileSync('contracts/artifacts/LedgerAnchor.json', 'utf8'));
const F = () => JSON.parse(readFileSync('contracts/artifacts/MockPriceFeed.json', 'utf8'));

// Display names the spec uses for the people it mentions
const PEOPLE = { marcus: 'Marcus T.', priya: 'Priya S.', rachel: 'Rachel K.' };
const ORG_KIND = (name) => (/church|ministr|chapel|fellowship/i.test(name) ? 'church' : 'business');

export class KingdomWorld extends World {
	constructor(options) {
		super(options);
		this._db = null; this._chain = null; this._page = null; this._ctx = null;
		this.people = new Map(); // lower-case first name or handle → { id, name, handle }
		this.orgs = new Map(); // name → { id, kind, handle }
		this.me = null; // the person "I" am
		this.paying = null; // { type, id } when "I'm paying from" a church or business wallet
		this.result = null; this.error = null; this.message = null; // the server's answer to the last action
	}

	async db() {
		if (!this._db) {
			this._db = await freshDatabase();
			globalThis.__kingdomConnectTestDatabase = this._db;
		}
		return this._db;
	}

	/** Run a server action and keep what it answered, refused or said */
	async attempt(fn) {
		this.result = null; this.error = null; this.message = null; this.acted = true;
		try { this.result = await fn(); } catch (e) { this.error = e; this.message = e.message; }
		return this.result;
	}

	// ── People and pages ──
	/** The Background's sign-in is remembered, and the account made just before the first step that runs */
	signedInAs(name, handle) {
		this.pendingMe = { name, handle };
	}

	key(name) { return String(name).trim().replace(/'s$/, '').split(/\s+/)[0].toLowerCase(); }

	/** Find or create a member by name ("Marcus", "Marcus T.") */
	async person(name, handle) {
		const k = this.key(name);
		if (this.people.has(k)) return this.people.get(k);
		const db = await this.db();
		const display = PEOPLE[k] || name;
		let h = handle || slugifyHandle(display);
		const r = await signUp(db, { name: display, handle: h, email: `${h}@example.com`, password: 'password123' });
		const p = { id: r.accountId, name: display, handle: h, token: r.token };
		this.people.set(k, p);
		return p;
	}

	/** Find or create a church or business; the creator (or I) becomes its admin */
	async org(name, { kind = ORG_KIND(name), handle } = {}) {
		if (this.orgs.has(name)) return this.orgs.get(name);
		const db = await this.db();
		const creator = await this.person('Pastor Admin', 'orgfounder');
		const id = await createOrganization(db, { kind, name, handle: handle || slugifyHandle(name), creatorId: creator.id });
		const o = { id, kind, name, handle: handle || slugifyHandle(name), adminId: creator.id };
		this.orgs.set(name, o);
		return o;
	}

	async giveRole(orgName, person, role) {
		const o = await this.org(orgName);
		if (role === 'member') return o; // no role at all
		await setOrgRole(await this.db(), { byId: o.adminId, orgId: o.id, accountId: person.id, role });
		return o;
	}

	// ── Money ──
	/** Owner reference for "I", a name, or a church or business */
	async owner(who) {
		if (!who || /^(I|me|my)$/i.test(who)) return { type: 'person', id: this.me.id };
		const name = String(who).replace(/^"|"$/g, '');
		if (this.orgs.has(name) || /church|repair|boats?|ministr/i.test(name)) { const o = await this.org(name); return { type: o.kind, id: o.id }; }
		const p = await this.person(name);
		return { type: 'person', id: p.id };
	}

	async balance(owner, token, kind = 'main') {
		const b = await balancesFor(await this.db(), owner.type, owner.id);
		return BigInt(b[token]?.[kind]?.amount ?? 0);
	}

	/** Set a wallet's balance to an exact amount (taken from, or returned to, Mint or the Jubilee Supply) */
	async setBalance(owner, token, amount) {
		const db = await this.db();
		const now = await this.balance(owner, token);
		const diff = amount - now;
		if (diff === 0n) return;
		const source = await systemWalletId(db, token === 'TRUC' ? 'jubilee_supply' : 'mint', token);
		const wallet = await ownerWalletId(db, owner.type, owner.id, 'main', token);
		await postTransaction(db, { type: 'test_setup', memo: 'Test setup', entries: [{ walletId: source, amount: -diff }, { walletId: wallet, amount: diff }] });
	}

	// ── Chain ──
	async chain() {
		if (this._chain) return this._chain;
		await startChain();
		const { ContractFactory, HDNodeWallet, JsonRpcProvider } = await import('ethers');
		const { chainConfig } = await import('../../src/lib/server/chain/bridge.js');
		const RPC = `http://127.0.0.1:${CHAIN_PORT}`;
		const p = new JsonRpcProvider(RPC, 31337, { staticNetwork: true, cacheTimeout: -1 });
		const [stewards, custody, anchorer] = await Promise.all([0, 1, 2].map((i) => p.getSigner(i)));
		const t = T(), a = A(), f = F();
		const truc = await (await new ContractFactory(t.abi, t.bytecode, stewards).deploy(await stewards.getAddress())).waitForDeployment();
		const anchor = await (await new ContractFactory(a.abi, a.bytecode, stewards).deploy(await stewards.getAddress(), await anchorer.getAddress())).waitForDeployment();
		// A stand-in for the BNB/USD price feed: $600, with 8 decimals like Chainlink's
		const feed = await (await new ContractFactory(f.abi, f.bytecode, stewards).deploy(8, 600n * 10n ** 8n)).waitForDeployment();
		// Back the ledger's genesis: 7,000,000 TRUc issued into custody
		await (await truc.issue(await custody.getAddress(), 7_000_000n * 10n ** 12n)).wait();
		const cfg = chainConfig({
			CHAIN_RPC_URL: RPC, CHAIN_ID: '31337', TRUC_TOKEN_ADDRESS: await truc.getAddress(), LEDGER_ANCHOR_ADDRESS: await anchor.getAddress(),
			DEPOSIT_XPUB: HDNodeWallet.createRandom(undefined, "m/44'/60'/0'/0").neuter().extendedKey, DEPOSIT_CONFIRMATIONS: '0',
			WITHDRAW_REVIEW_LIMIT_TRUC: '1000', LOCAL_UNLOCKED_SIGNERS: 'true', BNB_USD_FEED: await feed.getAddress()
		});
		// Until the market opens, an admin sets the TRUc price
		const { setTrucPrice } = await import('../../src/lib/server/chain/fees.js');
		const { grantStaffRole } = await import('../../src/lib/server/accounts.js');
		const admin = await this.person('Admin', 'kcadmin');
		await grantStaffRole(await this.db(), { accountId: admin.id, role: 'admin' });
		if (!this.noTrucPrice) await setTrucPrice(this._db, { adminId: admin.id, usd: '0.50' });
		this._chain = { p, stewards, custody, anchorer, truc, anchor, feed, cfg, t, admin, signer: (i) => p.getSigner(i) };
		return this._chain;
	}

	// ── Browser ──
	async page() {
		if (this._page) return this._page;
		await this.db();
		await startApp();
		this._ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, baseURL: APP_URL });
		this._page = await this._ctx.newPage();
		await routeProviders(this._page);
		return this._page;
	}

	/** Another browser signed in as someone, e.g. with its own clock: { timezoneId: 'Asia/Tokyo' } */
	async browserAs(who, options = {}) {
		await this.page();
		const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, baseURL: APP_URL, ...options });
		(this._extraCtx ||= []).push(ctx);
		await ctx.addCookies([{ name: 'kc_session', value: who.token, url: APP_URL }]);
		const page = await ctx.newPage();
		await routeProviders(page);
		return page;
	}

	/** Open a path and wait until the page is interactive */
	async open(path) {
		const page = await this.page();
		await page.goto(path);
		await page.waitForSelector('html[data-ready]');
		return page;
	}
}

/** "5,000" → 5000n in the token's smallest stored unit */
export function amountOf(token, text) {
	const v = parseEntry(token, String(text).replace(/,/g, ''));
	if (v == null) throw new Error(`can't read ${text} as ${token}`);
	return v;
}
export const TOKEN_BY_UNIT = { TRUgv: 'TRUG', TRUgac: 'TRUG', TRUg: 'TRUG', TRUtys: 'TRUT', TRUtyu: 'TRUT', TRUt: 'TRUT', TRUcys: 'TRUC', TRUc: 'TRUC' };
// How many decimal places each written unit has relative to the stored unit (TRUgv, TRUtys, TRUcys)
const PLACES = { TRUgv: 0, TRUgac: 6, TRUg: 12, TRUtys: 0, TRUtyu: 6, TRUt: 12, TRUcys: 0, TRUc: 12 };
/** "2.5" in a unit → the stored whole number, or throws if it can't be stored exactly */
export function coins(unit, text) {
	const places = PLACES[unit];
	if (places == null) throw new Error(`unknown unit ${unit}`);
	const [i, f = ''] = String(text).replace(/,/g, '').trim().split('.');
	if (f.length > places) throw new Error(`${text} ${unit} can't be stored exactly`);
	return BigInt(i || '0') * 10n ** BigInt(places) + BigInt((f + '0'.repeat(places)).slice(0, places) || '0');
}
export { ENTRY_UNIT };

setWorldConstructor(KingdomWorld);

// Most scenarios in the spec aren't built yet, so their steps are undefined and never run. Making the
// signed-in account only when a real step is about to run keeps those scenarios free.
let stepsRun = 0;
BeforeStep(async function ({ pickleStep }) {
	stepsRun++;
	if (this.pendingMe && !/^I am signed in as /.test(pickleStep.text)) {
		const { name, handle } = this.pendingMe;
		this.pendingMe = null;
		this.me = await this.person(name, handle);
	}
});

/** The Sabbath rule (file 18) is checked at a Wednesday noon, UTC, unless a scenario moves it */
export const WEEKDAY_NOON = Date.UTC(2026, 11, 16, 12);
Before(function () {
	fake.reset();
	globalThis.__kcSabbathNow = WEEKDAY_NOON;
	delete globalThis.__kcNow;
});

After(async function () {
	await this._ctx?.close().catch(() => {});
	for (const ctx of this._extraCtx ?? []) await ctx.close().catch(() => {});
	if (this._chain) this._chain.p.destroy();
	if (globalThis.__kingdomConnectTestDatabase === this._db) delete globalThis.__kingdomConnectTestDatabase;
	await this._db?.close().catch(() => {});
});

AfterAll(async function () {
	await browser?.close().catch(() => {});
	await vite?.close().catch(() => {});
	const { closeProviders } = await import('../../src/lib/server/chain/bridge.js');
	closeProviders();
	if (chainNode) try { process.kill(-chainNode.pid); } catch {}
});
