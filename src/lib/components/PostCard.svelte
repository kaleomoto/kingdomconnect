<!-- A post in the feed or on a profile (file 03), with its comments and sharing (file 04) -->
<script>
	import { enhance } from '$app/forms';
	import Avatar from './Avatar.svelte';
	import { TYPE_LABEL, TYPE_ICON } from '#lib/feed-rules.js';
	import { watchView } from '#lib/views.js';
	import { watchAd } from '#lib/ad-attention.js';
	import BoostSheet from './BoostSheet.svelte';
	import RichText from './RichText.svelte';
	import Comments from './Comments.svelte';
	import ShareSheet from './ShareSheet.svelte';
	import EventDetails from './EventDetails.svelte';
	import ProjectDetails from './ProjectDetails.svelte';
	let { post, loveAmounts = ['1', '5', '10', '25'], action = '/feed?/love', actionBase = '/feed', canBoost = true } = $props();
	const ago = (iso) => {
		const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
		if (s < 60) return 'just now';
		const m = Math.round(s / 60); if (m < 60) return `${m}m`;
		const h = Math.round(m / 60); if (h < 24) return `${h}h`;
		return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	};
	const n = (v) => Number(v).toLocaleString('en-US');
	let busy = $state(false);
	let menuOpen = $state(false);
	let confirming = $state(false);
	let el = $state();
	let sharing = $state(false);
	let boosting = $state(false);
	let status = $state(null); // { text, kind } from this post's comments, gifts and shares
	const say = (text, kind = 'ok') => { status = { text, kind }; };
	// Others' posts count a view once they've been on screen; the poster's own looks never count
	$effect(() => (el && !post.mine ? watchView(el, post.id) : undefined));
	// An ad placed among regular posts is paid once it has had 2 seconds of attention (file 18)
	$effect(() => (el && post.ad ? watchAd(el, post.id) : undefined));
	const profileHref = $derived(post.authorHandle ? `/${post.authorType === 'person' ? 'u' : 'org'}/${post.authorHandle}` : null);
</script>

<article class="card post" data-post-id={post.id} data-post-type={post.type} data-ad={post.ad ?? null} data-ad-unspaced={post.adUnspaced ? 'true' : null} bind:this={el}>
	<header>
		{#if post.couple}
			{@const { husband, wife } = post.couple}
			<!-- A post from a marriage (file 08): both pictures, the husband's in front on the left; the name opens his profile -->
			<span class="who couple" data-byline-couple>
				<span class="pair" data-couple-avatar>
					<a class="pic wife" href={`/u/${wife.handle}`} aria-label={`${wife.name}'s profile`} data-spouse="wife"><Avatar name={wife.name} size={31} pic={wife.photo} /></a>
					<a class="pic husband" href={`/u/${husband.handle}`} aria-label={`${husband.name}'s profile`} data-spouse="husband"><Avatar name={husband.name} size={31} pic={husband.photo} /></a>
				</span>
				<a class="cname" href={`/u/${husband.handle}`} data-couple-name><strong>{post.couple.name}</strong>{' '}<span class="muted mono">@{husband.handle}.tru &amp; @{wife.handle}.tru</span></a>
			</span>
		{:else}
		<svelte:element this={profileHref ? 'a' : 'span'} class="who" href={profileHref}>
			<Avatar name={post.authorName} size={36} pic={post.authorPhoto} kind={post.authorType} />
			<span><strong>{post.authorName}</strong>{' '}<span class="muted mono">@{post.authorHandle}.tru</span></span>
		</svelte:element>
		{/if}
		<span class="meta">
			{#if post.boosted}<span class="boosted" title="This post is boosted">🚀 Boosted</span>{/if}
			{#if post.ad === 'campaign'}<span class="boosted" title="A targeted campaign reaches you with this post">🎯 Targeted</span>{/if}
			<span class="muted">{ago(post.at)}</span>
			{#if post.canDelete}
				<button class="dots" aria-label="Post options" aria-expanded={menuOpen} onclick={() => { menuOpen = !menuOpen; confirming = false; }}>⋯</button>
			{/if}
		</span>
	</header>
	{#if menuOpen}
		<div class="menu" role="menu" aria-label="Post options">
			{#if confirming}
				<form method="POST" action={`${actionBase}?/delete`} class="confirm" use:enhance={() => async ({ update }) => { menuOpen = false; await update(); }}>
					<input type="hidden" name="postId" value={post.id} />
					<span>Delete this post? This can’t be undone.</span>
					<button class="btn danger small" role="menuitem">Delete</button>
					<button type="button" class="btn secondary small" onclick={() => (confirming = false)}>Cancel</button>
				</form>
			{:else}
				<button class="mi danger" role="menuitem" onclick={() => (confirming = true)}>🗑 Delete post</button>
			{/if}
		</div>
	{/if}

	{#if post.fulfilled}
		<span class="type fulfilled" data-badge-fulfilled>✓ Need fulfilled</span>
	{:else if TYPE_LABEL[post.type]}
		<span class="type {post.type}" data-post-label>{TYPE_ICON[post.type]} {TYPE_LABEL[post.type]}</span>
	{/if}
	{#if post.project?.funded}<span class="type funded-project" data-badge-funded-project>Funded</span>{/if}
	{#if post.match}<p class="match" data-match-reason>{post.match}</p>{/if}
	{#if post.event}<EventDetails {post} {actionBase} onstatus={say} />{/if}
	{#if post.project}<ProjectDetails {post} onstatus={say} />{/if}
	{#if post.content}<p class="content"><RichText text={post.content} tags={post.tags ?? {}} /></p>{/if}
	{#if post.photo}<img class="photo" src={post.photo} alt="" loading="lazy" data-post-photo />{/if}
	{#if post.boost}
		<p class="boostline muted" data-boost>🚀 Boost: {n(post.boost.budget)} TRUgv budget · {n(post.boost.bid)} TRUgv per view · {n(post.boost.left)} left</p>
	{/if}
	{#if post.canFulfill}
		<form method="POST" action={`${actionBase}?/fulfill`} class="fulfill" class:done={post.fulfilled} use:enhance>
			<input type="hidden" name="postId" value={post.id} />
			<input type="hidden" name="on" value={String(!post.fulfilled)} />
			<label>
				<input type="checkbox" checked={post.fulfilled} onchange={(e) => e.currentTarget.form?.requestSubmit()} />
				<span><strong>Need fulfilled</strong><span class="muted">{post.fulfilled ? 'Everyone can see this need was met' : 'Tick this once your need has been met'}</span></span>
			</label>
		</form>
	{/if}
	<footer>
		<span class="loved" data-loved>♥ {n(post.loved)} TRUgv · {post.loveCount} {post.loveCount === 1 ? 'love' : 'loves'}</span>
		<span class="views muted" data-views aria-label={`${post.views} ${post.views === 1 ? 'view' : 'views'}`}>👁 {n(post.views)}</span>
		{#if !post.mine && !post.canDelete}
			<form method="POST" {action} class="row" use:enhance={() => { busy = true; return async ({ update }) => { await update(); busy = false; }; }}>
				<input type="hidden" name="postId" value={post.id} />
				<span class="sr-only">Love with</span>
				{#each loveAmounts as a}
					<button class="chip" name="amount" value={a} disabled={busy} aria-label={`Love with ${a} TRUgv`}>♥ {a}</button>
				{/each}
			</form>
		{/if}
		{#if canBoost}<button type="button" class="share" onclick={() => (boosting = true)} aria-haspopup="dialog" data-boost-button>👁 {post.boosted ? 'Boosting' : 'Boost'}</button>{/if}
		<button type="button" class="share" onclick={() => (sharing = true)} aria-haspopup="dialog">↗ Share</button>
	</footer>
	{#if status}<p class={status.kind === 'error' ? 'error' : 'ok'} role={status.kind === 'error' ? 'alert' : 'status'}>{status.text}</p>{/if}
	<Comments {post} {actionBase} onstatus={say} />
</article>
{#if boosting}
	<BoostSheet {post} {actionBase} onclose={() => (boosting = false)} ondone={(text) => { boosting = false; say(text); }} />
{/if}
{#if sharing}
	<ShareSheet {post} onclose={() => (sharing = false)} ondone={(text) => { sharing = false; say(text); }} />
{/if}

<style>
	.who.couple { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.pair { position: relative; width: 55px; height: 36px; flex-shrink: 0; }
	.pair .pic { position: absolute; line-height: 0; }
	.pair .wife { left: 23px; top: 2px; z-index: 1; }
	.pair .husband { left: -2px; top: 0; z-index: 2; padding: 2px; background: #fff; border-radius: 5px; }
	.cname { color: inherit; text-decoration: none; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.post { position: relative; }
	header { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
	.who { display: flex; align-items: center; gap: 10px; color: var(--text); text-decoration: none; min-width: 0; }
	.meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
	.boosted { font-size: 0.7rem; font-weight: 800; color: #7c3aed; background: #7c3aed14; border-radius: 99px; padding: 2px 8px; }
	.dots { border: none; background: none; font-size: 1.2rem; font-weight: 900; color: var(--text-soft); cursor: pointer; padding: 0 4px; border-radius: 8px; }
	.dots[aria-expanded='true'], .dots:hover { background: var(--panel); }
	.menu { position: absolute; right: 12px; top: 46px; z-index: 5; background: #fff; border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 10px 28px #0002; padding: 6px; min-width: 200px; }
	.menu form { margin: 0; }
	.mi { width: 100%; text-align: left; border: none; background: none; font: 800 0.85rem var(--font); padding: 8px 10px; border-radius: 8px; cursor: pointer; }
	.mi:hover { background: var(--panel); }
	.danger { color: var(--red); }
	.confirm { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 6px; font-weight: 700; font-size: 0.82rem; }
	.confirm span { flex-basis: 100%; }
	.btn.danger { background: var(--red); color: #fff; }
	.btn.small { padding: 6px 12px; font-size: 0.8rem; }
	.type { display: inline-block; font-size: 0.75rem; font-weight: 800; padding: 2px 9px; border-radius: 99px; background: var(--panel); color: var(--text-md); margin-bottom: 6px; }
	.type.offer { background: var(--teal-bg); color: var(--teal-dk); }
	.type.need { background: #fff1e6; color: #c2410c; }
	.type.testimony { background: var(--gold-bg); color: var(--gold); }
	.type.event { background: #eef2ff; color: #4338ca; }
	.type.project { background: #f5f3ff; color: #7c3aed; }
	.type.funded-project { background: #dcfce7; color: #166534; border: 1px solid #05966955; margin-left: 4px; }
	.type.fulfilled { background: #dcfce7; color: #166534; border: 1px solid #16a34a55; }
	.match { margin: 0 0 6px; font-size: 0.8rem; font-weight: 800; color: var(--teal-dk); }
	.content { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 12px; font-size: 1rem; }
	.photo { display: block; width: 100%; max-height: 520px; object-fit: cover; border-radius: 12px; margin: 0 0 12px; background: var(--panel); }
	.boostline { font-size: 0.75rem; font-weight: 700; margin: -4px 0 10px; }
	.share { margin-left: auto; background: none; border: none; font: 800 0.8rem var(--font); color: var(--teal-dk); cursor: pointer; padding: 4px 0; }
	.fulfill { margin: 0 0 12px; border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; }
	.fulfill.done { background: #f0fdf4; border-color: #16a34a55; }
	.fulfill label { display: flex; gap: 10px; align-items: center; cursor: pointer; }
	.fulfill input[type='checkbox'] { width: 20px; height: 20px; accent-color: #16a34a; margin: 0; }
	.fulfill span span { display: block; font-size: 0.75rem; font-weight: 600; }
	footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
	.loved { color: #be185d; font-weight: 800; font-size: 0.85rem; }
	.views { font-size: 0.8rem; font-weight: 700; }
	footer form { margin: 0; gap: 4px; }
	.chip { padding: 4px 10px; }
</style>
