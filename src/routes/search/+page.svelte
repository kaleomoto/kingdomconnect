<!-- Search: one box for people, churches, businesses, items and posts, nearest first (file 12) -->
<script>
	import { SEARCH_TEXT } from '#lib/search-text.js';
	let { data } = $props();
	const r = $derived(data.result);
	const HEADINGS = { people: '👤 People', churches: '⛪ Churches', businesses: '🏢 Businesses', items: '🛍️ Items', posts: '📝 Posts' };
	const FILTERS = [['', 'All'], ['people', 'People'], ['churches', 'Churches'], ['businesses', 'Businesses'], ['items', 'Items'], ['posts', 'Posts']];
	const link = (only) => `/search?${new URLSearchParams({ ...(r.q && { q: r.q }), ...(r.near && { near: r.near }), ...(only && { only }) })}`;
	const title = $derived(r.only === 'churches' ? '⛪ Churches' : 'Search');
</script>

<svelte:head><title>{title} · Kingdom Connect</title></svelte:head>

<h1>{title}</h1>
<form method="GET" class="card box" role="search" data-sveltekit-keepfocus>
	<label class="field"><span>Search</span>
		<input name="q" type="search" value={r.q} placeholder="People, churches, businesses, items, posts" autocomplete="off" />
	</label>
	<label class="field"><span>Near</span>
		<input name="near" value={r.near} placeholder="City, ZIP, postal code, state or country" autocomplete="off" />
	</label>
	{#if r.only}<input type="hidden" name="only" value={r.only} />{/if}
	<button class="btn">Search</button>
</form>

<div class="filters" role="group" aria-label="Show">
	{#each FILTERS as [k, label]}
		<a href={link(k)} aria-current={r.only === k ? 'true' : undefined}>{label}</a>
	{/each}
</div>

{#if r.placeError}
	<p class="card" role="alert">{r.placeError}</p>
{:else if r.place}
	<p class="muted" data-near={r.place.label}>📍 Sorted by distance from <strong>{r.place.label}</strong>{#if r.place.approx} (approximate){/if}</p>
{/if}

{#if !r.q && !r.place && r.needsLocation}
	<p class="card hint" data-no-location>{SEARCH_TEXT.noLocation} <a href="/profile/edit">Edit profile</a></p>
{/if}

{#if !r.placeError && (r.q || r.place || !r.needsLocation)}
	{#if !r.q && !r.place}
		<h2 data-near-you>📍 Near You</h2>
		{#if r.viewerPlace}<p class="muted">Around {r.viewerPlace}</p>{/if}
	{/if}
	{#if r.total === 0}
		<div class="card empty" data-no-results>
			<strong>{SEARCH_TEXT.none}</strong>
			<p class="muted">{SEARCH_TEXT.tryAgain}</p>
		</div>
	{/if}
	{#each r.groups as g (g.kind)}
		<section data-results={g.kind}>
			<h3>{HEADINGS[g.kind]}</h3>
			<ul class="list">
				{#each g.results as x (x.id)}
					<li>
						<a class="card hit" href={x.href} data-result={x.kind} data-title={x.title} data-tier={x.tier}>
							{#if x.photo}<img src={x.photo} alt="" />{:else}<span class="ic" aria-hidden="true">{x.icon}</span>{/if}
							<span class="text">
								<strong>{x.title}</strong>
								<span class="muted">{x.sub}{#if x.place} · {x.place}{/if}</span>
							</span>
							{#if x.distance}<span class="dist" data-distance>{x.distance}</span>{/if}
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
{/if}

<style>
	.box { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px; align-items: end; }
	@media (max-width: 520px) { .box { grid-template-columns: 1fr; } }
	.field { display: flex; flex-direction: column; gap: 4px; font-weight: 800; font-size: 0.8rem; }
	.field input { font: 600 0.95rem var(--font); padding: 9px 12px; border-radius: 10px; border: 1px solid var(--border); }
	.filters { display: flex; gap: 6px; flex-wrap: wrap; margin: 12px 0; }
	.filters a { padding: 5px 12px; border-radius: 99px; border: 1px solid var(--border); text-decoration: none; color: var(--text-md); font-weight: 800; font-size: 0.82rem; }
	.filters a[aria-current] { background: var(--teal-bg); color: var(--teal-dk); border-color: transparent; }
	.list { list-style: none; padding: 0; margin: 0 0 12px; display: flex; flex-direction: column; gap: 6px; }
	.hit { display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--text); padding: 10px 12px; }
	.hit img, .ic { width: 36px; height: 36px; border-radius: 50%; flex: none; object-fit: cover; }
	.ic { display: inline-flex; align-items: center; justify-content: center; background: var(--teal-bg); }
	.text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
	.text strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.text .muted { font-size: 0.8rem; }
	.dist { font-weight: 800; font-size: 0.8rem; color: var(--teal-dk); white-space: nowrap; }
	.empty { text-align: center; }
	.empty p { margin: 4px 0 0; }
	h3 { font-size: 0.95rem; margin: 14px 0 6px; }
</style>
