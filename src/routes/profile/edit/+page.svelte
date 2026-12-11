<script>
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import BioField from '#lib/components/BioField.svelte';
	import ChurchPicker from '#lib/components/ChurchPicker.svelte';
	import PlaceFields from '#lib/components/PlaceFields.svelte';
	import { blockedWordsInAll, filterMessage, usernameIsClean } from '#lib/wordfilter.js';
	import { handleIsWellFormed, slugifyHandle } from '#lib/units.js';
	import { TIME_ZONE_CHOICES, clockIn, validZone, zoneForPlace, zoneLabel } from '#lib/time-zones.js';
	let { data, form } = $props();
	const me = untrack(() => data.me);
	let name = $state(me.name);
	let handle = $state(me.handle);
	let bio = $state(me.bio);
	let jobTitle = $state(me.jobTitle);
	let website = $state(me.website);
	let country = $state(me.country);
	let region = $state(me.region);
	let city = $state(me.city);
	let timeZone = $state(me.timeZone);
	let churches = $state(untrack(() => data.churches));

	// The .tru name: free, or still yours
	const clean = $derived(slugifyHandle(handle));
	let handleState = $state('mine'); // mine | checking | free | taken | bad
	let timer;
	$effect(() => {
		const h = clean;
		clearTimeout(timer);
		if (h === me.handle) { handleState = 'mine'; return; }
		if (!handleIsWellFormed(h) || !usernameIsClean(h)) { handleState = 'bad'; return; }
		handleState = 'checking';
		timer = setTimeout(async () => {
			const r = await fetch(`/api/handles?h=${encodeURIComponent(h)}`).then((x) => x.json()).catch(() => null);
			if (slugifyHandle(handle) === h) handleState = r?.available ? 'free' : 'taken';
		}, 250);
	});
	const hits = $derived(blockedWordsInAll(name, bio, jobTitle, website));
	const canSave = $derived(hits.length === 0 && name.trim().length > 0 && (handleState === 'mine' || handleState === 'free'));

	// Clocks only in the browser, so the server's render and the page agree
	let now = $state(0);
	$effect(() => { now = Date.now(); const t = setInterval(() => (now = Date.now()), 30000); return () => clearInterval(t); });
	const autoZone = $derived(validZone(zoneForPlace({ region, country })));
	const zones = $derived([...new Set([...(timeZone !== 'auto' && !TIME_ZONE_CHOICES.includes(timeZone) ? [timeZone] : []), ...TIME_ZONE_CHOICES])]);

	// Photo: cropped here to a centered square, then sent as a JPEG
	let photoForm = $state();
	let photoInput = $state();
	let photoBusy = $state(false);
	let photoError = $state('');
	async function squareJpeg(file) {
		const img = await createImageBitmap(file);
		const side = Math.min(img.width, img.height);
		const out = Math.min(side, 512);
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = out;
		canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
		for (const q of [0.88, 0.75, 0.6]) {
			const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
			if (blob && blob.size <= 290 * 1024) return blob;
		}
		throw new Error('too large');
	}
	async function choosePhoto(e) {
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (!file) return;
		photoError = '';
		photoBusy = true;
		try {
			const blob = await squareJpeg(file);
			const dt = new DataTransfer();
			dt.items.add(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
			photoInput.files = dt.files;
			photoForm.requestSubmit();
		} catch {
			photoError = 'That photo couldn’t be read — try a JPEG or PNG';
			photoBusy = false;
		}
	}
</script>

<svelte:head><title>Edit profile · Kingdom Connect</title></svelte:head>

<div class="top"><a href={`/u/${me.handle}`} class="back">‹ Profile</a><h1>Edit profile</h1></div>

<section class="card photo">
	<Avatar name={name} size={74} pic={data.me.photo} />
	<div class="pbtns">
		<label class="btn secondary" for="photo-pick">{data.me.photo ? 'Change photo' : 'Add a photo'}</label>
		<input id="photo-pick" class="sr-only" type="file" accept="image/*" onchange={choosePhoto} disabled={photoBusy} />
		{#if data.me.photo}
			<form method="POST" action="?/removePhoto" use:enhance><button class="link">Remove</button></form>
		{/if}
		<p class="muted">Photos are cropped to a centered square.</p>
	</div>
	<form bind:this={photoForm} method="POST" action="?/photo" enctype="multipart/form-data" hidden
		use:enhance={() => async ({ result, update }) => { photoBusy = false; if (result.type === 'failure') photoError = result.data?.photoError ?? 'That photo couldn’t be saved'; await update(); }}>
		<input bind:this={photoInput} type="file" name="photo" />
	</form>
	{#if photoBusy}<p class="muted" role="status">Saving your photo…</p>{/if}
	{#if photoError || form?.photoError}<p class="error" role="alert">⚠ {photoError || form?.photoError}</p>{/if}
	{#if form?.photoSaved}<p class="ok" role="status">✓ Photo saved</p>{/if}
</section>

<form method="POST" action="?/save" class="card" use:enhance={() => async ({ update }) => update({ reset: false })}>
	<div class="field"><label class="label" for="name">Your name</label><input id="name" name="name" bind:value={name} maxlength="60" autocomplete="name" /></div>
	<div class="field">
		<label class="label" for="handle">Username</label>
		<div class="handle"><span aria-hidden="true">@</span><input id="handle" name="handle" bind:value={handle} maxlength="20" autocapitalize="off" spellcheck="false" /><span aria-hidden="true">.tru</span></div>
		<p class="hint" data-handle-state={handleState} aria-live="polite">
			{#if handleState === 'free'}✓ @{clean}.tru is available
			{:else if handleState === 'taken'}✗ @{clean}.tru is taken
			{:else if handleState === 'bad'}Use 3–20 letters, numbers or _
			{:else if handleState === 'checking'}Checking…
			{:else}Your .tru name{/if}
		</p>
	</div>
	<BioField bind:value={bio} />
	<div class="field"><label class="label" for="jobTitle">Job title</label><input id="jobTitle" name="jobTitle" bind:value={jobTitle} maxlength="60" placeholder="e.g. Carpenter" /></div>
	<div class="field"><label class="label" for="website">Website</label><input id="website" name="website" bind:value={website} maxlength="100" placeholder="yoursite.com" inputmode="url" /></div>
	<span class="label">Where you live</span>
	<PlaceFields bind:country bind:region bind:city />
	<div class="field">
		<label class="label" for="timeZone">Time zone</label>
		<select id="timeZone" name="timeZone" bind:value={timeZone}>
			<option value="auto">{autoZone ? `From my profile location — ${zoneLabel(autoZone)}${now ? ` (${clockIn(now, autoZone)})` : ''}` : 'From my profile location — add your state or province above'}</option>
			{#each zones as tz}<option value={tz}>{tz.replace(/_/g, ' ')}{now ? ` — ${clockIn(now, tz)}` : ''}</option>{/each}
		</select>
		<p class="hint">Messages show your time and theirs, like “10:00 AM &gt; 2:00 PM”, when you’re in different time zones. This comes from your profile, not your phone’s location, so travelling won’t show.</p>
	</div>
	<ChurchPicker bind:chosen={churches} home={{ country, region, city }} />
	{#if hits.length}<p class="error" role="alert" data-filter-note>⚠ {filterMessage(hits)}</p>{/if}
	{#if form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
	<button class="btn block" disabled={!canSave}>Save Profile</button>
</form>

<a class="card marriage-link" href="/account/marriage" data-marriage-link>
	<span aria-hidden="true">💍</span>
	<span><strong>Marriage</strong><small>{data.marriageLine ?? 'Link your profile with your spouse’s'}</small></span>
	<span aria-hidden="true">›</span>
</a>

<style>
	.marriage-link { display: flex; align-items: center; gap: 12px; margin-top: 14px; padding: 12px 14px; text-decoration: none; color: var(--text); }
	.marriage-link span:nth-child(2) { flex: 1; display: flex; flex-direction: column; }
	.marriage-link small { color: #9D1149; font-weight: 600; }
	.top { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
	.top h1 { margin: 0; font-size: 1.3rem; }
	.back { font-weight: 800; text-decoration: none; }
	.photo { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
	.pbtns { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: 1; min-width: 0; }
	.pbtns .muted { flex-basis: 100%; margin: 0; }
	.pbtns form { margin: 0; }
	.photo > p { flex-basis: 100%; margin: 0; }
	.link { background: none; border: none; color: var(--red); font: 800 0.85rem var(--font); cursor: pointer; padding: 6px; }
	.handle { display: flex; align-items: center; border: 1.5px solid var(--border); border-radius: 12px; background: #fff; padding: 0 12px; font-weight: 800; color: var(--text-soft); }
	.handle:focus-within { outline: 2px solid var(--teal); outline-offset: 1px; border-color: var(--teal); }
	.handle input { border: none; outline: none; padding: 10px 2px; font-weight: 700; color: var(--text); }
	.handle input:focus { outline: none; }
	.hint { margin: 4px 0 0; font-size: 0.72rem; font-weight: 700; color: var(--text-soft); }
	[data-handle-state='free'] { color: #15803d; }
	[data-handle-state='taken'], [data-handle-state='bad'] { color: var(--red); }
</style>
