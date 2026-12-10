// File 29: the server platform (the parts the foundation builds)
import { When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { signUp, signIn, sessionAccount, createOrganization } from '../../src/lib/server/accounts.js';
import { send } from '../../src/lib/server/money.js';
import { postTransaction, ownerWalletId, systemWalletId } from '../../src/lib/server/ledger.js';

When('anything tries to write to the money tables without going through the server\'s rules', async function () {
	const db = await this.db();
	// What a browser or phone gets from the database: a role with table grants, as Supabase's anon and
	// authenticated roles have. Row level security is on with no policies, so it can't touch anything.
	await db.query(`do $$ begin if not exists (select 1 from pg_roles where rolname = 'webclient') then create role webclient; end if; end $$`);
	await db.query(`grant usage on schema public to webclient; grant select, insert, update, delete on all tables in schema public to webclient`);
	const wallet = await ownerWalletId(db, 'person', this.me.id, 'main', 'TRUG');
	this.refusals = [];
	for (const sql of [
		`insert into balances (wallet_id, amount) values ('${wallet}', 1000000) on conflict (wallet_id) do update set amount = 1000000`,
		`update balances set amount = 1000000 where wallet_id = '${wallet}'`,
		`insert into ledger_entries (tx_seq, wallet_id, token, amount) values (1, '${wallet}', 'TRUG', 1000000)`,
		`insert into wallets (owner_type, owner_id, kind, token) values ('person', gen_random_uuid(), 'main', 'TRUG')`
	]) {
		let refused = false, changed = 0;
		try {
			await db.transaction(async (q) => {
				await q.query(`set local role webclient`);
				const r = await q.query(sql);
				changed = r.affectedRows ?? r.rowCount ?? 0;
			});
		} catch { refused = true; }
		this.refusals.push({ sql, refused: refused || changed === 0 });
	}
});
Then('the database refuses it', async function () {
	assert.deepEqual(this.refusals.filter((r) => !r.refused).map((r) => r.sql), []);
	assert.equal(BigInt((await this._db.query(`select b.amount from balances b join wallets w on w.id = b.wallet_id where w.owner_type = 'person' and w.owner_id = $1 and w.kind = 'main' and w.token = 'TRUG'`, [this.me.id])).rows[0]?.amount ?? 0), 0n);
});

When('I sign up with my email and a password', async function () {
	const db = await this.db();
	this.acted = true;
	this.signup = await signUp(db, { name: 'Leilani K.', handle: 'leilanik', email: 'leilani@example.com', password: 'aloha-and-mahalo' });
});
Then('I have an account I can sign in to on any device', async function () {
	const phone = await signIn(this._db, { email: 'leilani@example.com', password: 'aloha-and-mahalo' });
	const laptop = await signIn(this._db, { email: 'Leilani@Example.com', password: 'aloha-and-mahalo' });
	for (const s of [phone, laptop, { token: this.signup.token }]) assert.equal((await sessionAccount(this._db, s.token))?.id, this.signup.accountId);
	await assert.rejects(signIn(this._db, { email: 'leilani@example.com', password: 'wrong password' }));
});
Then('my .tru name is reserved in the shared name table for people, churches, businesses and groups', async function () {
	const row = (await this._db.query(`select owner_type, owner_id from handles where handle = 'leilanik'`)).rows[0];
	assert.deepEqual(row, { owner_type: 'person', owner_id: this.signup.accountId });
	await assert.rejects(createOrganization(this._db, { kind: 'church', name: 'Leilani Church', handle: 'leilanik', creatorId: this.signup.accountId }), (e) => e.code === 'handle');
	await assert.rejects(signUp(this._db, { name: 'Another Leilani', handle: 'leilanik', email: 'other@example.com', password: 'password123' }));
});

When(/^(a ledger transaction|a ProjectPool timer start|a Proof of Act claim|an order's escrow deadline|an ad view) is recorded$/, async function (thing) {
	if (thing !== 'a ledger transaction') return 'pending'; // ProjectPool, Proof of Act, orders and ads come later
	const db = await this.db();
	this.acted = true;
	const marcus = await this.person('Marcus');
	await this.setBalance({ type: 'person', id: this.me.id }, 'TRUG', 10n);
	// A modified app could send its own time; the server has nowhere to put it
	this.result = await send(db, { actorId: this.me.id, toHandle: marcus.handle, token: 'TRUG', amount: 1n, createdAt: '2001-01-01T00:00:00Z', at: '2001-01-01' });
});
Then('its time comes from the server', async function () {
	const row = (await this._db.query(`select created_at, now() - created_at < interval '1 minute' as fresh from ledger_tx where id = $1`, [this.result.tx.id])).rows[0];
	assert.equal(row.fresh, true);
	// the money function stamps each transaction with the database's own now()
	assert.match((await import('node:fs')).readFileSync('src/lib/server/ledger.js', 'utf8'), /select now\(\) as now/);
});
Then("changing my phone's clock changes nothing", async function () {
	assert.ok(new Date(this.result.tx.createdAt).getFullYear() > 2001);
	// and the daily grant date is the database's current_date, not the visitor's
	const src = (await import('node:fs')).readFileSync('src/lib/server/money.js', 'utf8');
	assert.match(src, /current_date/);
	void postTransaction; void systemWalletId;
});
