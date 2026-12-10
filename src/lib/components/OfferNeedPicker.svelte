<!-- "WHAT YOU OFFER" / "WHAT YOU NEED": tap + Add to browse or search the shared list; each tap saves.
     Can't find it? Add your own item under a category. (Gherkin file 06, after the prototype's picker) -->
<script>
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';
	import { isBlockedItem } from '#lib/match-rules.js';
	let { kind, selected = [], categories = [], error = '' } = $props();
	const isOffer = $derived(kind === 'offer');
	const word = $derived(isOffer ? 'offer' : 'need');
	let open = $state(false);
	let search = $state('');
	let custom = $state(null); // { item, category } while filing a custom item
	let form = $state();
	const key = (s) => String(s).trim().toLowerCase();
	const chosen = $derived(new Set(selected.map(key)));
	const catOf = $derived(new Map(categories.flatMap((c) => c.items.map((i) => [key(i), c]))));
	const shown = $derived(
		search.trim()
			? categories.map((c) => ({ ...c, items: c.items.filter((i) => key(i).includes(key(search))) })).filter((c) => c.items.length)
			: categories
	);
	const blockedSearch = $derived(!!search.trim() && isBlockedItem(search));
	const searchIsNew = $derived(!!search.trim() && shown.length === 0 && !chosen.has(key(search)) && !blockedSearch);
	let expanded = $state(null);
	const save = async () => { await tick(); form?.requestSubmit(); };
	const label = (c) => c.label.replace(/^\S+\s/, '');
	const emoji = (c) => c.label.split(' ')[0];
</script>

<div class="picker" data-picker={kind}>
	<div class="head">
		<span class="label">{isOffer ? 'WHAT YOU OFFER' : 'WHAT YOU NEED'}</span>
		<button type="button" class="pill" class:on={open} aria-expanded={open} onclick={() => { open = !open; custom = null; }}>{open ? 'Done ✓' : '+ Add'}</button>
	</div>

	<form method="POST" action="?/items" bind:this={form} use:enhance={() => async ({ update }) => update({ reset: false, invalidateAll: true })}>
		<input type="hidden" name="kind" value={kind} />
		{#if selected.length}
			<div class="chips">
				{#each selected as item (item)}
					{@const c = catOf.get(key(item))}
					<label class="chip" style={c ? `--c:${c.color}` : ''}>
						<input type="checkbox" name="item" value={item} checked onchange={save} />
						<span>{item}</span><span aria-hidden="true">×</span>
					</label>
				{/each}
			</div>
		{:else if !open}
			<p class="empty">No {word}s listed — tap + Add to browse categories</p>
		{/if}

		{#if open && !custom}
			<div class="box">
				<div class="searchrow">
					<input type="search" bind:value={search} placeholder={`Search ${word}s or type a custom one…`} aria-label={`Search ${word}s`}
						onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (searchIsNew) custom = { item: search.trim(), category: '' }; } }} />
					{#if searchIsNew}<button type="button" class="pill solid" onclick={() => (custom = { item: search.trim(), category: '' })}>Add “{search.trim()}”</button>{/if}
				</div>
				<div class="cats">
					{#each shown as c (c.id)}
						{@const isOpen = !!search.trim() || expanded === c.id}
						<section class="cat" style={`--c:${c.color}`} data-category={c.id}>
							<button type="button" class="cathead" aria-expanded={isOpen} onclick={() => (expanded = expanded === c.id ? null : c.id)}>
								<span>{emoji(c)} {label(c)}</span><span class="muted">{c.items.filter((i) => !chosen.has(key(i))).length}</span>
							</button>
							{#if isOpen}
								<div class="items">
									{#each c.items as item (item)}
										{#if !chosen.has(key(item))}
											<label class="opt"><input type="checkbox" name="item" value={item} onchange={save} /> {item}</label>
										{/if}
									{/each}
								</div>
							{/if}
						</section>
					{:else}
						{#if blockedSearch}
							<p class="empty blocked" role="status">“{search.trim()}” can’t be offered or requested on Kingdom Connect.</p>
						{:else}
							<p class="empty">Nothing on the list matches “{search.trim()}”.</p>
						{/if}
					{/each}
				</div>
				<p class="muted foot">Can't find it? Type it above and add it as your own {word}.</p>
			</div>
		{/if}
		<noscript><button class="pill">Save</button></noscript>
	</form>

	{#if open && custom}
		<form method="POST" action="?/custom" class="box customize" use:enhance={() => async ({ result, update }) => { await update({ reset: false, invalidateAll: true }); if (result.type === 'success') { custom = null; search = ''; } }}>
			<input type="hidden" name="kind" value={kind} />
			<p class="title">File your custom {word} under a category</p>
			<input name="item" bind:value={custom.item} maxlength="40" placeholder={`Custom ${word} name…`} aria-label={`Custom ${word} name`} required />
			<div class="grid" role="radiogroup" aria-label="Category">
				{#each categories as c (c.id)}
					<label class="catpick" style={`--c:${c.color}`}>
						<input type="radio" name="category" value={c.id} bind:group={custom.category} required />
						<span>{emoji(c)}</span><span>{label(c)}</span>
					</label>
				{/each}
			</div>
			<div class="row">
				<button type="button" class="btn secondary" onclick={() => (custom = null)}>Cancel</button>
				<button class="btn grow" disabled={!custom.item.trim() || !custom.category}>Add to {custom.category ? label(categories.find((c) => c.id === custom.category)) : 'category'}</button>
			</div>
		</form>
	{/if}
	{#if error}<p class="error" role="alert">⚠ {error}</p>{/if}
</div>

<style>
	.picker { --tone: var(--offer); --tone-bg: var(--offer-bg); margin-bottom: 12px; }
	.picker[data-picker='need'] { --tone: var(--need); --tone-bg: var(--need-bg); }
	.head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
	.pill { background: var(--tone-bg); border: 1.5px solid color-mix(in srgb, var(--tone) 35%, white); color: var(--tone); border-radius: 99px; padding: 4px 12px; font: 900 0.72rem var(--font); cursor: pointer; }
	.pill.on, .pill.solid { background: var(--tone); color: #fff; }
	.chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
	.chip { --c: var(--tone); display: inline-flex; gap: 4px; align-items: center; background: var(--tone-bg); border: 1.5px solid color-mix(in srgb, var(--c) 35%, white); color: var(--c); border-radius: 99px; padding: 4px 10px; font-weight: 800; font-size: 0.75rem; cursor: pointer; }
	.chip input, .catpick input { position: absolute; opacity: 0; pointer-events: none; }
	.chip span:last-child { opacity: 0.5; }
	.blocked { padding: 10px 12px; }
	.empty { color: var(--text-md); font-style: italic; font-weight: 700; font-size: 0.8rem; margin: 0 0 4px; }
	.box { background: #fff; border: 1.5px solid var(--border); border-radius: 16px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); overflow: hidden; }
	.searchrow { display: flex; gap: 6px; padding: 10px 12px; border-bottom: 1px solid var(--border); }
	.searchrow input { border-radius: 99px; padding: 8px 12px; font-size: 0.85rem; min-width: 0; }
	.cats { max-height: 320px; overflow-y: auto; }
	.cathead { width: 100%; display: flex; justify-content: space-between; padding: 9px 12px; background: none; border: 0; border-bottom: 1px solid var(--border); font: 800 0.82rem var(--font); color: var(--c); cursor: pointer; text-align: left; }
	.items { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px 12px; border-bottom: 1px solid var(--border); }
	.opt { display: inline-flex; gap: 4px; align-items: center; border: 1.5px solid color-mix(in srgb, var(--c) 30%, white); border-radius: 99px; padding: 3px 10px; font-size: 0.78rem; font-weight: 700; color: var(--text); cursor: pointer; }
	.opt input { width: auto; margin: 0; accent-color: var(--c); }
	.foot { padding: 8px 12px; margin: 0; font-size: 0.75rem; }
	.customize { padding: 14px; display: grid; gap: 10px; }
	.title { margin: 0; font-weight: 900; font-size: 0.85rem; }
	.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; max-height: 220px; overflow-y: auto; }
	.catpick { position: relative; display: flex; gap: 6px; align-items: center; padding: 7px 10px; border-radius: 10px; border: 2px solid var(--border); font-weight: 800; font-size: 0.72rem; cursor: pointer; min-width: 0; }
	.catpick:has(input:checked) { border-color: var(--c); background: color-mix(in srgb, var(--c) 9%, white); color: var(--c); }
	.catpick:focus-within { outline: 2px solid var(--c); }
	.row { display: flex; gap: 8px; }
	.grow { flex: 2; background: var(--tone); }
</style>
