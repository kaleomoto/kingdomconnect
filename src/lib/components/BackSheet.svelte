<!--
  Back a project (file 05): give TRUgv, TRUtyu or TRUcys from the wallet you're paying from, straight to
  the owner's wallet; or, for a dollar goal, pledge dollars paid outside the app.
-->
<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { parseEntry, formatEntry, groupDigits, TRUGV_PER_USD } from '#lib/units.js';
	import { formatIn, unitAfter, giveChoices, UNIT_LABEL, UNIT_TOKEN, unitName, countsHint, alsoGiven } from '#lib/projects.js';
	let { post, onclose, ondone } = $props();

	const pr = $derived(post.project);
	const cur = $derived(pr.currency);
	const owner = $derived(post.authorName || 'the organizer');
	const preset = (u) => (u === 'usd' ? '25' : u === 'trucys' ? '10' : '1000');
	const presets = (u) => (u === 'usd' ? ['25', '50', '100', '250', '500'] : u === 'trucys' ? ['1', '5', '10', '50', '100'] : ['100', '500', '1000', '5000', '10000']);
	let unit = $state(post.project.currency === 'USD' ? 'usd' : 'trugv');
	let amount = $state(preset(post.project.currency === 'USD' ? 'usd' : 'trugv'));
	let promise = $state(false);
	let busy = $state(false);
	let error = $state('');
	const key = globalThis.crypto?.randomUUID?.() ?? String(Math.random());

	const spend = $derived(page.data.spend);
	const ownWallet = $derived(!!spend && spend.type !== 'person' && spend.id === post.authorId);
	const token = $derived(UNIT_TOKEN[unit]);
	const dollars = $derived(/^\d+$/.test(amount.replace(/,/g, '')) ? BigInt(amount.replace(/,/g, '')) : 0n);
	const base = $derived(unit === 'usd' ? dollars : (parseEntry(token, amount) ?? 0n));
	const balance = $derived(unit === 'usd' ? 0n : BigInt(spend?.balances?.[token] ?? '0'));
	const over = $derived(unit !== 'usd' && !ownWallet && base > balance);
	const canBack = $derived(unit !== 'usd' && base > 0n && !ownWallet && !over && !busy);
	const canPledge = $derived(unit === 'usd' && dollars > 0n && promise && !busy);

	function pick(u) { unit = u; amount = preset(u); promise = false; error = ''; }
	// TRUcys gifts are whole numbers: anything after a decimal point is dropped as it's typed
	function typed(e) {
		let v = e.currentTarget.value;
		if (unit === 'trucys') { v = v.split('.')[0].replace(/\D/g, ''); e.currentTarget.value = v; }
		amount = v;
	}
	const submit = () => { busy = true; error = ''; return async ({ result, update }) => {
		busy = false;
		if (result.type === 'success') { await update(); ondone?.(result.data.message); return; }
		if (result.type === 'failure') error = result.data?.error ?? 'Something went wrong — please try again';
		else await update();
	}; };
	function keydown(ev) { if (ev.key === 'Escape') onclose?.(); }
</script>

<svelte:window onkeydown={keydown} />
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim" onclick={onclose}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-labelledby={`back-${post.id}`}>
	<header>
		<h2 id={`back-${post.id}`}>🚀 Back “{pr.title}”</h2>
		<button type="button" class="x" aria-label="Close" onclick={onclose}>✕</button>
	</header>

	<div class="progress">
		<div class="line"><span class="mono">{formatIn(pr.raisedBase, cur)}{unitAfter(cur)} raised</span><span class="mono muted">{pr.pct.toFixed(1)}%</span></div>
		<div class="bar"><div style={`width:${pr.pct}%`}></div></div>
		<div class="line small"><span>{pr.backers} backer{pr.backers === 1 ? '' : 's'}</span><span>Goal: {formatIn(pr.goalBase, cur)}{unitAfter(cur)}</span></div>
		{#if BigInt(pr.remainingBase) > 0n}<p class="need">{formatIn(pr.remainingBase, cur)}{unitAfter(cur)} still needed</p>{/if}
		{#if pr.also.length}<p class="small muted">{alsoGiven(pr.also)}</p>{/if}
	</div>

	<span class="flabel" id={`give-${post.id}`}>GIVE WITH</span>
	<div class="chips" role="radiogroup" aria-label="Give with">
		{#each giveChoices(cur) as u (u)}
			<button type="button" class="pick" class:usd={u === 'usd'} role="radio" aria-checked={unit === u} onclick={() => pick(u)}>{UNIT_LABEL[u]}</button>
		{/each}
	</div>

	{#if unit === 'usd'}
		<form method="POST" action="/feed?/pledge" use:enhance={submit}>
			<input type="hidden" name="postId" value={post.id} />
			<label class="flabel" for={`amt-${post.id}`}>USD CONTRIBUTION AMOUNT</label>
			<input id={`amt-${post.id}`} name="dollars" inputmode="numeric" autocomplete="off" value={amount} oninput={(e) => { amount = e.currentTarget.value.replace(/[^\d,]/g, ''); e.currentTarget.value = amount; }} />
			{#if dollars > 0n}<p class="hint">Counts as {groupDigits(dollars * TRUGV_PER_USD)} TRUgv toward the goal ($1 = {TRUGV_PER_USD} TRUgv)</p>{/if}
			<div class="chips presets">
				{#each presets('usd') as p (p)}<button type="button" class="pick small usd" aria-pressed={amount === p} onclick={() => (amount = p)}>${p}</button>{/each}
			</div>
			<div class="pay">
				<strong>Payment Instructions</strong>
				<p>1. Send <b>${dollars.toString()} USD</b> to {owner} via Venmo, PayPal, Zelle, or your preferred method.<br />2. Tap “I've Paid” below — {owner.split(' ')[0]} will confirm and your contribution will be added to the project total.</p>
			</div>
			<label class="promise"><input type="checkbox" name="promise" bind:checked={promise} /> I will send ${dollars.toString()} USD to {owner}</label>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button class="go usd" disabled={!canPledge}>I've Paid — ${dollars.toString()} USD</button>
		</form>
	{:else}
		<form method="POST" action="/feed?/back" use:enhance={submit}>
			<input type="hidden" name="postId" value={post.id} />
			<input type="hidden" name="unit" value={unit} />
			<input type="hidden" name="key" value={key} />
			<p class="muted">Your gift goes straight to {owner}'s wallet and is tracked on this project.</p>
			<label class="flabel" for={`amt-${post.id}`} data-amount-label>{UNIT_LABEL[unit]} AMOUNT{unit === 'trucys' ? ' (WHOLE TRUCYS)' : ''}</label>
			<input id={`amt-${post.id}`} name="amount" inputmode={unit === 'trutyu' ? 'decimal' : 'numeric'} autocomplete="off" value={amount} oninput={typed} />
			<div class="chips presets">
				{#each presets(unit) as p (p)}<button type="button" class="pick small" aria-pressed={amount === p} onclick={() => (amount = p)}>{Number(p).toLocaleString('en-US')}</button>{/each}
			</div>
			{#if base > 0n}<p class="hint" data-counts>{countsHint(unit, base, cur, owner)}</p>{/if}
			{#if ownWallet}<p class="warn" role="alert">You're spending from {spend.name}'s own wallet — switch wallets in the header to back this project.</p>{/if}
			{#if over}<p class="error" role="alert">⚠ Insufficient {unitName(unit)} balance</p>{/if}
			<p class="small muted">{spend?.type === 'person' ? 'Your balance' : `${spend?.name} wallet`}: {formatEntry(token, balance)}</p>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button class="go" disabled={!canBack}>🚀 Back This Project — {base > 0n ? (unit === 'trutyu' ? formatEntry('TRUT', base) : `${groupDigits(base)} ${UNIT_LABEL[unit]}`) : `0 ${UNIT_LABEL[unit]}`}</button>
		</form>
	{/if}
</div>

<style>
	.scrim { position: fixed; inset: 0; background: #0006; z-index: 40; }
	.sheet { position: fixed; z-index: 41; left: 50%; bottom: 0; transform: translateX(-50%); width: min(560px, 100%); max-height: 88vh; overflow-y: auto; background: #fff; border-radius: 20px 20px 0 0; padding: 16px 16px calc(20px + env(safe-area-inset-bottom)); box-shadow: 0 -10px 40px #0003; }
	header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
	h2 { margin: 0; font-size: 1.05rem; color: #7c3aed; }
	.x { border: none; background: var(--panel); border-radius: 99px; width: 32px; height: 32px; cursor: pointer; font-weight: 900; flex-shrink: 0; }
	.progress { background: #f8f4ff; border-radius: 12px; padding: 10px 12px; margin: 12px 0; }
	.line { display: flex; justify-content: space-between; font-weight: 700; font-size: 0.8rem; color: #7c3aed; }
	.line.small { color: var(--text-soft); font-size: 0.72rem; margin-top: 4px; }
	.bar { background: #e0d7ff; border-radius: 99px; height: 10px; overflow: hidden; margin-top: 5px; }
	.bar div { height: 100%; background: linear-gradient(90deg, #7c3aed, #a78bfa); border-radius: 99px; }
	.need { margin: 6px 0 0; font-size: 0.75rem; font-weight: 800; color: #7c3aed; }
	.small { font-size: 0.72rem; font-weight: 700; margin: 4px 0 0; }
	.flabel { display: block; font-size: 0.7rem; font-weight: 900; letter-spacing: 0.04em; color: var(--text-soft); margin: 12px 0 6px; }
	.chips { display: flex; gap: 6px; flex-wrap: wrap; }
	.presets { margin: 8px 0 10px; }
	.pick { padding: 6px 14px; border-radius: 99px; border: 1.5px solid var(--border); background: #fff; font: 900 0.8rem var(--font); cursor: pointer; color: var(--text-md); }
	.pick.small { padding: 5px 12px; font-weight: 800; }
	.pick[aria-checked='true'], .pick[aria-pressed='true'] { border-color: #7c3aed; background: #f5f0ff; color: #7c3aed; }
	.pick.usd[aria-checked='true'], .pick.usd[aria-pressed='true'] { border-color: #22c55e; background: #f0fdf4; color: #16a34a; }
	.hint { font-size: 0.76rem; font-weight: 800; color: #7c3aed; margin: 0 0 8px; line-height: 1.45; }
	.warn { color: #c2410c; font-size: 0.76rem; font-weight: 800; margin: 0 0 8px; }
	.pay { background: #f0fdf4; border: 1px solid #22c55e33; border-radius: 14px; padding: 12px 14px; margin-bottom: 12px; font-size: 0.8rem; }
	.pay strong { color: #16a34a; }
	.pay p { margin: 6px 0 0; line-height: 1.6; color: var(--text-md); font-weight: 700; }
	.promise { display: flex; gap: 10px; align-items: center; background: var(--panel); border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 0.82rem; font-weight: 700; cursor: pointer; }
	.promise input { width: 20px; height: 20px; accent-color: #22c55e; margin: 0; }
	.go { width: 100%; margin-top: 10px; padding: 13px; border: none; border-radius: 12px; background: linear-gradient(135deg, #7c3aed, #a78bfa); color: #fff; font: 900 0.95rem var(--font); cursor: pointer; }
	.go.usd { background: linear-gradient(135deg, #22c55e, #16a34a); }
	.go:disabled { background: #f0ede8; color: var(--text-soft); cursor: default; }
</style>
