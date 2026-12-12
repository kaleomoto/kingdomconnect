<!-- 📺 Ad checks: viewing that looked like farming pauses a member's ad earnings until an admin reviews it -->
<script>
	import { enhance } from '$app/forms';
	let { data, form } = $props();
	const n = (v) => Number(v).toLocaleString('en-US');
	const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
	const list = $derived(data.show === 'open' ? data.open : data.done);
</script>

<svelte:head><title>Ad checks · Admin · Kingdom Connect</title></svelte:head>

<a class="back" href="/admin">← Admin</a>
<h1>📺 Ad checks</h1>
<div class="muted intro">
	After every paid ad view, the viewer's recent activity is checked. Any of these pauses their ad earnings, and stops charging advertisers for their views, until you review it:
	<ul>
		<li>more than {data.checks.dayMax} paid ads in 24 hours</li>
		<li>{data.checks.paceSample} paid ads in a row at an almost identical pace</li>
		<li>{data.checks.idleAds}+ paid ads in a day with no loves, comments, RSVPs or opened posts</li>
		<li>paid ads in {data.checks.hoursMax}+ different hours of a day</li>
	</ul>
</div>
{#if form?.message}<p class="ok" role="status">{form.message}</p>{/if}
{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
<nav class="tabs">
	<a href="?show=open" aria-current={data.show === 'open' ? 'page' : undefined}>Open ({data.open.length})</a>
	<a href="?show=done" aria-current={data.show === 'done' ? 'page' : undefined}>Resolved ({data.done.length})</a>
</nav>

{#each list as c (c.id)}
	<div class="card case" data-ad-case={c.status} data-ad-case-for={c.name}>
		<div class="top"><strong>{c.name}</strong><span class="muted">paused {when(c.openedAt)}</span></div>
		<ul>{#each c.reasons as r}<li>{r}</li>{/each}</ul>
		<p class="muted small">{c.paidDay} paid ads in 24 h · {c.engagedDay} interactions · {n(c.earned)} Earned TRUgv not yet deposited
			{#if c.status === 'misuse'} · <b>misuse confirmed — {n(c.returned)} TRUgv returned to the Jubilee Supply, ad earnings off until {new Date(c.blockedUntil).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</b>
			{:else if c.status === 'cleared'} · <b>cleared — ad earnings resumed</b>{/if}</p>
		{#if c.status === 'open'}
			<div class="acts">
				<form method="POST" action="?/clear" use:enhance><input type="hidden" name="id" value={c.id} /><button class="btn small ok-btn">Looks fine — resume earnings</button></form>
				<form method="POST" action="?/misuse" use:enhance><input type="hidden" name="id" value={c.id} /><button class="btn small danger">Misuse — return {n(c.earned)} TRUgv to the Jubilee Supply, pause {data.checks.misuseDays} days</button></form>
			</div>
		{/if}
	</div>
{:else}
	<p class="muted">{data.show === 'open' ? 'No accounts are paused for review 🎉' : 'Nothing resolved yet'}</p>
{/each}

<style>
	h1 { font-size: 1.35rem; margin: 6px 0; }
	.back { font-weight: 800; color: var(--teal-dk); text-decoration: none; font-size: 0.85rem; }
	.intro { font-size: 0.84rem; line-height: 1.45; }
	.tabs { display: flex; gap: 12px; margin: 10px 0; font-weight: 800; font-size: 0.85rem; }
	.tabs a { color: var(--text-soft); text-decoration: none; }
	.tabs a[aria-current] { color: var(--text); text-decoration: underline; }
	.case .top { display: flex; justify-content: space-between; }
	.case ul { margin: 6px 0; padding-left: 18px; font-size: 0.82rem; }
	.small { font-size: 0.76rem; }
	.acts { display: flex; gap: 8px; flex-wrap: wrap; }
	.ok-btn { background: #15803d; }
</style>
