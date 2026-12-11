<!-- Discover: the ways into the community beyond the feed (the calendar comes with file 05) -->
<svelte:head><title>Discover · Kingdom Connect</title></svelte:head>

<h1>Discover</h1>
<div class="tiles">
	<a class="tile cal" href="/calendar"><span class="icon" aria-hidden="true">📅</span><strong>Calendar</strong><span class="muted">Upcoming events, by day</span></a>
	<a class="tile" href="/feed?filter=project"><span class="icon" aria-hidden="true">🚀</span><strong>Projects</strong><span class="muted">Back what the community is building</span></a>
	<a class="tile" href="/match"><span class="icon" aria-hidden="true">🤝</span><strong>Match</strong><span class="muted">Offers and needs that fit you</span></a>
	<a class="tile" href="/business"><span class="icon" aria-hidden="true">🏪</span><strong>Businesses</strong><span class="muted">Shop from the community, or start a page</span></a>
	<a class="tile" href="/connect"><span class="icon" aria-hidden="true">💬</span><strong>Connect</strong><span class="muted">Chats and group chats</span></a>
</div>

<style>
	.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
	.tile { display: flex; flex-direction: column; gap: 2px; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px; text-decoration: none; color: var(--text); }
	.tile.cal { background: #eff6ff; border-color: #0369a133; }
	.icon { font-size: 1.5rem; }
	.tile .muted { font-size: 0.78rem; }
</style>
