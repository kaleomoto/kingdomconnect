<!-- 🏢 Create a Business Page, after the prototype's form: name, username, category, website, address,
     place and description. The username follows the name until it's typed, and is checked as it changes. -->
<script>
	import PlaceFields from '#lib/components/PlaceFields.svelte';
	import { handleIsWellFormed, slugifyHandle } from '#lib/units.js';
	let { data, form } = $props();
	let name = $state(form?.name ?? '');
	let handle = $state(form?.handle ?? '');
	let touched = $state(!!form?.handle);
	let country = $state(form?.country || 'US');
	let region = $state(form?.region ?? '');
	let city = $state(form?.city ?? '');
	let check = $state({ handle: '', available: null });
	const h = $derived(slugifyHandle(touched ? handle : name));
	$effect(() => {
		const want = h;
		if (want.length < 3) { check = { handle: want, available: null }; return; }
		const t = setTimeout(async () => {
			const r = await fetch(`/api/handles?h=${encodeURIComponent(want)}`).then((x) => x.json()).catch(() => null);
			if (r && r.handle === h) check = r;
		}, 250);
		return () => clearTimeout(t);
	});
	const taken = $derived(check.handle === h && check.available === false);
</script>

<svelte:head><title>Create a Business Page · Kingdom Connect</title></svelte:head>

<form method="POST" class="card form">
	<h1>🏢 Create a Business Page</h1>
	<p class="muted">Any community member can start a business page — no church affiliation required. You'll become its admin immediately.</p>
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<div class="field"><label class="label" for="biz-name">Business name</label>
		<input id="biz-name" name="name" bind:value={name} maxlength="80" placeholder="e.g. Grace & Grain Bakery" required /></div>
	<div class="field"><label class="label" for="biz-handle">Business username</label>
		<div class="handle"><span>@</span><input id="biz-handle" name="handle" value={h} oninput={(e) => { touched = true; handle = e.currentTarget.value; }} maxlength="20" placeholder="businessname" required /><span>.tru</span></div>
		{#if taken}<p class="error" role="alert">@{h}.tru is already taken</p>
		{:else if h.length >= 3 && !handleIsWellFormed(h)}<p class="error" role="alert">Use 3–20 letters, numbers or underscores</p>
		{:else if check.handle === h && check.available}<p class="ok">@{h}.tru is available</p>{/if}
	</div>
	<div class="field"><label class="label" for="biz-category">Category</label>
		<select id="biz-category" name="category" value={form?.category || data.categories[0]}>
			{#each data.categories as c (c)}<option>{c}</option>{/each}
		</select></div>
	<div class="field"><label class="label" for="biz-website">Website (optional)</label>
		<input id="biz-website" name="website" value={form?.website ?? ''} maxlength="200" placeholder="https://..." /></div>
	<div class="field"><label class="label" for="biz-address">Address (optional)</label>
		<input id="biz-address" name="address" value={form?.address ?? ''} maxlength="200" placeholder="Street address" /></div>
	<PlaceFields bind:country bind:region bind:city prefix="biz-" cityRequired />
	<div class="field"><label class="label" for="biz-description">Description</label>
		<textarea id="biz-description" name="description" maxlength="2000" placeholder="What does your business offer?">{form?.description ?? ''}</textarea></div>
	<button class="btn" disabled={!name.trim() || taken || !handleIsWellFormed(h)}>Create Business Page</button>
</form>

<style>
	.form { display: flex; flex-direction: column; gap: 4px; }
	h1 { font-size: 1.2rem; margin: 0; }
	.handle { display: flex; align-items: center; gap: 4px; }
	.handle input { flex: 1; }
	.handle span { font-weight: 800; color: var(--text-soft); }
	textarea { min-height: 70px; }
</style>
