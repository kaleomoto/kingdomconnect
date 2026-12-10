<!-- A message box: Enter sends, Shift+Enter starts a new line, and a filtered word keeps Send off (file 07) -->
<script>
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { blockedWordsInAll, filterMessage } from '#lib/wordfilter.js';
	let { action = '?/send', label = 'Message', placeholder = 'Write a message…', hidden = {}, initial = '', error = null, sendLabel = 'Send message' } = $props();
	let body = $state(untrack(() => initial)); // what was typed, kept when sending failed
	let form;
	const hits = $derived(blockedWordsInAll(body));
	const ready = $derived(body.trim().length > 0 && hits.length === 0);
	function key(e) {
		if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
		e.preventDefault();
		if (ready) form.requestSubmit();
	}
</script>

<form method="POST" {action} bind:this={form} class="composer"
	use:enhance={() => async ({ result, update }) => { if (result.type === 'success') body = ''; await update({ reset: false }); }}>
	{#each Object.entries(hidden) as [k, v]}<input type="hidden" name={k} value={v} />{/each}
	<textarea name="body" rows="2" bind:value={body} onkeydown={key} aria-label={label} {placeholder} maxlength="4000"></textarea>
	<button class="btn send" disabled={!ready} aria-label={sendLabel}>Send</button>
</form>
{#if hits.length}<p class="error" role="alert" data-filter-note>⚠ {filterMessage(hits)}</p>{:else if error}<p class="error" role="alert">⚠ {error}</p>{/if}

<style>
	.composer { display: flex; gap: 8px; align-items: flex-end; }
	textarea { flex: 1; min-height: 44px; resize: none; font-size: 0.95rem; }
	.send { padding: 11px 16px; }
</style>
