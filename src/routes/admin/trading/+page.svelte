<!-- ⚖️ Trading by state: selling for dollars, the Market and the Chain are on only in the states switched on here -->
<script>
	import { enhance } from '$app/forms';
	let { data, form } = $props();
	const on = $derived(data.states.filter((s) => s.on));
	const when = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
</script>

<svelte:head><title>Trading by state · Admin · Kingdom Connect</title></svelte:head>

<a class="back" href="/admin">← Admin</a>
<h1>⚖️ Trading by state</h1>
<p class="muted">Trading (selling for dollars, the Market and the Chain) is on only for ID-verified members in the states below. Turn a state on only after you or a licensed partner are cleared to offer trading there. Members everywhere else, including outside the US, get credits mode.</p>
{#if form?.message}<p class="ok" role="status">{form.message}</p>{/if}
{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

<div class="grid" role="group" aria-label="US states">
	{#each data.states as s (s.region)}
		<form method="POST" action="?/toggle" use:enhance>
			<input type="hidden" name="region" value={s.region} />
			<input type="hidden" name="open" value={String(!s.on)} />
			<button class="st" class:on={s.on} aria-pressed={s.on} aria-label={`${s.name}: trading ${s.on ? 'on' : 'off'}`} title={s.on ? `${s.name} — on since ${when(s.openedAt)}` : s.name} data-state={s.region}>{s.region}</button>
		</form>
	{/each}
</div>

<h2 class="caps">Trading on ({on.length})</h2>
{#if on.length === 0}
	<p class="empty" data-no-states>No states — everyone is in credits mode.</p>
{:else}
	<ul class="list">
		{#each on as s (s.region)}<li data-open-state={s.region}><strong>{s.name}</strong><span class="muted">since {when(s.openedAt)}</span></li>{/each}
	</ul>
{/if}

<style>
	h1 { font-size: 1.35rem; margin: 6px 0; }
	.back { font-weight: 800; color: var(--teal-dk); text-decoration: none; font-size: 0.85rem; }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(52px, 1fr)); gap: 6px; margin: 14px 0; }
	.st { width: 100%; padding: 8px 0; border-radius: 10px; border: 1px solid var(--border); background: var(--panel); color: var(--text-soft); font: 900 0.78rem var(--font); cursor: pointer; }
	.st.on { background: #10b981; border-color: #059669; color: #fff; }
	.list { list-style: none; padding: 0; margin: 6px 0; }
	.list li { display: flex; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 0.86rem; }
	.empty { color: var(--text-soft); font-weight: 800; font-size: 0.86rem; }
</style>
