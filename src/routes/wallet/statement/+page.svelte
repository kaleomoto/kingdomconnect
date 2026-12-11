<!-- My statement: every transaction in my wallet history, to print or download (file 13) -->
<script>
	let { data } = $props();
	const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
</script>

<svelte:head><title>Statement · Kingdom Connect</title></svelte:head>

<div class="no-print bar">
	<a href="/wallet">← Wallet</a>
	<span class="row">
		<button class="btn small" onclick={() => window.print()}>🖨 Print</button>
		<a class="btn small secondary" href="/wallet/statement.csv" download>⬇ Download CSV</a>
	</span>
</div>
<h1>Statement</h1>
<p class="muted">{data.user.name} · @{data.user.handle}.tru · {data.rows.length} {data.rows.length === 1 ? 'transaction' : 'transactions'} · prepared {day(data.printedAt.slice(0, 10))}</p>

{#if data.rows.length}
	<table data-statement>
		<thead><tr><th>Date</th><th>Description</th><th>With</th><th class="num">Amount</th></tr></thead>
		<tbody>
			{#each data.rows as r, i (i)}
				<tr data-statement-row>
					<td data-date={r.date}>{day(r.date)}</td>
					<td>{r.description}</td>
					<td>{r.counterparty}</td>
					<td class="num" class:out={r.direction === 'Out'} data-amount>{r.amount} {r.unit}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{:else}
	<p class="muted">Nothing yet.</p>
{/if}
<p class="muted foot">Kingdom Connect · This statement is for personal record keeping. Times are in UTC.</p>

<style>
	.bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
	table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
	th, td { text-align: left; padding: 7px 6px; border-bottom: 1px solid var(--border); vertical-align: top; }
	th { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-soft); }
	.num { text-align: right; font-family: var(--mono); white-space: nowrap; color: #15803d; }
	.num.out { color: var(--red); }
	th.num { color: var(--text-soft); }
	.foot { margin-top: 14px; font-size: 0.78rem; }
	@media print {
		.no-print, :global(header.top), :global(nav.bottom), :global(.grant), :global(.acting) { display: none !important; }
		:global(main.wrap) { padding: 0 !important; max-width: none !important; }
	}
</style>
