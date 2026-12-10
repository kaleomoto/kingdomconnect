// Summarises reports/cucumber.json by feature file: what passes, what's pending (a feature the app
// doesn't have yet), what's undefined (steps not written yet) and anything that fails.
// Writes reports/spec-status.md and prints the same table.
import { readFileSync, writeFileSync } from 'node:fs';

const features = JSON.parse(readFileSync('reports/cucumber.json', 'utf8'));
const order = ['failed', 'undefined', 'pending', 'skipped', 'passed'];
const rows = [], failures = [];
const total = { passed: 0, failed: 0, pending: 0, undefined: 0, scenarios: 0 };

for (const f of features) {
	const file = f.uri.replace(/^features\//, '');
	const counts = { passed: 0, failed: 0, pending: 0, undefined: 0 };
	for (const el of f.elements || []) {
		if (el.type !== 'scenario') continue;
		const statuses = (el.steps || []).filter((s) => !s.hidden).map((s) => s.result?.status);
		let status = order.find((o) => statuses.includes(o)) || 'passed';
		if (status === 'skipped') status = 'pending';
		counts[status]++;
		if (status === 'failed') {
			const step = el.steps.find((s) => s.result?.status === 'failed');
			failures.push({ file, scenario: el.name, line: el.line, step: `${step.keyword}${step.name}`, error: String(step.result.error_message || '').split('\n').slice(0, 4).join('\n') });
		}
	}
	const n = counts.passed + counts.failed + counts.pending + counts.undefined;
	for (const k of Object.keys(counts)) total[k] += counts[k];
	total.scenarios += n;
	rows.push({ file, n, ...counts });
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const lines = [
	'# Gherkin spec status',
	'',
	`Run ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC. A scenario **passes** when every step ran against the app and held.`,
	'**Pending** means a step reached a feature the SvelteKit app doesn\'t have yet. **Undefined** means no step code has been written for it yet.',
	'',
	`**${total.passed} of ${total.scenarios} scenarios pass (${pct(total.passed, total.scenarios)}%)** · ${total.pending} pending · ${total.undefined} undefined · ${total.failed} failed`,
	'',
	'| File | Scenarios | Pass | Pending | Undefined | Failed |',
	'|---|---:|---:|---:|---:|---:|',
	...rows.map((r) => `| ${r.file} | ${r.n} | ${r.passed || ''} | ${r.pending || ''} | ${r.undefined || ''} | ${r.failed || ''} |`)
];
if (failures.length) {
	lines.push('', '## Failures', '');
	for (const x of failures) lines.push(`- **${x.file}:${x.line}** ${x.scenario}`, `  - ${x.step}`, '    ```', ...x.error.split('\n').map((l) => '    ' + l), '    ```');
}
writeFileSync('reports/spec-status.md', lines.join('\n') + '\n');
console.log(lines.join('\n'));
process.exitCode = failures.length ? 1 : 0;
