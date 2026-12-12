<!-- 👁 Boost this post (file 18): a budget plus a bid per view; the Jubilee Supply pays verified viewers half -->
<script>
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	let { post, actionBase = '/feed', onclose, ondone } = $props();
	const MAX = 10_000n;
	let info = $state(null);
	let budget = $state('1000');
	let bid = $state('4');
	let busy = $state(false);
	let error = $state(null);
	const n = (v) => BigInt(v).toLocaleString('en-US');
	const whole = (v) => { const s = String(v ?? '').replace(/[,\s]/g, ''); return /^\d+$/.test(s) ? BigInt(s) : 0n; };
	const used = $derived.by(() => { const b = whole(bid); return b < 1n ? 1n : b > MAX ? MAX : b; });
	const amount = $derived(whole(budget));
	const earns = $derived((used * 50n + 99n) / 100n);
	const have = $derived(info ? BigInt(info.have) : 0n);
	const problem = $derived(!info ? null
		: info.sabbath ? `🕯️ Happy Sabbath — boosts resume at sundown (${new Date(info.sabbath).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })})`
		: amount > have ? '⚠ Not enough TRUgv'
		: whole(bid) > MAX ? `⚠ The most you can bid is ${n(MAX)} TRUgv per view — ${n(MAX)} is used`
		: amount < used ? '⚠ The budget has to cover at least one view at your bid' : null);
	const placement = $derived.by(() => {
		const tiers = info?.tiers ?? [];
		if (!tiers.length) return null;
		if (tiers.some((t) => BigInt(t.bid) === used)) return `Joins the ${n(used)}/view boost already on this post.`;
		const higher = tiers.filter((t) => BigInt(t.bid) > used);
		return higher.length ? `Waits until the ${higher.map((t) => `${n(t.bid)}/view`).join(' and ')} boost${higher.length > 1 ? 's are' : ' is'} used up.` : "Runs first: it's the highest bid on this post.";
	});
	async function load() {
		const r = await fetch(`/api/ads/boost?post=${post.id}`);
		info = r.ok ? await r.json() : { tiers: [], campaigns: [], paidViews: 0, have: '0', sabbath: null };
	}
	onMount(load);
	const done = () => async ({ result, update }) => {
		busy = false;
		if (result.type === 'success') { await update({ reset: false }); ondone?.(result.data?.message ?? 'Done'); }
		else if (result.type === 'failure') error = result.data?.error ?? 'That didn’t work';
	};
</script>

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose?.()}>
	<div class="sheet" role="dialog" aria-modal="true" aria-label="Boost this post" data-boost-popover>
		<div class="top"><strong>Boost this post</strong><span class="muted">You have {info ? n(info.have) : '…'} TRUgv{info?.payerName ? ` · ${info.payerName}` : ''}</span></div>
		<form method="POST" action={`${actionBase}?/boost`} use:enhance={() => { busy = true; error = null; return done(); }}>
			<input type="hidden" name="postId" value={post.id} />
			<span class="cap">BUDGET</span>
			<div class="chips">{#each [100, 1000, 5000, 20000] as v}<button type="button" class="chip" class:on={budget === String(v)} onclick={() => (budget = String(v))}>{n(v)}</button>{/each}</div>
			<input name="budget" inputmode="numeric" aria-label="Boost budget in TRUgv" bind:value={budget} />
			<span class="cap">BID PER VIEW</span>
			<div class="chips">{#each [1, 4, 20, 100] as v}<button type="button" class="chip" class:on={bid === String(v)} onclick={() => (bid = String(v))}>{n(v)}</button>{/each}</div>
			<input name="bid" inputmode="numeric" aria-label="Bid per view in TRUgv" bind:value={bid} />
			{#if amount > 0n}
				<div class="summary" data-boost-summary>
					<p>≈ <b>{n(amount / used)}</b> paid {amount / used === 1n ? 'view' : 'views'} · each person is charged once, only after your post stays on their screen for 2 seconds · <span data-usd-per-1000>${(Number(used) * 2).toLocaleString('en-US')} per 1,000 views</span></p>
					<p data-viewer-earns>Each view's {n(used)} TRUgv goes to the Jubilee Supply, which pays verified viewers <b>{n(earns)} TRUgv</b> each {used === 1n ? '(all of it at a 1 TRUgv bid)' : '(50%, rounded up)'} · you won't see who they are</p>
					{#if placement}<p data-boost-placement>{placement}</p>{/if}
					<p class="muted">Higher bids rank higher and are spent first · cancel anytime to refund what's unused</p>
				</div>
			{/if}
			<button class="go" disabled={!info || !!(problem && !problem.includes('is used')) || busy} data-boost-submit>👁 Boost {n(amount)} TRUgv · {n(used)}/view</button>
			{#if problem}<p class="bad" role="alert">{problem}</p>{/if}
			{#if error}<p class="bad" role="alert">{error}</p>{/if}
		</form>

		{#if info?.tiers.length}
			<div class="tiers" data-boost-tiers>
				<div class="th">
					<span class="cap">{info.sabbath ? '🕯️ RESTING UNTIL SUNDOWN' : info.tiers.length > 1 ? `${info.tiers.length} BOOSTS · HIGHEST BID FIRST` : 'BOOSTING NOW'}</span>
					{#if info.tiers.some((t) => t.mine)}
						<form method="POST" action={`${actionBase}?/cancelBoost`} use:enhance={() => { busy = true; return done(); }}>
							<input type="hidden" name="postId" value={post.id} />
							<button class="link">{info.tiers.length > 1 ? '↩ Cancel all & refund' : '↩ Cancel & refund'}</button>
						</form>
					{/if}
				</div>
				{#each info.tiers as t, i (t.bid)}
					<div class="tier" data-boost-tier={t.bid}>
						<span><b>{n(t.bid)}/view</b> · {n(t.left)} TRUgv left
							<span class="muted">{i === 0 ? (info.sabbath ? 'Resumes at sundown' : 'Running now') : 'Up next · starts when the higher bid runs out'}</span></span>
						{#if t.mine && info.tiers.length > 1}
							<form method="POST" action={`${actionBase}?/cancelBoost`} use:enhance={() => { busy = true; return done(); }}>
								<input type="hidden" name="postId" value={post.id} /><input type="hidden" name="bid" value={t.bid} />
								<button class="link" aria-label={`Cancel the ${n(t.bid)} per view boost and refund it`}>Cancel</button>
							</form>
						{/if}
					</div>
				{/each}
				<p class="muted small" data-paid-views>{n(info.paidViews)} paid {info.paidViews === 1 ? 'view' : 'views'} · you're only charged when it stays on screen 2 seconds</p>
			</div>
		{/if}
		{#if info && !info.sabbath}<a class="camp" href={`/p/${post.id}/campaign`}>🎯 Targeted campaign — pick cities, needs &amp; offers →</a>{/if}
		{#each info?.campaigns ?? [] as c (c.id)}
			<div class="campaign" data-campaign={c.status}>
				<span>{c.targeting} · {c.reached}/{c.audience} reached · <b>{c.status}</b></span>
				{#if c.canCancel}
					<form method="POST" action={`${actionBase}?/cancelCampaign`} use:enhance={() => { busy = true; return done(); }}>
						<input type="hidden" name="campaignId" value={c.id} /><button class="link">Stop &amp; refund</button>
					</form>
				{/if}
			</div>
		{/each}
		<button type="button" class="close" onclick={() => onclose?.()}>Close</button>
	</div>
</div>

<style>
	.backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.35); display: flex; align-items: flex-end; justify-content: center; z-index: 50; }
	.sheet { width: min(480px, 100%); max-height: 88vh; overflow: auto; background: var(--panel, #fff); border-radius: 18px 18px 0 0; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
	.top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
	form { display: flex; flex-direction: column; gap: 6px; }
	.cap { font-size: 0.66rem; font-weight: 900; letter-spacing: 0.06em; color: var(--text-soft); }
	.chips { display: flex; gap: 6px; }
	.chip { flex: 1; padding: 6px 0; border-radius: 9px; border: 1px solid var(--border); background: transparent; font: 800 0.78rem var(--font); cursor: pointer; }
	.chip.on { background: #7c3aed; color: #fff; border-color: #7c3aed; }
	input { padding: 8px 10px; border-radius: 10px; border: 1px solid var(--border); font: 700 0.9rem var(--font); }
	.summary { background: #7c3aed0d; border-radius: 10px; padding: 8px 10px; }
	.summary p { margin: 2px 0; font-size: 0.76rem; line-height: 1.45; }
	.go { margin-top: 4px; padding: 10px; border: 0; border-radius: 12px; background: linear-gradient(135deg, #8b5cf6, #6d28d9); color: #fff; font: 900 0.88rem var(--font); cursor: pointer; }
	.go:disabled { opacity: 0.45; cursor: not-allowed; }
	.bad { color: #b91c1c; font-weight: 800; font-size: 0.8rem; margin: 0; }
	.tiers { border-top: 1px solid var(--border); padding-top: 8px; }
	.th { display: flex; justify-content: space-between; align-items: center; }
	.tier { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.8rem; padding: 4px 0; }
	.tier .muted { display: block; font-size: 0.7rem; }
	.link { background: none; border: 0; color: #b91c1c; font: 800 0.75rem var(--font); cursor: pointer; padding: 2px 4px; }
	.small { font-size: 0.72rem; margin: 4px 0 0; }
	.camp { font-weight: 800; font-size: 0.8rem; color: #7c3aed; text-decoration: none; padding: 6px 0; }
	.campaign { display: flex; justify-content: space-between; gap: 8px; font-size: 0.76rem; padding: 4px 0; border-top: 1px dashed var(--border); }
	.close { margin-top: 4px; padding: 8px; border-radius: 10px; border: 1px solid var(--border); background: transparent; font: 800 0.8rem var(--font); cursor: pointer; }
</style>
