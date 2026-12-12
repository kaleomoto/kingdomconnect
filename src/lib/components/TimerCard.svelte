<!-- One ProjectPool timer (file 19). The time is read from the clock (the server's start time plus this
     page's clock), so it stays right after switching apps; earnings count up one TRUtyu at a time. -->
<script>
	import { enhance } from '$app/forms';
	import { earnedFor, clockText, MAX_SESSION_MS } from '#lib/job-weights.js';

	/** @type {{ timer: any, skew: number, form: any, otherRunning: boolean }} */
	let { timer, skew, form, otherRunning } = $props();

	let tick = $state(Date.now());
	$effect(() => {
		if (!timer.running) return;
		tick = Date.now();
		const id = setInterval(() => (tick = Date.now()), 200);
		const wake = () => (tick = Date.now());
		document.addEventListener('visibilitychange', wake);
		return () => { clearInterval(id); document.removeEventListener('visibilitychange', wake); };
	});
	const ms = $derived(timer.running && timer.runStartedAt != null
		? Math.min(timer.elapsedMs + Math.max(0, tick - skew - timer.runStartedAt), MAX_SESSION_MS)
		: timer.ms);
	const earned = $derived(earnedFor(ms, timer.weight));
	const capped = $derived(ms >= MAX_SESSION_MS);
	const mine = $derived(form?.name === timer.name && !form?.claim);
	let adjusting = $state(false);
	let remove = $state('');
</script>

<article class="timer" class:running={timer.running && !capped} class:dim={otherRunning && !timer.running} data-timer={timer.name} data-running={timer.running && !capped ? 'true' : 'false'}>
	<div class="main">
		<form method="POST" action={timer.running && !capped ? '?/pause' : '?/start'} use:enhance>
			<input type="hidden" name="name" value={timer.name} />
			<button class="play" class:on={timer.running && !capped} disabled={timer.claiming} aria-label={`${timer.running && !capped ? 'Pause' : 'Start'} ${timer.name} timer`}>{timer.running && !capped ? '⏸' : '▶'}</button>
		</form>
		<div class="info">
			<div class="name">{timer.name}</div>
			<div class="rate"><span class="mult">×{timer.weight}</span> <span>{timer.weight} TRUtyu/min</span></div>
			<div class="every" data-earn-every>You earn 1 TRUtyu every {timer.every}</div>
			<div class="clock mono" class:max={capped} data-timer-clock>{clockText(ms)}{#if capped}<span class="maxtag">10h MAX</span>{/if}</div>
			<div class="earned"><strong class="mono" data-timer-earned>{earned}</strong> TRUtyu</div>
			{#if capped}<div class="muted small">⏱ Session limit reached — claim to continue</div>{/if}
		</div>
		{#if ms > 0 && !timer.claiming}
			<form method="POST" action="?/claim" use:enhance>
				<input type="hidden" name="name" value={timer.name} />
				<button class="claim" aria-label={`Claim ${timer.name}`}>⏹<br />Claim</button>
			</form>
		{/if}
	</div>
	{#if timer.claiming}<div class="await">⏳ Choosing a witness…</div>{/if}
	{#if mine && form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	{#if mine && form?.message}<p class="ok" role="status">{form.message}</p>{/if}
	{#if !timer.running && !timer.claiming && timer.ms > 0}
		<div class="adjust">
			{#if adjusting}
				<form method="POST" action="?/removeTime" use:enhance={() => async ({ result, update }) => { await update(); if (result.type === 'success') { adjusting = false; remove = ''; } }}>
					<input type="hidden" name="name" value={timer.name} />
					<label class="small muted" for={`rm-${timer.name}`}>Time to remove from tracked time (e.g. a break) — “4:30” = 4h 30m, or just minutes</label>
					<div class="row">
						<input id={`rm-${timer.name}`} name="trim" bind:value={remove} placeholder="e.g. 4:30 or 15" aria-label="Time to remove" />
						<button class="btn small-btn">Apply</button>
						<button type="button" class="btn secondary small-btn" onclick={() => { adjusting = false; remove = ''; }}>Cancel</button>
					</div>
				</form>
			{:else}
				<button type="button" class="link" onclick={() => (adjusting = true)}>✂️ Accidentally tracked a break? Adjust time</button>
			{/if}
		</div>
	{/if}
</article>

<style>
	.timer { background: #fff; border: 1.5px solid var(--border); border-radius: 18px; padding: 14px 16px; margin-bottom: 10px; }
	.timer.running { border-color: var(--trut); box-shadow: 0 0 0 2px var(--trut-bg); }
	.timer.dim { opacity: 0.6; }
	.main { display: flex; gap: 14px; align-items: center; }
	.play { width: 46px; height: 46px; border-radius: 50%; border: none; background: linear-gradient(135deg, var(--teal-dk), var(--teal)); color: #fff; font-size: 1.05rem; cursor: pointer; flex: none; }
	.play.on { background: linear-gradient(135deg, var(--trut), #22b8cf); }
	.play:disabled { background: #ccc; cursor: default; }
	.info { flex: 1; min-width: 0; }
	.name { font-weight: 900; text-transform: capitalize; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.rate { font-size: 0.75rem; font-weight: 700; color: var(--text-soft); }
	.mult { background: var(--trut-bg); color: var(--trut); border-radius: 99px; padding: 1px 7px; font-weight: 800; }
	.every { font-size: 0.72rem; color: var(--trut); font-weight: 700; margin-top: 2px; }
	.clock { font-size: 1.15rem; font-weight: 700; letter-spacing: 1px; color: var(--text-md); }
	.running .clock { color: var(--trut); }
	.clock.max { color: var(--red); }
	.maxtag { font: 900 0.6rem var(--font); color: var(--red); margin-left: 8px; vertical-align: middle; }
	.earned { font-size: 0.78rem; color: var(--trut); font-weight: 800; }
	.claim { border: none; border-radius: 12px; padding: 8px 12px; background: linear-gradient(135deg, var(--trut), #22b8cf); color: #fff; font: 900 0.72rem var(--font); cursor: pointer; line-height: 1.4; }
	.await { margin-top: 8px; font: 800 0.75rem var(--font); color: var(--truc); }
	.adjust { border-top: 1px dashed var(--border); margin-top: 10px; padding-top: 6px; }
	.adjust input { flex: 1; min-width: 0; }
	.link { background: none; border: none; padding: 4px 0; font: 800 0.75rem var(--font); color: var(--text-soft); cursor: pointer; }
	.small { font-size: 0.72rem; }
	.small-btn { padding: 7px 12px; font-size: 0.8rem; }
</style>
