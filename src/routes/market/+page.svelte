<!-- 📈 Market (file 16): live prices with a chart you can scrub, the order book, Time & Sales, and sheets to
     list tokens, place buy orders, buy a listing or sell into a buy order. Dark, as in the prototype. -->
<script>
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { COIN_COLORS } from '#lib/units.js';
	let { data, form } = $props();

	const UNIT = { TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys', USD: 'USD' };
	const SYM = { TRUG: 'TRUg', TRUT: 'TRUt', TRUC: 'TRUc' };
	const TOKENS = ['TRUG', 'TRUT', 'TRUC'];
	const color = (t) => (t === 'USD' ? '#86efac' : COIN_COLORS[t].light);

	/** Dollars, with as many places as a small price needs */
	const usd = (v) => {
		const n = Number(v);
		if (!(n > 0)) return '$0';
		if (n >= 1) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
		return '$' + n.toLocaleString('en-US', { maximumSignificantDigits: 4, maximumFractionDigits: 10 });
	};
	const pct = (c) => `${c > 0.005 ? '▲' : c < -0.005 ? '▼' : '■'} ${Math.abs(c).toFixed(2)}%`;
	const num = (s) => BigInt(s).toLocaleString('en-US');
	const priceIn = (o) => (o.payIn === 'USD' ? usd(o.price) : `${Number(o.price).toLocaleString('en-US', { maximumFractionDigits: 8 })} ${UNIT[o.payIn]}`);
	const totalIn = (o) => (o.payIn === 'USD' ? `$${Number(o.total).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : `${num(o.total)} ${UNIT[o.payIn]}`);
	const when = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

	const tok = $derived(data.token);
	const px = $derived(data.prices[tok]);
	const others = $derived(['TRUG', 'TRUT', 'TRUC', 'USD'].filter((t) => t !== tok));

	// ── The chart: the last trades, with the price now at the end; press and drag to read any trade ──
	const W = 340, H = 120;
	const pts = $derived.by(() => {
		const h = px.history.length ? px.history : [{ t: new Date(Date.now() - 864e5).toISOString(), px: Number(px.opening), qty: '0', opening: true }];
		const all = [...h, { t: new Date().toISOString(), px: Number(px.px), qty: '0', now: true }];
		const lo = Math.min(...all.map((p) => p.px)), hi = Math.max(...all.map((p) => p.px));
		const span = hi - lo || hi || 1;
		return all.map((p, i) => ({ ...p, x: all.length === 1 ? W : (i / (all.length - 1)) * W, y: H - 10 - ((p.px - lo) / span) * (H - 20) }));
	});
	const line = $derived(pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
	let scrub = $state(/** @type {null | {x:number, y:number, px:number, t:string, now?:boolean, opening?:boolean}} */ (null));
	let pressing = $state(false);
	let scrubX = $state(0);
	function follow(e) {
		const box = e.currentTarget.getBoundingClientRect();
		const x = ((e.clientX - box.left) / box.width) * W;
		const trades = pts.filter((p) => !p.now);
		scrub = (trades.length ? trades : pts).reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
		scrubX = Math.max(0, Math.min(W, x));
	}

	// ── Sheets ──
	let sheet = $state(/** @type {null | 'sell' | 'buy' | {order: any}} */ (untrack(() => (form?.error && ['sell', 'buy'].includes(form.action) ? form.action : null))));
	let qty = $state(untrack(() => form?.values?.qty ?? ''));
	let price = $state(untrack(() => form?.values?.price ?? ''));
	let payIn = $state(untrack(() => form?.values?.payIn ?? 'USD'));
	let filter = $state('ALL');
	const open = (what) => { sheet = what; qty = ''; price = ''; payIn = others.includes('USD') ? 'USD' : others[0]; };
	const close = () => (sheet = null);
	const after = () => async ({ result, update }) => { await update(); if (result.type === 'success') sheet = null; };
	const wholeOf = (v) => { const s = String(v).replace(/[,\s]/g, ''); return /^\d+$/.test(s) ? BigInt(s) : 0n; };
	const priceOf = (v) => { const n = Number(String(v).replace(/[$,\s]/g, '')); return n > 0 ? n : 0; };
	const preview = $derived.by(() => {
		const q = wholeOf(qty), p = priceOf(price);
		if (!q || !p) return null;
		if (payIn === 'USD') return `$${(Number(q) * p).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
		if (payIn === 'TRUC') {
			// Exact, as the server settles it: a buy rounds up to the next whole TRUcys, a listing trims down
			const m = String(price).replace(/[$,\s]/g, '').match(/^(\d*)(?:\.(\d*))?$/);
			const fr = (m?.[2] || '');
			const pn = BigInt((m?.[1] || '0') + fr), pd = 10n ** BigInt(fr.length);
			if (pn <= 0n) return null;
			const worth = q * pn;
			if (worth % pd === 0n) return `${worth / pd} TRUcys`;
			if (sheet === 'buy') { const pay = worth / pd + 1n; return `${pay} TRUcys for ${(pay * pd) / pn} ${UNIT[tok]} — TRUcys can't be split, so it rounds up to the next whole TRUcys`; }
			const pay = worth / pd;
			if (pay === 0n) return `less than 1 TRUcys — TRUcys can't be split`;
			const need = (pay * pd + pn - 1n) / pn;
			return `${pay} TRUcys for ${need} ${UNIT[tok]} — TRUcys can't be split, so the listing settles on whole TRUcys`;
		}
		return `${Math.round(Number(q) * p).toLocaleString('en-US')} ${UNIT[payIn]}`;
	});
	const shown = (list) => (filter === 'ALL' ? list : list.filter((o) => o.payIn === filter));
	const msg = $derived(form?.message ?? null);
	const err = $derived(form?.error ?? null);
</script>

<svelte:head><title>Market · Kingdom Connect</title></svelte:head>

<div class="mkt">
	<div class="top">
		<a class="back" href="/me">← Me</a>
		<div class="ttl"><h1>📈 Market</h1><span class="sub">Exchange · Supply · Network stats</span></div>
		<span class="open">OPEN 24/7</span>
	</div>

	{#if !data.access.on}
		<div class="closed" role="region" aria-label="Market unavailable">
			<div class="big" aria-hidden="true">🔒</div>
			<h2>{data.access.reason === 'unverified' ? 'Verify your ID to see the Market' : `The Market isn't available in ${data.access.where} yet`}</h2>
			<p>{data.access.message}</p>
			{#if data.blocked}<p class="why" data-trading-closed>{data.blocked}</p>{/if}
			<div class="acts">
				<a class="go" href={data.access.reason === 'unverified' ? '/account/verify' : '/account/verify?again'}>{data.access.reason === 'unverified' ? 'Verify ID' : 'Moved? Verify again'}</a>
				<a class="alt" href="/wallet">Go to my wallet</a>
			</div>
		</div>
	{:else}
	{#if msg}<p class="ok" role="status">{msg}</p>{/if}
	{#if err && !sheet}<p class="bad" role="alert">{err}</p>{/if}

	<nav class="tabs" aria-label="Token">
		{#each TOKENS as t}
			{@const p = data.prices[t]}
			<a href={`?t=${t}`} class="tab" aria-current={t === tok ? 'page' : undefined} style={`--c:${COIN_COLORS[t].light}`} data-price-of={UNIT[t]} data-price={p.px}>
				<span class="sym">{UNIT[t]}</span>
				<strong class="px">{usd(p.px)}</strong>
				<span class="chg" class:up={p.change > 0.005} class:down={p.change < -0.005}>{pct(p.change)} <small>24H</small></span>
			</a>
		{/each}
	</nav>

	<section class="chart" aria-label={`${UNIT[tok]} price chart`} style={`--c:${COIN_COLORS[tok].light}`}>
		<div class="ch-head">
			<span class="mono big">{usd(scrub ? scrub.px : px.px)}</span>
			<span class="mono dim">{scrub ? (scrub.opening ? 'opening price' : scrub.now ? 'now' : when(scrub.t)) : px.history.length ? 'last trade' : 'opening price'}</span>
		</div>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" data-chart
			onpointerdown={(e) => { pressing = true; e.currentTarget.setPointerCapture?.(e.pointerId); follow(e); }}
			onpointermove={(e) => pressing && follow(e)}
			onpointerup={() => { pressing = false; scrub = null; }}
			onpointercancel={() => { pressing = false; scrub = null; }}>
			<polyline points={line} fill="none" stroke="var(--c)" stroke-width="2" vector-effect="non-scaling-stroke" />
			{#each pts.filter((p) => !p.now) as p}<circle cx={p.x} cy={p.y} r="2.4" fill="var(--c)" />{/each}
			{#if scrub}
				<line x1={scrubX} x2={scrubX} y1="0" y2={H} stroke="#fff" stroke-opacity="0.6" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" data-scrub-line />
				<circle cx={scrub.x} cy={scrub.y} r="4" fill="#fff" />
			{/if}
		</svg>
		{#if scrub}<p class="scrub mono" data-scrub data-scrub-px={scrub.px}>{usd(scrub.px)} · {scrub.opening ? 'opening price' : scrub.now ? 'now' : when(scrub.t)}</p>{/if}
	</section>

	<div class="acts">
		<button type="button" class="act buy" onclick={() => open('buy')}>+ Buy order</button>
		<button type="button" class="act sell" onclick={() => open('sell')}>+ Sell order</button>
	</div>
	<p class="note">Prices are live — each coin is worth its last trade. Tap an order in the book to buy from it or sell into it. A new order that meets an opposite order paying in the same token fills instantly.</p>

	{#if data.dollarTrades.length}
		<section class="panel" aria-labelledby="dt-h">
			<h2 id="dt-h" class="cap">Dollar trades in progress</h2>
			{#each data.dollarTrades as t (t.id)}
				<div class="dtrade" data-dollar-trade={t.status}>
					<span>{num(t.qty)} {UNIT[t.token]} for ${t.usd} — {t.selling ? `buyer ${t.buyer}` : `seller ${t.seller}`}</span>
					{#if t.selling}
						<span class="dim">{t.status === 'payment_sent' ? 'They say they’ve paid' : 'Waiting for their payment'}</span>
						<form method="POST" action="?/confirm" use:enhance><input type="hidden" name="trade" value={t.id} /><button class="mini">Confirm payment received</button></form>
					{:else if t.status === 'awaiting_payment'}
						<span class="dim">Pay {t.seller} ${t.usd} outside the app</span>
						<form method="POST" action="?/paid" use:enhance><input type="hidden" name="trade" value={t.id} /><button class="mini">Mark payment sent</button></form>
					{:else}
						<span class="dim">Awaiting seller confirmation</span>
					{/if}
				</div>
			{/each}
		</section>
	{/if}

	<section class="panel" aria-labelledby="ob-h">
		<div class="ob-head">
			<h2 id="ob-h" class="cap">Order book · {UNIT[tok]}</h2>
			<div class="paid" role="radiogroup" aria-label="Paid in">
				<span class="dim">paid in:</span>
				{#each ['ALL', ...others] as t}<button type="button" role="radio" class="chip" aria-checked={filter === t} onclick={() => (filter = t)}>{t === 'ALL' ? 'All' : UNIT[t]}</button>{/each}
			</div>
		</div>
		<div class="row hdr"><span>PRICE</span><span>SIZE</span><span>TOTAL</span></div>
		<div class="side" aria-label="Sell orders">
			{#each shown(data.book.sells).toReversed() as o (o.id)}
				<div class="row ask" class:mine={o.mine} data-order={o.id} data-side="sell" data-qty={o.qty} data-pay-in={o.payIn}>
					{#if o.mine}
						<span class="p">{priceIn(o)}</span><span>{num(o.qty)}</span><span>{totalIn(o)}</span>
						<form method="POST" action="?/cancel" use:enhance class="x"><input type="hidden" name="order" value={o.id} /><button class="mini" aria-label="Cancel listing">▢ yours · Cancel</button></form>
					{:else}
						<button type="button" class="rowbtn" aria-label={`Buy ${o.qty} ${UNIT[tok]} from ${o.name} at ${priceIn(o)}`} onclick={() => (sheet = { order: o })}>
							<span class="p">{priceIn(o)}</span><span>{num(o.qty)}</span><span>{totalIn(o)}</span>
						</button>
					{/if}
				</div>
			{:else}<p class="empty">No sell orders</p>{/each}
		</div>
		<div class="mid mono">{usd(px.px)} <span class="dim">last</span></div>
		<div class="side" aria-label="Buy orders">
			{#each shown(data.book.buys) as o (o.id)}
				<div class="row bid" class:mine={o.mine} data-order={o.id} data-side="buy" data-qty={o.qty} data-pay-in={o.payIn}>
					{#if o.mine}
						<span class="p">{priceIn(o)}</span><span>{num(o.qty)}</span><span>{totalIn(o)}</span>
						<form method="POST" action="?/cancel" use:enhance class="x"><input type="hidden" name="order" value={o.id} /><button class="mini" aria-label="Cancel buy order">▢ yours · Cancel</button></form>
					{:else}
						<button type="button" class="rowbtn" aria-label={`Sell ${UNIT[tok]} to ${o.name} at ${priceIn(o)}`} onclick={() => { sheet = { order: o }; qty = ''; }}>
							<span class="p">{priceIn(o)}</span><span>{num(o.qty)}</span><span>{totalIn(o)}</span>
						</button>
					{/if}
				</div>
			{:else}<p class="empty">No buy orders</p>{/each}
		</div>
	</section>

	<section class="panel" aria-labelledby="ts-h">
		<h2 id="ts-h" class="cap">Time &amp; Sales</h2>
		{#each data.trades as t (t.id)}
			<div class="sale mono" data-trade><span>{when(t.at)}</span><span>{num(t.qty)} {UNIT[tok]}</span><span>{t.payIn === 'USD' ? usd(t.price) : `${t.price} ${UNIT[t.payIn]}`}</span><span class="dim">{usd(t.usd)}</span></div>
		{:else}
			<p class="empty">No trades yet — the first fill sets the LAST price.</p>
		{/each}
	</section>

	<section class="panel" aria-labelledby="pf-h">
		<h2 id="pf-h" class="cap">My portfolio</h2>
		{#each TOKENS as t}
			<div class="sale mono"><span style={`color:${COIN_COLORS[t].light}`}>{SYM[t]}</span><span data-have={t}>{num(data.have[t])} {UNIT[t]}</span><span class="dim">{usd(Number(data.have[t]) * Number(data.prices[t].px))} market value</span></div>
		{/each}
	</section>
	{/if}
</div>

{#if sheet}
	<div class="scrim" role="presentation" onclick={close}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-h" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && close()}>
		{#if sheet === 'sell' || sheet === 'buy'}
			{@const selling = sheet === 'sell'}
			<form method="POST" action={selling ? '?/sell' : '?/buy'} use:enhance={after}>
				<div class="sh-head"><h2 id="sh-h">{selling ? `Sell ${UNIT[tok]}` : `Buy ${UNIT[tok]}`}</h2><button type="button" class="xbtn" aria-label="Close" onclick={close}>×</button></div>
				<p class="dim small">{selling ? 'Your tokens are held in escrow until the order fills or you cancel it.' : 'Name your price. Your order waits on the book until a seller fills it — or fills right away if a sell order already matches.'}</p>
				<input type="hidden" name="token" value={tok} />
				<input type="hidden" name="payIn" value={payIn} />
				<label class="lbl" for="m-qty">{selling ? `Amount to sell (${UNIT[tok]})` : `You want (${UNIT[tok]})`}</label>
				<div class="inrow">
					<input id="m-qty" name="qty" class="din" inputmode="numeric" placeholder="e.g. 100" bind:value={qty} required />
					{#if selling}<button type="button" class="mini" onclick={() => (qty = data.have[tok])}>Max</button>{/if}
				</div>
				{#if selling}<p class="dim small">You have {num(data.have[tok])} {UNIT[tok]}</p>{/if}
				<span class="lbl">{selling ? 'Paid in' : 'You pay with'}</span>
				<div class="chips" role="radiogroup" aria-label={selling ? 'Paid in' : 'You pay with'}>
					{#each others as t}<button type="button" role="radio" class="chip" aria-checked={payIn === t} style={`--c:${color(t)}`} onclick={() => (payIn = t)}>{UNIT[t]}</button>{/each}
				</div>
				<label class="lbl" for="m-price">Price per {UNIT[tok]} ({payIn === 'USD' ? 'dollars' : UNIT[payIn]})</label>
				<input id="m-price" name="price" class="din" inputmode="decimal" placeholder={payIn === 'USD' ? 'e.g. 0.02' : 'e.g. 2'} bind:value={price} required />
				{#if preview}<p class="pre" data-preview>{selling ? 'You receive' : 'You pay'} {preview}</p>{/if}
				{#if payIn === 'USD'}<p class="dim small">Dollar trades are paid outside the app; tokens stay in escrow until the seller confirms the money arrived.</p>{/if}
				{#if err}<p class="bad" role="alert">{err}</p>{/if}
				<button class="go" class:sellgo={selling}>{selling ? 'Place sell order' : 'Place buy order'}</button>
			</form>
		{:else}
			{@const o = sheet.order}
			<div class="sh-head"><h2 id="sh-h">{o.side === 'sell' ? `Buy from ${o.name}` : `Sell to ${o.name}`}</h2><button type="button" class="xbtn" aria-label="Close" onclick={close}>×</button></div>
			{#if o.side === 'sell'}
				<div class="swap">
					<div><span class="lbl">You give</span><strong class="mono">{totalIn(o)}</strong></div>
					<span aria-hidden="true">⇄</span>
					<div><span class="lbl">You receive</span><strong class="mono">{num(o.qty)} {UNIT[tok]}</strong></div>
				</div>
				<form method="POST" action="?/take" use:enhance={after}>
					<input type="hidden" name="order" value={o.id} />
					{#if o.payIn === 'USD'}
						<p class="dim small">Pay {o.name} {totalIn(o)} outside the app, then mark the payment sent. The tokens are held in escrow until {o.name} confirms the payment arrived.</p>
						<button class="go">I've paid — mark payment sent</button>
					{:else}
						<p class="dim small">In-app swaps settle instantly.</p>
						<button class="go">Swap</button>
					{/if}
				</form>
			{:else}
				<p class="dim small">{o.name} wants {num(o.qty)} {UNIT[tok]} at {priceIn(o)}.{#if o.payIn === 'TRUC'} TRUcys can't be split, so you'll sell up to the next whole TRUcys when you can.{/if}</p>
				<form method="POST" action="?/sellInto" use:enhance={after}>
					<input type="hidden" name="order" value={o.id} />
					<label class="lbl" for="si-qty">Amount to sell ({UNIT[tok]})</label>
					<div class="inrow">
						<input id="si-qty" name="qty" class="din" inputmode="numeric" bind:value={qty} required />
						<button type="button" class="mini" onclick={() => (qty = BigInt(o.qty) < BigInt(data.have[tok]) ? o.qty : data.have[tok])}>Max</button>
					</div>
					{#if wholeOf(qty) > 0n && o.payIn !== 'TRUC'}<p class="pre">You receive {o.payIn === 'USD' ? `$${(Number(wholeOf(qty)) * Number(o.price)).toFixed(2)}` : `${Math.round(Number(wholeOf(qty)) * Number(o.price)).toLocaleString('en-US')} ${UNIT[o.payIn]}`}</p>{/if}
					{#if err}<p class="bad" role="alert">{err}</p>{/if}
					<button class="go sellgo">Sell</button>
				</form>
			{/if}
		{/if}
	</div>
{/if}

<style>
	.mkt { background: linear-gradient(170deg, #17142b, #0f0d1f); color: #fff; border-radius: 22px; padding: 16px; margin: -4px -4px 12px; }
	.top { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
	.back { padding: 5px 12px; border-radius: 99px; border: 1px solid rgba(255, 255, 255, 0.18); color: #fff; text-decoration: none; font-weight: 800; font-size: 0.8rem; }
	.ttl { flex: 1; min-width: 0; }
	h1 { margin: 0; font-size: 1.2rem; }
	.sub { font-size: 0.72rem; color: rgba(255, 255, 255, 0.5); font-weight: 700; }
	.open { font-size: 0.62rem; font-weight: 900; letter-spacing: 1px; color: #4ade80; border: 1px solid #4ade8055; border-radius: 99px; padding: 3px 8px; }
	.ok { background: rgba(45, 212, 191, 0.12); border: 1px solid rgba(45, 212, 191, 0.4); color: #5eead4; border-radius: 12px; padding: 9px 12px; font-weight: 800; font-size: 0.85rem; }
	.bad { color: #fca5a5; font-weight: 800; font-size: 0.85rem; margin: 8px 0; }
	.tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
	.tab { display: flex; flex-direction: column; gap: 2px; padding: 9px 10px; border-radius: 14px; text-decoration: none; color: #fff; border: 1.5px solid rgba(255, 255, 255, 0.1); background: rgba(255, 255, 255, 0.03); min-width: 0; }
	.tab[aria-current='page'] { border-color: var(--c); background: color-mix(in srgb, var(--c) 13%, transparent); }
	.sym { font: 800 0.68rem 'Courier New', var(--mono); color: var(--c); }
	.px { font: 700 0.9rem 'Courier New', var(--mono); overflow-wrap: anywhere; }
	.chg { font-size: 0.64rem; font-weight: 800; color: rgba(255, 255, 255, 0.5); }
	.chg.up { color: #4ade80; } .chg.down { color: #f87171; }
	.chg small { font-size: 0.55rem; opacity: 0.7; }
	.chart { margin: 12px 0 8px; background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 14px; padding: 10px 12px; position: relative; }
	.ch-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
	.big { font-size: 1.15rem; font-weight: 700; color: var(--c); }
	.chart svg { width: 100%; height: 130px; display: block; touch-action: none; cursor: crosshair; margin-top: 4px; }
	.scrub { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); margin: 0; background: #fff; color: #17142b; font-weight: 800; font-size: 0.72rem; padding: 3px 8px; border-radius: 99px; }
	.acts { display: flex; gap: 8px; }
	.act { flex: 1; border: none; border-radius: 12px; padding: 11px; font: 900 0.88rem var(--font); color: #fff; cursor: pointer; }
	.act.buy { background: linear-gradient(135deg, #059669, #10b981); }
	.act.sell { background: linear-gradient(135deg, #dc2626, #ef4444); }
	.note { font-size: 0.72rem; color: rgba(255, 255, 255, 0.55); line-height: 1.45; margin: 8px 0 12px; }
	.panel { background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 14px; padding: 10px 12px; margin-bottom: 10px; }
	.cap { font-size: 0.7rem; font-weight: 900; letter-spacing: 1.4px; text-transform: uppercase; color: rgba(255, 255, 255, 0.6); margin: 0 0 8px; }
	.ob-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
	.ob-head .cap { margin: 0; }
	.paid { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
	.dim { color: rgba(255, 255, 255, 0.5); font-size: 0.72rem; }
	.small { font-size: 0.76rem; line-height: 1.45; }
	.chip { border: 1px solid rgba(255, 255, 255, 0.15); background: transparent; color: rgba(255, 255, 255, 0.65); border-radius: 99px; padding: 3px 9px; font: 800 0.66rem 'Courier New', var(--mono); cursor: pointer; }
	.chip[aria-checked='true'] { border-color: var(--c, #5eead4); color: var(--c, #5eead4); background: color-mix(in srgb, var(--c, #5eead4) 14%, transparent); }
	.row, .rowbtn { display: grid; grid-template-columns: 1.3fr 1fr 1.2fr; gap: 6px; align-items: center; font: 700 0.74rem 'Courier New', var(--mono); }
	.row { padding: 5px 4px; border-radius: 8px; position: relative; }
	.row.hdr { color: rgba(255, 255, 255, 0.4); font-size: 0.62rem; letter-spacing: 1px; }
	.rowbtn { grid-column: 1 / -1; width: 100%; background: none; border: none; color: inherit; padding: 0; text-align: left; cursor: pointer; }
	.row:hover { background: rgba(255, 255, 255, 0.05); }
	.ask .p { color: #f87171; } .bid .p { color: #4ade80; }
	.row.mine { outline: 1px dashed rgba(255, 255, 255, 0.3); grid-template-columns: 1.3fr 1fr 1.2fr; }
	.row .x { grid-column: 1 / -1; justify-self: end; }
	.mini { border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.06); color: #fff; border-radius: 8px; padding: 4px 9px; font: 800 0.68rem var(--font); cursor: pointer; }
	.mid { text-align: center; padding: 6px; font-weight: 700; border-block: 1px solid rgba(255, 255, 255, 0.07); margin: 4px 0; }
	.empty { text-align: center; color: rgba(255, 255, 255, 0.4); font-size: 0.75rem; margin: 6px 0; }
	.sale { display: grid; grid-template-columns: 0.8fr 1.2fr 1.2fr 1fr; gap: 6px; font-size: 0.72rem; padding: 4px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.05); }
	.dtrade { display: flex; flex-direction: column; gap: 4px; padding: 8px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.06); font-size: 0.8rem; font-weight: 700; }
	.dtrade form { align-self: flex-start; }
	.scrim { position: fixed; inset: 0; background: rgba(15, 12, 30, 0.5); backdrop-filter: blur(4px); z-index: 30; }
	.sheet { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 31; width: min(400px, calc(100vw - 32px)); max-height: calc(100vh - 48px); overflow-y: auto; background: linear-gradient(160deg, #26223f, #1d1a33); color: #fff; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 22px; padding: 20px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45); }
	.sh-head { display: flex; justify-content: space-between; align-items: center; }
	.sh-head h2 { margin: 0; font-size: 1.1rem; }
	.xbtn { width: 30px; height: 30px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.06); color: #fff; cursor: pointer; }
	.lbl { display: block; font-size: 0.66rem; font-weight: 900; letter-spacing: 1.3px; text-transform: uppercase; color: rgba(255, 255, 255, 0.55); margin: 12px 0 5px; }
	.din { width: 100%; box-sizing: border-box; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 12px; color: #fff; font: 600 0.92rem var(--font); padding: 10px 13px; }
	.inrow { display: flex; gap: 6px; align-items: center; }
	.inrow .din { flex: 1; min-width: 0; }
	.chips { display: flex; gap: 6px; flex-wrap: wrap; }
	.pre { font: 700 0.8rem 'Courier New', var(--mono); color: #fde68a; margin: 10px 0 0; }
	.swap { display: flex; align-items: center; gap: 10px; justify-content: space-between; background: rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 10px 12px; margin: 12px 0; }
	.swap .lbl { margin: 0 0 2px; }
	.go { width: 100%; margin-top: 14px; padding: 12px; border: none; border-radius: 12px; cursor: pointer; background: linear-gradient(135deg, #059669, #10b981); color: #fff; font: 900 0.95rem var(--font); }
	.go.sellgo { background: linear-gradient(135deg, #dc2626, #ef4444); }
	.mono { font-family: 'Courier New', var(--mono); }
	.closed { text-align: center; padding: 36px 18px; border-radius: 20px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); margin-top: 14px; }
	.closed .big { font-size: 2.4rem; }
	.closed h2 { font-size: 1.15rem; margin: 8px 0; }
	.closed p { font-size: 0.86rem; line-height: 1.5; opacity: 0.85; max-width: 440px; margin: 0 auto 8px; }
	.closed .why { font-weight: 800; opacity: 1; }
	.closed .acts { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-top: 14px; }
	.closed .go, .closed .alt { padding: 9px 14px; border-radius: 12px; font-weight: 900; font-size: 0.85rem; text-decoration: none; }
	.closed .go { background: linear-gradient(135deg, #8b5cf6, #6d28d9); color: #fff; }
	.closed .alt { border: 1px solid rgba(255, 255, 255, 0.25); color: inherit; }
</style>
