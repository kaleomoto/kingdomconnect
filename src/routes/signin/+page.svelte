<script>
	import { enhance } from '$app/forms';
	let { form } = $props();
</script>

<svelte:head><title>Sign in · Kingdom Connect</title></svelte:head>

<h1>Sign in</h1>
<form method="POST" class="card" use:enhance>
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
