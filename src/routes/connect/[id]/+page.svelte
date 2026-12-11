<!-- One chat: messages with both senders' local times, the composer, Group info and options (Gherkin file 07) -->
<script>
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import Composer from '#lib/components/Composer.svelte';
	import RichText from '#lib/components/RichText.svelte';
	let { data, form } = $props();
	const c = $derived(data.chat);
	let info = $state(false);
	let end;
	$effect(() => { c.messages.length; tick().then(() => end?.scrollIntoView({ block: 'end' })); });
	const realMessages = $derived(c.messages.filter((m) => !m.note));
</script>

<svelte:head><title>{c.title} · Connect · Kingdom Connect</title></svelte:head>

<header class="chat-head">
	<a href="/connect" aria-label="Back to Connect">←</a>
	{#if c.kind === 'direct' && c.peer}
		<Avatar name={c.peer.name} kind={c.peer.type} pic={c.peer.photo} size={36} />
	{:else}
		<span class="gav" aria-hidden="true">{c.kind === 'group' ? '👥' : '✚'}</span>
	{/if}
	<div class="who">
		{#if c.peer?.handle && c.peer.type === 'person'}<a class="name" href={`/u/${c.peer.handle}`}>{c.title}</a>{:else}<span class="name">{c.title}</span>{/if}
		{#if c.tag}<span class="tag" class:left={c.left} class:church={c.tag === 'CHURCH'} class:business={c.tag === 'BUSINESS'} data-chat-tag>{c.tag}</span>{/if}
	</div>
	<details class="opts">
		<summary aria-label="Chat options">⋯</summary>
		<div class="menu">
			<form method="POST" action="?/favorite" use:enhance>
				<input type="hidden" name="on" value={String(!c.favorite)} />
				<button class="link">{c.favorite ? '★ Remove from Favorites' : '☆ Add to Favorites'}</button>
			</form>
			{#if c.kind === 'group'}<button class="link" onclick={() => (info = !info)}>Group info</button>{/if}
			{#if c.kind !== 'group' || c.left}
				<form method="POST" action="?/remove"><button class="link danger">Remove from my chats</button></form>
			{/if}
		</div>
	</details>
</header>

{#if form?.left}<p class="ok" role="status">🚪 You left “{c.groupName ?? c.title}”</p>{/if}
{#if form?.error && form.action !== 'send'}<p class="error" role="alert">⚠ {form.error}</p>{/if}

{#if info && c.kind === 'group'}
	<section class="card" aria-label="Group info">
		<h2 class="label">Group info</h2>
		{#if !c.left}
			<form method="POST" action="?/rename" class="row" use:enhance>
				<input name="name" value={c.groupName ?? ''} maxlength="40" placeholder="Group name" aria-label="Group name" />
				<button class="btn secondary">Rename</button>
			</form>
		{/if}
		<p class="muted">{c.people.length + (c.left ? 0 : 1)} people: {c.left ? '' : 'You, '}{c.people.map((p) => p.name).join(', ')}</p>
		{#if !c.left}
			<form method="POST" action="?/leave" use:enhance={() => async ({ update }) => { info = false; await update(); }}>
				<button class="btn secondary danger">Leave group</button>
			</form>
		{/if}
	</section>
{/if}

<ol class="msgs" aria-label="Messages">
	{#if !realMessages.length}
		<li class="empty">{c.kind === 'group' ? (c.left ? 'No messages' : 'Say hi to the group!') : c.peer ? `Say hi to ${c.peer.firstName}!` : 'No messages yet'}</li>
	{/if}
	{#each c.messages as m (m.id)}
		{#if m.note}
			<li class="note" data-chat-note>{m.note} · {m.time}</li>
		{:else}
			<li class="msg" class:mine={m.mine}>
				{#if !m.mine && c.kind !== 'direct'}<span class="from">{m.from}</span>{/if}
				{#if m.post}
					{#if m.post.gone}<p class="card-gone muted">This post isn’t available any more.</p>
					{:else}<a class="postcard" href={m.post.href} data-shared-post={m.post.id}>
						<span class="pc-head"><strong>{m.post.authorName}</strong><span class="pc-kind">{m.post.kind}</span></span>
						<span class="pc-text">{m.post.snippet}</span>
						<span class="pc-go">View post →</span>
					</a>{/if}
				{/if}
				{#if m.body}<p data-message-body><RichText text={m.body} tags={c.tags ?? {}} /></p>{/if}
				<span class="time" data-message-time>{m.time}</span>
			</li>
		{/if}
	{/each}
</ol>
<div bind:this={end}></div>

{#if c.canSend}
	<div class="compose">
		{#key c.id}<Composer error={form?.action === 'send' ? form.error : null} initial={form?.action === 'send' && form.error ? form.body : ''} />{/key}
	</div>
{:else if c.left}
	<p class="muted center">You left this group. You can read what was said before, but can’t send messages.</p>
{:else if c.kind === 'notice'}
	<p class="muted center">Notices from Kingdom Connect can’t be answered here.</p>
{/if}

<style>
	.chat-head { display: flex; align-items: center; gap: 10px; padding-bottom: 10px; border-bottom: 1px solid var(--border); margin-bottom: 12px; }
	.chat-head > a { text-decoration: none; font-weight: 900; font-size: 1.2rem; }
	.who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
	.name { font-weight: 900; color: var(--teal-dk); text-decoration: none; }
	.gav { width: 36px; height: 36px; border-radius: 10px; background: var(--teal-bg); color: var(--teal-dk); display: inline-flex; align-items: center; justify-content: center; }
	.tag { align-self: flex-start; font-size: 0.6rem; font-weight: 900; color: var(--teal-dk); background: var(--teal-bg); border-radius: 99px; padding: 1px 7px; letter-spacing: 0.04em; }
	.tag.left { color: var(--text-soft); background: var(--panel); }
	.tag.church { color: #7c3aed; background: #7c3aed18; }
	.tag.business { color: #b45309; background: #f59e0b22; }
	.opts { position: relative; }
	.opts summary { list-style: none; cursor: pointer; padding: 6px 10px; border-radius: 10px; font-weight: 900; color: var(--text-soft); }
	.opts summary::-webkit-details-marker { display: none; }
	.menu { position: absolute; right: 0; top: 100%; z-index: 5; background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 6px; min-width: 210px; box-shadow: 0 8px 24px #0002; }
	.menu form { margin: 0; }
	.link { background: none; border: none; color: var(--teal-dk); font: 800 0.85rem var(--font); cursor: pointer; padding: 6px 8px; text-align: left; width: 100%; }
	.danger { color: var(--red); }
	.msgs { list-style: none; margin: 0 0 14px; padding: 0; display: flex; flex-direction: column; gap: 8px; min-height: 200px; }
	.empty { text-align: center; padding: 28px 0; color: var(--text-soft); font-weight: 700; font-size: 0.85rem; }
	.note { text-align: center; font-size: 0.75rem; font-weight: 700; color: var(--text-soft); padding: 4px 18px; }
	.msg { max-width: 80%; align-self: flex-start; background: #fff; border: 1px solid var(--border); border-radius: 16px 16px 16px 4px; padding: 8px 12px; }
	.msg.mine { align-self: flex-end; background: var(--teal-bg); border-color: #c7ebe8; border-radius: 16px 16px 4px 16px; }
	.msg p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
	.postcard { display: flex; flex-direction: column; gap: 3px; text-decoration: none; color: var(--text); background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 8px 10px; margin-bottom: 6px; font-size: 0.85rem; }
	.pc-head { display: flex; justify-content: space-between; gap: 8px; }
	.pc-kind { font-size: 0.65rem; font-weight: 800; text-transform: uppercase; color: var(--text-soft); }
	.pc-text { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
	.pc-go { font-size: 0.72rem; font-weight: 900; color: var(--teal-dk); }
	.card-gone { font-size: 0.8rem; margin: 0 0 4px; }
	.from { font-size: 0.75rem; font-weight: 900; color: var(--teal-dk); }
	.time { display: block; font-size: 0.68rem; color: var(--text-soft); margin-top: 3px; text-align: right; font-variant-numeric: tabular-nums; }
	.compose { position: sticky; bottom: 0; background: var(--bg); padding: 8px 0; }
	.center { text-align: center; }
</style>
