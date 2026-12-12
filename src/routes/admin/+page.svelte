<script>
	let { data } = $props();
</script>

<svelte:head><title>Admin · Kingdom Connect</title></svelte:head>

<h1>🛡 Admin</h1>
<p class="muted">{data.counts.total === 1 ? '1 item waits for review.' : `${data.counts.total} items wait for review.`}</p>
<a class="card row" href="/admin/churches"><span>⛪ Church claims and petitions</span><strong>{data.counts.churches}</strong></a>
<a class="card row" href="/admin/disputes"><span>🛍️ Storefront disputes</span><strong>{data.counts.disputes}</strong></a>
<a class="card row" href="/admin/ads"><span>📺 Ad checks</span><strong>{data.adChecks}</strong></a>
<a class="card row" href="/admin/weights"><span>⏱️ Job weights</span><strong>{data.weightChanges}</strong></a>
<a class="card row" href="/admin/trading"><span>⚖️ Trading by state</span><strong>{data.tradingStates}</strong></a>

<style>
	.row { display: flex; justify-content: space-between; text-decoration: none; color: var(--text); font-weight: 800; margin-bottom: 8px; }
</style>
