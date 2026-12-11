<!-- 🛡 Admin › Churches: claims, petitions to recover deleted churches, and restoring them -->
<script>
	import { enhance } from '$app/forms';
	let { data, form } = $props();
	const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
</script>

<svelte:head><title>Admin · Churches · Kingdom Connect</title></svelte:head>

<h1>🛡 Churches</h1>
{#if form?.message}<p class="ok" role="status">{form.message}</p>{/if}
{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

<h2>Claims ({data.claims.length})</h2>
{#each data.claims as c (c.id)}
	<div class="card row" data-claim={c.church}>
		<div class="what"><strong>{c.name}</strong> claims <a href={`/org/${c.handle}`}>{c.church}</a><small class="muted">{c.website} · {day(c.created_at)}</small></div>
		<form method="POST" action="?/claim" use:enhance><input type="hidden" name="id" value={c.id} /><input type="hidden" name="approve" value="true" /><button class="btn small">Approve</button></form>
		<form method="POST" action="?/claim" class="deny" use:enhance><input type="hidden" name="id" value={c.id} /><input type="hidden" name="approve" value="false" /><input name="reason" placeholder="Reason (optional)" aria-label="Reason" /><button class="btn secondary small">Deny</button></form>
	</div>
{:else}
	<p class="muted">No claims waiting.</p>
{/each}

<h2>Recovery petitions ({data.petitions.length})</h2>
{#each data.petitions as p (p.id)}
	<div class="card row" data-petition={p.church}>
		<div class="what"><strong>{p.name}</strong> asks to restore {p.church}<small class="muted">“{p.message}” · {day(p.created_at)}</small></div>
		<form method="POST" action="?/petition" use:enhance><input type="hidden" name="id" value={p.id} /><input type="hidden" name="approve" value="true" /><button class="btn small">Approve</button></form>
		<form method="POST" action="?/petition" use:enhance><input type="hidden" name="id" value={p.id} /><input type="hidden" name="approve" value="false" /><button class="btn secondary small">Deny</button></form>
	</div>
{:else}
	<p class="muted">No petitions waiting.</p>
{/each}

<h2>Deleted churches</h2>
{#each data.deleted as d (d.id)}
	<div class="card row">
		<div class="what"><strong>{d.name}</strong><small class="muted">{d.deleted_reason ?? ''} · {day(d.deleted_at)}</small></div>
		<form method="POST" action="?/restore" use:enhance><input type="hidden" name="id" value={d.id} /><button class="btn secondary small">Restore</button></form>
	</div>
{:else}
	<p class="muted">None.</p>
{/each}

<style>
	h1 { font-size: 1.3rem; }
	h2 { font-size: 0.95rem; margin: 18px 0 8px; }
	.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
	.what { flex: 1; min-width: 180px; display: flex; flex-direction: column; }
	.deny { display: flex; gap: 6px; }
</style>
