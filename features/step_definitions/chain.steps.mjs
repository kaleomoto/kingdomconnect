// File 31: TRUc on BNB Smart Chain, run on a local Hardhat chain with freshly deployed contracts
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Contract, Wallet, isAddress } from 'ethers';
import { chainConfig, requestWithdrawal, approveWithdrawal, depositAddressFor, rescanDeposits, listWithdrawals, anchorLedger, chainChecks } from '../../src/lib/server/chain/bridge.js';
import { runNightlyChecks, withdrawalsPaused } from '../../src/lib/server/checks.js';
import { quoteWithdrawal, confirmWithdrawal, trucysForFee, parsePrice, bnbUsd, setTrucPrice, trucUsd, networkFeeWei } from '../../src/lib/server/chain/fees.js';
import { grantStaffRole } from '../../src/lib/server/accounts.js';
import { send } from '../../src/lib/server/money.js';
import { canSpendFrom, systemWalletId, balancesFor, historyFor, ownerWalletId } from '../../src/lib/server/ledger.js';
import { TRUCYS_PER_TRUC, parseEntry } from '../../src/lib/units.js';

const TRUC = TRUCYS_PER_TRUC;
const me = (w) => ({ type: 'person', id: w.me.id });
const jubileeTruc = async (db) => BigInt((await db.query(`select b.amount from balances b join wallets w on w.id = b.wallet_id where w.owner_type = 'system' and w.kind = 'jubilee_supply' and w.token = 'TRUC'`)).rows[0]?.amount ?? 0);
const bridgeBalance = async (db) => BigInt((await db.query(`select b.amount from balances b join wallets w on w.id = b.wallet_id where w.owner_type = 'system' and w.kind = 'bridge' and w.token = 'TRUC'`)).rows[0]?.amount ?? 0);

async function verify(world, person = world.me) {
	await world._db.query(`update accounts set id_verified = true, trading_open = true where id = $1`, [person.id]);
	return { id: person.id, idVerified: true, tradingOpen: true };
}
const outsider = (world) => Wallet.createRandom().connect(world._chain.p);

/** Put TRUc in an outside wallet the honest way: a verified member withdraws it there */
async function outsideHolder(world, amount) {
	const c = await world.chain();
	const marcus = await world.person('Marcus');
	const account = await verify(world, marcus);
	await world.setBalance({ type: 'person', id: marcus.id }, 'TRUC', amount);
	const holder = await c.signer(9);
	const w = await requestWithdrawal(world._db, c.cfg, { account, toAddress: await holder.getAddress(), amount });
	assert.equal(w.status, 'sent');
	return new Contract(await c.truc.getAddress(), c.t.abi, holder);
}

// ── The contract ──
Then('TRUc is a BEP-20 token on BNB Smart Chain', async function () {
	const c = await this.chain();
	const fns = new Set(c.t.abi.filter((f) => f.type === 'function').map((f) => f.name));
	for (const f of ['name', 'symbol', 'decimals', 'totalSupply', 'balanceOf', 'transfer', 'approve', 'allowance', 'transferFrom']) assert.ok(fns.has(f), f);
	assert.equal(await c.truc.symbol(), 'TRUc');
	assert.match(readFileSync('.env.example', 'utf8'), /56 = BNB Smart Chain, 97 = BNB Smart Chain testnet[^\n]*\nCHAIN_ID=/, 'configured for BNB Smart Chain (56) or its testnet (97)');
});
Then('its maximum supply is 21,000,000 TRUc, enforced by the contract', async function () {
	const c = this._chain;
	assert.equal(await c.truc.cap(), 21_000_000n * TRUC);
	await assert.rejects(c.truc.issue(await c.stewards.getAddress(), 14_000_000n * TRUC + 1n));
});
Then('it uses 12 decimal places, so one on-chain unit is one TRUcys', async function () {
	assert.equal(await this._chain.truc.decimals(), 12n);
	assert.equal(TRUC, 10n ** 12n);
});

Then('any BNB Smart Chain wallet can hold, send and trade TRUc', async function () {
	const c = await this.chain();
	const custody = new Contract(await c.truc.getAddress(), c.t.abi, c.custody);
	const [a, b, buyer] = await Promise.all([5, 6, 7].map((i) => c.signer(i)));
	await (await custody.transfer(await a.getAddress(), 10n)).wait();
	const asA = new Contract(await c.truc.getAddress(), c.t.abi, a);
	await (await asA.transfer(await b.getAddress(), 4n)).wait(); // send
	await (await asA.approve(await buyer.getAddress(), 6n)).wait(); // trade: a market or buyer pulls it
	await (await new Contract(await c.truc.getAddress(), c.t.abi, buyer).transferFrom(await a.getAddress(), await buyer.getAddress(), 6n)).wait();
	assert.equal(await c.truc.balanceOf(await b.getAddress()), 4n);
	assert.equal(await c.truc.balanceOf(await buyer.getAddress()), 6n);
	this.movedOutOfCustody = true; // this test moved custody TRUc without the ledger, so skip the agreement checks here
});
Then("there's no list of approved wallets", async function () {
	const fns = this._chain.t.abi.filter((f) => f.type === 'function').map((f) => f.name.toLowerCase());
	assert.deepEqual(fns.filter((n) => /allow(ed)?list|whitelist|blacklist|blocklist|approvewallet|pause|freeze/.test(n) && n !== 'allowance'), []);
	const fresh = Wallet.createRandom().address;
	const asB = new Contract(await this._chain.truc.getAddress(), this._chain.t.abi, await this._chain.signer(6));
	await (await asB.transfer(fresh, 1n)).wait();
	assert.equal(await this._chain.truc.balanceOf(fresh), 1n);
});

When('an issue would take the total past 21,000,000 TRUc', async function () {
	const c = await this.chain();
	const left = 21_000_000n * TRUC - (await c.truc.totalSupply());
	await this.attempt(async () => (await c.truc.issue(await c.stewards.getAddress(), left + 1n)).wait());
});
Then('the contract refuses it', function () { assert.ok(this.error, 'the issue was refused'); });

Then("the contract's issuing permission belongs to a multi-signature wallet", async function () {
	const c = await this.chain();
	const role = await c.truc.ISSUER_ROLE();
	assert.equal(await c.truc.hasRole(role, await c.stewards.getAddress()), true);
	for (const s of [c.custody, c.anchorer]) assert.equal(await c.truc.hasRole(role, await s.getAddress()), false);
	// outside the local chain, deploying needs the stewards' multi-signature wallet address
	assert.match(readFileSync('scripts/deploy-contracts.mjs', 'utf8'), /STEWARDS_MULTISIG/);
});
Then('more than one steward must approve each issue', function () {
	return 'pending'; // set by the multi-signature wallet's own threshold when it's created, not by this app
});

// ── The Jubilee Supply ──
Given("the Jubilee Supply isn't connected to my account", async function () { await this.db(); });
Then("I can't send anything from it", async function () {
	const db = this._db;
	for (const t of ['TRUG', 'TRUT', 'TRUC']) assert.equal(await canSpendFrom(db, this.me.id, await systemWalletId(db, 'jubilee_supply', t)), false);
	const marcus = await this.person('Marcus');
	await assert.rejects(send(db, { actorId: this.me.id, from: { type: 'system', id: null }, toHandle: marcus.handle, token: 'TRUC', amount: 1n }));
});
Then("it isn't offered among my wallets", async function () {
	const b = await balancesFor(this._db, 'person', this.me.id);
	const kinds = Object.values(b).flatMap((byKind) => Object.keys(byKind));
	assert.ok(kinds.every((k) => ['main', 'earned'].includes(k)), kinds.join(','));
});

// ── Withdrawing ──
Given("I'm in credits mode", async function () {
	await this.db();
	await this._db.query(`update accounts set id_verified = false, trading_open = false where id = $1`, [this.me.id]);
});
Then("I can't withdraw TRUc", async function () {
	const c = await this.chain();
	await this.attempt(() => requestWithdrawal(this._db, c.cfg, { account: { id: this.me.id, idVerified: false, tradingOpen: false }, toAddress: Wallet.createRandom().address, amount: 1n }));
	assert.equal(this.error?.code, 'credits_mode');
});
Then("I'm told how to verify my ID", function () {
	return 'pending'; // the message says a verified ID is needed; the ID verification steps come with file 17
});

Given('my ID is verified and trading is open in my state', async function () {
	await this.chain();
	this.account = await verify(this);
});
// The two steps a member takes: see the fee, then confirm
async function startWithdrawal(world, amount, to = Wallet.createRandom().address) {
	const c = await world.chain();
	world.account ||= await verify(world);
	world.to = to;
	world.quote = await quoteWithdrawal(world._db, c.cfg, { account: world.account, toAddress: to, amount });
	return world.quote;
}
When(/^I start a withdrawal of ([\d,]+) TRUc to my BNB Smart Chain address$/, async function (n) {
	this.myBefore = await this.balance(me(this), 'TRUC');
	await startWithdrawal(this, BigInt(n.replace(/,/g, '')) * TRUC);
});
Then('I see the network fee in TRUc and how much TRUc will arrive, before I confirm', async function () {
	const q = this.quote;
	assert.ok(q.fee > 0n, 'there is a fee');
	assert.equal(q.arrives, q.amount - q.fee);
	assert.equal(q.fee, trucysForFee(q.feeWei, q.bnbUsd, q.trucUsd), 'BNB → dollars → TRUc, rounded up');
	assert.equal(await this.balance(me(this), 'TRUC'), this.myBefore, 'nothing has moved yet');
});
When('I confirm the withdrawal', async function () {
	this.acted = true;
	this.bridgeBefore = await bridgeBalance(this._db);
	this.jubileeBefore = await jubileeTruc(this._db);
	await this.attempt(() => confirmWithdrawal(this._db, this._chain.cfg, { account: this.account, quoteId: this.quote.id }));
	this.withdrawal = this.result;
});
Then(/^([\d,]+) TRUc leave my TRUc wallet$/, async function (n) {
	assert.ok(this.result, this.message);
	assert.equal(this.myBefore - (await this.balance(me(this), 'TRUC')), BigInt(n) * TRUC);
});
Then('the ledger puts the network fee into the Jubilee Supply and the rest into the Bridge wallet', async function () {
	assert.equal((await jubileeTruc(this._db)) - this.jubileeBefore, this.quote.fee);
	assert.equal((await bridgeBalance(this._db)) - this.bridgeBefore, this.quote.arrives);
});
Then('the server sends the rest to my address', async function () {
	assert.equal(await this._chain.truc.balanceOf(this.to), this.quote.arrives);
});
Then('the withdrawal shows "Pending", then "Sent" with a link to the BNB transaction', async function () {
	const [w] = await listWithdrawals(this._db, this.me.id);
	assert.equal(w.status, 'sent');
	assert.match(w.chainTx, /^0x[0-9a-f]{64}$/);
	if (this.quote) assert.equal(BigInt(w.fee), this.quote.fee);
});

When("I enter an address that isn't a valid BNB Smart Chain address", async function () {
	const c = await this.chain();
	const account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	this.acted = true;
	await this.attempt(() => requestWithdrawal(this._db, c.cfg, { account, toAddress: '0x12345', amount: TRUC }));
});
Then("I can't confirm the withdrawal", async function () {
	assert.equal(this.error?.code, 'bad_address');
	assert.equal(isAddress('0x12345'), false);
	assert.equal(await this.balance(me(this), 'TRUC'), 5n * TRUC);
});
When('I try to withdraw part of a TRUcys', async function () {
	const c = await this.chain();
	const account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	assert.equal(parseEntry('TRUC', '0.5'), null);
	await this.attempt(() => requestWithdrawal(this._db, c.cfg, { account, toAddress: Wallet.createRandom().address, amount: 0.5 }));
});

Given("my withdrawal couldn't be sent on BNB Smart Chain", async function () {
	const c = await this.chain();
	this.account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	this.acted = true;
	await startWithdrawal(this, 2n * TRUC);
	this.jubileeBefore = await jubileeTruc(this._db);
	const broken = { ...c.cfg, localUnlocked: false }; // the signer isn't there when it's time to send
	this.withdrawal = await confirmWithdrawal(this._db, broken, { account: this.account, quoteId: this.quote.id });
});
Then('a new ledger transaction returns all of the TRUc to my TRUc wallet, including the network fee', async function () {
	assert.ok(this.quote.fee > 0n);
	assert.equal(await this.balance(me(this), 'TRUC'), 5n * TRUC);
	assert.equal(await jubileeTruc(this._db), this.jubileeBefore, 'the fee came back from the Jubilee Supply');
	const h = await historyFor(this._db, [await ownerWalletId(this._db, 'person', this.me.id, 'main', 'TRUC')], 10);
	assert.ok(h.some((r) => r.memo === 'Withdrawal returned' && BigInt(r.amount) === 2n * TRUC));
});
Then("I'm told the withdrawal failed", async function () {
	assert.equal(this.withdrawal.status, 'failed');
	assert.equal((await listWithdrawals(this._db, this.me.id))[0].status, 'failed');
});

When('I withdraw more than the review limit', async function () {
	const c = await this.chain();
	const account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 2000n * TRUC);
	this.acted = true;
	this.to = Wallet.createRandom().address;
	this.withdrawal = await requestWithdrawal(this._db, c.cfg, { account, toAddress: this.to, amount: 1500n * TRUC });
});
Then('the withdrawal waits until an admin approves it', async function () {
	const c = this._chain;
	assert.equal(this.withdrawal.status, 'review');
	assert.equal(await c.truc.balanceOf(this.to), 0n);
	await assert.rejects(approveWithdrawal(this._db, c.cfg, { adminId: this.me.id, id: this.withdrawal.id }), (e) => e.code === 'forbidden');
	const admin = await this.person('Admin', 'kcadmin');
	await grantStaffRole(this._db, { accountId: admin.id, role: 'admin' });
	assert.equal((await approveWithdrawal(this._db, c.cfg, { adminId: admin.id, id: this.withdrawal.id })).status, 'sent');
	assert.equal(await c.truc.balanceOf(this.to), 1500n * TRUC);
});

// ── Depositing ──
Then('my TRUc wallet shows my own BNB Smart Chain deposit address', async function () {
	const c = this._chain;
	const mine = await depositAddressFor(this._db, c.cfg, this.me.id);
	assert.ok(isAddress(mine));
	assert.equal(await depositAddressFor(this._db, c.cfg, this.me.id), mine, 'the same address every time');
	const marcus = await this.person('Marcus');
	assert.notEqual(await depositAddressFor(this._db, c.cfg, marcus.id), mine, 'each member has their own');
});

async function sendToMyDeposit(world, n) {
	const c = await world.chain();
	await verify(world);
	const holder = await outsideHolder(world, n * TRUC);
	world.depositAddress = await depositAddressFor(world._db, c.cfg, world.me.id);
	world.bridgeBefore = await bridgeBalance(world._db);
	world.myBefore = await world.balance(me(world), 'TRUC');
	const tx = await holder.transfer(world.depositAddress, n * TRUC);
	await tx.wait();
	world.depositTx = tx.hash;
	world.acted = true;
}
When(/^someone sends ([\d,]+) TRUc to my deposit address$/, async function (n) {
	await sendToMyDeposit(this, BigInt(n));
	// Not final yet: with 2 confirmations required, a scan right away credits nothing
	const r = await rescanDeposits(this._db, { ...this._chain.cfg, confirmations: 2 });
	assert.equal(r.credited, 0);
	assert.equal(await this.balance(me(this), 'TRUC'), this.myBefore);
});
Then('a blockchain data provider tells the server about it', async function () {
	// The provider's webhook (/api/chain/webhook) only asks the server to rescan; it never says how much to credit
	assert.match(readFileSync('src/routes/api/chain/webhook/+server.js', 'utf8'), /rescanDeposits/);
});
Then(/^once the transfer is final on BNB Smart Chain, the ledger moves ([\d,]+) TRUc from the Bridge wallet to my TRUc wallet$/, async function (n) {
	await this._chain.p.send('hardhat_mine', ['0x2']);
	const r = await rescanDeposits(this._db, { ...this._chain.cfg, confirmations: 2 });
	assert.equal(r.credited, 1);
	assert.equal((await this.balance(me(this), 'TRUC')) - this.myBefore, BigInt(n) * TRUC);
	assert.equal(this.bridgeBefore - (await bridgeBalance(this._db)), BigInt(n) * TRUC);
});
Then('my history shows the deposit with a link to the BNB transaction', async function () {
	const h = await historyFor(this._db, [await ownerWalletId(this._db, 'person', this.me.id, 'main', 'TRUC')], 10);
	const d = h.find((r) => r.type === 'deposit');
	assert.ok(d, 'a deposit in history');
	assert.equal(d.chainTx, this.depositTx);
});

When('the provider reports the same deposit twice', async function () {
	await sendToMyDeposit(this, 3n);
	await rescanDeposits(this._db, this._chain.cfg);
	// A second report of the same transfer: scan the same blocks again
	await this._db.query(`update chain_state set value = '-1' where key = 'deposit_scan_block'`);
	await rescanDeposits(this._db, this._chain.cfg);
});
Then("I'm credited once", async function () {
	assert.equal((await this.balance(me(this), 'TRUC')) - this.myBefore, 3n * TRUC);
	assert.equal((await this._db.query(`select count(*)::int as n from chain_deposits`)).rows[0].n, 1);
});

Given("the provider's notice about my deposit never arrived", async function () {
	await sendToMyDeposit(this, 3n);
	assert.equal(await this.balance(me(this), 'TRUC'), this.myBefore);
});
When('the server rescans recent BNB blocks', async function () {
	this.rescan = await rescanDeposits(this._db, this._chain.cfg);
});
Then('the deposit is found and credited', async function () {
	assert.equal(this.rescan.credited, 1);
	assert.equal((await this.balance(me(this), 'TRUC')) - this.myBefore, 3n * TRUC);
});

// ── The chain and the ledger agree ──
async function someActivity(world) {
	const c = await world.chain();
	const account = await verify(world);
	await world.setBalance(me(world), 'TRUC', 10n * TRUC);
	await requestWithdrawal(world._db, c.cfg, { account, toAddress: Wallet.createRandom().address, amount: 4n * TRUC });
	await sendToMyDeposit(world, 2n);
	await rescanDeposits(world._db, c.cfg);
}
Then("the TRUc issued in the ledger equals TRUc's total supply on BNB Smart Chain", async function () {
	await someActivity(this);
	const [supply] = await chainChecks(this._db, this._chain.cfg);
	assert.ok(supply.ok, JSON.stringify(supply.detail));
});
Then("the TRUc in custody on BNB Smart Chain equals the total supply minus the Bridge wallet's balance", async function () {
	const [, custody] = await chainChecks(this._db, this._chain.cfg);
	assert.ok(custody.ok, JSON.stringify(custody.detail));
	assert.notEqual(await bridgeBalance(this._db), 0n, 'TRUc have moved across the bridge');
});
Then('the nightly check in file 30 confirms both', async function () {
	const { ok, results } = await runNightlyChecks(this._db, this._chain.cfg);
	assert.equal(ok, true);
	assert.equal(results.filter((r) => /TRUc/.test(r.check)).length, 2);
});

When('the nightly check finds the ledger and the chain disagree', async function () {
	const c = await this.chain();
	// TRUc leave custody on the chain with nothing in the ledger
	await (await new Contract(await c.truc.getAddress(), c.t.abi, c.custody).transfer(Wallet.createRandom().address, 1n)).wait();
	this.acted = true;
	this.checks = await runNightlyChecks(this._db, c.cfg);
});
Then('withdrawals pause', async function () {
	assert.equal(this.checks.ok, false);
	assert.ok(await withdrawalsPaused(this._db));
	const account = await verify(this);
	await this.setBalance(me(this), 'TRUC', TRUC);
	await assert.rejects(requestWithdrawal(this._db, this._chain.cfg, { account, toAddress: Wallet.createRandom().address, amount: 1n }), (e) => e.code === 'withdrawals_paused');
});
Then('admins are alerted', async function () {
	const row = (await this._db.query(`select detail from audit_log where action = 'ledger_check_failed'`)).rows[0];
	assert.ok(row, 'an alert in the audit log');
	assert.match(JSON.stringify(row.detail), /custody/);
});

Then("the server's anchor job posts the ledger's fingerprint to BNB Smart Chain as file 21 describes", async function () {
	const c = await this.chain();
	this.anchorerBefore = await c.p.getBalance(await c.anchorer.getAddress());
	const r = await anchorLedger(this._db, c.cfg, { force: true });
	const head = (await this._db.query(`select last_seq, last_hash from ledger_head where id = 1`)).rows[0];
	assert.equal(await c.anchor.lastSeq(), BigInt(head.last_seq));
	assert.equal(await c.anchor.lastHash(), '0x' + head.last_hash);
	this.anchorTx = r.chainTx;
});
Then("Kingdom Connect's own BNB wallet pays the network fee", async function () {
	const c = this._chain;
	const tx = await c.p.getTransaction(this.anchorTx);
	assert.equal(tx.from, await c.anchorer.getAddress());
	assert.ok((await c.p.getBalance(await c.anchorer.getAddress())) < this.anchorerBefore);
});

// ── Members pay the network fee out of the TRUc they withdraw ──
const WEI = 10n ** 18n;
const bnbToWei = (text) => { const [i, f = ''] = text.split('.'); return BigInt(i) * WEI + BigInt((f + '0'.repeat(18)).slice(0, 18)); };
Given(/^sending TRUc on BNB Smart Chain costs ([\d.]+) BNB right now$/, function (bnb) { this.feeWei = bnbToWei(bnb); });
Given(/^BNB is worth \$([\d.]+) and TRUc is worth \$([\d.]+)$/, function (bnb, truc) { this.prices = { bnb: parsePrice(bnb), truc: parsePrice(truc) }; });
When(/^I start a withdrawal of ([\d,.]+) TRUc$/, async function (n) {
	this.acted = true;
	this.amount = coinsTruc(n);
	this.fee = trucysForFee(this.feeWei, this.prices.bnb, this.prices.truc);
	// and a real quote on the chain works the fee out the same way from the live gas price and prices
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	const q = await startWithdrawal(this, this.amount);
	assert.equal(q.fee, trucysForFee(q.feeWei, q.bnbUsd, q.trucUsd));
});
const coinsTruc = (n) => { const [i, f = ''] = String(n).replace(/,/g, '').split('.'); return BigInt(i) * TRUC + BigInt((f + '0'.repeat(12)).slice(0, 12)); };
Then(/^the network fee is ([\d.]+) TRUc$/, function (n) { assert.equal(this.fee, coinsTruc(n)); });
Then(/^([\d.]+) TRUc will arrive$/, function (n) { assert.equal(this.amount - this.fee, coinsTruc(n)); });

Given('I was shown a network fee less than 2 minutes ago', async function () {
	await this.chain();
	this.account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	this.myBefore = 5n * TRUC;
	await startWithdrawal(this, 2n * TRUC);
});
When('the network gets busier before I confirm', async function () {
	const c = this._chain;
	await c.p.send('hardhat_setNextBlockBaseFeePerGas', ['0x' + (50n * 10n ** 9n).toString(16)]); // 50 gwei
	await c.p.send('hardhat_mine', ['0x1']);
	this.busierFeeWei = await networkFeeWei(c.cfg, { toAddress: this.to, amount: this.quote.amount });
	assert.ok(this.busierFeeWei > this.quote.feeWei, 'sending costs more now');
	this.jubileeBefore = await jubileeTruc(this._db);
	this.acted = true;
	this.withdrawal = await confirmWithdrawal(this._db, c.cfg, { account: this.account, quoteId: this.quote.id });
});
Then('I pay the fee I was shown', async function () {
	assert.equal(await this.balance(me(this), 'TRUC'), this.myBefore - this.quote.amount);
	assert.equal((await jubileeTruc(this._db)) - this.jubileeBefore, this.quote.fee);
	assert.equal(await this._chain.truc.balanceOf(this.to), this.quote.arrives);
});

Given('I was shown a network fee more than 2 minutes ago', async function () {
	await this.chain();
	this.account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	this.myBefore = 5n * TRUC;
	await startWithdrawal(this, 2n * TRUC);
	await this._db.query(`update withdrawal_quotes set created_at = now() - interval '121 seconds', expires_at = now() - interval '1 second' where id = $1`, [this.quote.id]);
});
Then('nothing is withdrawn yet', async function () {
	assert.equal(this.error?.code, 'quote_expired', this.message);
	assert.equal(await this.balance(me(this), 'TRUC'), this.myBefore);
	assert.equal((await this._db.query(`select count(*)::int as n from chain_withdrawals`)).rows[0].n, 0);
});
Then("I'm shown the current fee and asked to confirm again", async function () {
	const fresh = this.error.quote;
	assert.ok(fresh && fresh.id !== this.quote.id, 'a new quote');
	assert.ok(new Date(fresh.expiresAt) > new Date(), 'good for another 2 minutes');
	assert.match(this.message, /confirm again/);
	const again = await confirmWithdrawal(this._db, this._chain.cfg, { account: this.account, quoteId: fresh.id });
	assert.equal(again.status, 'sent');
});

Given('I confirmed a withdrawal', async function () {
	await this.chain();
	this.account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	await startWithdrawal(this, 2n * TRUC);
	this.first = await confirmWithdrawal(this._db, this._chain.cfg, { account: this.account, quoteId: this.quote.id });
});
When('the same confirmation reaches the server again', async function () {
	this.acted = true;
	this.second = await confirmWithdrawal(this._db, this._chain.cfg, { account: this.account, quoteId: this.quote.id });
});
Then('only one withdrawal is made', async function () {
	assert.equal(this.second.duplicate, true);
	assert.equal(this.second.id, this.first.id);
	assert.equal((await this._db.query(`select count(*)::int as n from chain_withdrawals`)).rows[0].n, 1);
	assert.equal(await this.balance(me(this), 'TRUC'), 3n * TRUC);
	assert.equal(await this._chain.truc.balanceOf(this.to), this.quote.arrives);
});

When('I try to withdraw less TRUc than the network fee', async function () {
	const c = await this.chain();
	this.account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	await this.attempt(() => quoteWithdrawal(this._db, c.cfg, { account: this.account, toAddress: Wallet.createRandom().address, amount: 1n }));
});
Then("I'm told the amount doesn't cover the network fee", function () {
	assert.equal(this.error?.code, 'fee_too_high');
	assert.match(this.message, /^This amount doesn't cover the network fee of [\d.,]+ TRUc$/);
});

Then('the BNB price comes from a price feed on BNB Smart Chain', async function () {
	const c = await this.chain();
	assert.equal(await bnbUsd(c.cfg), 600n * 10n ** 8n);
	await (await c.feed.setAnswer(612n * 10n ** 8n)).wait();
	assert.equal(await bnbUsd(c.cfg), 612n * 10n ** 8n, 'follows the feed');
	// on BNB Smart Chain itself a typed-in price is never used
	assert.equal(chainConfig({ CHAIN_RPC_URL: 'x', TRUC_TOKEN_ADDRESS: 'x', CHAIN_ID: '56', BNB_USD_PRICE: '600' }).bnbUsdPrice, null);
});
Then("a BNB price more than an hour old isn't used", async function () {
	const c = this._chain;
	const now = (await c.p.getBlock('latest')).timestamp;
	await (await c.feed.setUpdatedAt(now - 3601)).wait();
	await assert.rejects(bnbUsd(c.cfg), (e) => e.code === 'stale_price');
	this.account = await verify(this);
	await assert.rejects(quoteWithdrawal(this._db, c.cfg, { account: this.account, toAddress: Wallet.createRandom().address, amount: TRUC }), (e) => e.code === 'stale_price');
});

Given("the market in file 16 hasn't opened", async function () {
	await this.db(); // the market isn't built, so nothing to do
});
When(/^an admin sets the TRUc price to \$([\d.]+)$/, async function (usd) {
	const c = await this.chain();
	this.acted = true;
	await setTrucPrice(this._db, { adminId: c.admin.id, usd });
});
Then(/^withdrawal fees use \$([\d.]+) per TRUc$/, async function (usd) {
	assert.equal(await trucUsd(this._db), parsePrice(usd));
	this.account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	const q = await startWithdrawal(this, TRUC);
	assert.equal(q.trucUsd, parsePrice(usd));
});
Then('the change is written to the audit log', async function () {
	const row = (await this._db.query(`select actor_id, detail from audit_log where action = 'set_truc_price' order by id desc limit 1`)).rows[0];
	assert.equal(row.actor_id, this._chain.admin.id);
});
Then("members who aren't admins can't change it", async function () {
	await assert.rejects(setTrucPrice(this._db, { adminId: this.me.id, usd: '99' }), (e) => e.code === 'forbidden');
	assert.equal(await trucUsd(this._db), parsePrice('0.50'));
});
Given('the market in file 16 is open', function () {
	return 'pending'; // the market comes with file 16
});

Given('no TRUc price has been set', async function () {
	this.noTrucPrice = true;
	await this.chain();
	assert.equal(await trucUsd(this._db), null);
});
When('I try to start a withdrawal', async function () {
	this.account = await verify(this);
	await this.setBalance(me(this), 'TRUC', 5n * TRUC);
	await this.attempt(() => quoteWithdrawal(this._db, this._chain.cfg, { account: this.account, toAddress: Wallet.createRandom().address, amount: TRUC }));
});
Then("I'm told withdrawals can't start until the TRUc price is set", function () {
	assert.equal(this.error?.code, 'no_price');
	assert.equal(this.message, "Withdrawals can't start until the TRUc price is set");
});
Then("withdrawal fees use the price of the market's last TRUc trade", function () {
	return 'pending'; // the market comes with file 16
});
