<!-- An event's title, date, times, place and RSVPs on its post card (file 05) -->
<script>
	import { enhance } from '$app/forms';
	import { eventDate } from '#lib/projects.js';
	let { post, actionBase = '/feed', onstatus } = $props();
	const ev = $derived(post.event);
	let showList = $state(false);
	let busy = $state(false);
	const done = () => { busy = true; return async ({ result, update }) => {
		if (result.type === 'success') onstatus?.(result.data.message);
		else if (result.type === 'failure') onstatus?.(result.data.error, 'error');
		await update();
		busy = false;
	}; };
	const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
</script>

<h3 class="title" data-event-title>{ev.title}</h3>
<div class="when" data-event>
	<span aria-hidden="true">📅</span><span class="date" data-event-date>{eventDate(ev.date)}</span>
	<span aria-hidden="true">🕐</span><span data-event-time>{ev.start}{ev.end ? ` – ${ev.end}` : ''}</span>
	{#if ev.venue || ev.address}
		<span aria-hidden="true">📍</span><span data-event-venue>{#if ev.venue}<strong>{ev.venue}</strong>{/if}{#if ev.address}<span class="muted">{ev.venue ? ' · ' : ''}{ev.address}</span>{/if}</span>
	{/if}
	{#if ev.capacity}
		<span aria-hidden="true">👥</span><span data-event-capacity>{ev.rsvpCount}/{ev.capacity} spots · {Math.max(0, ev.capacity - ev.rsvpCount)} remaining</span>
	{/if}
</div>

<div class="row acts">
	<form method="POST" action={`${actionBase}?/rsvp`} use:enhance={done}>
		<input type="hidden" name="postId" value={post.id} />
		<button class="rsvp" class:going={ev.going} class:full={!ev.going && ev.full} disabled={busy || ev.going || ev.full} data-rsvp>
			{ev.going ? '✅ Going!' : ev.full ? '🔒 Full' : '📅 RSVP'}
		</button>
	</form>
	<span class="count" data-rsvp-count={ev.rsvpCount}>{ev.host ? `Your event · ${plural(ev.rsvpCount, 'RSVP')}` : `${ev.rsvpCount} going`}</span>
</div>

{#if ev.host || (ev.attendees && ev.rsvpCount > 0)}
	<div class="row list">
		{#if ev.attendees && ev.rsvpCount > 0}
			<button type="button" class="pill" aria-expanded={showList} onclick={() => (showList = !showList)}>👥 {showList ? 'Hide' : 'See'} who's going ({ev.rsvpCount})</button>
		{/if}
		{#if ev.host}
			<form method="POST" action={`${actionBase}?/rsvpList`} use:enhance={done}>
				<input type="hidden" name="postId" value={post.id} />
				<input type="hidden" name="public" value={String(!ev.rsvpPublic)} />
				<button class="pill vis" class:public={ev.rsvpPublic} disabled={busy} aria-label={`RSVP list: ${ev.rsvpPublic ? 'public' : 'private'}. Make it ${ev.rsvpPublic ? 'private' : 'public'}`} data-rsvp-visibility={ev.rsvpPublic ? 'public' : 'private'}>
					{ev.rsvpPublic ? '🌐 Public — anyone can see' : '🔒 Private — only you can see'}
				</button>
			</form>
		{/if}
	</div>
	{#if showList && ev.attendees}
		<ul class="who" aria-label="Who's going">
			{#each ev.attendees as a (a.id)}
				<li><a href={a.handle ? `/u/${a.handle}` : undefined}>{a.name}</a></li>
			{/each}
		</ul>
	{/if}
{/if}

<style>
	.title { color: #0369a1; font-size: 1.02rem; font-weight: 900; margin: 0 0 6px; }
	.when { display: grid; grid-template-columns: auto 1fr; gap: 3px 9px; align-items: center; background: #eff6ff; border-radius: 12px; padding: 8px 11px; margin-bottom: 10px; font-size: 0.84rem; font-weight: 700; color: var(--text-md); }
	.date { color: #0369a1; font-weight: 800; }
	.acts { margin-bottom: 8px; }
	.acts form, .list form { margin: 0; }
	.rsvp { padding: 6px 14px; border: none; border-radius: 99px; background: linear-gradient(135deg, #0369a1, #0ea5e9); color: #fff; font: 900 0.82rem var(--font); cursor: pointer; }
	.rsvp.going { background: #ecfdf5; color: var(--offer); border: 1.5px solid var(--offer); cursor: default; }
	.rsvp.full { background: #f5f5f5; color: var(--text-soft); border: 1.5px solid var(--border); cursor: default; }
	.count { font-size: 0.78rem; font-weight: 800; color: #0369a1; }
	.list { margin-bottom: 8px; }
	.pill { background: none; border: 1px solid var(--border); border-radius: 99px; padding: 5px 12px; font: 800 0.75rem var(--font); color: var(--text-md); cursor: pointer; }
	.vis { background: #fff7ed; color: #b45309; border-color: #f59e0b44; }
	.vis.public { background: #f0fdf4; color: var(--offer); border-color: #05966944; }
	.who { list-style: none; margin: 0 0 10px; padding: 8px 12px; background: var(--panel); border-radius: 12px; display: flex; flex-direction: column; gap: 4px; font-size: 0.85rem; font-weight: 700; }
</style>
