<script lang="ts">
	import FeedTabs from '#lib/components/FeedTabs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import PostCard from '#lib/components/PostCard.svelte';
	import TodayRow from '#lib/components/TodayRow.svelte';
	import type { FeedTab } from '#lib/data/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let tab: FeedTab = $state('for-you');
</script>

<svelte:head>
	<title>Kingdom Connect</title>
</svelte:head>

<header class="top">
	<a href="/" class="brand">
		<Logo />
		<h1>Kingdom Connect</h1>
	</a>
	<div class="actions">
		<button type="button" aria-label="Search"><Icon name="search" size={23} stroke={1.9} /></button>
		<button type="button" aria-label="Notifications, 1 new">
			<Icon name="bell" size={23} stroke={1.9} />
			<span class="dot" aria-hidden="true"></span>
		</button>
	</div>
</header>

<TodayRow items={data.today} />
<FeedTabs bind:active={tab} />

<section aria-label="Feed">
	{#each data.feed as post (post.id)}
		<PostCard {post} />
	{/each}
</section>

<style>
	.top {
		position: sticky;
		top: 0;
		z-index: 2;
		height: 60px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 4px 8px 0 16px;
		background: var(--paper);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 9px;
		color: var(--ink);
		text-decoration: none;
	}
	h1 {
		margin: 0;
		font-size: 19px;
		font-weight: 800;
		letter-spacing: -0.02em;
	}
	.actions {
		display: flex;
		gap: 2px;
	}
	.actions button {
		position: relative;
		width: 44px;
		height: 44px;
		border: none;
		background: transparent;
		border-radius: 22px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--ink);
	}
	.dot {
		position: absolute;
		top: 10px;
		right: 11px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--alert);
		border: 2px solid var(--paper);
	}
</style>
