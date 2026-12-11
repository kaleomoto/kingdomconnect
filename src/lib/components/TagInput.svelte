<!--
  A text box where typing @ suggests accounts to tag (file 04). ↑/↓ move through the suggestions,
  Enter or Tab tags the highlighted one, Esc closes them. With no suggestions open, Enter calls onenter.
-->
<script>
	import { typingTag } from '#lib/tags.js';
	let { value = $bindable(''), name = 'body', label, placeholder = '', multiline = false, maxlength = 2000, onenter = null, id = undefined } = $props();
	let el = $state();
	let open = $state(false);
	let items = $state([]);
	let active = $state(0);
	let tag = null;
	let timer, seq = 0;
	const listId = `tags-${Math.random().toString(36).slice(2, 9)}`;

	function look() {
		const t = el ? typingTag(value.slice(0, el.selectionStart ?? value.length)) : null;
		tag = t;
		clearTimeout(timer);
		if (!t) { open = false; items = []; return; }
		timer = setTimeout(async () => {
			const mine = ++seq;
			const r = await fetch(`/api/mentions?q=${encodeURIComponent(t.query)}`).catch(() => null);
			const list = r?.ok ? await r.json() : [];
			if (mine !== seq) return;
			items = list; active = 0; open = list.length > 0;
		}, 120);
	}
	function pick(a) {
		if (!tag || !a) return;
		const start = tag.start, end = el.selectionStart ?? value.length;
		const insert = `@${a.handle}.tru `;
		value = value.slice(0, start) + insert + value.slice(end);
		open = false; items = []; tag = null;
		queueMicrotask(() => { el.focus(); el.setSelectionRange(start + insert.length, start + insert.length); });
	}
	function key(e) {
		if (open && items.length) {
			if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; return; }
			if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; return; }
			if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(items[active]); return; }
			if (e.key === 'Escape') { e.preventDefault(); open = false; return; }
		}
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && onenter) { e.preventDefault(); onenter(); }
	}
</script>

<div class="wrap">
	{#if multiline}
		<textarea bind:this={el} {id} {name} bind:value {placeholder} {maxlength} aria-label={label} oninput={look} onclick={look} onkeydown={key}
			role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
			aria-activedescendant={open ? `${listId}-${active}` : undefined} onblur={() => setTimeout(() => (open = false), 150)}></textarea>
	{:else}
		<input bind:this={el} {id} {name} bind:value {placeholder} {maxlength} aria-label={label} oninput={look} onclick={look} onkeydown={key} autocomplete="off"
			role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
			aria-activedescendant={open ? `${listId}-${active}` : undefined} onblur={() => setTimeout(() => (open = false), 150)} />
	{/if}
	{#if open}
		<ul class="list" id={listId} role="listbox" aria-label="Tag suggestions">
			{#each items as a, i (a.type + a.id)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li id={`${listId}-${i}`} role="option" aria-selected={i === active} onmousedown={(e) => { e.preventDefault(); pick(a); }} onmouseenter={() => (active = i)}>
					<strong>{a.name}</strong>
					<span class="mono muted">@{a.handle}.tru</span>
					{#if a.type !== 'person'}<span class="kind">{a.type === 'church' ? 'CHURCH' : 'BUSINESS'}</span>{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.wrap { position: relative; flex: 1; min-width: 0; }
	input, textarea { width: 100%; }
	.list { position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 20; list-style: none; margin: 0; padding: 4px; background: #fff; border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 10px 28px #0002; max-height: 260px; overflow-y: auto; }
	li { display: flex; align-items: baseline; gap: 6px; padding: 7px 10px; border-radius: 8px; cursor: pointer; font-size: 0.88rem; flex-wrap: wrap; }
	li[aria-selected='true'] { background: var(--teal-bg); }
	.mono { font-size: 0.75rem; }
	.kind { font-size: 0.6rem; font-weight: 900; color: #7c3aed; background: #f3edff; border-radius: 99px; padding: 1px 6px; }
</style>
