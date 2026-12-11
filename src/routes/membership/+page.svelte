<!-- ⭐ Kingdom Membership (file 14): Kingdom Free, Kingdom Pro and Kingdom Pro+, as in the prototype's dark window -->
<script>
	import { enhance } from '$app/forms';
	import { groupDigits, renewalTerms } from '#lib/units.js';
	let { data, form } = $props();
	let busy = $state(false);
	let agreed = $state(false);
	const m = $derived(data.membership);
	const isCurrent = (p) => (m ? m.plan === p.id : p.id === 'free');
	const submit = () => { busy = true; return async ({ update }) => { await update(); busy = false; }; };
</script>

<svelte:head><title>Kingdom Membership · Kingdom Connect</title></svelte:head>

<div class="crumbs">
	<a class="back" href="/me">← Me</a>
	<a class="back" href="/wallet">💰 Wallet</a>
</div>

<section class="panel" aria-labelledby="mem-h">
	<h1 id="mem-h">Kingdom Membership</h1>
	<p class="lead">Every plan grants TRUgv every day — even days you don't open the app.</p>

	{#if form?.message}<p class="ok" role="status">{form.message}{#if form.terms}<span class="terms-again">{form.terms}</span>{/if}</p>{/if}
	{#if form?.error}<p class="err" role="alert">⚠ {form.error}</p>{/if}
	{#if !data.connected}<p class="err" role="note">⚠ Card payments aren’t connected yet, so plans can’t be bought right now.</p>{/if}

	{#if m}
		<div class="active" data-membership={m.plan} data-cancelled={m.cancelled}>
			<div class="arow">
				<div>
					<strong>{m.plan === 'pro' ? '⭐⭐ Kingdom Pro+' : '⭐ Kingdom Pro'} — Active</strong>
					<span>{m.cancelled ? `Cancels ${m.periodEndText} — free after that` : `Renews ${m.periodEndText}`}</span>
				</div>
				{#if m.cancelled}<span class="pill red">CANCELLING</span>{/if}
			</div>
			{#if m.cancelled}
				<form method="POST" action="?/reactivate" use:enhance={submit}>
					<button class="react" disabled={busy}>Reactivate Subscription</button>
				</form>
			{/if}
		</div>
	{/if}

	<label class="consent">
		<input type="checkbox" bind:checked={agreed} />
		<span>I agree that a paid plan renews automatically each month at its price until I cancel.</span>
	</label>

	<div class="plans">
		{#each data.plans as p (p.id)}
			{@const cur = isCurrent(p)}
			<article class="plan {p.id}" class:cur aria-label={p.label} data-plan={p.id} data-daily={p.daily}>
				{#if cur}<span class="tag">{m?.cancelled ? 'CANCELLING' : 'CURRENT PLAN'}</span>{/if}
				<div class="phead">
					<h2>{p.label}</h2>
					<span class="price" data-price>{p.price}</span>
				</div>
				<ul>
					<li>✓ <span data-grant>{p.daily} TRUgv/day</span></li>
					{#each p.perks as perk}<li>✓ {perk}</li>{/each}
				</ul>
				{#if p.id !== 'free'}
					{#if m && !cur}
						<form method="POST" action="?/subscribe" use:enhance={submit}>
							<input type="hidden" name="plan" value={p.id} />
							<input type="hidden" name="consent" value={agreed ? 'yes' : ''} />
							<button class="buy {p.credit?.type === 'downgrade' ? 'down' : ''}" disabled={busy || !data.connected || !agreed}>
								{p.id === 'pro' ? 'Upgrade to Kingdom Pro+ ↑' : 'Switch to Kingdom Pro ↓'}
								{#if p.credit}<small>+{groupDigits(BigInt(p.credit.trugv))} TRUgv {p.credit.type === 'upgrade' ? 'credit' : 'paid out'} for {p.credit.days} remaining days</small>{/if}
							</button>
						</form>
					{:else if !m}
						<form method="POST" action="?/subscribe" use:enhance={submit}>
							<input type="hidden" name="plan" value={p.id} />
							<input type="hidden" name="consent" value={agreed ? 'yes' : ''} />
							<button class="buy" disabled={busy || !data.connected || !agreed}>Subscribe — {p.price}</button>
						</form>
					{:else if cur && !m.cancelled}
						<form method="POST" action="?/cancel" use:enhance={submit}>
							<button class="cancel" disabled={busy}>Cancel — keeps access until {m.periodEndText}</button>
						</form>
					{/if}
					{#if !cur}<p class="terms" data-renewal-terms>{renewalTerms(p)}</p>{/if}
				{/if}
			</article>
		{/each}
	</div>
</section>

<style>
	.crumbs { display: flex; gap: 8px; margin-bottom: 10px; }
	.back { padding: 6px 14px; border-radius: 99px; border: 1px solid var(--border); background: #fff; color: var(--text); text-decoration: none; font-weight: 800; font-size: 0.85rem; }
	.panel { background: linear-gradient(160deg, #26223f, #1d1a33); color: #fff; border-radius: 22px; padding: 20px; box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25); }
	h1 { margin: 0 0 4px; font-size: 1.25rem; }
	.lead { margin: 0 0 14px; color: rgba(255, 255, 255, 0.6); font-weight: 700; font-size: 0.85rem; }
	.ok { background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.4); color: #6ee7b7; border-radius: 12px; padding: 9px 12px; font-weight: 800; }
	.err { background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.4); color: #fca5a5; border-radius: 12px; padding: 9px 12px; font-weight: 800; font-size: 0.85rem; }
	.active { background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 14px; padding: 14px; margin-bottom: 14px; }
	.arow { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
	.arow strong { display: block; color: #6ee7b7; font-weight: 900; }
	.arow span { font-size: 0.75rem; color: rgba(255, 255, 255, 0.55); font-weight: 700; }
	.pill.red { background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 99px; padding: 2px 10px; font-size: 9px; font-weight: 900; color: #f87171; }
	.react { width: 100%; margin-top: 10px; padding: 9px; border: 1px solid #63c7c355; border-radius: 10px; background: #63c7c318; color: #63c7c3; font: 900 0.8rem var(--font); cursor: pointer; }
	.plans { display: flex; flex-direction: column; gap: 10px; }
	.plan { position: relative; border-radius: 16px; padding: 16px; background: rgba(230, 168, 23, 0.08); border: 1.5px solid rgba(230, 168, 23, 0.25); }
	.plan.free { background: rgba(99, 199, 195, 0.07); border-color: #63c7c333; }
	.plan.pro { border-color: rgba(230, 168, 23, 0.4); }
	.plan.cur.free { border-color: #63c7c3; }
	.plan.cur.basic { border-color: #f59e0b; }
	.plan.cur.pro { border-color: #e6a817; }
	.tag { position: absolute; top: -1px; right: 12px; border-radius: 0 0 8px 8px; padding: 2px 10px; font-weight: 900; font-size: 9px; letter-spacing: 0.5px; background: #63c7c3; }
	.basic .tag { background: #f59e0b; }
	.pro .tag { background: #e6a817; }
	.phead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
	h2 { margin: 0; font-size: 0.95rem; font-weight: 900; color: #fde68a; }
	.free h2 { color: #a5f3ef; }
	.price { font-family: 'Courier New', var(--mono); font-weight: 700; color: #f5c842; }
	.free .price { color: #63c7c3; }
	ul { list-style: none; margin: 0; padding: 0; font-size: 0.8rem; color: rgba(255, 255, 255, 0.65); font-weight: 700; line-height: 1.8; }
	.buy { width: 100%; margin-top: 12px; padding: 11px; border: none; border-radius: 10px; cursor: pointer; background: linear-gradient(135deg, #e6a817, #f5c842); color: #fff; font: 900 0.85rem var(--font); }
	.basic .buy { background: linear-gradient(135deg, #f59e0b, #fbbf24); }
	.buy.down { background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.4); color: #fbbf24; }
	.buy small { display: block; font-size: 0.68rem; font-weight: 700; opacity: 0.85; margin-top: 2px; }
	.buy:disabled, .cancel:disabled, .react:disabled { opacity: 0.45; cursor: default; }
	.consent { display: flex; gap: 9px; align-items: flex-start; margin: 0 0 12px; padding: 10px 12px; border-radius: 12px; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.14); font-size: 0.8rem; font-weight: 700; color: rgba(255, 255, 255, 0.8); cursor: pointer; }
	.consent input { flex: none; width: auto; margin: 2px 0 0; accent-color: #e6a817; }
	.consent span { flex: 1; }
	.terms { margin: 8px 0 0; font-size: 0.7rem; line-height: 1.45; color: rgba(255, 255, 255, 0.55); font-weight: 600; }
	.terms-again { display: block; margin-top: 4px; font-size: 0.75rem; font-weight: 700; color: rgba(255, 255, 255, 0.8); }
	.cancel { width: 100%; margin-top: 10px; padding: 9px; border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 10px; background: rgba(239, 68, 68, 0.08); color: #f87171; font: 800 0.8rem var(--font); cursor: pointer; }
</style>
