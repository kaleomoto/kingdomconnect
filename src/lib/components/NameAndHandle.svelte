<!-- The name and .tru username fields, shared by joining with a password and joining with Google or Apple.
     The username follows the name until the person types their own, and is checked as they type (file 01). -->
<script>
	import { slugifyHandle, handleIsWellFormed } from '#lib/units.js';
	import { blockedWordsIn, filterMessage, usernameIsClean } from '#lib/wordfilter.js';
	let { initialName = '', initialHandle = '', ready = $bindable(false) } = $props();
	let name = $state(initialName);
	let handle = $state(initialHandle);
	let touchedHandle = $state(!!initialHandle && initialHandle !== slugifyHandle(initialName));
	let check = $state({ handle: '', available: null });
	const h = $derived(slugifyHandle(touchedHandle ? handle : name));
	const nameHits = $derived(blockedWordsIn(name));
	$effect(() => {
		ready = !!name.trim() && nameHits.length === 0 && handleIsWellFormed(h) && usernameIsClean(h) && !(check.handle === h && check.available === false);
	});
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
