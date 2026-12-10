<!-- Up to 10 churches, in order: the first is the primary church shown on the profile and posts.
     Find a church page, or make one when it isn't there yet. -->
<script>
	import { CHURCH_MAX } from '#lib/profile-rules.js';
	import { regionName } from '#lib/places.js';
	import PlaceFields from './PlaceFields.svelte';
	let { chosen = $bindable([]), home = {} } = $props();

	let query = $state('');
	let results = $state([]);
	let open = $state(false);
	let creating = $state(false);
	let newName = $state('');
	let newCountry = $state('US');
	let newRegion = $state('');
	let newCity = $state('');
	let createError = $state('');
	let busy = $state(false);
	let timer;

	const full = $derived(chosen.length >= CHURCH_MAX);
	const where = (c) => [c.city, c.region && regionName(c.country, c.region)].filter(Boolean).join(', ');
	const shown = $derived(results.filter((r) => !chosen.some((c) => c.id === r.id)));

	function search() {
		clearTimeout(timer);
		timer = setTimeout(async () => {
			const res = await fetch(`/api/churches?q=${encodeURIComponent(query.trim())}`);
			if (res.ok) results = (await res.json()).churches;
		}, 180);
	}
	function pick(c) {
		if (full || chosen.some((x) => x.id === c.id)) return;
		chosen = [...chosen, c];
		query = ''; open = false;
	}
	const remove = (i) => (chosen = chosen.filter((_, j) => j !== i));
	const up = (i) => { const c = [...chosen]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; chosen = c; };
	function startCreate() {
		newName = query.trim(); createError = ''; creating = true; open = false;
		// Start from where the member lives; they can change it
		newCountry = home.country || 'US'; newRegion = home.region || ''; newCity = home.city || '';
	}
	async function create() {
		busy = true; createError = '';
		try {
			const res = await fetch('/api/churches', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: newName, city: newCity, region: newRegion, country: newCountry }) });
			const body = await res.json().catch(() => ({}));
			if (!res.ok) { createError = body.error || body.message || 'That church page couldn’t be made'; return; }
			pick(body.church);
			creating = false; newName = '';
		} finally { busy = false; }
	}
</script>

<div class="churches" data-church-picker>
	<div class="head"><span class="label" id="churches-label">Churches</span><span class="count" data-church-count>{chosen.length}/{CHURCH_MAX}</span></div>
	<ol aria-labelledby="churches-label">
		{#each chosen as c, i (c.id)}
			<li class="slot" data-church-slot={i + 1}>
				<span class="num" aria-hidden="true">{i + 1}</span>
				<span class="ic" aria-hidden="true">⛪</span>
				<span class="nm"><strong>{c.name}</strong>
					<small>{i === 0 ? 'Primary — shown on your profile and posts' : where(c)}</small></span>
				{#if i > 0}<button type="button" class="mini" aria-label={`Move ${c.name} up`} onclick={() => up(i)}>↑</button>{/if}
				<button type="button" class="mini x" aria-label={`Remove ${c.name}`} onclick={() => remove(i)}>×</button>
				<input type="hidden" name="church" value={c.id} />
			</li>
		{/each}
	</ol>

	{#if full}
		<p class="muted" data-church-full>You’ve listed {CHURCH_MAX} churches — the most you can. Remove one to add another.</p>
	{:else if creating}
		<div class="create" role="group" aria-label="New church page">
			<div class="field"><label class="label" for="new-church-name">Church name</label><input id="new-church-name" bind:value={newName} maxlength="80" /></div>
			<PlaceFields bind:country={newCountry} bind:region={newRegion} bind:city={newCity} prefix="new-church-" names={false} />
			{#if createError}<p class="error" role="alert">⚠ {createError}</p>{/if}
			<div class="row"><button type="button" class="btn" disabled={busy || newName.trim().length < 2 || !newCity.trim()} onclick={create}>Create church page</button>
				<button type="button" class="btn secondary" onclick={() => (creating = false)}>Cancel</button></div>
			<p class="muted">You’ll be the page’s admin. Church leaders can claim and verify a page later.</p>
		</div>
	{:else}
		<div class="find" onfocusout={(e) => { const box = e.currentTarget; setTimeout(() => { if (!box.contains(document.activeElement)) open = false; }, 200); }}>
			<label class="sr-only" for="church-search">Find your church</label>
			<input id="church-search" type="search" autocomplete="off" placeholder={chosen.length ? `Add a church (${chosen.length + 1} of ${CHURCH_MAX})` : 'Search for your church…'}
				bind:value={query} oninput={search} onfocus={() => { open = true; search(); }} />
			{#if open}
				<div class="menu" role="group" aria-label="Churches found">
					{#each shown as c (c.id)}
						<button type="button" class="opt" onclick={() => pick(c)}>
							<span aria-hidden="true">⛪</span><span><strong>{c.name}</strong>{#if where(c)}<small>{where(c)}</small>{/if}</span>
						</button>
					{:else}
						{#if query.trim()}<p class="none">No church page called “{query.trim()}” yet</p>{/if}
					{/each}
					<button type="button" class="opt make" onclick={startCreate}>+ {query.trim() ? `Create “${query.trim()}”` : 'Create a new church page'}</button>
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.churches { margin-bottom: 14px; }
	.head { display: flex; justify-content: space-between; align-items: baseline; }
	.count { font-size: 0.72rem; font-weight: 800; color: var(--text-soft); font-variant-numeric: tabular-nums; }
	ol { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 6px; }
	.slot { display: flex; align-items: center; gap: 8px; border: 1.5px solid var(--offer); background: var(--offer-bg); border-radius: 12px; padding: 8px 10px; }
	.num { width: 20px; height: 20px; border-radius: 6px; background: #fff; color: var(--offer); font-size: 0.72rem; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
	.nm { flex: 1; min-width: 0; display: flex; flex-direction: column; }
	.nm strong { font-size: 0.88rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.nm small, .opt small { font-size: 0.72rem; font-weight: 700; color: var(--text-soft); display: block; }
	.mini { background: none; border: none; color: var(--text-soft); font: 800 1rem var(--font); cursor: pointer; padding: 2px 6px; border-radius: 6px; }
	.mini:hover { background: #fff; }
	.find { position: relative; }
	.menu { position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 20; background: #fff; border: 1.5px solid var(--border); border-radius: 14px; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12); overflow: hidden; }
	.opt { display: flex; gap: 8px; align-items: center; width: 100%; text-align: left; background: #fff; border: none; border-bottom: 1px solid var(--border); padding: 10px 14px; font: inherit; cursor: pointer; }
	.opt:hover, .opt:focus-visible { background: #f0fdf4; }
	.opt strong { font-size: 0.88rem; }
	.make { color: #7c3aed; font-weight: 800; background: #f8f6ff; border-bottom: none; }
	.none { margin: 0; padding: 10px 14px; font-size: 0.85rem; font-weight: 700; color: var(--text-soft); border-bottom: 1px solid var(--border); }
	.create { border: 1.5px solid #7c3aed33; background: #f8f6ff; border-radius: 14px; padding: 12px; }
	.create .muted { margin: 8px 0 0; }
</style>
