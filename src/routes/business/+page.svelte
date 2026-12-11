<!-- Businesses: the community's business pages, filtered by category, with "Create a Business Page" -->
<script>
	import Avatar from '#lib/components/Avatar.svelte';
	let { data } = $props();
</script>

<svelte:head><title>Businesses · Kingdom Connect</title></svelte:head>

<div class="top">
	<h1>🏪 Businesses</h1>
	<a class="btn" href="/business/new">+ Create a Business Page</a>
</div>
<nav class="cats" aria-label="Categories">
	<a href="/business" aria-current={!data.category ? 'page' : undefined}>All</a>
	{#each data.categories as c (c)}<a href={`/business?category=${encodeURIComponent(c)}`} aria-current={data.category === c ? 'page' : undefined}>{c}</a>{/each}
</nav>
<ul class="list">
	{#each data.businesses as b (b.id)}
		<li class="card" data-business={b.name}>
			<a href={`/org/${b.handle}`}>
				<Avatar name={b.name} size={44} kind="business" />
				<span class="what"><strong>{b.name}</strong><small class="muted">{b.category ?? 'Business'}{b.city ? ` · ${[b.city, b.region].filter(Boolean).join(', ')}` : ''} · {b.items} {b.items === 1 ? 'item' : 'items'}</small></span>
			</a>
		</li>
	{:else}
		<li class="card muted">No business pages here yet. Start the first one!</li>
	{/each}
</ul>

<style>
	.top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	h1 { font-size: 1.3rem; }
	.cats { display: flex; gap: 6px; overflow-x: auto; margin: 0 0 12px; }
	.cats a { flex-shrink: 0; padding: 6px 12px; border-radius: 99px; border: 1px solid var(--border); text-decoration: none; color: var(--text-md); font-weight: 800; font-size: 0.75rem; background: var(--panel); }
	.cats a[aria-current='page'] { background: var(--teal); color: #fff; border-color: var(--teal); }
	.list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
	.list a { display: flex; gap: 12px; align-items: center; text-decoration: none; color: inherit; }
	.what { display: flex; flex-direction: column; }
</style>
