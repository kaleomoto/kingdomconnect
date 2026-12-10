<!-- 🚩 Report time or money fraud, after the prototype's report sheet -->
<script>
	import { enhance } from '$app/forms';
	let { data, form } = $props();
	const first = $derived(data.who.name.split(' ')[0]);
	let reason = $state('');
	let details = $state('');
	let busy = $state(false);
	const ready = $derived(!!reason && details.trim().length > 0);
</script>

<svelte:head><title>Report {data.who.name} · Kingdom Connect</title></svelte:head>

<p><a href={`/u/${data.who.handle}`}>← {data.who.name}</a></p>
<h1>🚩 Report time or money fraud</h1>

{#if form?.sent}
	<div class="card">
		<p class="ok" role="status">{form.sent}</p>
		<p><a class="btn secondary" href={`/u/${data.who.handle}`}>Back to {first}’s profile</a></p>
	</div>
{:else}
	<form method="POST" class="card" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
		<p class="intro">This goes to the Kingdom Connect review team, not to {data.who.name}. Reviewers look at {first}’s claim history before deciding anything, and your name isn’t shared with them.</p>
		<fieldset>
			<legend class="label">What happened?</legend>
			{#each data.reasons as r (r.id)}
				<label class="reason" class:on={reason === r.id}>
					<input type="radio" name="reason" value={r.id} bind:group={reason} required />{r.label}
				</label>
			{/each}
		</fieldset>
		<label class="label" for="details">Details — when, what, and how you know</label>
		<!-- Reports are never word-filtered: they may need to quote what was said (file 23) -->
		<textarea id="details" name="details" rows="4" maxlength="2000" required bind:value={details}
			placeholder="e.g. They claimed 9 hours of tutoring on Saturday, but I was with them at the market all afternoon…"></textarea>
		<p class="muted small">Please only report what you’ve seen or can show. False reports hurt real people.</p>
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<button class="btn block send" disabled={!ready || busy}>🚩 Send report</button>
	</form>
{/if}

<style>
	h1 { font-size: 1.3rem; margin: 6px 0 12px; }
	.intro { font-size: 0.8rem; font-weight: 700; color: var(--text-md); line-height: 1.55; margin: 0 0 12px; }
	fieldset { border: none; padding: 0; margin: 0 0 12px; display: flex; flex-direction: column; gap: 6px; }
	.reason { display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 10px; border: 1.5px solid var(--border); font-weight: 800; font-size: 0.85rem; cursor: pointer; }
	.reason input { accent-color: var(--red); margin: 0; }
	.reason.on { border-color: var(--red); background: #fff5f5; color: var(--red); }
	textarea { width: 100%; resize: vertical; line-height: 1.55; }
	.small { font-size: 0.7rem; font-weight: 700; }
	.send:not(:disabled) { background: linear-gradient(135deg, var(--red), #f87171); }
</style>
