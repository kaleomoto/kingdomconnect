<!-- 💰 Wallet: My Wallets, laid out as in the prototype — the TRUg and Earned cards, the TRUt and TRUc cards,
     the currency key with each coin's circulation, and the history. Send opens a dark sheet (files 01, 13). -->
<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import {
		AD_EARN_DAILY_TRUGV, AD_EARN_HOURLY_ADS, COIN_COLORS, CURRENCY_KEY, TOKEN_NAME, addressFor,
		formatCoin, formatEntry, formatTruc, formatTrugac, formatTrutyu, formatUsd, groupDigits, TRUGV_PER_CENT
	} from '#lib/units.js';
	import { txTitle } from '#lib/tx-labels.js';
	let { data, form } = $props();

	// ── The Send sheet ──
	let token = $state(untrack(() => form?.token ?? data.token ?? 'TRUG'));
	let to = $state(untrack(() => form?.to ?? data.to));
	const startsOpen = () => !!(data.to || data.token || form?.action === 'send' || page.url.hash === '#send');
	let sendOpen = $state(untrack(startsOpen));
	// A link like /wallet?to=marcus&token=TRUT fills the sheet in and opens it, also from inside the app
	$effect(() => {
		to = form?.to ?? data.to;
		if (data.token && !form) token = data.token;
		if (data.to || data.token || form?.action === 'send') sendOpen = true;
	});
	let busy = $state(false);
	const key = () => (globalThis.crypto?.randomUUID?.() ?? String(Math.random()));
	let sendKey = $state(key());
	const tokenOpts = [['TRUG', 'TRUgv'], ['TRUT', 'TRUtyu'], ['TRUC', 'TRUcys']];
	const openSend = (t) => { token = t; sendOpen = true; };
	const pick = (r) => { to = `@${r.handle}.tru`; document.getElementById('amount')?.focus(); };
	const focusOnOpen = (node) => { node.querySelector(to ? '#amount' : '#to')?.focus(); };

	// ── The Buy TRUgac sheet (file 14) ──
	let buyOpen = $state(untrack(() => data.buy.open || form?.action === 'buy' && !!form?.error));
	let usd = $state(untrack(() => form?.usd ?? ''));
	let buying = $state(false);
	/** Whole cents from what's typed, or 0 */
	const centsOf = (v) => { const m = String(v).replace(/[$,\s]/g, '').match(/^(\d+)(?:\.(\d{1,2}))?$/); return m ? BigInt(m[1]) * 100n + BigInt((m[2] || '').padEnd(2, '0') || '0') : 0n; };
	const buyTrugv = $derived(centsOf(usd) * TRUGV_PER_CENT);
	const buyUsd = $derived(Number(centsOf(usd)) / 100);
	const overLimit = $derived(data.buy.leftUsd != null && buyUsd > data.buy.leftUsd + 1e-9);
	const bought = $derived(form?.action === 'buy' && form?.bought ? form.bought : null);

	// ── The Jubilee Supply exchange (file 15): whole TRUtyu in, TRUcys minted one for one ──
	let exOpen = $state(untrack(() => form?.action === 'exchange' && !!form?.error));
	let exAmt = $state(untrack(() => form?.trutyu ?? ''));
	let exSure = $state(false);
	let exBusy = $state(false);
	let exKey = $state(key());
	const exN = $derived.by(() => { const v = String(exAmt).replace(/[,\s]/g, ''); return /^\d+$/.test(v) ? BigInt(v) : 0n; });
	const myTrutyu = $derived(BigInt(data.balances.TRUT) / 1_000_000n);
	const exLeft = $derived(BigInt(data.truc.left));
	const exShort = $derived(exN > myTrutyu);
	const exFull = $derived(exLeft === 0n);
	const exOver = $derived(!exFull && exN > exLeft);
	const exMint = $derived(exN < exLeft ? exN : exLeft);
	const exDone = $derived(form?.action === 'exchange' && form?.done ? form.done : null);
	const trucPct = $derived(Number((BigInt(data.truc.minted) * 100_000_000n) / BigInt(data.truc.cap)) / 1_000_000);

	// ── Separate wallets (file 15): export a new one, connect one with its key, fund it, send from it ──
	let exportOpen = $state(untrack(() => form?.action === 'export'));
	let exportStep = $state(untrack(() => (form?.action === 'export' ? 'password' : 'intro')));
	let connectOpen = $state(untrack(() => form?.action === 'connect'));
	let fundFor = $state(untrack(() => (form?.action === 'fund' && form?.error ? form.wallet : null)));
	let fundToken = $state(untrack(() => (form?.action === 'fund' ? form.token : 'TRUG')));
	let fundAmt = $state('');
	let fundKey = $state(key());
	let copied = $state(false);
	let sendFrom = $state(untrack(() => form?.from ?? ''));
	const fromWallet = $derived(data.wallets.find((w) => w.id === sendFrom) ?? null);
	const exported = $derived(form?.action === 'export' && form?.key ? form : null);
	/** What's typed in the Fund form, in the token's smallest unit (TRUtyu typed, TRUtys counted) */
	const fundUnits = $derived.by(() => {
		const v = String(fundAmt).replace(/[,\s]/g, '');
		if (!/^\d+(\.\d+)?$/.test(v)) return 0n;
		if (fundToken !== 'TRUT') return /^\d+$/.test(v) ? BigInt(v) : 0n;
		const [w, d = ''] = v.split('.');
		return d.length > 6 ? 0n : BigInt(w) * 1_000_000n + BigInt(d.padEnd(6, '0'));
	});
	const fundShort = $derived(fundUnits > BigInt(data.balances[fundToken]));
	const copyKey = async (k) => { try { await navigator.clipboard.writeText(k); copied = true; } catch { copied = false; } };

	// ── Figures ──
	const credits = $derived(!data.user.idVerified || !data.user.tradingOpen);
	const earnedPct = $derived(Math.min(100, Number((BigInt(data.adsToday.today) * 1000n) / AD_EARN_DAILY_TRUGV) / 10));
	const CIRC = [
		['TRUG', 'TRUg · Giftable (Magenta)', 'TRUgv', 'Cap: 21 Trillion TRUg'],
		['TRUT', 'TRUt · Time (Cyan)', 'TRUtys', 'Cap: 21 Quadrillion TRUt'],
		['TRUC', 'TRUc · Covenant (Yellow)', 'TRUcys', 'Cap: 21 Million TRUc']
	];
	const pctText = (p) => (p < 0.000001 ? '< 0.000001' : p.toFixed(6));
	const note = (h) => (h.memo && !['Daily grant', 'Genesis'].includes(h.memo) && !h.memo.startsWith('Daily grants') && h.memo !== txTitle(h) ? h.memo : '');
	const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
	const ICON = { jubilee_exchange: '🔄', send: '↗', love: '♥', daily_grant: '🎁', earned_deposit: '📺', ad_earnings: '📺', project_backing: '🚀', pledge: '🚀', deposit: '⬇', withdrawal: '⬆', withdrawal_return: '↩', org_withdrawal: '⬆' };
	const SYSTEM_TX = ['daily_grant', 'genesis', 'ad_earnings', 'earned_deposit', 'test_setup', 'jubilee_exchange'];
	const icon = (h) => (h.type === 'send' && BigInt(h.amount) > 0n ? '↘' : ICON[h.type] || '•');
	const grantTitle = (h) => (h.type === 'daily_grant' ? `${{ free: 'Kingdom Free', basic: 'Kingdom Pro', pro: 'Kingdom Pro+' }[data.user.plan] || 'Kingdom'} — ${h.memo?.startsWith('Daily grants') ? h.memo.toLowerCase() : 'daily grant'}` : txTitle(h));
</script>

{#snippet coin(t, size = 16)}
	<svg class="coin" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
		<circle cx="8" cy="8" r="8" fill={COIN_COLORS[t].color} />
		<path d="M4.6 5.2h6.8M8 5.2v6.2M5.9 7.6h4.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none" />
	</svg>
{/snippet}

{#snippet txLink(hash)}
	{#if data.chain?.explorerTx}<a class="mono" href={data.chain.explorerTx + hash} target="_blank" rel="noopener">{hash.slice(0, 10)}…</a>{:else}<span class="mono" title={hash}>{hash.slice(0, 10)}…</span>{/if}
{/snippet}

<svelte:head><title>Wallet · Kingdom Connect</title></svelte:head>

<div class="crumbs">
	<a class="back" href="/me">← Me</a>
	<span class="crumb"><span aria-hidden="true">💰</span> Wallet</span>
</div>
<h1>My Wallets</h1>
{#if bought}<p class="toast" role="status">✅ Bought {bought} TRUgac</p>{/if}
<a class="plans" href="/membership">{#if data.user.plan === 'pro'}⭐⭐ Kingdom Pro+{:else if data.user.plan === 'basic'}⭐ Kingdom Pro{:else}⭐ Kingdom Membership{/if} <span aria-hidden="true">→</span></a>

<figure class="verse">
	<blockquote>“Let each man give according as he has determined in his heart; not grudgingly, or under compulsion; for God loves a cheerful giver.”</blockquote>
	<figcaption>2 Corinthians 9:7 <span>(WEB)</span></figcaption>
</figure>

{#if credits}
	<section class="card credits" data-credits-mode={data.access.reason}>
		<span class="lock" aria-hidden="true">🔒</span>
		<div>
			<strong>Credits mode{data.access.reason === 'unverified' ? ' · ID not verified' : ` · ${data.access.where}`}</strong>
			<p data-credits-message>{data.access.message}</p>
			<a class="verify" href={data.access.reason === 'unverified' ? '/account/verify' : '/account/verify?again'}>{data.access.reason === 'unverified' ? 'Verify ID' : 'Moved? Verify again'}</a>
		</div>
	</section>
{:else}
	<p class="trading-on" role="status" aria-label="Trading access">✅ Trading on · ID verified in {data.access.where}</p>
{/if}

<div class="row-g">
	<section class="wcard trug" data-bal="TRUG" data-entry={formatEntry('TRUG', data.balances.TRUG)} data-coin-color={COIN_COLORS.TRUG.name} aria-label="TRUg wallet">
		<span class="glow" aria-hidden="true"></span>
		<div class="wtitle">{@render coin('TRUG')}<span class="wl">TRUg WALLET</span>{#if data.user.plan !== 'free'}<span class="pro">PRO</span>{/if}</div>
		<div class="big"><span data-coin-amount>{formatCoin(data.balances.TRUG)}</span> <span class="unit">TRUg</span></div>
		<div class="subs">
			<div><span class="k">TRUgac</span><span class="v hi">{formatTrugac(data.balances.TRUG)}</span></div>
			<div><span class="k">TRUgv</span><span class="v" data-trugv>{groupDigits(BigInt(data.balances.TRUG))}</span></div>
		</div>
		<div class="acts">
			<button type="button" class="wbtn ghost" aria-label="Send TRUg" onclick={() => openSend('TRUG')}>Send</button>
			<button type="button" class="wbtn gold" onclick={() => { usd = ''; buyOpen = true; }}>Buy TRUgac</button>
		</div>
	</section>

	<section class="wcard earned" data-earned={data.balances.EARNED} aria-label="Earned TRUgv">
		<div class="wtitle"><span aria-hidden="true">📺</span><span class="wl">EARNED</span></div>
		<div class="big e"><span data-earned-balance>{groupDigits(BigInt(data.balances.EARNED))}</span> <span class="unit">TRUgv</span></div>
		<div class="bar" aria-hidden="true"><span style={`width:${earnedPct}%`}></span></div>
		<div class="small">Today {groupDigits(BigInt(data.adsToday.today))} / {groupDigits(AD_EARN_DAILY_TRUGV)}</div>
		<div class="small dim">{data.adsToday.hour} / {AD_EARN_HOURLY_ADS} ads this hour</div>
		<span class="grow"></span>
		{#if BigInt(data.balances.EARNED) > 0n}
			<form method="POST" action="?/deposit" use:enhance>
				<input type="hidden" name="key" value={`deposit-${data.balances.EARNED}-${data.history[0]?.seq ?? 0}`} />
				<button class="wbtn violet">Deposit to my TRUg wallet</button>
			</form>
		{/if}
	</section>
</div>
{#if form?.action === 'deposit' && form?.deposited}<p class="ok" role="status">✓ Deposited {formatEntry('TRUG', form.deposited)} into your TRUg wallet</p>{/if}
{#if form?.action === 'deposit' && form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
<p class="explain">📺 Earned TRUgv is paid by the Jubilee Supply when you view boosted posts for 2 seconds: 50% of the ad’s bid (rounded up), for up to {AD_EARN_HOURLY_ADS} ads an hour and {groupDigits(AD_EARN_DAILY_TRUGV)} TRUgv a day. Advertisers pay the Jubilee Supply, never you, so they can’t see who earned from their ads. It can only be deposited into your TRUg wallet, where you can send it and love with it.</p>

<div class="row-tc">
	<section class="wcard trut" data-bal="TRUT" data-entry={formatEntry('TRUT', data.balances.TRUT)} data-coin-color={COIN_COLORS.TRUT.name} aria-label="TRUt wallet">
		<div class="wtitle">{@render coin('TRUT', 14)}<span class="wl">TRUt WALLET</span></div>
		<div class="mid"><span data-coin-amount>{formatCoin(data.balances.TRUT)}</span> <span class="unit">TRUt</span></div>
		<div class="tiny">{formatTrutyu(data.balances.TRUT)} TRUtyu</div>
		<div class="tacts">
			<button type="button" class="wbtn cyan" aria-label="Send TRUt" onclick={() => openSend('TRUT')}>Send</button>
			<button type="button" class="wbtn exch" onclick={() => { exAmt = ''; exSure = false; exOpen = true; }}>🏦 Exchange</button>
		</div>
	</section>
	<section class="wcard truc" data-bal="TRUC" data-entry={formatEntry('TRUC', data.balances.TRUC)} data-coin-color={COIN_COLORS.TRUC.name} aria-label="TRUc wallet">
		<div class="wtitle">{@render coin('TRUC', 14)}<span class="wl">TRUc WALLET</span></div>
		<div class="mid"><span data-coin-amount>{formatCoin(data.balances.TRUC)}</span> <span class="unit">TRUc</span></div>
		<div class="tiny">{groupDigits(BigInt(data.balances.TRUC))} TRUcys</div>
		<div class="chainname">TRUc COVENANT CHAIN</div>
		<button type="button" class="wbtn yellow" aria-label="Send TRUc" onclick={() => openSend('TRUC')}>Send</button>
	</section>
</div>

{#if exDone}<p class="toast" class:warn={form?.capped} role="status">{exDone}</p>{/if}

<section class="card cold" aria-labelledby="cold-h" data-connected-wallets>
	<div class="cold-head">
		<h2 id="cold-h" class="caps">Connected Wallets</h2>
		<div class="cold-btns">
			<button type="button" class="cbtn" onclick={() => (connectOpen = true)}>🔗 Connect Wallet</button>
			<button type="button" class="cbtn dark" onclick={() => { exportStep = 'intro'; exportOpen = true; }}>Export Wallet</button>
		</div>
	</div>
	{#each data.wallets as w (w.id)}
		<article class="cw" aria-label={w.name} data-cold={w.address}>
			<div class="cw-top">
				<span aria-hidden="true">🔐</span><strong>{w.name}</strong><span class="live">● Live</span>
				<span class="mono cw-addr" title="Wallet address">{w.address}</span>
			</div>
			<dl class="cw-bal">
				<div><dt>TRUgv</dt><dd data-cold-bal="TRUG">{groupDigits(BigInt(w.balances.TRUG))}</dd></div>
				<div><dt>TRUtyu</dt><dd data-cold-bal="TRUT">{formatTrutyu(w.balances.TRUT)}</dd></div>
				<div><dt>TRUcys</dt><dd data-cold-bal="TRUC">{groupDigits(BigInt(w.balances.TRUC))}</dd></div>
			</dl>
			<div class="cw-acts">
				<button type="button" class="cbtn" aria-expanded={fundFor === w.id} onclick={() => { fundFor = fundFor === w.id ? null : w.id; fundAmt = ''; }}>Fund</button>
				<button type="button" class="cbtn" onclick={() => { sendFrom = w.id; sendOpen = true; }}>Send</button>
				<form method="POST" action="?/sendHome" use:enhance><input type="hidden" name="wallet" value={w.id} /><button class="cbtn">Send all to My Wallet</button></form>
				<form method="POST" action="?/disconnect" use:enhance={() => async ({ update }) => { if (sendFrom === w.id) sendFrom = ''; await update(); }}><input type="hidden" name="wallet" value={w.id} /><button class="cbtn quiet">Disconnect</button></form>
			</div>
			{#if fundFor === w.id}
				<form class="fund" method="POST" action="?/fund" aria-label={`Fund ${w.name}`} use:enhance={() => async ({ result, update }) => { await update(); if (result.type === 'success') { fundFor = null; fundKey = key(); } }}>
					<h3>Fund {w.name}</h3>
					<input type="hidden" name="wallet" value={w.id} />
					<input type="hidden" name="key" value={fundKey} />
					<input type="hidden" name="token" value={fundToken} />
					<span class="label">Currency</span>
					<div class="chips" role="radiogroup" aria-label="Currency">
						{#each tokenOpts as [k, l]}<button type="button" role="radio" class="chip" aria-checked={fundToken === k} onclick={() => (fundToken = k)}>{l}</button>{/each}
					</div>
					<label class="label" for={`fund-${w.id}`}>Amount ({tokenOpts.find((t) => t[0] === fundToken)[1]}) from My Wallet</label>
					<input id={`fund-${w.id}`} name="amount" inputmode={fundToken === 'TRUT' ? 'decimal' : 'numeric'} bind:value={fundAmt} required />
					{#if fundShort}<p class="error" role="alert">Insufficient balance in main wallet</p>{/if}
					{#if form?.action === 'fund' && form?.error && form.wallet === w.id}<p class="error" role="alert">⚠ {form.error}</p>{/if}
					<button class="btn block" disabled={fundShort || fundUnits === 0n}>Fund {w.name}</button>
				</form>
			{/if}
			{#if form?.action === 'fund' && form?.funded && form.wallet === w.id}<p class="ok" role="status">✓ Moved {form.funded} into {w.name}</p>{/if}
			{#if form?.action === 'home' && form?.home && form.wallet === w.id}<p class="ok" role="status">✓ Moved everything to My Wallet</p>{/if}
			{#if form?.action === 'home' && form?.error && form.wallet === w.id}<p class="error" role="alert">⚠ {form.error}</p>{/if}
		</article>
	{:else}
		<p class="muted small">Keep savings apart from your everyday wallet: export a separate wallet protected by a private key and password, or connect one you already have. Only wallets you connect show here.</p>
	{/each}
</section>

<section class="card proof" aria-labelledby="proof-h" data-ledger-proof>
	<h2 id="proof-h" class="caps">🔏 Ledger proof</h2>
	<p class="muted small">Every transaction is chained to the one before it, so anyone can check that no balance or history was changed.</p>
	{#if data.ledgerHead}<p class="muted small mono">Ledger head #{Number(data.ledgerHead.seq).toLocaleString('en-US')} {data.ledgerHead.hash.slice(0, 10)}…</p>{/if}
	<form method="POST" action="?/verifyLedger" use:enhance={() => async ({ update }) => update({ reset: false, invalidateAll: false })}>
		<button class="btn secondary" disabled={!data.ledgerHead}>Verify ledger</button>
		{#if form?.action === 'proof'}<span class="proof-result" class:bad={form.broken} role="status" data-proof-result={form.broken ? 'broken' : 'ok'}>{form.proof}</span>{/if}
	</form>
</section>

<section class="card address" aria-labelledby="addr-h">
	<h2 id="addr-h" class="caps">Your wallet address</h2>
	<p class="mono addr" data-wallet-address>{data.address}</p>
	<p class="muted small">Inside Kingdom Connect, share this address or @{data.user.handle}.tru — it takes TRUg, TRUt and TRUc. Apps outside Kingdom Connect need the address for the coin:</p>
	<dl class="forms">
		{#each ['TRUG', 'TRUT', 'TRUC'] as t}
			<dt>{@render coin(t, 12)} {TOKEN_NAME[t]}</dt><dd class="mono" data-address-for={TOKEN_NAME[t]}>{addressFor(t, data.address)}</dd>
		{/each}
	</dl>
</section>

{#if data.chain}
	<section class="card">
		<h2 class="caps">TRUc on {data.chain.network}</h2>
		{#if credits}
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

<section class="card key" aria-labelledby="key-h" data-currency-key>
	<h2 id="key-h" class="caps">Currency key</h2>
	<ul>
		{#each CURRENCY_KEY as u (u.sym)}
			<li data-unit={u.sym}>
				<span class="sym" class:lt={['TRUgv', 'TRUtys', 'TRUcyu'].includes(u.sym)} style={`--c:${COIN_COLORS[u.token].color};--l:${COIN_COLORS[u.token].light}`}>{u.sym}</span>
				<span class="def"><strong>{u.full}</strong><span class="mono" title={u.note}>1 {u.sym} = {u.value}</span></span>
			</li>
		{/each}
	</ul>
	{#each CIRC as [t, label, unit, cap]}
		{@const c = data.circulation[t]}
		<div class="circ" data-circulation={t} style={`--c:${COIN_COLORS[t].color};--l:${COIN_COLORS[t].light}`}>
			<div class="ch"><strong>{label}</strong><span class="mono pct">{pctText(c.pct)}% circulating</span></div>
			<div class="track"><span style={`width:${Math.max(c.pct, c.pct > 0 ? 0.3 : 0)}%`}></span></div>
			<div class="ch"><span class="mono tiny-dark">{groupDigits(BigInt(c.minted))} {unit} minted</span><span class="capt">{cap}</span></div>
		</div>
	{/each}
</section>

<h2 class="hist-h">📋 Transaction History</h2>
<div class="hist">
	{#each data.history as h (h.seq + h.token + h.amount)}
		<div class="tx" data-tx>
			<span class="ticon" aria-hidden="true">{icon(h)}</span>
			<div class="tbody">
				<strong>{grantTitle(h)}</strong>
				{#if h.counterpartyHandle}<div class="mono who">{BigInt(h.amount) < 0n ? 'to' : 'from'} @{h.counterpartyHandle}.tru</div>{:else if h.counterparty && !SYSTEM_TX.includes(h.type)}<div class="who">{BigInt(h.amount) < 0n ? 'to' : 'from'} {h.counterparty}</div>{/if}
				{#if note(h)}<div class="note">{note(h)}</div>{/if}
				{#if h.chainTx}<div class="muted">BNB transaction {@render txLink(h.chainTx)}</div>{/if}
				<div class="date">{when(h.at)}</div>
			</div>
			{#if h.external}
				<span class="amt out" data-external>${BigInt(h.amount.replace('-', '')).toLocaleString('en-US')} USD</span>
			{:else}
				<span class="amt" class:out={BigInt(h.amount) < 0n}>{BigInt(h.amount) > 0n ? '+' : ''}{formatEntry(h.token, h.amount)}</span>
			{/if}
		</div>
	{:else}
		<p class="muted none">No transactions yet</p>
	{/each}
</div>
<div class="stmt">
	<a class="sbtn" href="/wallet/statement">🖨️ Print statement</a>
	<a class="sbtn teal" href="/wallet/statement.csv" download>⬇️ Download statement</a>
</div>

{#if sendOpen}
	<div class="scrim" role="presentation" onclick={() => (sendOpen = false)}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="send-h" tabindex="-1" use:focusOnOpen
		onkeydown={(e) => e.key === 'Escape' && (sendOpen = false)}>
		<form method="POST" action="?/send" id="send" aria-labelledby="send-h" use:enhance={() => { busy = true; return async ({ result, update }) => { await update({ reset: result.type === 'success' }); if (result.type === 'success') sendKey = key(); busy = false; }; }}>
			<div class="sh-head">
				<h2 id="send-h"><span aria-hidden="true">↗</span> Send {TOKEN_NAME[token]}</h2>
				<button type="button" class="x" aria-label="Close" onclick={() => (sendOpen = false)}>×</button>
			</div>
			<span class="cap">Send from</span>
			<div class="fromchips" role="radiogroup" aria-label="Send from">
				<button type="button" class="u" role="radio" style="--c:#5eead4" aria-checked={!fromWallet} onclick={() => (sendFrom = '')}>My Wallet</button>
				{#each data.wallets as w (w.id)}
					<button type="button" class="u" role="radio" style="--c:#5eead4" aria-checked={fromWallet?.id === w.id} onclick={() => (sendFrom = w.id)}>🔐 {w.name}</button>
				{/each}
			</div>
			<input type="hidden" name="from" value={fromWallet?.id ?? ''} />
			<p class="from">Paying from <strong>{fromWallet ? fromWallet.name : 'My Wallet'}</strong></p>
			<input type="hidden" name="key" value={sendKey} />
			<label class="cap" for="to">To</label>
			<input id="to" name="to" class="din" bind:value={to} placeholder="Search name, @username.tru, or wallet address" required autocomplete="off" />
			{#if data.recents.length}
				<div class="recents" role="group" aria-label="People you deal with most">
					{#each data.recents as r (r.type + r.id)}
						<button type="button" class="recent" data-recipient={r.handle} aria-pressed={to === `@${r.handle}.tru`} onclick={() => pick(r)}>
							<Avatar name={r.name} size={34} kind={r.type} pic={r.photo} />
							<span class="r-text">
								<strong>{r.name}{#if r.type !== 'person'} <span class="kind {r.type}">{r.type === 'church' ? 'CHURCH' : 'BUSINESS'}</span>{/if}</strong>
								<span class="mono">@{r.handle}.tru{#if r.address}<span class="addr2"> · {r.address}</span>{/if}</span>
							</span>
							{#if to === `@${r.handle}.tru`}<span class="tick" aria-hidden="true">✓</span>{/if}
						</button>
					{/each}
				</div>
			{/if}
			<label class="cap" for="amount">Amount <span class="nocase">({tokenOpts.find((t) => t[0] === token)[1]}{token === 'TRUC' ? ', whole numbers' : ''})</span></label>
			<div class="amtrow">
				<input id="amount" name="amount" class="din" inputmode={token === 'TRUT' ? 'decimal' : 'numeric'} value={form?.amount ?? ''} required />
				<div class="units" role="radiogroup" aria-label="Token">
					{#each tokenOpts as [k, l]}
						<button type="button" class="u" role="radio" aria-checked={token === k} style={`--c:${COIN_COLORS[k].light}`} onclick={() => (token = k)}>{l}</button>
					{/each}
				</div>
			</div>
			<input type="hidden" name="token" value={token} />
			<label class="cap" for="memo">Note (optional)</label>
			<input id="memo" name="memo" class="din" maxlength="140" value={form?.memo ?? ''} />
			{#if form?.action === 'send' && form?.error}<p class="derr" role="alert">⚠ {form.error}</p>{/if}
			{#if form?.action === 'send' && form?.sent}<p class="dok" role="status">✓ Sent {form.sent}</p>{/if}
			<button class="go" disabled={busy}>Send<span aria-hidden="true">&nbsp;→</span></button>
		</form>
	</div>
{/if}

{#if buyOpen}
	<div class="scrim" role="presentation" onclick={() => (buyOpen = false)}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="buy-h" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && (buyOpen = false)}>
		<form method="POST" action="?/buy" id="buy" aria-labelledby="buy-h" use:enhance={() => { buying = true; return async ({ result, update }) => { await update(); if (result.type === 'success') buyOpen = false; buying = false; }; }}>
			<div class="sh-head">
				<h2 id="buy-h">Buy TRUgac</h2>
				<button type="button" class="x" aria-label="Close" onclick={() => (buyOpen = false)}>×</button>
			</div>
			<p class="from">TRUgac = giftable ad credits · $2,000 = 1 TRUgac · $1 = 0.0005 TRUgac · Any amount welcome — fractional TRUgac fully supported.</p>
			{#if data.buy.dailyUsd != null}
				<p class="limit" class:over={overLimit} role="note" data-daily-limit={data.buy.dailyUsd} data-left={data.buy.leftUsd}>🔒 Credits mode: up to {formatUsd(data.buy.dailyUsd)} of TRUgac a day · {formatUsd(data.buy.leftUsd)} left today. Credits stay in the app and can't be cashed out.</p>
			{/if}
			<div class="quick" role="group" aria-label="Quick amounts">
				{#each data.buy.quick as q}
					<button type="button" class="u" aria-pressed={usd === String(q)} style="--c:#fde68a" onclick={() => (usd = String(q))}>${q.toLocaleString('en-US')}</button>
				{/each}
			</div>
			<label class="cap" for="usd">Custom USD amount</label>
			<input id="usd" name="usd" class="din" inputmode="decimal" placeholder="e.g. 2500" bind:value={usd} required />
			{#if buyTrugv > 0n && !overLimit}
				<div class="get" data-buy-preview>
					<div><span class="k">YOU GET</span><span class="g">{formatTrugac(buyTrugv)} TRUgac</span><span class="k">{groupDigits(buyTrugv)} TRUgv</span></div>
					<div><span class="k">YOU PAY</span><span class="g">{formatUsd(buyUsd)} USD</span></div>
				</div>
			{/if}
			{#if !data.buy.connected}<p class="derr" role="note">⚠ Card payments aren’t connected yet, so nothing can be bought right now.</p>{/if}
			{#if form?.action === 'buy' && form?.error}<p class="derr" role="alert">{form.error.startsWith('⚠') ? form.error : `⚠ ${form.error}`}</p>{/if}
			<button class="go gold" disabled={buying || !data.buy.connected || buyTrugv === 0n}>
				{#if overLimit}Over today's limit — {formatUsd(data.buy.leftUsd)} left{:else if buyTrugv > 0n}Buy {formatTrugac(buyTrugv)} TRUgac — {formatUsd(buyUsd)} USD{:else}Enter an amount to continue{/if}
			</button>
		</form>
	</div>
{/if}

{#if exOpen}
	<div class="scrim" role="presentation" onclick={() => (exOpen = false)}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ex-h" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && (exOpen = false)}>
		<form method="POST" action="?/exchange" aria-labelledby="ex-h" use:enhance={() => { exBusy = true; return async ({ result, update }) => { await update(); if (result.type === 'success') { exOpen = false; exKey = key(); } exBusy = false; }; }}>
			<div class="sh-head">
				<h2 id="ex-h">🏦 Convert TRUtyu → TRUcys</h2>
				<button type="button" class="x" aria-label="Close" onclick={() => (exOpen = false)}>×</button>
			</div>
			<div class="jpanel">
				<strong>Jubilee Supply Wallet</strong>
				<p>Your TRUtyu goes to the Jubilee Supply, Kingdom Connect's genesis wallet, and the same number of TRUcys is minted to your wallet. Exchanges always use your personal wallet.</p>
			</div>
			<div class="supply" data-truc-supply>
				<div class="ch"><span class="cap0">TRUc SUPPLY — 21M CAP</span><span class="mono">{pctText(trucPct)}%</span></div>
				<div class="strack"><span style={`width:${Math.max(trucPct, trucPct > 0 ? 0.5 : 0)}%`}></span></div>
				<div class="mono sline">{data.truc.minted} / {data.truc.cap} TRUcys minted ({pctText(trucPct)}%)</div>
			</div>
			<div class="get ex">
				<div><span class="k">YOUR TRUtyu</span><span class="g c">{groupDigits(myTrutyu)}</span></div>
				<div><span class="k">YOUR TRUcys</span><span class="g">{groupDigits(BigInt(data.balances.TRUC))}</span></div>
			</div>
			<input type="hidden" name="key" value={exKey} />
			<label class="cap" for="trutyu">TRUtyu to send to Jubilee Supply</label>
			<input id="trutyu" name="trutyu" class="din" inputmode="numeric" placeholder="Whole TRUtyu" bind:value={exAmt} required />
			{#if exN > 0n && !exShort && !exFull}
				<p class="flow">➜ Sending to Jubilee Supply: <strong>{groupDigits(exMint)} TRUtyu</strong></p>
				<p class="flow">➜ Minting to your wallet: <strong>{groupDigits(exMint)} TRUcys</strong></p>
			{/if}
			{#if exFull}<p class="derr" role="alert">⚠ TRUcys supply cap reached — no more can be minted</p>{/if}
			{#if exShort}<p class="derr" role="alert">⚠ Insufficient TRUtyu balance</p>{/if}
			{#if exOver && !exShort}<p class="derr" role="alert">⚠ Exceeds remaining TRUc supply — only {groupDigits(exLeft)} TRUcys can be minted</p>{/if}
			<label class="sure"><input type="checkbox" name="understand" value="yes" bind:checked={exSure} /> I understand my TRUtyu will be permanently sent to the Jubilee Supply wallet and cannot be recovered.</label>
			{#if form?.action === 'exchange' && form?.error}<p class="derr" role="alert">{form.error.startsWith('⚠') ? form.error : `⚠ ${form.error}`}</p>{/if}
			<button class="go jub" disabled={exBusy || exFull || exShort || exN === 0n || !exSure}>{exFull ? 'Supply Cap Reached' : '🏦 Send to Jubilee Supply & Mint TRUcys'}</button>
		</form>
	</div>
{/if}

{#if exportOpen}
	<div class="scrim" role="presentation" onclick={() => (exportOpen = false)}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="exp-h" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && (exportOpen = false)}>
		<div class="sh-head">
			<h2 id="exp-h">{exported ? 'Wallet Exported' : 'Export Wallet'}</h2>
			<button type="button" class="x" aria-label="Close" onclick={() => (exportOpen = false)}>×</button>
		</div>
		{#if exported}
			<p class="dok" role="status">✅ Wallet exported!</p>
			<span class="cap">Your private key</span>
			<p class="mono keybox" data-private-key>{exported.key}</p>
			<button type="button" class="u copy" style="--c:#5eead4" onclick={() => copyKey(exported.key)}>{copied ? 'Copied ✓' : 'Copy to clipboard'}</button>
			<p class="from">This is the only time the key is shown. Write it down or save it somewhere safe — with your password, it's the only way to connect this wallet. Its address is <span class="mono">{exported.address}</span>.</p>
			<button type="button" class="go" onclick={() => (exportOpen = false)}>Done</button>
		{:else if exportStep === 'intro'}
			<p class="derr">⚠ Keep your private key secret</p>
			<span class="cap">How it works</span>
			<ol class="how">
				<li>We make a new, empty wallet with its own TRUg, TRUt and TRUc, and a 64-character private key.</li>
				<li>You set a password. The key and password together connect the wallet, on any account.</li>
				<li>We never store your key or your password as typed, so we can't recover them if they're lost.</li>
			</ol>
			<button type="button" class="go" onclick={() => (exportStep = 'password')}>Generate Private Key</button>
		{:else}
			<form method="POST" action="?/exportWallet" use:enhance>
				<label class="cap" for="wpw">Set a password <span class="nocase">(min 6 chars)</span></label>
				<input id="wpw" name="password" type="password" class="din" autocomplete="new-password" required />
				<label class="cap" for="wpw2">Confirm password</label>
				<input id="wpw2" name="confirm" type="password" class="din" autocomplete="new-password" required />
				{#if form?.action === 'export' && form?.error}<p class="derr" role="alert">{form.error}</p>{/if}
				<button class="go">Export Wallet</button>
			</form>
		{/if}
	</div>
{/if}

{#if connectOpen}
	<div class="scrim" role="presentation" onclick={() => (connectOpen = false)}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="con-h" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && (connectOpen = false)}>
		<div class="sh-head">
			<h2 id="con-h">🔗 Connect Wallet</h2>
			<button type="button" class="x" aria-label="Close" onclick={() => (connectOpen = false)}>×</button>
		</div>
		{#if form?.action === 'connect' && form?.connected}
			<p class="dok" role="status">✅ Wallet Connected!</p>
			<p class="from">Its balances stay its own. You'll find it under Connected Wallets.</p>
			<button type="button" class="go" onclick={() => (connectOpen = false)}>View Wallets</button>
		{:else}
			<form method="POST" action="?/connectWallet" use:enhance>
				<label class="cap" for="ckey">Private key</label>
				<input id="ckey" name="key" class="din mono" placeholder="Paste 64-character private key..." autocomplete="off" spellcheck="false" value={form?.action === 'connect' ? form.key ?? '' : ''} required />
				<label class="cap" for="cpw">Password</label>
				<input id="cpw" name="password" type="password" class="din" autocomplete="current-password" required />
				{#if form?.action === 'connect' && form?.error}<p class="derr" role="alert">{form.error}</p>{/if}
				<button class="go">Connect Wallet</button>
			</form>
		{/if}
	</div>
{/if}

<style>
	/* File 15: the exchange and separate wallets */
	.tacts { display: flex; gap: 5px; margin-top: auto; }
	.wbtn.exch { background: rgba(255, 255, 255, 0.1); border: 1px solid #00e5ff66; border-radius: 7px; font-size: 10px; padding: 6px; color: #a5f3fc; }
	.toast.warn { background: #fffbeb; border-color: #fcd34d; color: #92400e; }
	.cold-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
	.cold-head h2 { margin: 0; }
	.cold-btns, .cw-acts { display: flex; gap: 6px; flex-wrap: wrap; }
	.cbtn { border: 1px solid var(--border); background: var(--card); border-radius: 99px; padding: 6px 12px; font: 800 0.76rem var(--font); color: var(--text); cursor: pointer; }
	.cbtn.dark { background: #1d1a33; color: #fff; border-color: #1d1a33; }
	.cbtn.quiet { color: var(--text-soft); }
	.cw { border: 1px solid var(--border); border-radius: 14px; padding: 12px; margin-top: 8px; background: var(--panel); }
	.cw-top { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
	.live { font-size: 0.66rem; font-weight: 900; color: #15803d; background: #dcfce7; border-radius: 99px; padding: 1px 7px; }
	.cw-addr { font-size: 0.7rem; color: var(--text-soft); margin-left: auto; }
	.cw-bal { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin: 10px 0; }
	.cw-bal dt { font-size: 0.66rem; font-weight: 900; color: var(--text-soft); }
	.cw-bal dd { margin: 0; font-family: 'Courier New', var(--mono); font-weight: 700; font-size: 0.8rem; overflow-wrap: anywhere; }
	.fund { margin-top: 10px; border-top: 1px solid var(--border); padding-top: 10px; }
	.fund h3 { margin: 0 0 6px; font-size: 0.9rem; }
	.chips { display: flex; gap: 6px; margin: 4px 0 8px; }
	.chip { border: 1px solid var(--border); background: var(--card); border-radius: 99px; padding: 4px 11px; font: 800 0.74rem 'Courier New', var(--mono); cursor: pointer; }
	.chip[aria-checked='true'] { border-color: var(--teal); background: var(--teal-bg); color: var(--teal-dk); }
	.fromchips { display: flex; gap: 5px; flex-wrap: wrap; }
	.fromchips .u { padding: 4px 10px; font-family: var(--font); }
	.jpanel { background: rgba(0, 229, 255, 0.08); border: 1px solid rgba(0, 229, 255, 0.25); border-radius: 12px; padding: 10px 12px; margin: 10px 0; }
	.jpanel strong { color: #a5f3fc; font-size: 0.85rem; }
	.jpanel p { margin: 4px 0 0; font-size: 0.76rem; line-height: 1.45; color: rgba(255, 255, 255, 0.7); }
	.supply { margin: 8px 0; }
	.cap0 { font-size: 0.66rem; font-weight: 900; letter-spacing: 1.2px; color: #fde68a; }
	.supply .mono { font-size: 0.66rem; color: rgba(255, 255, 255, 0.6); }
	.strack { height: 6px; border-radius: 99px; background: rgba(255, 255, 255, 0.1); overflow: hidden; margin: 4px 0; }
	.strack span { display: block; height: 100%; background: linear-gradient(90deg, #f9a825, #ffee58); }
	.sline { overflow-wrap: anywhere; }
	.get.ex .g.c { color: #a5f3fc; }
	.flow { margin: 6px 0 0; font-size: 0.78rem; color: rgba(255, 255, 255, 0.75); }
	.flow strong { color: #fff; font-family: 'Courier New', var(--mono); }
	.sure { display: flex; gap: 8px; align-items: flex-start; margin: 12px 0 0; font-size: 0.76rem; font-weight: 700; line-height: 1.4; color: rgba(255, 255, 255, 0.8); }
	.sure input { flex: none; width: auto; margin-top: 2px; }
	.go.jub { background: linear-gradient(135deg, #0891b2, #00bcd4); }
	.keybox { background: rgba(255, 255, 255, 0.06); border: 1px dashed rgba(94, 234, 212, 0.5); border-radius: 10px; padding: 10px 12px; overflow-wrap: anywhere; font-size: 0.85rem; letter-spacing: 0.5px; margin: 0 0 8px; }
	.copy { padding: 5px 12px; font-family: var(--font); }
	.how { margin: 0 0 8px; padding-left: 18px; font-size: 0.8rem; line-height: 1.5; color: rgba(255, 255, 255, 0.75); }

	.toast { margin: -6px 0 12px; padding: 10px 14px; border-radius: 12px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-weight: 800; }
	.plans { display: inline-block; margin: 0 0 12px; padding: 6px 14px; border-radius: 99px; background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; font-weight: 900; font-size: 0.85rem; text-decoration: none; }
	.wbtn.gold { background: linear-gradient(135deg, #e6a817, #f5c842); color: #fff; border: none; flex: 1 1 56px; }
	.quick .u { padding: 5px 10px; border-radius: 99px; font-size: 11px; }
	.quick .u[aria-pressed='true'] { border-color: var(--c); color: var(--c); background: rgba(230, 168, 23, 0.2); }
	.go.gold { background: linear-gradient(135deg, #e6a817, #f5c842); }
	.limit { font-size: 0.78rem; font-weight: 800; line-height: 1.45; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 8px 11px; color: rgba(255, 255, 255, 0.75); }
	.limit.over { color: #fca5a5; border-color: rgba(239, 68, 68, 0.45); }
	.quick { display: flex; gap: 5px; flex-wrap: wrap; margin: 4px 0 10px; }
	.get { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; background: rgba(230, 168, 23, 0.13); border: 1px solid rgba(230, 168, 23, 0.3); border-radius: 12px; padding: 12px 14px; margin: 10px 0; }
	.get div { display: flex; flex-direction: column; gap: 2px; }
	.get .g { font-family: 'Courier New', var(--mono); color: #fde68a; font-weight: 700; font-size: 15px; }
	.mono, .big, .mid, .tiny, .subs, .addr, .sym, .amt, .who { font-family: 'Courier New', var(--mono); }
	.crumbs { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
	.back { padding: 6px 14px; border-radius: 99px; border: 1px solid var(--border); background: #fff; color: var(--text); text-decoration: none; font-weight: 800; font-size: 0.85rem; }
	.crumb { font-weight: 900; font-size: 1.05rem; }
	h1 { font-size: 1.35rem; margin: 0 0 14px; }
	.verse { margin: 0 0 14px; background: var(--teal-bg); border: 1px solid color-mix(in srgb, var(--teal) 45%, white); border-radius: 16px; padding: 14px 18px; text-align: center; }
	.verse blockquote { margin: 0; font-style: italic; font-weight: 600; line-height: 1.5; }
	.verse figcaption { margin-top: 6px; color: var(--teal-dk); font-weight: 800; font-size: 0.82rem; }
	.verse figcaption span { color: var(--text-soft); font-weight: 600; }
	.credits { display: flex; gap: 12px; align-items: flex-start; }
	.credits .lock { font-size: 1.3rem; }
	.credits p { margin: 2px 0 0; font-size: 0.86rem; line-height: 1.45; }
	.credits .verify { display: inline-block; margin-top: 8px; padding: 6px 12px; border-radius: 10px; background: var(--teal); color: #fff; font-weight: 900; font-size: 0.8rem; text-decoration: none; }
	.trading-on { margin: 0 0 12px; padding: 8px 12px; border-radius: 12px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-weight: 800; font-size: 0.82rem; }
	.proof form { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
	.proof-result { font-weight: 800; font-size: 0.84rem; color: #065f46; }
	.proof-result.bad { color: #b91c1c; }

	/* The coin cards */
	.row-g { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 10px; margin-bottom: 8px; }
	.row-tc { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
	.wcard { position: relative; overflow: hidden; min-width: 0; color: #fff; border-radius: 20px; padding: 16px 14px; box-shadow: 0 4px 24px rgba(0, 0, 0, 0.15); display: flex; flex-direction: column; }
	.trug { background: linear-gradient(135deg, #2a0a1e, #4a1040); border: 1px solid #f472d044; }
	.earned { background: linear-gradient(160deg, #1f0b35, #3b1366); border: 1px dashed rgba(196, 181, 253, 0.55); padding: 16px 12px; }
	.trut { background: linear-gradient(135deg, #0d2b2b, #1a4a40); border: 1px solid #00e5ff55; border-radius: 16px; padding: 14px; }
	.truc { background: linear-gradient(135deg, #2a2000, #443500); border: 1px solid #ffee5866; border-radius: 16px; padding: 14px; }
	.glow { position: absolute; top: -20px; right: -20px; width: 100px; height: 100px; border-radius: 50%; background: #d946a80f; }
	.wtitle { position: relative; display: flex; align-items: center; gap: 7px; margin-bottom: 6px; flex-wrap: wrap; }
	.wl { font-weight: 900; font-size: 10px; letter-spacing: 2px; }
	.trug .wl { color: #f472d0; }
	.earned .wl { color: #c4b5fd; font-size: 9px; letter-spacing: 1.5px; }
	.trut .wl { color: #00e5ff; font-size: 9px; letter-spacing: 1.5px; }
	.truc .wl { color: #ffee58; font-size: 9px; letter-spacing: 1.5px; }
	.pro { background: #d946a833; border: 1px solid #f472d066; border-radius: 99px; padding: 1px 7px; font-size: 9px; font-weight: 900; color: #f472d0; }
	.coin { flex: none; }
	.big { position: relative; font-weight: 700; font-size: 13px; overflow-wrap: anywhere; }
	.big .unit { color: #f472d0; font-size: 10px; font-family: var(--font); font-weight: 900; }
	.big.e { font-size: 20px; display: flex; align-items: baseline; gap: 4px; }
	.big.e .unit { color: #c4b5fd; font-size: 9px; }
	.subs { position: relative; display: flex; gap: 6px 14px; margin-top: 8px; flex-wrap: wrap; }
	.subs div { display: flex; flex-direction: column; min-width: 0; }
	.k { font-size: 9px; color: rgba(255, 255, 255, 0.4); }
	.v { font-size: 12px; font-weight: 700; color: rgba(255, 255, 255, 0.6); overflow-wrap: anywhere; }
	.v.hi { color: #f472d0; }
	.acts { position: relative; display: flex; gap: 6px; margin-top: 12px; }
	.mid { font-size: 11px; font-weight: 700; overflow-wrap: anywhere; }
	.trut .mid .unit { color: #00e5ff; } .truc .mid .unit { color: #ffee58; }
	.mid .unit { font-family: var(--font); font-weight: 900; font-size: 9px; }
	.tiny { font-size: 9px; color: rgba(255, 255, 255, 0.4); margin: 1px 0 8px; }
	.chainname { font-size: 8px; font-weight: 700; letter-spacing: 0.5px; color: #ffee5899; margin: -4px 0 6px; }
	.bar { margin-top: 8px; height: 4px; border-radius: 99px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
	.bar span { display: block; height: 100%; background: #a78bfa; border-radius: 99px; }
	.small { font-size: 9px; font-weight: 700; color: rgba(255, 255, 255, 0.55); margin-top: 4px; line-height: 1.35; }
	.small.dim { color: rgba(255, 255, 255, 0.45); margin-top: 1px; }
	.grow { flex: 1; }
	.wbtn { border: none; border-radius: 10px; font: 900 11.5px var(--font); color: #fff; padding: 8px 6px; cursor: pointer; width: 100%; margin-top: auto; }
	.wbtn.ghost { background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.15); flex: 1 1 56px; }
	.wbtn.cyan { background: linear-gradient(135deg, #00bcd4, #00e5ff); border-radius: 7px; font-size: 10px; padding: 6px; }
	.wbtn.yellow { background: linear-gradient(135deg, #f9a825, #ffee58); border-radius: 7px; font-size: 10px; padding: 6px; color: #2a2000; }
	.wbtn.violet { margin-top: 10px; background: transparent; border: 1px solid rgba(196, 181, 253, 0.6); color: #ede9fe; padding: 8px; }
	.explain { font-size: 0.78rem; color: var(--text-md); line-height: 1.45; margin: 0 0 12px; }

	.caps { font-size: 0.82rem; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; margin: 0 0 10px; }
	.small.muted, .muted.small { color: var(--text-soft); font-size: 0.8rem; }
	.addr { overflow-wrap: anywhere; background: var(--panel); padding: 8px 10px; border-radius: 10px; font-weight: 700; }
	.forms { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 12px; margin: 6px 0 0; font-size: 0.8rem; align-items: center; }
	.forms dt { font-weight: 900; display: flex; align-items: center; gap: 5px; }
	.forms dd { margin: 0; overflow-wrap: anywhere; }

	/* Currency key, as a card with each coin's circulation */
	.key ul { list-style: none; padding: 0; margin: 0 0 14px; }
	.key li { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--border); }
	.sym { min-width: 60px; text-align: center; padding: 4px 9px; border-radius: 8px; font-weight: 700; font-size: 0.72rem; color: var(--c); background: color-mix(in srgb, var(--c) 9%, white); border: 1px solid color-mix(in srgb, var(--c) 27%, white); }
	.sym.lt { color: var(--l); background: color-mix(in srgb, var(--l) 9%, white); border-color: color-mix(in srgb, var(--l) 27%, white); filter: brightness(0.9); }
	.def { display: flex; flex-direction: column; font-size: 0.78rem; }
	.def strong { font-size: 0.82rem; }
	.def .mono { color: var(--text-md); }
	.circ { margin-bottom: 12px; }
	.ch { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.78rem; }
	.pct { color: var(--c); font-size: 0.7rem; }
	.track { background: rgba(0, 0, 0, 0.06); border-radius: 99px; height: 6px; overflow: hidden; margin: 4px 0 3px; }
	.track span { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--c), var(--l)); min-width: 3px; }
	.tiny-dark { font-size: 0.6rem; color: var(--text-soft); }
	.capt { font-size: 0.62rem; font-weight: 800; color: var(--c); }

	/* History */
	.hist-h { font-size: 1rem; font-weight: 900; margin: 18px 0 10px; }
	.hist { display: flex; flex-direction: column; gap: 7px; }
	.tx { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 10px 14px; display: flex; gap: 10px; align-items: center; }
	.ticon { width: 26px; text-align: center; flex: none; }
	.tbody { flex: 1; min-width: 0; }
	.tbody strong { font-size: 0.82rem; }
	.who { font-size: 0.7rem; color: var(--text-soft); margin-top: 1px; }
	.note { font-size: 0.75rem; color: var(--text-md); font-weight: 600; overflow-wrap: anywhere; }
	.date { font-size: 0.7rem; color: var(--text-soft); font-weight: 700; margin-top: 1px; }
	.amt { font-weight: 700; font-size: 0.82rem; color: #15803d; white-space: nowrap; }
	.amt.out { color: var(--red); }
	.none { text-align: center; padding: 20px; }
	.stmt { display: flex; gap: 8px; margin-top: 14px; }
	.sbtn { flex: 1; text-align: center; padding: 11px; border-radius: 12px; border: 1px solid var(--border); background: var(--card); color: var(--text-md); font-weight: 900; font-size: 0.8rem; text-decoration: none; }
	.sbtn.teal { border: none; color: #fff; background: linear-gradient(135deg, var(--teal), var(--teal-dk)); }

	.review h3 { margin: 4px 0 8px; }
	.review dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 12px; margin: 0 0 10px; }
	.review dt { color: var(--text-md); }
	.review dd { margin: 0; font-family: var(--mono); text-align: right; overflow-wrap: anywhere; }
	.review .notice { background: var(--gold-bg); color: var(--gold); padding: 8px 10px; border-radius: 10px; font-weight: 700; }
	.cancel { margin-top: 8px; text-align: center; }

	/* The Send sheet: dark, as in the prototype */
	.scrim { position: fixed; inset: 0; background: rgba(15, 12, 30, 0.45); backdrop-filter: blur(4px); z-index: 30; }
	.sheet { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 31; width: min(400px, calc(100vw - 32px)); max-height: calc(100vh - 48px); overflow-y: auto; background: linear-gradient(160deg, #26223f, #1d1a33); color: #fff; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 22px; padding: 22px 22px 20px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45); }
	.sh-head { display: flex; justify-content: space-between; align-items: center; }
	.sh-head h2 { margin: 0; font-size: 1.15rem; font-weight: 900; }
	.x { width: 30px; height: 30px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.06); color: #fff; font-size: 1rem; cursor: pointer; }
	.from { margin: 8px 0 12px; font-size: 0.78rem; font-weight: 800; color: rgba(255, 255, 255, 0.65); }
	.from strong { color: #fff; }
	.cap { display: block; font-size: 0.7rem; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; color: rgba(255, 255, 255, 0.55); margin: 12px 0 6px; }
	.nocase { text-transform: none; letter-spacing: 0.5px; }
	.din { width: 100%; box-sizing: border-box; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 12px; color: #fff; font: 600 0.92rem var(--font); padding: 11px 14px; }
	.din::placeholder { color: rgba(255, 255, 255, 0.4); }
	.din:focus { outline: 2px solid var(--teal); outline-offset: 1px; }
	.recents { margin-top: 8px; border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 14px; max-height: 240px; overflow-y: auto; }
	.recent { width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 12px; background: transparent; border: none; border-top: 1px solid rgba(255, 255, 255, 0.07); color: #fff; text-align: left; cursor: pointer; font: inherit; }
	.recent:first-child { border-top: none; }
	.recent:hover, .recent[aria-pressed='true'] { background: rgba(99, 199, 195, 0.12); }
	.r-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
	.r-text strong { font-size: 0.82rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.r-text .mono { font-size: 0.66rem; color: rgba(255, 255, 255, 0.5); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.addr2 { color: rgba(255, 255, 255, 0.3); }
	.kind { font-size: 0.55rem; font-weight: 900; border-radius: 99px; padding: 1px 6px; }
	.kind.church { color: #a78bfa; background: #7c3aed22; } .kind.business { color: #fbbf24; background: #f59e0b22; }
	.tick { color: var(--teal); font-weight: 900; }
	.amtrow { display: flex; gap: 8px; align-items: stretch; }
	.amtrow .din { flex: 1; min-width: 0; }
	.units { display: flex; flex-direction: column; gap: 3px; flex: none; }
	.u { border: 1px solid rgba(255, 255, 255, 0.15); background: rgba(255, 255, 255, 0.05); color: rgba(255, 255, 255, 0.6); border-radius: 8px; padding: 2px 10px; font: 800 0.7rem 'Courier New', var(--mono); cursor: pointer; }
	.u[aria-checked='true'] { border-color: var(--c); color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
	.derr { color: #fca5a5; font-weight: 800; font-size: 0.85rem; margin: 10px 0 0; }
	.dok { color: #5eead4; font-weight: 800; font-size: 0.85rem; margin: 10px 0 0; }
	.go { width: 100%; margin-top: 14px; padding: 12px; border: none; border-radius: 12px; cursor: pointer; background: linear-gradient(135deg, var(--teal), var(--teal-dk)); color: #fff; font: 900 0.95rem var(--font); }
	.go:disabled { background: rgba(255, 255, 255, 0.08); color: rgba(255, 255, 255, 0.3); cursor: default; }
	@media (max-width: 380px) { .row-g { grid-template-columns: 1fr; } }
</style>
