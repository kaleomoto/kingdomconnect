<script>
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { slugifyHandle, handleIsWellFormed } from '#lib/units.js';
	import { blockedWordsIn, filterMessage, usernameIsClean } from '#lib/wordfilter.js';
	let { form } = $props();
	let name = $state(untrack(() => form?.name ?? ''));
	let handle = $state(untrack(() => form?.handle ?? ''));
	let touchedHandle = $state(untrack(() => !!form?.handle));
	let check = $state({ handle: '', available: null });
	let busy = $state(false);
	const h = $derived(slugifyHandle(touchedHandle ? handle : name));
	const nameHits = $derived(blockedWordsIn(name));
	// The join button only works when everything checks out (Gherkin file 01)
	const canJoin = $derived(!!name.trim() && nameHits.length === 0 && handleIsWellFormed(h) && usernameIsClean(h) && !(check.handle === h && check.available === false));
	$effect(() => {
		const want = h;
		if (want.length < 3) { check = { handle: want, available: null }; return; }
		const t = setTimeout(async () => {
			const r = await fetch(`/api/handles?h=${encodeURIComponent(want)}`).then((x) => x.json()).catch(() => null);
			if (r && r.handle === h) check = r;
		}, 250);
		return () => clearTimeout(t);
	});
</script>

<svelte:head><title>Join Kingdom Connect</title></svelte:head>

<h1>Join the Community</h1>
<form method="POST" class="card" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
	<div class="field">
		<label class="label" for="name">Your name</label>
		<input id="name" name="name" bind:value={name} autocomplete="name" placeholder="Enter your name…" required />
		{#if nameHits.length}<p class="error" role="alert">{filterMessage(nameHits)}</p>{/if}
	</div>
	<div class="field">
		<label class="label" for="handle">Your .tru name</label>
		<input id="handle" name="handle" value={h} oninput={(e) => { touchedHandle = true; handle = e.currentTarget.value; }} placeholder="yourname" autocomplete="username" required />
		{#if h && usernameIsClean(h)}<p class="muted">People can send you TRUcoin using @{h}.tru</p>{/if}
		{#if h && !usernameIsClean(h)}
			<p class="error" role="alert">That username isn't allowed — please pick another.</p>
		{:else if check.handle === h && check.available === true}
			<p class="ok">✓ @{h}.tru is available</p>
		{:else if check.handle === h && check.available === false}
			<p class="error">✗ @{h}.tru is already taken</p>
		{/if}
	</div>
	<div class="field">
		<label class="label" for="email">Email</label>
		<input id="email" name="email" type="email" value={form?.email ?? ''} autocomplete="email" required />
	</div>
	<div class="field">
		<label class="label" for="password">Password</label>
		<input id="password" name="password" type="password" minlength="8" autocomplete="new-password" required />
		<p class="muted">At least 8 characters.</p>
	</div>
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<button class="btn block" disabled={busy || !canJoin}>Join the Community →</button>
	<p class="muted">Already a member? <a href="/signin">Sign in</a></p>
</form>
