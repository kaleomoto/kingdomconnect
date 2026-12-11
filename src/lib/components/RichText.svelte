<!-- Text with its @tags linked to the accounts they name now (file 04). Tags the reader can't follow stay plain. -->
<script>
	import { splitTags } from '#lib/tags.js';
	let { text = '', tags = {} } = $props();
	const parts = $derived(splitTags(text));
</script>

{#each parts as p, i (i)}{#if p.handle && tags[p.handle]}<a class="tag" href={tags[p.handle].href} title={tags[p.handle].name} data-tag={p.handle}>{p.text}</a>{:else}{p.text}{/if}{/each}

<style>
	.tag { color: var(--teal-dk); font-weight: 800; text-decoration: none; }
	.tag:hover { text-decoration: underline; }
</style>
