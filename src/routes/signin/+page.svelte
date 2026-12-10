<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import ProviderButtons from '#lib/components/ProviderButtons.svelte';
	import { signInNotice } from '#lib/signin-notices.js';
	let { data, form } = $props();
	const notice = $derived(signInNotice(page.url.searchParams));
</script>

<svelte:head><title>Sign in · Kingdom Connect</title></svelte:head>

<h1>Sign in</h1>
<div class="card">
	{#if notice}<p class={notice.tone === 'ok' ? 'ok' : notice.tone === 'info' ? 'muted' : 'error'} role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.text}</p>{/if}
	<ProviderButtons oauth={data.oauth} next={page.url.searchParams.get('next') || ''} />
	<form method="POST" use:enhance>
		<div class="field">
			<label class="label" for="email">Email</label>
			<input id="email" name="email" type="email" value={form?.email ?? ''} autocomplete="email" required />
		</div>
		<div class="field">
			<label class="label" for="password">Password</label>
			<input id="password" name="password" type="password" autocomplete="current-password" required />
		</div>
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<button class="btn block">Sign in</button>
		<p class="muted">New here? <a href="/signup">Join the Community</a></p>
	</form>
</div>
