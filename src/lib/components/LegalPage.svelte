<!-- The frame the Terms of Service, Privacy Policy and Community Guidelines share: a title, the date, a
     short summary box, then the page; links to the other two pages at the end (file 27) -->
<script>
	import { page } from '$app/state';
	import { LEGAL_DATE, LEGAL_PAGES, COMPANY, PARENT_COMPANY } from '#lib/legal.js';
	let { title, icon, summary, children } = $props();
</script>

<svelte:head><title>{title} · Kingdom Connect</title></svelte:head>

<article class="legal" aria-labelledby="legal-h">
	<p class="eyebrow">Kingdom Connect</p>
	<h1 id="legal-h"><span aria-hidden="true">{icon}</span> {title}</h1>
	<p class="date">Last updated {LEGAL_DATE}</p>
	<p class="who" data-operator>Kingdom Connect is run by <strong>{COMPANY}</strong>, a subsidiary of <strong>{PARENT_COMPANY}</strong>, the holding company building it.</p>

	{#if summary}
		<aside class="summary" aria-label="In short">
			<h2>In short</h2>
			<ul>{#each summary as s}<li>{s}</li>{/each}</ul>
		</aside>
	{/if}

	{@render children()}

	<nav class="others" aria-label="Legal pages">
		{#each LEGAL_PAGES as p}
			{#if p.href !== page.url.pathname}<a href={p.href}>{p.title} →</a>{/if}
		{/each}
	</nav>
</article>

<style>
	.legal { max-width: 680px; margin: 0 auto; line-height: 1.6; font-size: 0.97rem; }
	.eyebrow { margin: 0; color: var(--teal-dk); font-weight: 900; font-size: 0.75rem; letter-spacing: 1.5px; text-transform: uppercase; }
	h1 { margin: 2px 0 2px; font-size: 1.6rem; }
	.who { margin: -10px 0 16px; font-size: 0.85rem; color: var(--text-md, inherit); }
	.date { margin: 0 0 16px; color: var(--text-soft); font-weight: 700; font-size: 0.85rem; }
	.summary { background: var(--teal-bg); border: 1px solid color-mix(in srgb, var(--teal) 40%, white); border-radius: 16px; padding: 14px 18px; margin-bottom: 22px; }
	.legal .summary h2 { margin: 0 0 6px; font-size: 1rem; }
	.summary ul { margin: 0; padding-left: 20px; }
	.summary li { margin: 3px 0; font-weight: 600; }
	.legal :global(h2) { font-size: 1.12rem; margin: 26px 0 6px; }
	.legal :global(h3) { font-size: 0.98rem; margin: 16px 0 4px; }
	.legal :global(p) { margin: 6px 0 10px; }
	.legal :global(ul) { margin: 6px 0 12px; padding-left: 22px; }
	.legal :global(li) { margin: 4px 0; }
	.legal :global(.callout) { border-radius: 14px; padding: 12px 16px; margin: 12px 0; background: #fff7ed; border: 1px solid #fed7aa; }
	.legal :global(.callout.red) { background: #fef2f2; border-color: #fecaca; }
	.others { display: flex; flex-wrap: wrap; gap: 8px; margin: 30px 0 10px; padding-top: 16px; border-top: 1px solid var(--border); }
	.others a { padding: 7px 14px; border-radius: 99px; border: 1px solid var(--border); background: #fff; font-weight: 800; font-size: 0.85rem; text-decoration: none; color: var(--teal-dk); }
</style>
