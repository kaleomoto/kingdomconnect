// Accounts, sign-in sessions, .tru names, staff roles and organizations (Gherkin files 01, 09, 10, 29).
import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { handleIsWellFormed, slugifyHandle } from '../units.js';
import { textIsClean, usernameIsClean } from '../wordfilter.js';
import { createOwnerWallets } from './ledger.js';

const scrypt = promisify(_scrypt);
const SESSION_DAYS = 30;

export class AccountError extends Error {
	constructor(code, message, field = null) {
		super(message);
		this.code = code;
		this.field = field;
	}
}

// ── Passwords: scrypt with a random salt; only the hash is stored ──
export async function hashPassword(password) {
	const salt = randomBytes(16);
	const key = /** @type {Buffer} */ (await scrypt(password, salt, 64));
	return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function verifyPassword(password, stored) {
	if (!stored) return false; // accounts made with Google or Apple have no password
	const [alg, salt, hash] = String(stored).split('$');
	if (alg !== 'scrypt') return false;
	const key = /** @type {Buffer} */ (await scrypt(password, Buffer.from(salt, 'base64'), 64));
	const want = Buffer.from(hash, 'base64');
	return want.length === key.length && timingSafeEqual(want, key);
}

// ── .tru names: one table for people, churches, businesses and groups ──
export async function handleAvailable(q, handle) {
	const h = slugifyHandle(handle);
	if (!handleIsWellFormed(h) || !usernameIsClean(h)) return false;
	const { rows } = await q.query(`select 1 from handles where handle = $1`, [h]);
	return rows.length === 0;
}
export async function resolveHandle(q, handle) {
	const h = slugifyHandle(String(handle || '').replace(/^@/, '').replace(/\.tru$/, ''));
	const { rows } = await q.query(
		`select h.handle, h.owner_type, h.owner_id, coalesce(a.display_name, o.name) as name
		 from handles h left join accounts a on h.owner_type = 'person' and a.id = h.owner_id and a.deleted_at is null
		 left join organizations o on h.owner_type in ('church', 'business') and o.id = h.owner_id and o.deleted_at is null
		 where h.handle = $1`,
		[h]
	);
	const r = rows[0];
	return r && r.name ? { handle: r.handle, ownerType: r.owner_type, ownerId: r.owner_id, name: r.name } : null;
}

// ── Sign up, sign in, sessions ──
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** @returns {Promise<{ accountId: string, token: string }>} */
/** Check a name and .tru username the way the sign-up form does; returns the cleaned values */
export function checkProfile({ name, handle }) {
	name = String(name || '').trim();
	const h = slugifyHandle(handle || name);
	if (name.length < 1 || name.length > 60) throw new AccountError('name', 'Enter your name', 'name');
	if (!textIsClean(name)) throw new AccountError('name', "That name isn't allowed — please reword it.", 'name');
	if (!handleIsWellFormed(h)) throw new AccountError('handle', 'Your .tru name needs 3–20 letters, numbers or _', 'handle');
	if (!usernameIsClean(h)) throw new AccountError('handle', "That username isn't allowed — please pick another.", 'handle');
	return { name, handle: h };
}

/** Make the account, its .tru name and its wallets inside a transaction */
export async function insertAccount(q, { email, passwordHash = null, name, handle }) {
	if ((await q.query(`select 1 from accounts where email = $1`, [email])).rows.length) throw new AccountError('email', 'An account already uses that email', 'email');
	if ((await q.query(`select 1 from handles where handle = $1`, [handle])).rows.length) throw new AccountError('handle', `@${handle}.tru is already taken`, 'handle');
	const { rows } = await q.query(`insert into accounts (email, password_hash, display_name) values ($1, $2, $3) returning id`, [email, passwordHash, name]);
	const id = rows[0].id;
	await q.query(`insert into handles (handle, owner_type, owner_id) values ($1, 'person', $2)`, [handle, id]);
	await createOwnerWallets(q, 'person', id);
	return id;
}

/** Note the version of the Terms, Privacy Policy and Community Guidelines a new member agreed to (file 27) */
export async function recordTermsAccepted(q, accountId, version) {
	if (version) await q.query(`update accounts set terms_version = $2, terms_accepted_at = now() where id = $1`, [accountId, version]);
}

/** termsVersion: the legal pages' version the member agreed to (the sign-up page requires it) */
export async function signUp(db, { name, handle, email, password, termsVersion = null }) {
	const profile = checkProfile({ name, handle });
	email = String(email || '').trim().toLowerCase();
	if (!emailOk(email)) throw new AccountError('email', 'Enter a valid email address', 'email');
	if (String(password || '').length < 8) throw new AccountError('password', 'Use at least 8 characters for your password', 'password');
	const passwordHash = await hashPassword(password);
	const accountId = await db.transaction(async (q) => {
		const id = await insertAccount(q, { email, passwordHash, ...profile });
		await recordTermsAccepted(q, id, termsVersion);
		return id;
	});
	return { accountId, token: await createSession(db, accountId) };
}

export async function signIn(db, { email, password }) {
	const { rows } = await db.query(`select id, password_hash from accounts where email = $1 and deleted_at is null`, [String(email || '').trim().toLowerCase()]);
	const ok = rows[0] && (await verifyPassword(String(password || ''), rows[0].password_hash));
	if (!ok && rows[0] && !rows[0].password_hash) throw new AccountError('credentials', 'This account signs in with Google or Apple. Use the button below.');
	if (!ok) throw new AccountError('credentials', "That email and password don't match an account");
	return { accountId: rows[0].id, token: await createSession(db, rows[0].id) };
}

const tokenHash = (token) => createHash('sha256').update(token).digest('hex');

export async function createSession(db, accountId) {
	const token = randomBytes(32).toString('base64url');
	await db.query(`insert into sessions (token_hash, account_id, expires_at) values ($1, $2, now() + ($3 || ' days')::interval)`, [tokenHash(token), accountId, String(SESSION_DAYS)]);
	return token;
}

/** The signed-in account for a session cookie, or null */
export async function sessionAccount(db, token) {
	if (!token) return null;
	const { rows } = await db.query(
		`select a.id, a.display_name, a.email, a.plan, a.id_verified, a.trading_open, h.handle,
		        coalesce((select array_agg(role) from staff_roles r where r.account_id = a.id), '{}') as staff_roles
		 from sessions s join accounts a on a.id = s.account_id
		 left join handles h on h.owner_type = 'person' and h.owner_id = a.id
		 where s.token_hash = $1 and s.expires_at > now() and a.deleted_at is null`,
		[tokenHash(token)]
	);
	const r = rows[0];
	return r ? { id: r.id, name: r.display_name, email: r.email, handle: r.handle, plan: r.plan, idVerified: r.id_verified, tradingOpen: r.trading_open, staffRoles: r.staff_roles || [] } : null;
}

export async function signOut(db, token) {
	if (token) await db.query(`delete from sessions where token_hash = $1`, [tokenHash(token)]);
}

// ── Staff roles, checked on the server ──
export async function hasStaffRole(q, accountId, role) {
	const { rows } = await q.query(`select 1 from staff_roles where account_id = $1 and role = $2`, [accountId, role]);
	return rows.length > 0;
}
export async function grantStaffRole(db, { byId, accountId, role }) {
	await db.transaction(async (q) => {
		await q.query(`insert into staff_roles (account_id, role) values ($1, $2) on conflict do nothing`, [accountId, role]);
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, 'grant_staff_role', $2)`, [byId || null, JSON.stringify({ accountId, role })]);
	});
}

// ── Churches and businesses ──
export async function createOrganization(db, { kind, name, handle, creatorId }) {
	const h = slugifyHandle(handle || name);
	if (!textIsClean(name)) throw new AccountError('name', "That name isn't allowed — please reword it.", 'name');
	if (!handleIsWellFormed(h) || !usernameIsClean(h)) throw new AccountError('handle', "That .tru name isn't allowed", 'handle');
	return db.transaction(async (q) => {
		if ((await q.query(`select 1 from handles where handle = $1`, [h])).rows.length) throw new AccountError('handle', `@${h}.tru is already taken`, 'handle');
		const { rows } = await q.query(`insert into organizations (kind, name) values ($1, $2) returning id`, [kind, name]);
		const id = rows[0].id;
		await q.query(`insert into handles (handle, owner_type, owner_id) values ($1, $2, $3)`, [h, kind, id]);
		await q.query(`insert into org_roles (org_id, account_id, role) values ($1, $2, 'admin')`, [id, creatorId]);
		await createOwnerWallets(q, kind, id);
		return id;
	});
}

/** Only an organization's admins add or remove roles */
export async function setOrgRole(db, { byId, orgId, accountId, role, remove = false }) {
	return db.transaction(async (q) => {
		const admin = (await q.query(`select 1 from org_roles where org_id = $1 and account_id = $2 and role = 'admin'`, [orgId, byId])).rows.length;
		if (!admin) throw new AccountError('forbidden', 'Only admins can change the team');
		if (remove) await q.query(`delete from org_roles where org_id = $1 and account_id = $2 and role = $3`, [orgId, accountId, role]);
		else await q.query(`insert into org_roles (org_id, account_id, role) values ($1, $2, $3) on conflict do nothing`, [orgId, accountId, role]);
		await q.query(`insert into audit_log (actor_id, action, detail) values ($1, $2, $3)`, [byId, remove ? 'remove_org_role' : 'add_org_role', JSON.stringify({ orgId, accountId, role })]);
	});
}
