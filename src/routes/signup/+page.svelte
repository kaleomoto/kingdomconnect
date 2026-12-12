<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import NameAndHandle from '#lib/components/NameAndHandle.svelte';
	import ProviderButtons from '#lib/components/ProviderButtons.svelte';
	import AgreeToTerms from '#lib/components/AgreeToTerms.svelte';
	let { data, form } = $props();
	let ready = $state(false);
	let busy = $state(false);
	let password = $state('');
	let confirm = $state('');
	// Shown once the second box has something in it; the server checks the same
	const mismatch = $derived(confirm !== '' && confirm !== password);
</script>

<svelte:head><title>Join Kingdom Connect</title></svelte:head>

<h1>Join the Community</h1>
<div class="card">
<ProviderButtons oauth={data.oauth} next={page.url.searchParams.get('next') || ''} />
<form method="POST" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
	<NameAndHandle initialName={form?.name ?? ''} initialHandle={form?.handle ?? ''} bind:ready />
	<div class="field">
		<label class="label" for="email">Email</label>
		<input id="email" name="email" type="email" value={form?.email ?? ''} autocomplete="email" required />
	</div>
	<div class="field">
		<label class="label" for="password">Password</label>
		<input id="password" name="password" type="password" minlength="8" autocomplete="new-password" required bind:value={password} />
		<p class="muted">At least 8 characters.</p>
	</div>
	<div class="field">
		<label class="label" for="confirm">Confirm password</label>
		<input id="confirm" name="confirm" type="password" autocomplete="new-password" required bind:value={confirm}
			aria-invalid={mismatch} aria-describedby={mismatch ? 'confirm-note' : undefined} />
		{#if mismatch}<p class="error" id="confirm-note" role="alert" data-password-mismatch>Passwords don’t match.</p>{/if}
	</div>
	<AgreeToTerms />
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<button class="btn block" disabled={busy || !ready || mismatch}>Join the Community →</button>
	<p class="muted">Already a member? <a href={page.url.searchParams.get('next') ? `/signin?next=${encodeURIComponent(page.url.searchParams.get('next'))}` : '/signin'}>Sign in</a></p>
</form>
</div>
