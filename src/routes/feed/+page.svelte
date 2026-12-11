<!-- The home feed (Gherkin file 03): share a post, then read the community by tab, sort and kind -->
<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import PostCard from '#lib/components/PostCard.svelte';
	import TodayRow from '#lib/components/TodayRow.svelte';
	import { textIsClean } from '#lib/wordfilter.js';
	import { FEED_TABS, SORTS, LATEST_NOTE, filtersFor, PHOTO_MAX, PHOTO_TOO_BIG, TYPE_ICON, TYPE_LABEL } from '#lib/feed-rules.js';
	import { GOAL_CURRENCIES, goalPreview, countsLine } from '#lib/projects.js';
	let { data, form } = $props();

	// ── Sharing a post ──
	const TYPES = [['post', 'Post'], ...Object.keys(TYPE_LABEL).map((k) => [k, `${TYPE_ICON[k]} ${TYPE_LABEL[k]}`])];
	// /feed?compose=event opens the composer ready for an event (the calendar's "+ New Event")
	let type = $state(['event', 'project'].includes(page.url.searchParams.get('compose') ?? '') ? page.url.searchParams.get('compose') : 'post');
	let content = $state('');
	let postAs = $state('me'); // 'me' or 'couple' (file 08)
	let busy = $state(false);
	let photoInput = $state();
	let photoPreview = $state(null);
	let photoError = $state('');
	let boostOn = $state(false);
	let budget = $state('');
	let bid = $state('4');
	const whole = (s) => (/^\d+$/.test(String(s).replace(/[,\s]/g, '')) ? BigInt(String(s).replace(/[,\s]/g, '')) : null);
	const clean = $derived(textIsClean(content));
	const budgetN = $derived(whole(budget));
	const bidN = $derived(whole(bid));
	const exceeds = $derived(boostOn && budgetN != null && budgetN > BigInt(data.trugv));
	const boostOk = $derived(!boostOn || (budgetN != null && budgetN > 0n && bidN != null && bidN > 0n && bidN <= budgetN && !exceeds));
	// Events and projects (file 05): an event needs a title, a date and a start time; a project a title and a goal
	let ev = $state({ title: '', date: '', start: '', end: '', capacity: '', venue: '', address: '' });
	let pr = $state({ title: '', goal: '', currency: 'TRUgv' });
	const goalN = $derived(whole(pr.goal));
	const detailsOk = $derived(!!content.trim() && (type === 'event' ? !!(ev.title.trim() && ev.date && ev.start.trim()) : type === 'project' ? !!(pr.title.trim() && goalN && goalN > 0n) : true));
	const ready = $derived(detailsOk && clean && textIsClean(`${ev.title} ${ev.venue} ${ev.address} ${pr.title}`) && boostOk && !photoError);

	function pickPhoto(e) {
		const file = e.currentTarget.files?.[0];
		photoError = '';
		if (photoPreview) URL.revokeObjectURL(photoPreview);
		photoPreview = null;
		if (!file) return;
		if (file.size >= PHOTO_MAX) {
			photoError = PHOTO_TOO_BIG;
			e.currentTarget.value = '';
			return;
		}
		photoPreview = URL.createObjectURL(file);
	}
	function clearPhoto() {
		if (photoPreview) URL.revokeObjectURL(photoPreview);
		photoPreview = null;
		photoError = '';
		if (photoInput) photoInput.value = '';
	}
	const afterPost = () => { busy = true; return async ({ result, update }) => {
		if (result.type === 'success') {
			content = ''; type = 'post'; postAs = 'me'; boostOn = false; budget = ''; clearPhoto();
			ev = { title: '', date: '', start: '', end: '', capacity: '', venue: '', address: '' };
			pr = { title: '', goal: '', currency: 'TRUgv' };
		}
		await update({ reset: false });
		busy = false;
	}; };

	// ── Reading ──
	const link = (changes) => {
		const q = new URLSearchParams(page.url.searchParams);
		for (const [k, v] of Object.entries(changes)) v == null ? q.delete(k) : q.set(k, v);
		const s = q.toString();
		return s ? `/feed?${s}` : '/feed';
	};
	// RSVPs, backing and pledges answer on their own card (file 05)
	const message = $derived(['rsvp', 'rsvpList', 'back', 'pledge', 'prayer', 'pray', 'unpray'].includes(form?.action) ? null : (form?.message ?? null));
</script>

<svelte:head><title>Home · Kingdom Connect</title></svelte:head>

<TodayRow items={data.today} me={data.me} {form} />

<form id="compose" method="POST" action="?/post" enctype="multipart/form-data" class="card" use:enhance={afterPost}>
	<label class="label" for="content">Share with the community</label>
	{#if data.couple}
		<div class="row post-as" role="radiogroup" aria-label="Post as">
			<button type="button" class="chip" role="radio" aria-checked={postAs === 'me'} onclick={() => (postAs = 'me')}>👤 Yourself</button>
			<button type="button" class="chip couple" role="radio" aria-checked={postAs === 'couple'} onclick={() => (postAs = 'couple')} data-post-as-couple>💍 {data.couple.name}</button>
		</div>
		<input type="hidden" name="postAs" value={postAs} />
		{#if postAs === 'couple'}
			<p class="couple-note" data-couple-post-note>Posted as {data.couple.name}, with both of your pictures. It shows on both of your profiles, and tapping the name opens {data.couple.husbandFirst}’s profile first. Loves, TRUgv and project funds on it go to your wallet, since you’re the one posting it.</p>
		{/if}
	{/if}
	<div class="row types" role="radiogroup" aria-label="Post type">
		{#each TYPES as [k, l]}
			<button type="button" class="chip" role="radio" aria-checked={type === k} onclick={() => (type = k)}>{l}</button>
		{/each}
	</div>
	<input type="hidden" name="type" value={type} />
	{#if type === 'event'}
		<fieldset class="details event">
			<legend class="sr-only">Event details</legend>
			<label>Event title<input name="eventTitle" bind:value={ev.title} maxlength="120" placeholder="e.g. Community Potluck & Prayer Night" /></label>
			<div class="two">
				<label>Date<input name="eventDate" type="date" bind:value={ev.date} /></label>
				<label>Start time<input name="eventStart" bind:value={ev.start} maxlength="20" placeholder="e.g. 6:00 PM" /></label>
			</div>
			<div class="two">
				<label>End time <span class="muted">(optional)</span><input name="eventEnd" bind:value={ev.end} maxlength="20" placeholder="e.g. 9:00 PM" aria-label="End time" /></label>
				<label>Capacity <span class="muted">(optional)</span><input name="capacity" inputmode="numeric" bind:value={ev.capacity} placeholder="Max attendees" aria-label="Capacity" /></label>
			</div>
			<label>Venue name<input name="venue" bind:value={ev.venue} maxlength="120" placeholder="e.g. Cornerstone Baptist Hall" /></label>
			<label>Address <span class="muted">(optional)</span><input name="address" bind:value={ev.address} maxlength="200" placeholder="e.g. 123 Elm Street" aria-label="Address" /></label>
		</fieldset>
	{:else if type === 'project'}
		<fieldset class="details project">
			<legend class="sr-only">Project details</legend>
			<label>Project title<input name="projectTitle" bind:value={pr.title} maxlength="120" placeholder="e.g. Community Workshop Build" /></label>
			<div class="goal">
				<label>Funding goal<input name="goal" inputmode="numeric" bind:value={pr.goal} placeholder="e.g. 50000" /></label>
				<label>Currency
					<select name="currency" bind:value={pr.currency}>
						{#each GOAL_CURRENCIES as c (c)}<option value={c}>{c === 'USD' ? 'USD $' : c}</option>{/each}
					</select>
				</label>
			</div>
			{#if goalN && goalN > 0n}<p class="preview-goal" data-goal-preview>{goalPreview(goalN, pr.currency)}</p>{/if}
			<p class="counts" data-goal-counts>{countsLine(pr.currency)}</p>
		</fieldset>
	{/if}
	<textarea id="content" name="content" bind:value={content} maxlength="5000"
		placeholder={type === 'event' ? 'Tell people what to expect, what to bring, who it’s for…' : type === 'project' ? 'Describe your project, who it helps, and how funds will be used…' : "What's on your heart?"}></textarea>
	{#if content && !clean}<p class="error" role="alert" data-filter-note>Please reword that — Kingdom Connect doesn't allow profanity or slurs.</p>{/if}

	{#if photoPreview}
		<div class="preview"><img src={photoPreview} alt="Ready to post" /><button type="button" class="link" onclick={clearPhoto}>Remove photo</button></div>
	{/if}
	{#if photoError}<p class="error" role="alert">{photoError}</p>{/if}

	<div class="row extras">
		<label class="link attach">📷 Photo<input bind:this={photoInput} type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Add a photo" onchange={pickPhoto} /></label>
		<label class="boost-toggle"><input type="checkbox" name="boost" bind:checked={boostOn} /> 🚀 Boost this post</label>
	</div>
	{#if boostOn}
		<div class="boost">
			<label>Boost budget <span class="muted">(TRUgv)</span><input name="budget" inputmode="numeric" bind:value={budget} placeholder="200" aria-label="Boost budget in TRUgv" /></label>
			<label>Per view <span class="muted">(TRUgv)</span><input name="bid" inputmode="numeric" bind:value={bid} aria-label="TRUgv per view" /></label>
			<p class="muted small">
				{#if budgetN && bidN && bidN <= budgetN}About {(budgetN / bidN).toLocaleString('en-US')} views · {/if}You have {BigInt(data.trugv).toLocaleString('en-US')} TRUgv · higher bids rank higher
			</p>
			{#if exceeds}<p class="error" role="alert">⚠ Exceeds balance</p>{/if}
		</div>
	{/if}
	{#if form?.action === 'post' && form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<div class="row" style="justify-content:flex-end;margin-top:8px">
		<button class="btn" disabled={busy || !ready}>Post</button>
	</div>
</form>

{#if form?.action === 'love'}
	{#if form?.error}<p class="error" role="alert">⚠ {form.error}</p>{:else if form?.loved}<p class="ok" role="status">♥ Loved with {form.loved} TRUgv</p>{/if}
{/if}
{#if (form?.action === 'delete' || form?.action === 'fulfill') && form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
{#if message}<p class="ok" class:deleted={form?.action === 'delete'} role="status">{message}</p>{/if}

<nav class="tabs" aria-label="Feed">
	{#each FEED_TABS as t (t.id)}
		<a href={link({ tab: t.id === 'foryou' ? null : t.id, sort: null, filter: null })} aria-current={data.tab === t.id ? 'page' : undefined} data-sveltekit-noscroll>{t.label}</a>
	{/each}
</nav>
<div class="bar">
	<div class="row sorts" aria-label="Sort">
		{#each SORTS as s (s.id)}
			<a class="chip" href={link({ sort: s.id })} aria-current={data.sort === s.id ? 'true' : undefined} data-sveltekit-noscroll>{s.label}</a>
		{/each}
	</div>
	<div class="row filters" aria-label="Show">
		{#each filtersFor(data.tab) as f (f.id)}
			<a class="chip" href={link({ filter: f.id === 'all' ? null : f.id })} aria-current={data.filter === f.id ? 'true' : undefined} data-sveltekit-noscroll>{f.label}</a>
		{/each}
	</div>
</div>
{#if data.sort === 'latest' && data.tab === 'foryou'}<p class="note" data-feed-note>{LATEST_NOTE}</p>{/if}
{#if data.note}<p class="note" data-feed-note>{data.note}</p>{/if}

{#each data.posts as post (post.id)}
	<PostCard {post} />
{:else}
	<div class="card muted empty">
		{#if data.tab === 'foryou' && data.filter === 'all'}No posts yet. Be the first to share something.{:else}Nothing here yet.{/if}
	</div>
{/each}

<style>
	.post-as { margin-bottom: 6px; }
	.chip.couple[aria-checked='true'] { border-color: #C2185B; background: #FCE4EC; color: #9D1149; }
	.couple-note { font-size: 11px; color: #9D1149; font-weight: 700; line-height: 1.45; margin: 0 0 8px; }
	.types { margin-bottom: 8px; flex-wrap: wrap; }
	.details { border: 1px solid #0369a133; background: #eff6ff; border-radius: 14px; padding: 12px; margin: 0 0 10px; display: flex; flex-direction: column; gap: 8px; }
	.details.project { border-color: #7c3aed33; background: #f5f0ff; }
	.details label { display: flex; flex-direction: column; gap: 4px; font-weight: 800; font-size: 0.78rem; color: var(--text-md); }
	.details .muted { font-size: 0.72rem; }
	.two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
	.goal { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
	.goal select { width: 100px; }
	.preview-goal { margin: 0; font-size: 0.8rem; font-weight: 800; color: #7c3aed; }
	.counts { margin: 0; font-size: 0.75rem; font-weight: 700; color: var(--text-soft); line-height: 1.45; }
	.extras { justify-content: space-between; margin-top: 8px; flex-wrap: wrap; }
	.attach { position: relative; cursor: pointer; }
	.attach input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
	.boost-toggle { display: inline-flex; align-items: center; gap: 6px; font-weight: 800; font-size: 0.85rem; cursor: pointer; }
	.boost { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; padding: 10px; border: 1px solid var(--border); border-radius: 12px; }
	.boost label { display: flex; flex-direction: column; gap: 4px; font-weight: 800; font-size: 0.8rem; }
	.boost p { grid-column: 1 / -1; margin: 0; }
	.small { font-size: 0.75rem; font-weight: 700; }
	.preview { margin-top: 8px; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
	.preview img { max-width: 100%; max-height: 240px; border-radius: 12px; }
	.link { background: none; border: none; color: var(--teal-dk); font: 800 0.85rem var(--font); cursor: pointer; padding: 4px 0; }
	.tabs { display: flex; gap: 4px; overflow-x: auto; margin: 16px 0 8px; border-bottom: 1px solid var(--border); scrollbar-width: none; }
	.tabs a { white-space: nowrap; padding: 8px 12px; font-weight: 800; font-size: 0.88rem; color: var(--text-soft); text-decoration: none; border-bottom: 2.5px solid transparent; }
	.tabs a[aria-current='page'] { color: var(--text); border-bottom-color: var(--teal); }
	.bar { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; }
	.sorts, .filters { gap: 6px; overflow-x: auto; flex-wrap: nowrap; scrollbar-width: none; }
	.bar .chip { text-decoration: none; white-space: nowrap; color: var(--text-md); }
	.bar .chip[aria-current='true'] { background: var(--teal-dk); color: #fff; border-color: var(--teal-dk); }
	.note { font-size: 0.75rem; font-weight: 700; color: var(--text-soft); margin: -2px 2px 10px; }
	.ok.deleted { color: var(--red); }
	.empty { text-align: center; }
</style>
