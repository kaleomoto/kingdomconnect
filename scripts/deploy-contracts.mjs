// Deploy TRUc and LedgerAnchor.
//   Local test chain:  npm run chain:local   (in another terminal)   then   npm run chain:deploy
//   BNB testnet:       CHAIN_RPC_URL=https://data-seed-prebsc-1-s1.bnbchain.org:8545 CHAIN_ID=97 \
//                      DEPLOYER_PRIVATE_KEY=... STEWARDS_MULTISIG=0x... BRIDGE_ADDRESS=0x... ANCHOR_ADDRESS=0x... \
//                      npm run chain:deploy
// On real networks STEWARDS_MULTISIG must be a multi-signature wallet (for example a Safe), so more than one
// steward approves every issue of TRUc. The deployer key is only used to send the deployment.
import { ContractFactory, HDNodeWallet, JsonRpcProvider, Wallet, Contract } from 'ethers';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const art = (n) => JSON.parse(readFileSync(path.join(root, 'contracts/artifacts', `${n}.json`), 'utf8'));
const rpc = process.env.CHAIN_RPC_URL || 'http://127.0.0.1:8545';
const p = new JsonRpcProvider(rpc);
const chainId = Number((await p.getNetwork()).chainId);
const local = chainId === 31337;
const deployer = local ? await p.getSigner(0) : new Wallet(process.env.DEPLOYER_PRIVATE_KEY || (() => { throw new Error('Set DEPLOYER_PRIVATE_KEY'); })(), p);
const stewards = process.env.STEWARDS_MULTISIG || (local ? await (await p.getSigner(0)).getAddress() : null);
const bridge = process.env.BRIDGE_ADDRESS || (local ? await (await p.getSigner(1)).getAddress() : null);
const anchorer = process.env.ANCHOR_ADDRESS || (local ? await (await p.getSigner(2)).getAddress() : null);
if (!stewards || !bridge || !anchorer) throw new Error('Set STEWARDS_MULTISIG, BRIDGE_ADDRESS and ANCHOR_ADDRESS');

const T = art('TRUc'), A = art('LedgerAnchor');
const truc = await (await new ContractFactory(T.abi, T.bytecode, deployer).deploy(stewards)).waitForDeployment();
const anchor = await (await new ContractFactory(A.abi, A.bytecode, deployer).deploy(stewards, anchorer)).waitForDeployment();
const trucAddr = await truc.getAddress(), anchorAddr = await anchor.getAddress();

// Back the ledger's genesis: the Jubilee Supply's 7,000,000 TRUc are issued on chain into custody
const GENESIS = 7_000_000n * 10n ** 12n;
let genesisNote;
if (local) {
	await (await new Contract(trucAddr, T.abi, await p.getSigner(0)).issue(bridge, GENESIS)).wait();
	genesisNote = 'Issued 7,000,000 TRUc to the bridge custody wallet.';
} else {
	genesisNote = `Next: the stewards' multisig proposes and approves issue(${bridge}, ${GENESIS}) on ${trucAddr}.`;
}

// Withdrawal fees need a BNB price. Locally, a stand-in feed at $600; elsewhere, use Chainlink's BNB/USD
// feed for that chain (set BNB_USD_FEED to its address from Chainlink's docs).
let feedAddr = process.env.BNB_USD_FEED || null;
if (local && !feedAddr) {
	const F = art('MockPriceFeed');
	feedAddr = await (await (await new ContractFactory(F.abi, F.bytecode, deployer).deploy(8, 600n * 10n ** 8n)).waitForDeployment()).getAddress();
}

// Deposit addresses come from an extended public key; the matching private keys stay with your custody provider
let xpub = process.env.DEPOSIT_XPUB;
if (!xpub && local) xpub = HDNodeWallet.createRandom(undefined, "m/44'/60'/0'/0").neuter().extendedKey;

mkdirSync(path.join(root, 'contracts/deployments'), { recursive: true });
const out = { chainId, rpc: local ? rpc : undefined, TRUc: trucAddr, LedgerAnchor: anchorAddr, bnbUsdFeed: feedAddr, stewards, bridge, anchorer, deployedAt: new Date().toISOString() };
writeFileSync(path.join(root, 'contracts/deployments', `${chainId}.json`), JSON.stringify(out, null, 2));
console.log(genesisNote);
console.log('Then set the TRUc price for withdrawal fees: npm run admin -- truc-price 0.50 --by @youradmin');
console.log('\nAdd to .env:\n');
console.log(`CHAIN_RPC_URL=${rpc}\nCHAIN_ID=${chainId}\nTRUC_TOKEN_ADDRESS=${trucAddr}\nLEDGER_ANCHOR_ADDRESS=${anchorAddr}${feedAddr ? `\nBNB_USD_FEED=${feedAddr}` : ''}${xpub ? `\nDEPOSIT_XPUB=${xpub}` : ''}${local ? '\nLOCAL_UNLOCKED_SIGNERS=true\nDEPOSIT_CONFIRMATIONS=0' : ''}`);
