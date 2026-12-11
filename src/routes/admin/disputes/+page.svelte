<!-- 🛡 Admin › Storefront disputes: the buyer's reason, then release to the seller or refund the buyer -->
<script>
	import { enhance } from '$app/forms';
	import { formatEntry } from '#lib/units.js';
	let { data, form } = $props();
	const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	const money = (o) => (o.currency === 'USD' ? `$${(Number(o.total) / 100).toFixed(2)}` : formatEntry(o.currency, o.total));
</script>

<svelte:head><title>Admin · Disputes · Kingdom Connect</title></svelte:head>

<h1>🛡 Storefront disputes</h1>
{#if form?.message}<p class="ok" role="status">{form.message}</p>{/if}
{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

{#each data.disputes as o (o.id)}
	<div class="card row" data-dispute={o.itemName}>
		<div class="what">
			<strong>{o.buyer} · {o.qty} × {o.itemName} from <a href={`/org/${o.businessHandle}`}>{o.business}</a></strong>
			<small class="muted">{money(o)} held in escrow · ordered {day(o.createdAt)}</small>
			<span>“{o.disputeReason}”</span>
		</div>
		<form method="POST" action="?/resolve" use:enhance><input type="hidden" name="id" value={o.id} /><input type="hidden" name="resolution" value="release" /><button class="btn small">Release to seller</button></form>
		<form method="POST" action="?/resolve" use:enhance><input type="hidden" name="id" value={o.id} /><input type="hidden" name="resolution" value="refund" /><button class="btn secondary small">Refund buyer</button></form>
	</div>
{:else}
	<p class="muted">No disputes waiting.</p>
{/each}

<style>
	h1 { font-size: 1.3rem; }
	.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
	.what { flex: 1; min-width: 200px; display: flex; flex-direction: column; gap: 2px; }
</style>
