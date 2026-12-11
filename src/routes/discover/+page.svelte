<!-- Discover: finding things — search, churches, businesses, the calendar and Match (files 05, 12) -->
<svelte:head><title>Discover · Kingdom Connect</title></svelte:head>

<h1>Discover</h1>
<form class="search" method="GET" action="/search" role="search">
	<input name="q" type="search" aria-label="Search people, churches, businesses, items and posts" placeholder="Search people, churches, businesses…" />
	<a class="btn" href="/search">🔍 Search</a>
</form>
<div class="tiles">
	<a class="tile" href="/search?only=churches"><strong>⛪ Churches</strong><span class="muted">Congregations near you</span></a>
	<a class="tile" href="/business"><strong>🏢 Businesses</strong><span class="muted">Shop from the community, or start a page</span></a>
	<a class="tile cal" href="/calendar"><strong>📅 Calendar</strong><span class="muted">Upcoming events, by day</span></a>
	<a class="tile" href="/match"><strong>🤝 Match</strong><span class="muted">Offers and needs that fit you</span></a>
	<a class="tile" href="/feed?filter=project"><strong>🚀 Projects</strong><span class="muted">Back what the community is building</span></a>
</div>

<style>
	.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
	.tile { display: flex; flex-direction: column; gap: 2px; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px; text-decoration: none; color: var(--text); }
	.tile.cal { background: #eff6ff; border-color: #0369a133; }
	.search { display: flex; gap: 8px; margin-bottom: 12px; }
	.search input { flex: 1; min-width: 0; font: 600 0.95rem var(--font); padding: 9px 12px; border-radius: 10px; border: 1px solid var(--border); }
	.tile .muted { font-size: 0.78rem; }
</style>
