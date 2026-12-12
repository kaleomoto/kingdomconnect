<!-- ⚖️ Job weights: how many TRUtyu each job's timer earns per minute, a whole number from 1 to 100 -->
<script>
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	let { data, form } = $props();
	let q = $state('');
	$effect(() => { q = data.q; });
	const match = (n) => !q.trim() || n.includes(q.trim().toLowerCase());
	const groups = $derived([
		{ id: '_personal', label: 'Personal timers', average: null, jobs: data.board.personal },
		...data.board.categories,
		{ id: '_other', label: 'Other named weights', average: null, jobs: data.board.other }
	].map((g) => ({ ...g, shown: g.jobs.filter((j) => match(j.name) || match(g.label.toLowerCase())) })).filter((g) => g.shown.length));
	const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
</script>

<svelte:head><title>Job weights · Admin · Kingdom Connect</title></svelte:head>

<a class="back" href="/admin">← Admin</a>
<h1>⚖️ Job weights</h1>
<p class="muted">A job's weight is the TRUtyu its timer earns per minute: a whole number from 1 to 100. Timers started after a change earn the new weight; timers already running keep theirs. Custom offers earn a matching job's weight, or their category's average; anything else earns 1.</p>

<input class="search" type="search" placeholder="Search jobs or categories…" aria-label="Search jobs" bind:value={q}
	onchange={() => goto(`?q=${encodeURIComponent(q.trim())}`, { reset: false, replace: true })} />

{#each groups as g (g.id)}
	<section class="card">
		<h2>{g.label}{#if g.average != null}<span class="muted avg"> · average {g.average}</span>{/if}</h2>
		{#each g.shown as j (j.name)}
			<form class="job" method="POST" action="?/set" use:enhance={() => async ({ update }) => update({ reset: false })} data-job={j.name}>
				<input type="hidden" name="name" value={j.name} />
				<span class="name">{j.name}{#if j.changed}<span class="chg" title="Changed by an admin"> •</span>{/if}</span>
				<input class="w" name="weight" value={j.weight} inputmode="numeric" aria-label={`Weight for ${j.name}`} />
				<button class="btn small">Save</button>
				{#if form?.name === j.name && form?.error}<p class="error full" role="alert">{form.error}</p>{/if}
				{#if form?.name === j.name && form?.message}<p class="ok full" role="status">{form.message}</p>{/if}
			</form>
		{/each}
	</section>
{/each}

<h2>Weight change log</h2>
{#each data.board.log as l (l.at + l.name)}
	<div class="logrow" data-weight-log={l.name}><strong>{l.name}</strong> {l.old} → {l.weight} <span class="muted">· {l.by} · {when(l.at)}</span></div>
{:else}
	<p class="muted">No changes yet.</p>
{/each}

<style>
	h1 { font-size: 1.35rem; margin: 6px 0; }
	h2 { font-size: 1rem; margin: 0 0 8px; }
	.back { font-weight: 800; color: var(--teal-dk); text-decoration: none; font-size: 0.85rem; }
	.search { width: 100%; margin: 10px 0 14px; }
	.avg { font-weight: 700; }
	.job { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 5px 0; border-top: 1px solid var(--border); }
	.name { flex: 1; text-transform: capitalize; font-weight: 700; font-size: 0.88rem; }
	.chg { color: var(--trut); }
	.w { width: 64px; text-align: center; }
	.small { padding: 6px 12px; font-size: 0.8rem; }
	.full { flex-basis: 100%; margin: 0; }
	.logrow { font-size: 0.85rem; padding: 6px 0; border-bottom: 1px solid var(--border); }
</style>
