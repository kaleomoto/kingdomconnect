<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
	/>
	<meta name="theme-color" content="#ffffff" />
</svelte:head>

<div class="shell">
	<main>
		{@render children()}
	</main>
	<BottomNav />
</div>

<style>
	.shell {
		max-width: 480px;
		min-height: 100dvh;
		margin: 0 auto;
		background: var(--paper);
	}
	main {
		padding-bottom: calc(var(--nav-h) + 8px);
	}
</style>
