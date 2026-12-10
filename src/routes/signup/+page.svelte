<script>
	import { enhance } from '$app/forms';
	import NameAndHandle from '#lib/components/NameAndHandle.svelte';
	import ProviderButtons from '#lib/components/ProviderButtons.svelte';
	let { data, form } = $props();
	let ready = $state(false);
	let busy = $state(false);
</script>

<svelte:head><title>Join Kingdom Connect</title></svelte:head>

<h1>Join the Community</h1>
<div class="card">
<ProviderButtons oauth={data.oauth} />
<form method="POST" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
	<NameAndHandle initialName={form?.name ?? ''} initialHandle={form?.handle ?? ''} bind:ready />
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
	<button class="btn block" disabled={busy || !ready}>Join the Community →</button>
	<p class="muted">Already a member? <a href="/signin">Sign in</a></p>
</form>
</div>
