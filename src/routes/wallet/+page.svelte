<script>
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { formatEntry, formatLarge, formatTruc } from '#lib/units.js';
	let { data, form } = $props();
	let token = $state(untrack(() => form?.token ?? data.token ?? 'TRUG'));
	let busy = $state(false);
	const key = () => (globalThis.crypto?.randomUUID?.() ?? String(Math.random()));
	let sendKey = $state(key());
	const tokenOpts = [['TRUG', 'TRUgv'], ['TRUT', 'TRUtyu'], ['TRUC', 'TRUcys']];
	const typeLabel = { send: 'Sent', love: 'Love', daily_grant: 'Daily grant', genesis: 'Genesis', withdrawal: 'Withdrawal to BNB', withdrawal_return: 'Withdrawal returned', deposit: 'Deposit from BNB', org_withdrawal: 'Withdrawal', project_backing: 'Project backing', pledge: 'Project pledge (paid outside the app)' };
	const title = (h) => (h.type === 'send' && BigInt(h.amount) > 0n ? 'Received' : typeLabel[h.type] || h.type);
	const note = (h) => (h.memo && !['Daily grant', 'Genesis'].includes(h.memo) && !h.memo.startsWith('Daily grants') ? h.memo : '');
	const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
</script>

{#snippet txLink(hash)}
	{#if data.chain?.explorerTx}<a class="mono" href={data.chain.explorerTx + hash} target="_blank" rel="noopener">{hash.slice(0, 10)}…</a>{:else}<span class="mono" title={hash}>{hash.slice(0, 10)}…</span>{/if}
{/snippet}

<svelte:head><title>Wallet · Kingdom Connect</title></svelte:head>

<h1>Wallet</h1>
<div class="bals">
	<div class="bal g" data-bal="TRUG"><span class="label">TRUg</span><strong>{formatEntry('TRUG', data.balances.TRUG)}</strong><span class="muted">{formatLarge('TRUG', data.balances.TRUG)}</span></div>
	<div class="bal t" data-bal="TRUT"><span class="label">TRUt</span><strong>{formatEntry('TRUT', data.balances.TRUT)}</strong><span class="muted">{formatLarge('TRUT', data.balances.TRUT)}</span></div>
	<div class="bal c" data-bal="TRUC"><span class="label">TRUc</span><strong>{formatEntry('TRUC', data.balances.TRUC)}</strong><span class="muted">{formatLarge('TRUC', data.balances.TRUC)}</span></div>
</div>
<p class="muted">Earned TRUgv from ads: {formatEntry('TRUG', data.balances.EARNED)}</p>

<form method="POST" action="?/send" class="card" use:enhance={() => { busy = true; return async ({ result, update }) => { await update({ reset: result.type === 'success' }); if (result.type === 'success') sendKey = key(); busy = false; }; }}>
	<h2>Send TRUcoin</h2>
	<input type="hidden" name="key" value={sendKey} />
	<div class="field">
		<label class="label" for="to">To</label>
		<input id="to" name="to" value={form?.to ?? data.to} placeholder="@name.tru" required autocomplete="off" />
	</div>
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
	<h2>History</h2>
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

<style>
	.bals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 6px; }
	.bal { border-radius: var(--radius); padding: 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	.bal strong { font-family: var(--mono); font-size: 0.95rem; overflow-wrap: anywhere; }
	.bal .muted { font-size: 0.72rem; overflow-wrap: anywhere; }
	.g { background: var(--gold-bg); } .g strong { color: var(--gold); }
	.t { background: var(--trut-bg); } .t strong { color: var(--trut); }
	.c { background: var(--truc-bg); } .c strong { color: var(--truc); }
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
