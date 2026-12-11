<!-- A project's goal, what's been raised and who backed it, on its post card (file 05) -->
<script>
	import BackSheet from './BackSheet.svelte';
	import { formatIn, unitAfter, alsoGiven } from '#lib/projects.js';
	let { post, onstatus } = $props();
	const pr = $derived(post.project);
	const cur = $derived(pr.currency);
	let backing = $state(false);
	const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
	const send = $derived(post.authorHandle ? (token) => `/wallet?to=${encodeURIComponent(post.authorHandle)}&token=${token}` : null);
</script>

<h3 class="title" data-project-title>{pr.title}</h3>
<div class="funding" data-project data-funded={pr.funded ? 'true' : undefined}>
	<div class="top">
		<div class="raised" data-raised>
			<strong class="mono">{formatIn(pr.raisedBase, cur)}{unitAfter(cur)}</strong>
			<span> raised of {formatIn(pr.goalBase, cur)}{unitAfter(cur)}</span>
		</div>
		<div class="right">
			<strong class="pct" data-pct>{pr.pct.toFixed(1)}%</strong>
			<span data-backers={pr.backers}>{plural(pr.backers, 'backer')}</span>
		</div>
	</div>
	<div class="bar" role="progressbar" aria-label="Raised so far" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pr.pct}>
		<div class:done={pr.funded} style={`width:${Math.max(pr.pct, pr.pct > 0 ? 1 : 0)}%`}></div>
	</div>
	{#if !pr.funded && BigInt(pr.remainingBase) > 0n}
		<p class="need" data-remaining>{formatIn(pr.remainingBase, cur)} {cur === 'USD' ? 'USD' : cur} still needed</p>
	{/if}
	{#if pr.also.length}<p class="also" data-also>{alsoGiven(pr.also)}</p>{/if}
	{#if pr.funded}<p class="goal" data-goal-reached>🎉 Goal reached! This project is fully funded.</p>{/if}
</div>

<div class="row acts">
	{#if post.mine}
		<span class="pill" data-own-project>Your project · {plural(pr.backers, 'backer')}</span>
	{:else if pr.funded}
		<span class="pill funded">✅ Fully Funded</span>
	{:else}
		<button type="button" class="back" onclick={() => (backing = true)} aria-haspopup="dialog">🚀 Back This Project</button>
		{#if send}
			<span class="sends">
				<a class="send g" href={send('TRUG')} title="Send TRUg" aria-label="Send TRUg">💛</a>
				<a class="send t" href={send('TRUT')} title="Send TRUt" aria-label="Send TRUt">🕐</a>
				<a class="send c" href={send('TRUC')} title="Send TRUc" aria-label="Send TRUc">⛓</a>
			</span>
		{/if}
	{/if}
</div>

{#if backing}
	<BackSheet {post} onclose={() => (backing = false)} ondone={(text) => { backing = false; onstatus?.(text); }} />
{/if}

<style>
	.title { color: #7c3aed; font-size: 1.02rem; font-weight: 900; margin: 0 0 6px; }
	.funding { background: #f8f4ff; border-radius: 12px; padding: 9px 12px; margin-bottom: 10px; }
	.top { display: flex; justify-content: space-between; align-items: flex-end; gap: 8px; margin-bottom: 6px; }
	.raised strong { color: #7c3aed; font-size: 0.98rem; }
	.raised span, .right span { font-size: 0.72rem; font-weight: 700; color: var(--text-soft); }
	.right { text-align: right; display: flex; flex-direction: column; }
	.pct { color: #7c3aed; font-size: 1.05rem; font-weight: 900; }
	.bar { background: #e0d7ff; border-radius: 99px; height: 9px; overflow: hidden; margin-bottom: 6px; }
	.bar div { height: 100%; background: linear-gradient(90deg, #7c3aed, #a78bfa); border-radius: 99px; transition: width 0.6s ease; }
	.bar div.done { background: linear-gradient(90deg, #059669, #34d399); }
	.need { margin: 0; font-size: 0.75rem; font-weight: 800; color: #7c3aed; }
	.also { margin: 3px 0 0; font-size: 0.72rem; font-weight: 700; color: var(--text-soft); }
	.goal { margin: 3px 0 0; font-size: 0.8rem; font-weight: 900; color: var(--offer); }
	.acts { margin-bottom: 8px; }
	.back { padding: 6px 14px; border: none; border-radius: 99px; background: linear-gradient(135deg, #7c3aed, #a78bfa); color: #fff; font: 900 0.82rem var(--font); cursor: pointer; box-shadow: 0 4px 14px #7c3aed59; }
	.pill { background: #f5f0ff; border: 1px solid #7c3aed33; border-radius: 99px; padding: 6px 14px; font-size: 0.75rem; font-weight: 800; color: #7c3aed; }
	.pill.funded { background: #ecfdf5; border-color: var(--offer); color: var(--offer); }
	.sends { display: inline-flex; gap: 5px; }
	.send { padding: 5px 10px; border-radius: 99px; text-decoration: none; font-size: 0.78rem; border: 1px solid var(--border); }
	.send.g { background: var(--gold-bg); } .send.t { background: var(--trut-bg); } .send.c { background: var(--truc-bg); }
</style>
