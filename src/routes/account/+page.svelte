<script>
	import { page } from '$app/state';
	import { signInNotice } from '#lib/signin-notices.js';
	let { data } = $props();
	const notice = $derived(signInNotice(page.url.searchParams));
	const m = $derived(data.methods);
	const providers = $derived([
		{ key: 'google', name: 'Google', on: m.google != null, as: m.google, ready: data.oauth.google },
		{ key: 'apple', name: 'Apple', on: m.apple != null, as: m.apple, ready: data.oauth.apple }
	]);
</script>

<svelte:head><title>Account · Kingdom Connect</title></svelte:head>

<h1>Account</h1>
{#if notice}<p class={notice.tone === 'ok' ? 'ok' : notice.tone === 'info' ? 'muted' : 'error'} role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.text}</p>{/if}

<section class="card">
	<span class="label">Email</span>
	<p class="mono email" data-account="email">{m.email}</p>
</section>

<section class="card">
	<h2>Ways to sign in</h2>
	<ul class="methods">
		<li data-method="password">
			<span><strong>Email and password</strong></span>
			<span class="state">{m.password ? 'Set' : 'Not set'}</span>
		</li>
		{#each providers as p (p.key)}
			{#if p.on || p.ready}
				<li data-method={p.key}>
					<span><strong>{p.name}</strong>{#if p.on && p.as}<span class="muted"> · {p.as}</span>{/if}</span>
					{#if p.on}
						<span class="state ok">Connected</span>
					{:else}
						<a class="btn secondary small" href={`/auth/${p.key}?connect=1`} data-sveltekit-reload>Connect {p.name}</a>
					{/if}
				</li>
			{/if}
		{/each}
	</ul>
	{#if !m.password}<p class="muted">Your account has no password. You sign in with {[m.google != null && 'Google', m.apple != null && 'Apple'].filter(Boolean).join(' or ')}.</p>{/if}
</section>

<style>
	.email { overflow-wrap: anywhere; margin: 4px 0 0; }
	.methods { list-style: none; margin: 0; padding: 0; }
	.methods li { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid var(--border); min-width: 0; }
	.methods li > span:first-child { min-width: 0; overflow-wrap: anywhere; }
	.state { font-weight: 700; color: var(--text-md); white-space: nowrap; }
	.state.ok { color: #15803d; }
	.small { padding: 6px 12px; font-size: 0.85rem; white-space: nowrap; }
</style>
