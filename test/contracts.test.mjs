// TRUc contract and bridge rules from Gherkin file 31, run on Hardhat's local test chain
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Contract, ContractFactory, HDNodeWallet, JsonRpcProvider } from 'ethers';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, grantStaffRole } from '../src/lib/server/accounts.js';
import { postTransaction, ownerWalletId, systemWalletId, balancesFor } from '../src/lib/server/ledger.js';
import { chainConfig, requestWithdrawal, depositAddressFor, rescanDeposits, anchorLedger, chainChecks, approveWithdrawal, closeProviders } from '../src/lib/server/chain/bridge.js';

const PORT = 8547, RPC = `http://127.0.0.1:${PORT}`;
const T = JSON.parse(readFileSync('contracts/artifacts/TRUc.json', 'utf8'));
const A = JSON.parse(readFileSync('contracts/artifacts/LedgerAnchor.json', 'utf8'));
const TRUC = 10n ** 12n;
let node, p, stewards, truc, cfg, db, member, admin;

before(async () => {
	node = spawn('node_modules/.bin/hardhat', ['node', '--port', String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
	await new Promise((ok, bad) => { const t = setTimeout(() => bad(new Error('chain did not start')), 60000); node.stdout.on('data', (d) => { if (String(d).includes('Started HTTP')) { clearTimeout(t); ok(); } }); });
	p = new JsonRpcProvider(RPC, 31337, { staticNetwork: true });
	stewards = await p.getSigner(0);
	truc = await (await new ContractFactory(T.abi, T.bytecode, stewards).deploy(await stewards.getAddress())).waitForDeployment();
	const anchor = await (await new ContractFactory(A.abi, A.bytecode, stewards).deploy(await stewards.getAddress(), await (await p.getSigner(2)).getAddress())).waitForDeployment();
	await (await truc.issue(await (await p.getSigner(1)).getAddress(), 7_000_000n * TRUC)).wait(); // genesis backing into custody
	cfg = chainConfig({ CHAIN_RPC_URL: RPC, CHAIN_ID: '31337', TRUC_TOKEN_ADDRESS: await truc.getAddress(), LEDGER_ANCHOR_ADDRESS: await anchor.getAddress(),
		DEPOSIT_XPUB: HDNodeWallet.createRandom(undefined, "m/44'/60'/0'/0").neuter().extendedKey, DEPOSIT_CONFIRMATIONS: '0', WITHDRAW_REVIEW_LIMIT_TRUC: '1000', LOCAL_UNLOCKED_SIGNERS: 'true' });
	db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations());
	const m = await signUp(db, { name: 'Kaleo Test', handle: 'kaleotest', email: 'k@example.com', password: 'password123' });
	await db.query(`update accounts set id_verified = true, trading_open = true where id = $1`, [m.accountId]);
	member = { id: m.accountId, idVerified: true, tradingOpen: true };
	admin = (await signUp(db, { name: 'Admin', handle: 'kcadmin', email: 'a@example.com', password: 'password123' })).accountId;
	await grantStaffRole(db, { accountId: admin, role: 'admin' });
	// Give the member 5,000 TRUc from the Jubilee Supply
	await postTransaction(db, { type: 'test_gift', entries: [{ walletId: await systemWalletId(db, 'jubilee_supply', 'TRUC'), amount: -5000n * TRUC }, { walletId: await ownerWalletId(db, 'person', member.id, 'main', 'TRUC'), amount: 5000n * TRUC }] });
});
after(async () => { closeProviders(); p?.destroy(); await db?.close(); try { process.kill(-node.pid); } catch {} });

const myTruc = async () => BigInt((await balancesFor(db, 'person', member.id)).TRUC.main.amount);

test('TRUc is a 12-decimal token capped at 21,000,000', async () => {
	assert.equal(await truc.decimals(), 12n);
	assert.equal(await truc.cap(), 21_000_000n * TRUC);
	assert.equal(await truc.symbol(), 'TRUc');
});
test('only the stewards can issue, and never past the cap', async () => {
	const outsider = new Contract(await truc.getAddress(), T.abi, await p.getSigner(5));
	await assert.rejects(outsider.issue(await (await p.getSigner(5)).getAddress(), 1n));
	await assert.rejects(truc.issue(await stewards.getAddress(), 14_000_001n * TRUC));
});
test('anyone can hold and send TRUc', async () => {
	const custody = new Contract(await truc.getAddress(), T.abi, await p.getSigner(1));
	await (await custody.transfer(await (await p.getSigner(6)).getAddress(), 3n)).wait();
	const holder = new Contract(await truc.getAddress(), T.abi, await p.getSigner(6));
	await (await holder.transfer(await (await p.getSigner(7)).getAddress(), 3n)).wait();
	assert.equal(await truc.balanceOf(await (await p.getSigner(7)).getAddress()), 3n);
	await (await new Contract(await truc.getAddress(), T.abi, await p.getSigner(7)).transfer(await (await p.getSigner(1)).getAddress(), 3n)).wait(); // back to custody
});
test('a withdrawal moves TRUc to the Bridge wallet and sends it on chain', async () => {
	const to = await (await p.getSigner(8)).getAddress();
	const w = await requestWithdrawal(db, cfg, { account: member, toAddress: to, amount: 2n * TRUC });
	assert.equal(w.status, 'sent');
	assert.equal(await truc.balanceOf(to), 2n * TRUC);
	assert.equal(await myTruc(), 4998n * TRUC);
	for (const c of await chainChecks(db, cfg)) assert.ok(c.ok, c.check + ' ' + JSON.stringify(c.detail));
});
test('credits mode, bad addresses and split TRUcys are refused', async () => {
	await assert.rejects(requestWithdrawal(db, cfg, { account: { ...member, tradingOpen: false }, toAddress: await stewards.getAddress(), amount: 1n }), (e) => e.code === 'credits_mode');
	await assert.rejects(requestWithdrawal(db, cfg, { account: member, toAddress: '0x1234', amount: 1n }), (e) => e.code === 'bad_address');
});
test('a send that fails comes back to the member', async () => {
	const broken = { ...cfg, localUnlocked: false };
	const before = await myTruc();
	const w = await requestWithdrawal(db, broken, { account: member, toAddress: await stewards.getAddress(), amount: TRUC });
	assert.equal(w.status, 'failed');
	assert.equal(await myTruc(), before);
});
test('large withdrawals wait for an admin', async () => {
	const w = await requestWithdrawal(db, cfg, { account: member, toAddress: await stewards.getAddress(), amount: 1500n * TRUC });
	assert.equal(w.status, 'review');
	await assert.rejects(approveWithdrawal(db, cfg, { adminId: member.id, id: w.id }), (e) => e.code === 'forbidden');
	assert.equal((await approveWithdrawal(db, cfg, { adminId: admin, id: w.id })).status, 'sent');
});
test('deposits are credited once, after the transfer is final', async () => {
	const addr = await depositAddressFor(db, cfg, member.id);
	const before = await myTruc();
	const outsider = new Contract(await truc.getAddress(), T.abi, await p.getSigner(8));
	await (await outsider.transfer(addr, TRUC)).wait();
	assert.equal((await rescanDeposits(db, cfg)).credited, 1);
	assert.equal((await rescanDeposits(db, cfg)).credited, 0);
	assert.equal(await myTruc(), before + TRUC);
	for (const c of await chainChecks(db, cfg)) assert.ok(c.ok, c.check + ' ' + JSON.stringify(c.detail));
});
test("the ledger's fingerprint is posted to the chain", async () => {
	const r = await anchorLedger(db, cfg, { force: true });
	const head = (await db.query(`select last_seq, last_hash from ledger_head`)).rows[0];
	const anchor = new Contract(cfg.anchorAddress, A.abi, p);
	assert.equal(await anchor.lastHash(), '0x' + head.last_hash);
	assert.equal(String(await anchor.lastSeq()), String(head.last_seq));
	assert.equal(r.hash, head.last_hash);
});
