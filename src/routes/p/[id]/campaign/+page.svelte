<!-- 🎯 Targeted campaign: cities members live in, and what they need or offer (file 18) -->
<script>
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	let { data, form } = $props();
	let cities = $state(untrack(() => [...data.selected.cities]));
	let needs = $state(untrack(() => [...data.selected.needs]));
	let offers = $state(untrack(() => [...data.selected.offers]));
	let budget = $state('300');
	let bid = $state('1');
	let busy = $state(false);
	const n = (v) => Number(v).toLocaleString('en-US');
	const label = (c) => [c.city, c.region].filter(Boolean).join(', ') + (c.country !== 'US' ? `, ${c.country}` : '');
	const or = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);
	const cityNames = $derived(cities.map((k) => data.cities.find((c) => c.key === k)).filter(Boolean).map(label));
	const describe = $derived.by(() => {
		const where = cityNames.length ? ` in ${or(cityNames)}` : '';
		const what = [needs.length ? `need ${or(needs)}` : null, offers.length ? `offer ${or(offers)}` : null].filter(Boolean).join(' or ');
		return `members${where}${what ? ` who ${what}` : ''}`;
	});
	function refresh() {
		const q = new URLSearchParams();
		cities.forEach((v) => q.append('city', v)); needs.forEach((v) => q.append('need', v)); offers.forEach((v) => q.append('offer', v));
		goto(`?${q}`, { reset: false, replace: true });
	}
	const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
</script>

<svelte:head><title>Targeted campaign · Kingdom Connect</title></svelte:head>

<a class="back" href={`/p/${data.post.id}`}>← Back to the post</a>
<h1>🎯 Targeted campaign</h1>
<p class="muted post">{data.post.authorName}: “{data.post.content.slice(0, 120)}{data.post.content.length > 120 ? '…' : ''}”</p>

{#if form?.launched}
	<p class="ok" role="status">{form.launched}</p>
	<a class="btn" href="/feed">Back to the feed</a>
{:else}
	{#if data.sabbath}<p class="bad" role="alert">🕯️ Happy Sabbath — boosts resume at sundown</p>{/if}
	<section class="card">
		<h2 class="caps">Cities members live in</h2>
		<div class="opts" role="group" aria-label="Cities">
			{#each data.cities as c (c.key)}
				<label class="opt" class:on={cities.includes(c.key)}><input type="checkbox" checked={cities.includes(c.key)} onchange={() => { cities = toggle(cities, c.key); refresh(); }} />{label(c)} <span class="muted">· {n(c.members)} {c.members === 1 ? 'member' : 'members'}</span></label>
			{/each}
		</div>
		<h2 class="caps">Needs</h2>
		<div class="opts" role="group" aria-label="Needs">
			{#each data.lists.needs as x (x.item)}
				<label class="opt" class:on={needs.includes(x.item)}><input type="checkbox" checked={needs.includes(x.item)} onchange={() => { needs = toggle(needs, x.item); refresh(); }} />{x.item} <span class="muted">· {n(x.members)}</span></label>
			{:else}<p class="muted">Nobody lists a need yet.</p>{/each}
		</div>
		<h2 class="caps">Offers</h2>
		<div class="opts" role="group" aria-label="Offers">
			{#each data.lists.offers as x (x.item)}
				<label class="opt" class:on={offers.includes(x.item)}><input type="checkbox" checked={offers.includes(x.item)} onchange={() => { offers = toggle(offers, x.item); refresh(); }} />{x.item} <span class="muted">· {n(x.members)}</span></label>
			{:else}<p class="muted">Nobody lists an offer yet.</p>{/each}
		</div>
	</section>

	<p class="audience" role="status" data-audience={data.audience ?? ''}>
		{#if data.audience == null}👥 Pick cities, needs or offers to see who you'll reach
		{:else}👥 Audience: {n(data.audience)} {describe.replace(/^members/, data.audience === 1 ? 'member' : 'members')}{/if}
	</p>

	<form class="card launch" method="POST" action="?/launch" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
		{#each cities as v}<input type="hidden" name="city" value={v} />{/each}
		{#each needs as v}<input type="hidden" name="need" value={v} />{/each}
		{#each offers as v}<input type="hidden" name="offer" value={v} />{/each}
		<label class="label" for="c-budget">Campaign budget in TRUgv</label>
		<input id="c-budget" name="budget" inputmode="numeric" bind:value={budget} />
		<label class="label" for="c-bid">Bid per view in TRUgv</label>
		<input id="c-bid" name="bid" inputmode="numeric" bind:value={bid} />
		<p class="muted small">Each person in the audience is reached at most once, and only after the post stays on their screen for 2 seconds. When everyone is reached, what's left comes back to you.</p>
		{#if form?.error}<p class="bad" role="alert">{form.error}</p>{/if}
		<button class="btn" disabled={busy || !data.audience || !!data.sabbath}>🎯 Launch campaign</button>
	</form>
{/if}

<style>
	h1 { font-size: 1.35rem; margin: 6px 0; }
	.back { font-weight: 800; color: var(--teal-dk); text-decoration: none; font-size: 0.85rem; }
	.post { font-size: 0.85rem; }
	h2 { font-size: 0.72rem; margin: 10px 0 6px; }
	.opts { display: flex; flex-wrap: wrap; gap: 6px; }
	.opt { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: 1px solid var(--border); border-radius: 99px; font-weight: 800; font-size: 0.8rem; cursor: pointer; }
	.opt.on { border-color: #7c3aed; background: #7c3aed12; }
	.opt input { width: 15px; height: 15px; margin: 0; }
	.audience { margin: 12px 0; padding: 10px 12px; border-radius: 12px; background: #7c3aed10; font-weight: 800; font-size: 0.86rem; }
	.launch { display: flex; flex-direction: column; gap: 6px; }
	.launch input { padding: 8px 10px; border-radius: 10px; border: 1px solid var(--border); font: 700 0.9rem var(--font); }
	.small { font-size: 0.75rem; }
	.bad { color: #b91c1c; font-weight: 800; }
</style>
