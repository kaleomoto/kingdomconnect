<script lang="ts">
	let { title, blurb }: { title: string; blurb: string } = $props();
</script>

<svelte:head><title>{title} · Kingdom Connect</title></svelte:head>

<div class="wrap">
	<h1>{title}</h1>
	<p>{blurb}</p>
	<a href="/">Back to the feed</a>
</div>

<style>
	.wrap { padding: 48px 24px; }
	h1 { margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.02em; }
	p { color: var(--slate); line-height: 1.5; }
	a { font-weight: 700; }
</style>
