<script lang="ts">
	import { page } from '$app/state';
	import Icon, { type IconName } from './Icon.svelte';

	const items: { href: string; label: string; icon: IconName; unread?: boolean }[] = [
		{ href: '/', label: 'Home', icon: 'home' },
		{ href: '/discover', label: 'Discover', icon: 'discover' },
		{ href: '/connect', label: 'Connect', icon: 'connect', unread: true },
		{ href: '/me', label: 'Me', icon: 'me' }
	];
	const isActive = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
</script>

{#snippet link(item: (typeof items)[number])}
	{@const active = isActive(item.href)}
	<a
		href={item.href}
		class="tab"
		class:active
		aria-current={active ? 'page' : undefined}
		aria-label={item.unread ? `${item.label}, 1 unread` : undefined}
	>
		<Icon name={item.icon} filled={active && item.icon === 'home'} />
		{item.label}
		{#if item.unread}<span class="dot" aria-hidden="true"></span>{/if}
	</a>
{/snippet}

<nav aria-label="Main">
	{@render link(items[0])}
	{@render link(items[1])}
	<a href="/create" class="tab create" aria-label="Create a post">
		<span><Icon name="plus" size={22} stroke={2.4} /></span>
	</a>
	{@render link(items[2])}
	{@render link(items[3])}
</nav>

<style>
	nav {
		position: fixed;
		left: 50%;
		transform: translateX(-50%);
		bottom: 0;
		width: 100%;
		max-width: 480px;
		height: var(--nav-h);
		background: var(--paper);
		border-top: 1px solid var(--line);
		display: flex;
		align-items: flex-start;
		justify-content: space-around;
		padding: 6px 0 env(safe-area-inset-bottom);
		z-index: 10;
	}
	.tab {
		position: relative;
		width: 64px;
		height: 50px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3px;
		color: var(--gray);
		font-size: 11px;
		font-weight: 600;
		text-decoration: none;
	}
	.tab.active {
		color: var(--accent);
		font-weight: 700;
	}
	.create span {
		width: 46px;
		height: 46px;
		border-radius: 16px;
		background: var(--accent);
		color: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.dot {
		position: absolute;
		top: 4px;
		right: 16px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--alert);
		border: 2px solid var(--paper);
	}
</style>
