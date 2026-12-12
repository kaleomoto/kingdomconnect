<!-- ⛓ Chain: find any wallet by its address (file 12) -->
<script>
	let { data } = $props();
	const href = (f) => (f.type === 'person' ? `/u/${f.handle}` : `/org/${f.handle}`);
</script>

<svelte:head><title>Chain · Kingdom Connect</title></svelte:head>

<h1>⛓ Chain</h1>
{#if !data.access.on}
	<div class="card closed" role="region" aria-label="Chain unavailable">
		<div class="big" aria-hidden="true">🔒</div>
		<h2>{data.access.reason === 'unverified' ? 'Verify your ID to see the Chain' : `The Chain isn't available in ${data.access.where} yet`}</h2>
		<p class="muted">{data.access.message}</p>
		<div class="acts">
			<a class="btn" href={data.access.reason === 'unverified' ? '/account/verify' : '/account/verify?again'}>{data.access.reason === 'unverified' ? 'Verify ID' : 'Moved? Verify again'}</a>
			<a class="btn secondary" href="/wallet">Go to my wallet</a>
		</div>
	</div>
{:else}
<form method="GET" class="card box" role="search">
	<label class="field"><span>Wallet address</span>
		<input name="q" value={data.q} placeholder="k7q2m9x4p1z8w3n5r or TRUg-k7q2m9x4p1z8w3n5r" autocomplete="off" spellcheck="false" />
	</label>
	<button class="btn">Find</button>
</form>
<p class="muted small">One address works for every token: TRUg-, TRUt- and TRUc- in front of it all find the same wallet.</p>

{#if data.q}
	{#if data.invalid}
		<p class="card" role="alert">That isn’t a wallet address. An address is 17 letters and numbers, with or without TRUg-, TRUt- or TRUc- in front.</p>
	{:else if data.found}
		{#if data.found.type === 'cold'}
			<!-- A separate wallet (file 15) is known only by its address -->
			<div class="card hit" data-wallet-owner={data.found.name}>
				<span class="ic" aria-hidden="true">🔐</span>
				<span class="text"><strong>{data.found.name}</strong><span class="muted">Separate wallet</span></span>
			</div>
		{:else}
			<a class="card hit" href={href(data.found)} data-wallet-owner={data.found.name}>
				<span class="ic" aria-hidden="true">{data.found.type === 'person' ? '👤' : data.found.type === 'church' ? '⛪' : '🏢'}</span>
				<span class="text"><strong>{data.found.name}</strong>{#if data.found.handle}<span class="muted">@{data.found.handle}.tru</span>{/if}</span>
			</a>
		{/if}
		<ul class="addrs">
			{#each data.prefixes as [p, token]}<li><span class="muted">{token}</span> <code>{p}-{data.found.address}</code></li>{/each}
		</ul>
	{:else}
		<div class="card empty" data-no-results><strong>No matches</strong><p class="muted">No wallet has that address.</p></div>
	{/if}
{/if}
{/if}

<section class="card mine">
	<h2>Your wallet</h2>
	<ul class="addrs">
		<li><span class="muted">Base</span> <code data-my-address>{data.mine}</code></li>
		{#each data.prefixes as [p, token]}<li><span class="muted">{token}</span> <code>{p}-{data.mine}</code></li>{/each}
	</ul>
	<p class="muted small">Inside Kingdom Connect, your base address or @{data.user.handle}.tru reaches all three tokens.</p>
</section>

<style>
	.box { display: flex; gap: 8px; align-items: end; }
	.field { flex: 1; display: flex; flex-direction: column; gap: 4px; font-weight: 800; font-size: 0.8rem; }
	.field input { font: 600 0.95rem var(--font-mono, monospace); padding: 9px 12px; border-radius: 10px; border: 1px solid var(--border); }
	.small { font-size: 0.8rem; }
	.hit { display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--text); }
	.ic { width: 36px; height: 36px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: var(--teal-bg); }
	.text { display: flex; flex-direction: column; }
	.addrs { list-style: none; padding: 0; margin: 8px 0; display: flex; flex-direction: column; gap: 4px; font-size: 0.85rem; word-break: break-all; }
	.addrs .muted { display: inline-block; min-width: 56px; }
	.mine { margin-top: 18px; }
	.mine h2 { margin-top: 0; font-size: 1rem; }
	.empty { text-align: center; }
	.closed { text-align: center; padding: 28px 18px; }
	.closed .big { font-size: 2.2rem; }
	.closed h2 { font-size: 1.1rem; margin: 6px 0; }
	.closed p { font-size: 0.86rem; line-height: 1.5; max-width: 440px; margin: 0 auto; }
	.closed .acts { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-top: 14px; }
</style>
