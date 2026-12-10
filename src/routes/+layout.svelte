<script>
	import '../app.css';
	import { page } from '$app/state';
	let { data, children } = $props();
	// Lets browser tests know the page is interactive
	$effect(() => { document.documentElement.dataset.ready = '1'; });
	const nav = [
		{ href: '/feed', label: 'Home' },
		{ href: '/match', label: 'Match' },
		{ href: '/connect', label: 'Connect' },
		{ href: '/wallet', label: 'Wallet' }
	];
</script>

<svelte:head><title>Kingdom Connect</title></svelte:head>

<header class="top">
	<div class="bar">
		<a class="brand" href={data.user ? '/feed' : '/'} aria-label="Kingdom Connect home">
			<span class="mark" aria-hidden="true">✚</span> Kingdom Connect
		</a>
		{#if data.user}
			<nav aria-label="Main">
				{#each nav as n}
					<a href={n.href} aria-current={page.url.pathname.startsWith(n.href) ? 'page' : undefined}>{n.label}</a>
				{/each}
				<a href={`/u/${data.user.handle}`} aria-current={page.url.pathname === `/u/${data.user.handle}` ? 'page' : undefined}>@{data.user.handle}</a>
				<form method="POST" action="/signout"><button class="link">Sign out</button></form>
			</nav>
		{/if}
	</div>
</header>

{#if data.grant}
	<div class="grant" role="status">🎁 +{data.grant.amount} TRUgv — {data.grant.days === 1 ? 'your daily grant arrived' : `daily grants for ${data.grant.days} days`}</div>
{/if}

<main class="wrap">
	{@render children()}
</main>

<style>
	.top { position: sticky; top: 0; z-index: 10; background: rgba(255, 255, 255, 0.92); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border); padding-top: env(safe-area-inset-top); }
	.bar { max-width: 640px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px max(16px, env(safe-area-inset-left)); flex-wrap: wrap; }
	.brand { display: flex; align-items: center; gap: 8px; font-weight: 900; font-size: 1.05rem; color: var(--text); text-decoration: none; }
	.mark { display: inline-flex; width: 28px; height: 28px; border-radius: 9px; align-items: center; justify-content: center; color: #fff; background: linear-gradient(135deg, var(--teal-dk), var(--teal)); font-size: 0.9rem; }
	nav { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
	nav a { padding: 6px 10px; border-radius: 99px; text-decoration: none; color: var(--text-md); font-weight: 800; font-size: 0.88rem; }
	nav a[aria-current='page'] { background: var(--teal-bg); color: var(--teal-dk); }
	nav form { margin: 0; }
	.link { background: none; border: none; color: var(--text-soft); font: 700 0.85rem var(--font); cursor: pointer; padding: 6px 8px; }
	.grant { max-width: 640px; margin: 10px auto 0; padding: 10px 14px; border-radius: 12px; background: var(--gold-bg); color: var(--gold); font-weight: 800; font-size: 0.9rem; width: calc(100% - 32px); }
</style>
