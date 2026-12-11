<!--
  Share a post (file 04): into Connect (people I support or talk with, my chatgroups, my group chats) with
  an optional note, or anywhere else by its link or another app.
-->
<script>
	import { page } from '$app/state';
	import { blockedWordsInAll, filterMessage } from '#lib/wordfilter.js';
	import { shareLink } from '#lib/share-links.js';
	import { TYPE_LABEL } from '#lib/feed-rules.js';
	let { post, onclose, ondone } = $props();

	let targets = $state(null);
	let search = $state('');
	let people = $state([]); // 'type:id'
	let chatIds = $state([]);
	let chatgroupIds = $state([]);
	let note = $state('');
	let busy = $state(false);
	let error = $state('');
	let copied = $state(false);

	$effect(() => {
		fetch('/api/share').then((r) => (r.ok ? r.json() : { people: [], chatgroups: [], groupChats: [] })).then((t) => (targets = t));
	});

	const kind = $derived((TYPE_LABEL[post.type] || 'post').toLowerCase());
	const link = $derived(shareLink(page.url.origin, post.id, page.data.user?.handle ?? ''));
	const intro = $derived(`${post.authorName || 'Someone'} shared ${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind} on Kingdom Connect`);
	const e = encodeURIComponent;
	const apps = $derived([
		{ id: 'sms', label: 'Messages', icon: '💬', href: `sms:?&body=${e(`${intro}: ${link}`)}` },
		{ id: 'whatsapp', label: 'WhatsApp', icon: '📞', href: `https://wa.me/?text=${e(`${intro}: ${link}`)}` },
		{ id: 'email', label: 'Email', icon: '✉️', href: `mailto:?subject=${e(intro)}&body=${e(`${intro}:\n\n${link}`)}` },
		{ id: 'facebook', label: 'Facebook', icon: '📘', href: `https://www.facebook.com/sharer/sharer.php?u=${e(link)}` },
		{ id: 'x', label: 'X', icon: '𝕏', href: `https://x.com/intent/post?text=${e(intro)}&url=${e(link)}` },
		{ id: 'telegram', label: 'Telegram', icon: '✈️', href: `https://t.me/share/url?url=${e(link)}&text=${e(intro)}` }
	]);

	const shown = $derived((targets?.people ?? []).filter((p) => {
		const q = search.trim().toLowerCase().replace(/^@/, '').replace(/\.tru$/, '');
		return !q || p.name.toLowerCase().includes(q) || (p.handle || '').includes(q);
	}));
	const toggle = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
	const hits = $derived(blockedWordsInAll(note));
	const count = $derived(people.length + chatIds.length + chatgroupIds.length);
	const sendLabel = $derived.by(() => {
		if (!count) return 'Choose who to send it to';
		if (count === 1 && people.length === 1) {
			const p = targets.people.find((x) => `${x.type}:${x.id}` === people[0]);
			return `Send to ${p?.type === 'person' ? p.name.split(/\s+/)[0] : p?.name}`;
		}
		if (count === 1 && chatIds.length) return `Send to ${targets.groupChats.find((c) => c.id === chatIds[0])?.name}`;
		if (count === 1) return `Send to ${targets.chatgroups.find((g) => g.id === chatgroupIds[0])?.name}`;
		return chatIds.length || chatgroupIds.length ? `Send to ${count} chats` : `Send to ${count} people`;
	});

	async function send() {
		busy = true; error = '';
		const r = await fetch('/api/share', {
			method: 'POST', headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				postId: post.id, note, chatIds, chatgroupIds,
				people: people.map((k) => { const [type, id] = k.split(':'); return { type, id }; })
			})
		}).catch(() => null);
		const b = r ? await r.json().catch(() => ({})) : {};
		busy = false;
		if (!r?.ok) { error = b.error || 'Something went wrong — please try again'; return; }
		ondone?.(b.sent === 1 ? '↗ Shared in 1 chat' : `↗ Shared in ${b.sent} chats`);
	}
	async function copy() {
		try { await navigator.clipboard.writeText(link); copied = true; setTimeout(() => (copied = false), 2500); } catch { copied = false; }
	}
	function keydown(ev) { if (ev.key === 'Escape') onclose?.(); }
</script>

<svelte:window onkeydown={keydown} />
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim" onclick={onclose}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-label="Share post">
	<header><h2>↗ Share post</h2><button class="x" aria-label="Close" onclick={onclose}>✕</button></header>
	<div class="preview"><strong>{post.authorName}'s {kind}</strong><span class="muted">{post.content}</span></div>

	{#if !targets}
		<p class="muted">Loading…</p>
	{:else}
		{#if targets.chatgroups.length}
			<p class="label">SEND TO A CHATGROUP</p>
			<div class="chips" role="group" aria-label="Chatgroups">
				{#each targets.chatgroups as g (g.id)}
					<button type="button" class="pick" role="checkbox" aria-checked={chatgroupIds.includes(g.id)} aria-label={`${g.name} chatgroup, ${g.size} ${g.size === 1 ? 'person' : 'people'}`}
						onclick={() => (chatgroupIds = toggle(chatgroupIds, g.id))}>{chatgroupIds.includes(g.id) ? '✓' : '🗂'} {g.name} <span>· {g.size}</span></button>
				{/each}
			</div>
		{/if}
		{#if targets.groupChats.length}
			<p class="label">SEND TO A GROUP CHAT</p>
			<div class="chips" role="group" aria-label="Group chats">
				{#each targets.groupChats as c (c.id)}
					<button type="button" class="pick" role="checkbox" aria-checked={chatIds.includes(c.id)} aria-label={`${c.name} group chat, ${c.size} people`}
						onclick={() => (chatIds = toggle(chatIds, c.id))}>{chatIds.includes(c.id) ? '✓' : '💬'} {c.name} <span>· {c.size}</span></button>
				{/each}
			</div>
		{/if}
		<p class="label">SEND TO PEOPLE YOU'RE CONNECTED WITH OR SUPPORT</p>
		{#if targets.people.length}
			<input class="search" bind:value={search} placeholder="Search your people…" aria-label="Search your people" />
			<div class="people" role="group" aria-label="Recipients">
				{#each shown as p (p.type + p.id)}
					{@const k = `${p.type}:${p.id}`}
					<button type="button" class="person" role="checkbox" aria-checked={people.includes(k)} onclick={() => (people = toggle(people, k))}>
						<span class="box" aria-hidden="true">{people.includes(k) ? '✓' : ''}</span>
						<span class="who"><strong>{p.name}</strong><span class="muted">{[p.connected && '💬 Connected', p.supporting && '💛 You support'].filter(Boolean).join(' · ')}</span></span>
					</button>
				{:else}
					<p class="muted none">No one by that name</p>
				{/each}
			</div>
		{:else}
			<p class="muted small">No one to send to yet. Message someone in Connect or send a 💛 love to their post, and they'll show up here.</p>
		{/if}
		<input class="note" bind:value={note} maxlength="4000" placeholder="Add a note (optional)" aria-label="Share note" />
		{#if hits.length}<p class="error" role="alert" data-filter-note>⚠ {filterMessage(hits)}</p>{/if}
		{#if error}<p class="error" role="alert">⚠ {error}</p>{/if}
		<button class="btn block" disabled={busy || !count || hits.length > 0} onclick={send} data-share-send>{sendLabel}</button>
	{/if}

	<p class="label">SHARE ANYWHERE ELSE</p>
	<div class="linkrow">
		<input readonly value={link} aria-label="Post link" onfocus={(ev) => ev.currentTarget.select()} />
		<button type="button" class="copy" class:done={copied} onclick={copy}>{copied ? 'Copied ✓' : '🔗 Copy'}</button>
	</div>
	<p class="muted small">Anyone who isn't signed in will be asked to log in or sign up before they can see it.</p>
	<div class="apps" role="group" aria-label="Share to an app">
		{#each apps as a (a.id)}
			<a href={a.href} target="_blank" rel="noopener noreferrer" aria-label={`Share with ${a.label}`}><span aria-hidden="true">{a.icon}</span>{a.label}</a>
		{/each}
	</div>
</div>

<style>
	.scrim { position: fixed; inset: 0; background: #0006; z-index: 40; }
	.sheet { position: fixed; z-index: 41; left: 50%; bottom: 0; transform: translateX(-50%); width: min(560px, 100%); max-height: 88vh; overflow-y: auto; background: #fff; border-radius: 20px 20px 0 0; padding: 16px 16px calc(20px + env(safe-area-inset-bottom)); box-shadow: 0 -10px 40px #0003; }
	header { display: flex; justify-content: space-between; align-items: center; }
	h2 { margin: 0; font-size: 1.1rem; }
	.x { border: none; background: var(--panel); border-radius: 99px; width: 32px; height: 32px; cursor: pointer; font-weight: 900; }
	.preview { display: flex; flex-direction: column; gap: 2px; background: var(--panel); border: 1px solid var(--border); border-radius: 14px; padding: 10px 12px; margin: 12px 0; font-size: 0.85rem; }
	.preview .muted { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.label { font-size: 0.7rem; font-weight: 900; letter-spacing: 0.04em; color: var(--text-soft); margin: 12px 0 6px; }
	.chips { display: flex; gap: 8px; flex-wrap: wrap; }
	.pick { padding: 7px 12px; border-radius: 99px; border: 1.5px solid var(--border); background: #fff; font: 800 0.82rem var(--font); cursor: pointer; color: var(--text-md); }
	.pick[aria-checked='true'] { background: var(--teal); border-color: var(--teal); color: #fff; }
	.pick span { opacity: 0.8; font-weight: 700; }
	.search, .note { width: 100%; margin-bottom: 8px; }
	.people { max-height: 220px; overflow-y: auto; border: 1px solid var(--border); border-radius: 14px; margin-bottom: 10px; }
	.person { width: 100%; display: flex; gap: 10px; align-items: center; padding: 8px 12px; border: none; border-bottom: 1px solid var(--border); background: #fff; text-align: left; cursor: pointer; font: inherit; }
	.person[aria-checked='true'] { background: #eef8f7; }
	.box { width: 20px; height: 20px; border-radius: 6px; border: 2px solid var(--teal); display: inline-flex; align-items: center; justify-content: center; color: var(--teal-dk); font-weight: 900; flex-shrink: 0; }
	.who { display: flex; flex-direction: column; font-size: 0.85rem; }
	.who .muted { font-size: 0.72rem; font-weight: 700; }
	.none { text-align: center; padding: 12px; font-size: 0.8rem; }
	.small { font-size: 0.75rem; font-weight: 700; }
	.linkrow { display: flex; gap: 8px; }
	.linkrow input { flex: 1; min-width: 0; font: 0.75rem 'Courier New', monospace; }
	.copy { flex-shrink: 0; padding: 0 14px; border-radius: 10px; border: 1.5px solid var(--teal); background: #fff; color: var(--teal-dk); font: 900 0.82rem var(--font); cursor: pointer; }
	.copy.done { background: var(--teal); color: #fff; }
	.apps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
	.apps a { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 9px 4px; border-radius: 12px; border: 1px solid var(--border); text-decoration: none; color: var(--text); font-weight: 800; font-size: 0.75rem; }
	.apps a span { font-size: 1.2rem; }
</style>
