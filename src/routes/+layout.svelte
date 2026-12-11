<script>
	import '../app.css';
	import { page } from '$app/state';
	import { sharedPostPath } from '#lib/share-links.js';
	let { data, children } = $props();
	$effect(() => {
		// A shared-post link (its post is after the #) opens the post's own page
		// (a full redirect: it only happens once, when the link is opened), also when one is opened in a tab
		// that already has the site, which only changes the #part
		const follow = () => { const shared = sharedPostPath(location.hash); if (shared) location.replace(shared); return !!shared; };
		if (!follow()) document.documentElement.dataset.ready = '1'; // lets browser tests know the page is interactive
		window.addEventListener('hashchange', follow);
		return () => window.removeEventListener('hashchange', follow);
	});
	const nav = [
		{ href: '/feed', label: 'Home' },
		{ href: '/discover', label: 'Discover' },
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
					<a href={n.href} aria-current={page.url.pathname.startsWith(n.href) || (n.href === '/discover' && page.url.pathname.startsWith('/calendar')) ? 'page' : undefined}>{n.label}</a>
				{/each}
				<a href="/activity" class="bell" aria-label={data.unread ? `Activity, ${data.unread} new` : 'Activity'} aria-current={page.url.pathname === '/activity' ? 'page' : undefined}>🔔{#if data.unread}<span class="badge" data-unread>{data.unread}</span>{/if}</a>
				<a href={`/u/${data.user.handle}`} aria-current={page.url.pathname === `/u/${data.user.handle}` ? 'page' : undefined}>@{data.user.handle}</a>
				<form method="POST" action="/signout"><button class="link">Sign out</button></form>
			</nav>
		{/if}
	</div>
</header>

{#if data.user && data.acting?.voices.length}
	<form class="acting" method="POST" action="/account/acting-as">
		<input type="hidden" name="back" value={page.url.pathname + page.url.search} />
		<label for="acting-as">Paying &amp; commenting as</label>
		<select id="acting-as" name="as" value={data.acting.current ?? ''} onchange={(e) => e.currentTarget.form?.requestSubmit()}>
			<option value="">{data.user.name} (me)</option>
			{#each data.acting.voices as v (v.id)}
				<option value={`${v.type}:${v.id}`}>{v.type === 'church' ? '⛪' : '🏪'} {v.name}</option>
			{/each}
		</select>
		<noscript><button class="btn small">Switch</button></noscript>
	</form>
{/if}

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
	.bell { position: relative; }
	.badge { position: absolute; top: 0; right: 0; min-width: 16px; height: 16px; border-radius: 99px; background: var(--red); color: #fff; font-size: 0.65rem; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; padding: 0 4px; }
	.acting { max-width: 640px; margin: 8px auto 0; width: calc(100% - 32px); display: flex; align-items: center; gap: 8px; font-weight: 800; font-size: 0.8rem; color: var(--text-soft); }
	.acting select { flex: 1; min-width: 0; font: 800 0.85rem var(--font); padding: 6px 10px; border-radius: 99px; border: 1px solid var(--border); background: #fff; }
	.grant { max-width: 640px; margin: 10px auto 0; padding: 10px 14px; border-radius: 12px; background: var(--gold-bg); color: var(--gold); font-weight: 800; font-size: 0.9rem; width: calc(100% - 32px); }
</style>
