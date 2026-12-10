<!-- "Continue with Google" and "Continue with Apple", shown only when each is set up.
     Before launch, swap in the official button artwork from Google's and Apple's branding guidelines. -->
<script>
	let { oauth, next = '' } = $props();
	const q = $derived(next ? `?next=${encodeURIComponent(next)}` : '');
</script>

{#if oauth?.google || oauth?.apple}
	<div class="providers">
		{#if oauth.apple}<a class="provider apple" href={`/auth/apple${q}`} data-sveltekit-reload>Continue with Apple</a>{/if}
		{#if oauth.google}<a class="provider google" href={`/auth/google${q}`} data-sveltekit-reload>Continue with Google</a>{/if}
	</div>
	<p class="or" aria-hidden="true"><span>or</span></p>
{/if}

<style>
	.providers { display: grid; gap: 8px; margin-bottom: 4px; }
	.provider { display: flex; align-items: center; justify-content: center; min-height: 44px; border-radius: 12px; font-weight: 700; text-decoration: none; font-size: 0.95rem; }
	.apple { background: #000; color: #fff; }
	.google { background: #fff; color: #1f1f1f; border: 1px solid #747775; }
	.or { display: flex; align-items: center; gap: 10px; color: var(--text-md); font-size: 0.82rem; margin: 12px 0; }
	.or::before, .or::after { content: ''; flex: 1; border-top: 1px solid var(--border); }
</style>
