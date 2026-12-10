// Compile the Solidity contracts with the JavaScript Solidity compiler (no downloads needed)
// and write contracts/artifacts/<Name>.json with the ABI and bytecode.
import solc from 'solc';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const names = ['TRUc', 'LedgerAnchor', 'MockPriceFeed']; // MockPriceFeed is for local tests only
const input = {
	language: 'Solidity',
	sources: Object.fromEntries(names.map((n) => [`contracts/${n}.sol`, { content: readFileSync(path.join(root, 'contracts', `${n}.sol`), 'utf8') }])),
	settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'paris', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } }
};
const findImports = (p) => {
	try { return { contents: readFileSync(path.join(root, 'node_modules', p), 'utf8') }; } catch { return { error: `Not found: ${p}` }; }
};
const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
const errors = (out.errors || []).filter((e) => e.severity === 'error');
if (errors.length) { console.error(errors.map((e) => e.formattedMessage).join('\n')); process.exit(1); }
mkdirSync(path.join(root, 'contracts/artifacts'), { recursive: true });
for (const n of names) {
	const c = out.contracts[`contracts/${n}.sol`][n];
	writeFileSync(path.join(root, 'contracts/artifacts', `${n}.json`), JSON.stringify({ contractName: n, compiler: solc.version(), abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }, null, 2));
	console.log(`compiled ${n}`);
}
