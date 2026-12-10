<!-- New message: pick one person for a 1:1 chat, or two or more for a group chat (Gherkin file 07) -->
<script>
	let { data, form } = $props();
	// Picked people stay picked across searches (kept in the page, sent with the form)
	let picked = $state([]);
	let name = $state('');
	const has = (id) => picked.some((p) => p.id === id);
	function toggle(p) {
		if (has(p.id)) picked = picked.filter((x) => x.id !== p.id);
		else if (picked.length < data.max) picked = [...picked, p];
	}
	const isGroup = $derived(picked.length >= 2);
</script>

<svelte:head><title>New message · Kingdom Connect</title></svelte:head>

<p><a href="/connect">← Connect</a></p>
<h1>New message</h1>

<form method="GET" role="search" class="search">
	<input name="q" value={data.q} placeholder="Search by name or @username" aria-label="Search people" autocomplete="off" />
</form>

{#if picked.length}
	<div class="chips" aria-label="Picked">
		{#each picked as p (p.id)}<button type="button" class="chip" aria-pressed="true" onclick={() => toggle(p)}>{p.name} ✕</button>{/each}
	</div>
{/if}

<ul class="list card" aria-label="People">
	{#each data.people as p (p.id)}
		<li>
			<label>
				<input type="checkbox" checked={has(p.id)} onchange={() => toggle(p)} disabled={!has(p.id) && picked.length >= data.max} />
				<strong>{p.name}</strong> <span class="muted">@{p.handle}.tru</span>
			</label>
		</li>
	{:else}
		<li class="muted">{data.q ? `No one matches “${data.q}”.` : 'Search for people to message.'}</li>
	{/each}
</ul>
{#if picked.length >= data.max}<p class="muted">A group holds at most {data.max} people besides you.</p>{/if}

<form method="POST" action="?/start" class="card">
	{#each picked as p (p.id)}<input type="hidden" name="person" value={p.id} />{/each}
	{#if isGroup}
		<label class="label" for="gname">Group name (optional)</label>
		<input id="gname" name="name" bind:value={name} maxlength={data.nameMax} placeholder="Like Youth leaders" />
		<p class="muted">{name.length}/{data.nameMax}</p>
	{/if}
	{#if form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
	<button class="btn block" disabled={!picked.length}>
		{isGroup ? `Start group chat with ${picked.length}` : picked.length ? `Message ${picked[0].name}` : 'Pick someone'}
	</button>
</form>

<style>
	h1 { margin: 0 0 12px; font-size: 1.4rem; font-weight: 900; }
	.search input { width: 100%; margin-bottom: 10px; }
	.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
	.list { list-style: none; padding: 4px 0; }
	.list li { padding: 10px 14px; }
	.list li + li { border-top: 1px solid var(--border); }
	.list label { display: flex; gap: 10px; align-items: center; cursor: pointer; }
	#gname { width: 100%; }
</style>
