<script>
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { COIN_COLORS, CURRENCY_KEY, TOKEN_NAME, addressFor, formatEntry, formatLarge, formatTruc } from '#lib/units.js';
	import { txTitle } from '#lib/tx-labels.js';
	let { data, form } = $props();
	let token = $state(untrack(() => form?.token ?? data.token ?? 'TRUG'));
	let busy = $state(false);
	const key = () => (globalThis.crypto?.randomUUID?.() ?? String(Math.random()));
	let sendKey = $state(key());
	const tokenOpts = [['TRUG', 'TRUgv'], ['TRUT', 'TRUtyu'], ['TRUC', 'TRUcys']];
	const title = txTitle;
	let keyOpen = $state(false);
	let to = $state(untrack(() => form?.to ?? data.to));
	// A link like /wallet?to=marcus&token=TRUT fills the form in, also when it opens from inside the app
	$effect(() => { to = form?.to ?? data.to; if (data.token && !form) token = data.token; });
	/** Pick someone from the list: fill in To and move on to the amount */
	const pick = (r) => { to = `@${r.handle}.tru`; document.getElementById('amount')?.focus(); };
	const note = (h) => (h.memo && !['Daily grant', 'Genesis'].includes(h.memo) && !h.memo.startsWith('Daily grants') ? h.memo : '');
	const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
</script>

{#snippet txLink(hash)}
	{#if data.chain?.explorerTx}<a class="mono" href={data.chain.explorerTx + hash} target="_blank" rel="noopener">{hash.slice(0, 10)}…</a>{:else}<span class="mono" title={hash}>{hash.slice(0, 10)}…</span>{/if}
{/snippet}

<svelte:head><title>Wallet · Kingdom Connect</title></svelte:head>

<div class="head">
	<h1>Wallet</h1>
	<button class="btn small secondary" type="button" onclick={() => (keyOpen = true)} aria-haspopup="dialog">Currency key</button>
</div>
<div class="bals">
	{#each ['TRUG', 'TRUT', 'TRUC'] as t}
		<div class="bal" data-bal={t} data-coin-color={COIN_COLORS[t].name} style={`--coin:${COIN_COLORS[t].color};--coin-lt:${COIN_COLORS[t].light}`}>
			<span class="label">{TOKEN_NAME[t]}</span><strong>{formatEntry(t, data.balances[t])}</strong><span class="muted">{formatLarge(t, data.balances[t])}</span>
		</div>
	{/each}
</div>

<section class="card earned" data-earned={data.balances.EARNED}>
	<div>
		<strong>Earned TRUgv from ads: {formatEntry('TRUG', data.balances.EARNED)}</strong>
		<p class="muted">Ad earnings wait here until you deposit them into your TRUg wallet.</p>
	</div>
	{#if BigInt(data.balances.EARNED) > 0n}
		<form method="POST" action="?/deposit" use:enhance>
			<input type="hidden" name="key" value={`deposit-${data.balances.EARNED}-${data.history[0]?.seq ?? 0}`} />
			<button class="btn small">Deposit to my TRUg wallet</button>
		</form>
	{/if}
	{#if form?.action === 'deposit' && form?.deposited}<p class="ok" role="status">✓ Deposited {formatEntry('TRUG', form.deposited)} into your TRUg wallet</p>{/if}
	{#if form?.action === 'deposit' && form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
</section>

<section class="card address" aria-labelledby="addr-h">
	<h2 id="addr-h">Your wallet address</h2>
	<p class="mono addr" data-wallet-address>{data.address}</p>
	<p class="muted">Inside Kingdom Connect, share this address or @{data.user.handle}.tru — it takes TRUg, TRUt and TRUc. Apps outside Kingdom Connect need the address for the coin:</p>
	<dl class="forms">
		{#each ['TRUG', 'TRUT', 'TRUC'] as t}
			<dt style={`color:${COIN_COLORS[t].color}`}>{TOKEN_NAME[t]}</dt><dd class="mono" data-address-for={TOKEN_NAME[t]}>{addressFor(t, data.address)}</dd>
		{/each}
	</dl>
</section>

<form method="POST" action="?/send" class="card" id="send" aria-labelledby="send-h" use:enhance={() => { busy = true; return async ({ result, update }) => { await update({ reset: result.type === 'success' }); if (result.type === 'success') sendKey = key(); busy = false; }; }}>
	<h2 id="send-h">Send {TOKEN_NAME[token]}</h2>
	<input type="hidden" name="key" value={sendKey} />
	<div class="field">
		<label class="label" for="to">To</label>
		<input id="to" name="to" bind:value={to} placeholder="@name.tru or wallet address" required autocomplete="off" />
	</div>
	{#if data.recents.length}
		<div class="recents" role="group" aria-label="People you deal with most">
			{#each data.recents as r (r.type + r.id)}
				<button type="button" class="recent" data-recipient={r.handle} aria-pressed={to === `@${r.handle}.tru`} onclick={() => pick(r)}>
					<span class="r-icon" aria-hidden="true">{r.type === 'person' ? r.name.slice(0, 1) : r.type === 'church' ? '⛪' : '🏢'}</span>
					<span class="r-text"><strong>{r.name}</strong><span class="muted">@{r.handle}.tru</span></span>
				</button>
			{/each}
		</div>
	{/if}
	<div class="row" role="radiogroup" aria-label="Token" style="margin-bottom:10px">
		{#each tokenOpts as [k, l]}
			<button type="button" class="chip" role="radio" aria-checked={token === k} onclick={() => (token = k)}>{l}</button>
		{/each}
	</div>
	<input type="hidden" name="token" value={token} />
	<div class="field">
		<label class="label" for="amount">Amount ({tokenOpts.find((t) => t[0] === token)[1]}{token === 'TRUC' ? ', whole numbers' : ''})</label>
		<input id="amount" name="amount" inputmode={token === 'TRUT' ? 'decimal' : 'numeric'} value={form?.amount ?? ''} required />
	</div>
	<div class="field">
		<label class="label" for="memo">Note (optional)</label>
		<input id="memo" name="memo" maxlength="140" value={form?.memo ?? ''} />
	</div>
	{#if form?.action === 'send' && form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
	{#if form?.action === 'send' && form?.sent}<p class="ok" role="status">✓ Sent {form.sent}</p>{/if}
	<button class="btn block" disabled={busy}>Send</button>
</form>

{#if data.chain}
	<section class="card">
		<h2>TRUc on {data.chain.network}</h2>
		{#if !data.user.idVerified || !data.user.tradingOpen}
			<p class="muted">You're in credits mode. Withdrawing and depositing TRUc need a verified ID in a state where trading is open.</p>
		{:else}
			{#if data.chain.depositAddress}
				<span class="label">Your deposit address</span>
				<p class="mono addr">{data.chain.depositAddress}</p>
				<p class="muted">Send only TRUc on {data.chain.network} to this address.</p>
			{/if}
			{#if form?.action === 'quote' && form.quote}
				{@const q = form.quote}
				<div class="review" aria-label="Review withdrawal">
					<h3>Review withdrawal</h3>
					{#if form.notice}<p class="notice" role="status">{form.notice}</p>{/if}
					<dl>
						<dt>To</dt><dd class="mono addr">{q.toAddress}</dd>
						<dt>From your wallet</dt><dd data-quote="amount">{formatTruc(q.amount)}</dd>
						<dt>Network fee</dt><dd data-quote="fee">{formatTruc(q.fee)}</dd>
						<dt>Arrives</dt><dd data-quote="arrives"><strong>{formatTruc(q.arrives)}</strong></dd>
					</dl>
					<p class="muted">The network fee pays for sending on {data.chain.network} (BNB at {q.bnbUsd}, TRUc at {q.trucUsd}). It goes to the Jubilee Supply, and this price holds for 2 minutes.</p>
					<form method="POST" action="?/withdraw" use:enhance>
						<input type="hidden" name="quoteId" value={q.id} />
						<button class="btn block">Confirm withdrawal</button>
					</form>
					<a class="btn secondary block cancel" href="/wallet">Cancel</a>
				</div>
			{:else}
				<form method="POST" action="?/quote" use:enhance>
					<div class="field"><label class="label" for="address">Withdraw to address</label><input id="address" name="address" placeholder="0x…" value={form?.address ?? ''} required /></div>
					<div class="field"><label class="label" for="wamount">Amount (TRUcys)</label><input id="wamount" name="amount" inputmode="numeric" value={form?.amount ?? ''} required /></div>
					{#if form?.action === 'withdraw' && form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
					{#if form?.action === 'withdraw' && form?.status}<p class="ok" role="status">✓ Withdrawal {form.status === 'review' ? 'waiting for an admin’s review' : 'is on its way'}</p>{/if}
					<p class="muted">You'll see the network fee before anything is sent. It comes out of the amount.</p>
					<button class="btn block">Review withdrawal</button>
				</form>
			{/if}
		{/if}
		{#each data.chain.withdrawals as w}
			<p class="muted">
				{formatTruc(w.amount)}{#if w.fee !== '0'}{' '}<span>(fee {formatTruc(w.fee)})</span>{/if}
				→ <span class="mono">{w.toAddress.slice(0, 8)}…</span>
				· <strong>{w.status === 'sent' ? 'Sent' : w.status === 'failed' ? 'Failed — returned' : w.status === 'review' ? 'Waiting for review' : 'Pending'}</strong>
				{#if w.chainTx}· {@render txLink(w.chainTx)}{/if}
			</p>
		{/each}
	</section>
{/if}

<section class="card">
	<div class="head">
		<h2>History</h2>
		<span class="row">
			<a class="btn small secondary" href="/wallet/statement">🖨 Print statement</a>
			<a class="btn small secondary" href="/wallet/statement.csv" download>⬇ Download statement</a>
		</span>
	</div>
	{#each data.history as h (h.seq + h.token + h.amount)}
		<div class="tx" data-tx>
			<div>
				<strong>{title(h)}</strong>
				{#if note(h)}<div class="note">{note(h)}</div>{/if}
				{#if h.chainTx}<div class="muted">BNB transaction {@render txLink(h.chainTx)}</div>{/if}
				<div class="muted">{h.counterparty ? (BigInt(h.amount) < 0n ? 'to ' : 'from ') + h.counterparty : ''}{h.counterpartyHandle ? ` @${h.counterpartyHandle}.tru` : ''} · {when(h.at)}</div>
			</div>
			{#if h.external}
				<span class="amt out" data-external>${BigInt(h.amount.replace('-', '')).toLocaleString('en-US')} USD</span>
			{:else}
				<span class="amt" class:out={BigInt(h.amount) < 0n}>{BigInt(h.amount) > 0n ? '+' : ''}{formatEntry(h.token, h.amount)}</span>
			{/if}
		</div>
	{:else}
		<p class="muted">Nothing yet.</p>
	{/each}
</section>

{#if keyOpen}
	<div class="scrim" role="presentation" onclick={() => (keyOpen = false)}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="key-h" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && (keyOpen = false)}>
		<h2 id="key-h">Currency key</h2>
		<p class="muted">TRUcoin comes in three coins. Each has smaller units, the way a dollar has cents.</p>
		<ul class="key">
			{#each CURRENCY_KEY as u (u.sym)}
				<li data-unit={u.sym}>
					<span class="sym" style={`--coin:${COIN_COLORS[u.token].color}`}>{u.sym}</span>
					<span><strong>{u.full}</strong><span class="muted">1 {u.sym} = {u.value} · {u.note}</span></span>
				</li>
			{/each}
		</ul>
		<p class="muted">1 TRUg = 1,000,000 TRUgac · 1 TRUt = 1,000,000 TRUtyu · 1 TRUc = 1,000,000 TRUcyu</p>
		<button class="btn block" type="button" onclick={() => (keyOpen = false)}>Done</button>
	</div>
{/if}

<style>
	.head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
	.head h1, .head h2 { margin-bottom: 8px; }
	.bal { background: color-mix(in srgb, var(--coin) 9%, #fff); border-top: 3px solid var(--coin); }
	.bal .label { color: var(--coin); font-weight: 900; filter: brightness(0.8); }
	.bal strong { color: color-mix(in srgb, var(--coin) 70%, #000); }
	.earned { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
	.earned p { margin: 2px 0 0; font-size: 0.82rem; }
	.earned .ok, .earned .error { width: 100%; }
	.address h2 { margin-top: 0; }
	.forms { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 12px; margin: 6px 0 0; font-size: 0.82rem; }
	.forms dt { font-weight: 900; }
	.forms dd { margin: 0; overflow-wrap: anywhere; }
	.recents { display: flex; gap: 6px; overflow-x: auto; margin: -2px 0 10px; padding-bottom: 2px; }
	.recent { display: flex; align-items: center; gap: 6px; border: 1px solid var(--border); background: #fff; border-radius: 12px; padding: 6px 10px; cursor: pointer; text-align: left; flex: none; font: inherit; }
	.recent[aria-pressed='true'] { border-color: var(--teal); background: var(--teal-bg); }
	.r-icon { width: 28px; height: 28px; border-radius: 50%; background: var(--teal-bg); color: var(--teal-dk); display: inline-flex; align-items: center; justify-content: center; font-weight: 900; }
	.r-text { display: flex; flex-direction: column; font-size: 0.8rem; line-height: 1.2; }
	.scrim { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.35); z-index: 30; }
	.sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 31; max-width: 640px; margin: 0 auto; background: #fff; border-radius: 18px 18px 0 0; padding: 18px 18px calc(18px + env(safe-area-inset-bottom)); max-height: 85vh; overflow-y: auto; }
	.sheet h2 { margin-top: 0; }
	.key { list-style: none; padding: 0; margin: 8px 0; }
	.key li { display: flex; gap: 10px; align-items: flex-start; padding: 8px 0; border-bottom: 1px solid var(--border); }
	.key li > span:last-child { display: flex; flex-direction: column; font-size: 0.85rem; }
	.sym { font-family: var(--mono); font-weight: 800; font-size: 0.8rem; min-width: 68px; text-align: center; padding: 3px 8px; border-radius: 8px; color: color-mix(in srgb, var(--coin) 70%, #000); background: color-mix(in srgb, var(--coin) 12%, #fff); border: 1px solid color-mix(in srgb, var(--coin) 35%, #fff); }
	.bals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 6px; }
	.bal { border-radius: var(--radius); padding: 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	.bal strong { font-family: var(--mono); font-size: 0.95rem; overflow-wrap: anywhere; }
	.bal .muted { font-size: 0.72rem; overflow-wrap: anywhere; }
	.tx { display: flex; justify-content: space-between; gap: 10px; padding: 9px 0; border-top: 1px solid var(--border); }
	.note { font-size: 0.88rem; overflow-wrap: anywhere; }
	.review h3 { margin: 4px 0 8px; }
	.review dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 12px; margin: 0 0 10px; }
	.review dt { color: var(--text-md); }
	.review dd { margin: 0; font-family: var(--mono); text-align: right; overflow-wrap: anywhere; }
	.review .notice { background: var(--gold-bg); color: var(--gold); padding: 8px 10px; border-radius: 10px; font-weight: 700; }
	.cancel { margin-top: 8px; text-align: center; }
	.amt { font-family: var(--mono); font-weight: 700; color: #15803d; white-space: nowrap; }
	.amt.out { color: var(--red); }
	.addr { overflow-wrap: anywhere; background: var(--panel); padding: 8px 10px; border-radius: 10px; }
	@media (max-width: 420px) { .bals { grid-template-columns: 1fr; } }
</style>
