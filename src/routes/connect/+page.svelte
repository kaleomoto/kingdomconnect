<!-- Connect: my chats, Favorites and chatgroups (Gherkin file 07) -->
<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Avatar from '#lib/components/Avatar.svelte';
	import Composer from '#lib/components/Composer.svelte';
	let { data, form } = $props();
	let organizing = $state(false);
	let picked = $state([]);
	let everyoneIn = $state(null);
	let renaming = $state(null);
	const removed = $derived(page.url.searchParams.has('removed') || form?.removed);
</script>

<svelte:head><title>Connect · Kingdom Connect</title></svelte:head>

<div class="head">
	<h1>Connect</h1>
	<a class="btn" href="/connect/new">New message</a>
</div>

{#if removed}<p class="ok" role="status">🗑 Removed from your chats</p>{/if}
{#if form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
{#if form?.action === 'everyone' && form.sent != null}<p class="ok" role="status">Sent to {form.sent} {form.sent === 1 ? 'chat' : 'chats'}</p>{/if}

<form method="GET" class="search" role="search">
	<input name="q" value={data.q} placeholder="Search people, churches and businesses" aria-label="Search Connect" autocomplete="off" />
</form>
{#if data.q}
	<ul class="list card" aria-label="Search results">
		{#each data.results as r (r.type + r.id)}
			<li>
				<a class="row-link" href={`/connect/to/${r.handle}`} aria-label={`Message ${r.name} @${r.handle}.tru`}>
					<Avatar name={r.name} kind={r.type} size={38} />
					<span><strong>{r.name}</strong> <span class="muted">@{r.handle}.tru</span></span>
					{#if r.type !== 'person'}<span class="tag {r.type}">{r.type.toUpperCase()}</span>{/if}
				</a>
			</li>
		{:else}
			<li class="muted pad">No one matches “{data.q}”.</li>
		{/each}
	</ul>
{/if}

{#snippet chatRow(c)}
	<li class="chat">
		<a class="row-link" href={`/connect/${c.id}`}>
			{#if c.kind === 'group'}<span class="gav" aria-hidden="true">👥</span>{:else if c.kind === 'notice'}<span class="gav" aria-hidden="true">✚</span>{:else}<Avatar name={c.title} kind={c.tag === 'CHURCH' ? 'church' : c.tag === 'BUSINESS' ? 'business' : 'person'} pic={c.photo} size={42} />{/if}
			<span class="txt">
				<span class="title">{c.title}</span>
				{#if c.tag}<span class="tag" class:left={c.left} class:church={c.tag === 'CHURCH'} class:business={c.tag === 'BUSINESS'}>{c.tag}</span>{/if}
				<span class="preview muted">{c.preview || 'No messages yet'}</span>
			</span>
		</a>
		{#if organizing}
			<label class="pick"><input type="checkbox" bind:group={picked} value={c.id} aria-label={`Choose ${c.title}`} /></label>
		{:else}
			<details class="opts">
				<summary aria-label={`Options for ${c.title}`}>⋯</summary>
				<div class="menu">
					<form method="POST" action="?/favorite" use:enhance>
						<input type="hidden" name="chat" value={c.id} /><input type="hidden" name="on" value={String(!c.favorite)} />
						<button class="link">{c.favorite ? '★ Remove from Favorites' : '☆ Add to Favorites'}</button>
					</form>
					{#each data.chats.chatgroups as g (g.id)}
						{#if g.id !== c.chatgroupId}
							<form method="POST" action="?/move" use:enhance>
								<input type="hidden" name="chat" value={c.id} /><input type="hidden" name="chatgroup" value={g.id} />
								<button class="link">Move to {g.name}</button>
							</form>
						{/if}
					{/each}
					{#if c.chatgroupId}
						<form method="POST" action="?/move" use:enhance><input type="hidden" name="chat" value={c.id} /><button class="link">Move back to All chats</button></form>
					{/if}
					{#if c.kind !== 'group' || c.left}
						<form method="POST" action="?/remove" use:enhance><input type="hidden" name="chat" value={c.id} /><button class="link danger">Remove from my chats</button></form>
					{/if}
				</div>
			</details>
		{/if}
	</li>
{/snippet}

{#snippet cardHead(icon, name, chats, order)}
	<summary class="cg-sum">
		<span class="cg-icon" class:fav={order === 'longest'} aria-hidden="true">{icon}</span>
		<span class="cg-txt">
			<span class="cg-name">{name}</span>
			<span class="muted small" data-chatgroup-count>{chats.length} {chats.length === 1 ? 'chat' : 'chats'} · {order} first</span>
		</span>
		<span class="chev" aria-hidden="true">⌄</span>
	</summary>
{/snippet}

{#if data.chats.everything.length}
	<section aria-label="Chatgroups">
		<h2 class="label">Chatgroups</h2>
		<!-- Favorites is the first chatgroup, open from the start, longest threads first (as in the prototype) -->
		<div class="card cg" aria-label="Favorites" role="group" data-chatgroup="favorites">
			<details open>
				{@render cardHead('⭐', 'Favorites', data.chats.favorites, 'longest')}
				{#if data.chats.favorites.length}
					<ul class="list">{#each data.chats.favorites as c (c.id)}{@render chatRow(c)}{/each}</ul>
				{:else}
					<p class="muted small pad">Tap ⋯ on a chat and choose ☆ Add to Favorites.</p>
				{/if}
			</details>
		</div>
		{#each data.chats.chatgroups as g (g.id)}
			<div class="card cg" aria-label={g.name} role="group" data-chatgroup={g.name}>
				<details>
					{@render cardHead('📁', g.name, g.chats, 'newest')}
					<div class="cg-actions">
						{#if renaming === g.id}
							<form method="POST" action="?/renameChatgroup" class="row" use:enhance={() => async ({ update }) => { renaming = null; await update(); }}>
								<input type="hidden" name="chatgroup" value={g.id} />
								<input name="name" value={g.name} maxlength="40" aria-label="Chatgroup name" />
								<button class="btn secondary small">Save</button>
							</form>
						{:else}
							<div class="row">
								<button class="link" onclick={() => (everyoneIn = everyoneIn === g.id ? null : g.id)}>Message everyone in {g.name}</button>
								<button class="link" onclick={() => (renaming = g.id)}>Rename</button>
								<form method="POST" action="?/deleteChatgroup" use:enhance><input type="hidden" name="chatgroup" value={g.id} /><button class="link danger">Delete</button></form>
							</div>
						{/if}
						{#if everyoneIn === g.id}
							<div class="everyone">
								<Composer action="?/everyone" hidden={{ chatgroup: g.id }} label={`Message everyone in ${g.name}`} placeholder={`Message everyone in ${g.name}…`} sendLabel={`Send to everyone in ${g.name}`} />
								<p class="muted">{g.chats.some((c) => c.kind === 'group') ? 'Each chat gets it as its own message. People in 1:1 chats don’t see who else got it; a group chat gets it once, for the whole group.' : 'Each person gets this as a separate message in their own chat with you.'}</p>
							</div>
						{/if}
					</div>
					{#if g.chats.length}
						<ul class="list">{#each g.chats as c (c.id)}{@render chatRow(c)}{/each}</ul>
					{:else}
						<p class="muted small pad">Tap ⋯ on a chat and choose “Move to {g.name}” to move it here.</p>
					{/if}
				</details>
			</div>
		{/each}
	</section>
{/if}

<section aria-label="All chats">
	<div class="row between">
		<h2 class="label">All chats</h2>
		{#if data.chats.everything.length > 1}
			<button class="link" onclick={() => { organizing = !organizing; picked = []; }}>{organizing ? 'Cancel' : 'New chatgroup'}</button>
		{/if}
	</div>
	{#if organizing}
		<form method="POST" action="?/chatgroup" class="card row" use:enhance={() => async ({ result, update }) => { if (result.type === 'success') { organizing = false; picked = []; } await update(); }}>
			{#each picked as id}<input type="hidden" name="chat" value={id} />{/each}
			<input name="name" placeholder="Chatgroup name, like Prayer team" maxlength="40" aria-label="Chatgroup name" required />
			<button class="btn" disabled={!picked.length}>Make chatgroup{picked.length ? ` with ${picked.length}` : ''}</button>
		</form>
	{/if}
	{#if data.chats.all.length}
		<ul class="list card">{#each data.chats.all as c (c.id)}{@render chatRow(c)}{/each}</ul>
	{:else if !data.chats.everything.length}
		<div class="card empty">
			<p>No chats yet.</p>
			<p class="muted">Start one with “New message”, or tap Connect on someone’s profile.</p>
		</div>
	{/if}
</section>

<style>
	.head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
	h1 { margin: 0; font-size: 1.5rem; font-weight: 900; }
	.search input { width: 100%; margin-bottom: 12px; }
	section { margin-top: 16px; }
	.between { justify-content: space-between; }
	.list { list-style: none; margin: 0; padding: 4px 0; }
	.list.card { padding: 4px 0; }
	.chat { display: flex; align-items: center; gap: 4px; padding-right: 8px; }
	.chat + .chat, .list li + li { border-top: 1px solid var(--border); }
	.row-link { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 10px 14px; color: var(--text); text-decoration: none; }
	.txt { min-width: 0; display: flex; flex-direction: column; }
	.title { font-weight: 800; }
	.preview { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.gav { width: 42px; height: 42px; border-radius: 12px; background: var(--teal-bg); color: var(--teal-dk); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 1.2rem; }
	.tag { align-self: flex-start; font-size: 0.6rem; font-weight: 900; color: var(--teal-dk); background: var(--teal-bg); border-radius: 99px; padding: 1px 7px; letter-spacing: 0.04em; }
	.tag.left { color: var(--text-soft); background: var(--panel); }
	.tag.church { color: #7c3aed; background: #7c3aed18; }
	.tag.business { color: #b45309; background: #f59e0b22; }
	.opts { position: relative; }
	.opts summary { list-style: none; cursor: pointer; padding: 6px 10px; border-radius: 10px; font-weight: 900; color: var(--text-soft); }
	.opts summary::-webkit-details-marker { display: none; }
	.menu { position: absolute; right: 0; top: 100%; z-index: 5; background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 6px; min-width: 220px; box-shadow: 0 8px 24px #0002; }
	.menu form { margin: 0; }
	.link { background: none; border: none; color: var(--teal-dk); font: 800 0.85rem var(--font); cursor: pointer; padding: 6px 8px; text-align: left; }
	.menu .link { width: 100%; }
	.danger { color: var(--red); }
	.cg { padding: 0; margin-bottom: 8px; }
	.cg-sum { list-style: none; display: flex; align-items: center; gap: 12px; padding: 10px 12px; cursor: pointer; }
	.cg-sum::-webkit-details-marker { display: none; }
	.cg-icon { width: 38px; height: 38px; border-radius: 10px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 1.1rem; background: var(--teal-bg); }
	.cg-icon.fav { background: #fef3c7; }
	.cg-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
	.cg-name { font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.chev { color: var(--text-soft); font-weight: 900; transition: transform 0.15s; }
	details[open] > .cg-sum .chev { transform: rotate(180deg); }
	.cg details[open] > .cg-sum { border-bottom: 1px solid var(--border); }
	.cg-actions { padding: 4px 6px 0; }
	.small { font-size: 0.78rem; }
	.everyone { margin: 4px 8px 8px; }
	.pick { padding: 10px; }
	.pad { padding: 10px 14px; }
	.empty p { margin: 0 0 4px; }
</style>
