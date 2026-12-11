<!-- The calendar (file 05): pick a day to see what's on, or read the upcoming events by day -->
<script>
	import PostCard from '#lib/components/PostCard.svelte';
	import { eventDate } from '#lib/projects.js';
	let { data } = $props();

	const shift = (month, by) => {
		const [y, m] = month.split('-').map(Number);
		const d = new Date(Date.UTC(y, m - 1 + by, 1));
		return d.toISOString().slice(0, 7);
	};
	const title = $derived(new Date(`${data.month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
	// The month's grid: blanks before the 1st, then each day
	const cells = $derived.by(() => {
		const [y, m] = data.month.split('-').map(Number);
		const start = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
		const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
		return [...Array(start).fill(null), ...Array.from({ length: days }, (_, i) => `${data.month}-${String(i + 1).padStart(2, '0')}`)];
	});
	const has = $derived(new Set(data.eventDays));
</script>

<svelte:head><title>Calendar · Kingdom Connect</title></svelte:head>

<div class="head">
	<h1>📅 Calendar</h1>
	<a class="new" href="/feed?compose=event#compose">+ New Event</a>
</div>

<div class="month card">
	<a href={`/calendar?month=${shift(data.month, -1)}`} aria-label="Previous month" data-sveltekit-noscroll>◀</a>
	<strong data-month>{title}</strong>
	<a href={`/calendar?month=${shift(data.month, 1)}`} aria-label="Next month" data-sveltekit-noscroll>▶</a>
</div>

<div class="card grid-card">
	<div class="grid dow" aria-hidden="true">{#each ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as d}<span>{d}</span>{/each}</div>
	<div class="grid" role="group" aria-label={`Days in ${title}`}>
		{#each cells as d, i (d ?? `blank-${i}`)}
			{#if d}
				<a class="day" class:has={has.has(d)} class:today={d === data.today} href={d === data.day ? `/calendar?month=${data.month}` : `/calendar?day=${d}`}
					aria-label={`${eventDate(d)}${has.has(d) ? ', has events' : ''}`} aria-current={d === data.day ? 'date' : undefined} data-day-cell={d} data-sveltekit-noscroll>
					{Number(d.slice(8))}{#if has.has(d)}<i aria-hidden="true"></i>{/if}
				</a>
			{:else}<span></span>{/if}
		{/each}
	</div>
</div>

{#if data.day}
	<div class="list-head">
		<h2 data-selected-day>{eventDate(data.day)}</h2>
		<a href={`/calendar?month=${data.month}`} data-sveltekit-noscroll>← All Upcoming</a>
	</div>
	{#each data.groups as g (g.day)}
		{#each g.posts as post (post.id)}<PostCard {post} />{/each}
	{:else}
		<p class="empty muted">No events on this day.</p>
	{/each}
{:else}
	<h2>Upcoming Events</h2>
	{#each data.groups as g (g.day)}
		<section class="dayblock" data-day={g.day} aria-label={eventDate(g.day)}>
			<h3>{eventDate(g.day)}</h3>
			{#each g.posts as post (post.id)}<PostCard {post} />{/each}
		</section>
	{:else}
		<div class="card none">
			<div class="big" aria-hidden="true">📅</div>
			<strong>No upcoming events</strong>
			<p class="muted">Tap + New Event to post one.</p>
		</div>
	{/each}
{/if}

<style>
	.head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
	.head h1 { margin: 0; font-size: 1.3rem; }
	.new { background: linear-gradient(135deg, #0369a1, #0ea5e9); color: #fff; border-radius: 99px; padding: 8px 16px; font-weight: 900; font-size: 0.8rem; text-decoration: none; }
	.month { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; }
	.month a { text-decoration: none; color: #0369a1; font-size: 1rem; padding: 4px 10px; }
	.grid-card { padding: 12px 10px; }
	.grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
	.dow span { text-align: center; font-size: 0.65rem; font-weight: 900; color: var(--text-soft); padding: 4px 0; }
	.day { aspect-ratio: 1; border-radius: 10px; border: 1.5px solid transparent; display: flex; flex-direction: column; align-items: center; justify-content: center; text-decoration: none; color: var(--text); font-weight: 700; font-size: 0.8rem; }
	.day.has { background: #eff6ff; }
	.day.today { border-color: #0369a1; color: #0369a1; font-weight: 900; }
	.day[aria-current='date'] { background: #0369a1; color: #fff; }
	.day i { width: 4px; height: 4px; border-radius: 99px; background: currentColor; margin-top: 2px; }
	.day.has:not([aria-current]) i { background: #0369a1; }
	.list-head { display: flex; justify-content: space-between; align-items: center; margin: 4px 0 10px; }
	.list-head h2 { margin: 0; font-size: 0.95rem; }
	.list-head a { font-weight: 800; font-size: 0.78rem; color: #0369a1; text-decoration: none; }
	h2 { font-size: 0.95rem; }
	.dayblock h3 { font-size: 0.82rem; color: #0369a1; margin: 14px 2px 8px; }
	.empty { text-align: center; padding: 28px 0; font-weight: 700; }
	.none { text-align: center; padding: 32px 16px; }
	.none .big { font-size: 2rem; }
	.none p { margin: 4px 0 0; }
</style>
