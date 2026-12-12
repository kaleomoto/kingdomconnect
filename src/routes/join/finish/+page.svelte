<script>
	import { enhance } from '$app/forms';
	import NameAndHandle from '#lib/components/NameAndHandle.svelte';
	import AgreeToTerms from '#lib/components/AgreeToTerms.svelte';
	let { data, form } = $props();
	let ready = $state(false);
	let busy = $state(false);
</script>

<svelte:head><title>Finish joining · Kingdom Connect</title></svelte:head>

<h1>Almost there</h1>
<form method="POST" class="card" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
	<p class="muted">{data.providerName} confirmed you as <strong>{data.email}</strong>. Choose how you'll appear in Kingdom Connect.</p>
	<NameAndHandle initialName={form?.name ?? data.suggestedName} initialHandle={form?.handle ?? data.suggestedHandle} bind:ready />
	<AgreeToTerms />
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<button class="btn block" disabled={busy || !ready}>Join the Community →</button>
	<p class="muted">You'll sign in with {data.providerName}. You won't need a Kingdom Connect password.</p>
</form>
