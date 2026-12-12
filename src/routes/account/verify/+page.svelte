<!-- 🪪 Verify your ID: the address on the ID decides whether trading is open (file 17) -->
<script>
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { COUNTRIES, REGIONS_BY_COUNTRY, countryName, regionName } from '#lib/places.js';
	let { data, form } = $props();

	const start = untrack(() => form?.values ?? data.defaults);
	let legalName = $state(start.legalName);
	let country = $state(start.country || 'US');
	let region = $state(start.region || '');
	let adult = $state(false);
	let again = $state(untrack(() => !data.check || data.again || !!form?.error));
	let busy = $state(false);

	const regionList = $derived(REGIONS_BY_COUNTRY[country] ?? null);
	const ready = $derived(legalName.trim().length >= 2 && !!country && (country !== 'US' || !!region) && adult);
	// What the result would be, before it's sent
	const preview = $derived(country !== 'US'
		? `🔒 Credits mode — trading isn't available in ${countryName(country)} yet`
		: data.access.regions.includes(region) ? `✅ Trading opens for ${regionName('US', region)}` : `🔒 Credits mode — trading isn't available in ${regionName('US', region)} yet`);
	const when = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
</script>

<svelte:head><title>Verify your ID · Kingdom Connect</title></svelte:head>

<h1>🪪 Verify your ID</h1>

{#if form?.verified}<p class="ok" role="status">{form.verified}</p>{/if}

{#if data.check}
	<section class="card result" data-id-check data-region={data.check.region ?? ''} data-country={data.check.country}>
		<div class="top">
			<span class="badge" aria-hidden="true">{data.access.on ? '✅' : '🔒'}</span>
			<div>
				<strong>{data.access.on ? `Trading on · ID verified in ${data.access.where}` : `Credits mode · ${data.access.where}`}</strong>
				<p class="muted">{data.check.legalName} · {data.check.region && data.check.country === 'US' ? `${regionName('US', data.check.region)}, ` : ''}{countryName(data.check.country)} · verified {when(data.check.at)}</p>
			</div>
		</div>
		{#if data.access.message}<p class="msg" data-credits-message>{data.access.message}</p>{/if}
		{#if !again}<button type="button" class="ghost" onclick={() => (again = true)}>Moved? Verify again</button>{/if}
	</section>
{/if}

{#if again}
	<form class="card sheet" method="POST" action="?/verify" aria-label="Verify your ID"
		use:enhance={() => { busy = true; return async ({ update, result }) => { await update({ reset: false }); busy = false; if (result.type === 'success') { again = false; adult = false; } }; }}>
		<p class="intro">The address on your government ID decides which features your state allows. Trading opens only in {data.access.statesText} for now.</p>
		{#if form?.error}<p class="bad" role="alert">{form.error}</p>{/if}

		<label class="label" for="kyc-name">LEGAL NAME (AS ON YOUR ID)</label>
		<input id="kyc-name" name="legalName" bind:value={legalName} placeholder="First and last name" autocomplete="name" maxlength="120" />

		<div class="place">
			<div><label class="label" for="kyc-country">Country</label>
				<select id="kyc-country" name="country" bind:value={country} onchange={() => (region = '')}>
					{#each COUNTRIES as [code, label]}<option value={code}>{label}</option>{/each}
				</select></div>
			<div><label class="label" for="kyc-region">{country === 'US' ? 'State' : 'State or region'}</label>
				{#if regionList}
					<select id="kyc-region" name="region" bind:value={region}><option value="">Pick one</option>{#each regionList as [abbr, label]}<option value={abbr}>{label}</option>{/each}</select>
				{:else}
					<input id="kyc-region" name="region" bind:value={region} maxlength="80" />
				{/if}</div>
		</div>

		<label class="check"><input type="checkbox" name="adult" bind:checked={adult} /> I'm 18 or older and this is the address on my ID</label>

		{#if ready}<p class="preview" role="status" data-preview>{preview}</p>{/if}
		<p class="demo">Demo: this form stands in for a licensed ID check (like Stripe Identity or Persona) that scans your ID and reads the state from it. Kingdom Connect never stores your ID number.</p>
		<button class="go" disabled={!ready || busy}>{busy ? 'Checking…' : 'Verify ID'}</button>
	</form>
{/if}

<a class="back" href="/wallet">← Back to my wallet</a>

<style>
	h1 { font-size: 1.35rem; margin: 0 0 12px; }
	.result .top { display: flex; gap: 10px; align-items: flex-start; }
	.badge { font-size: 1.3rem; }
	.result p { margin: 2px 0 0; font-size: 0.84rem; }
	.msg { margin-top: 10px !important; line-height: 1.45; }
	.ghost { margin-top: 12px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--border); background: transparent; color: var(--text); font: 800 0.8rem var(--font); cursor: pointer; }
	.sheet { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; background: linear-gradient(160deg, #1c1a2e, #2a2545); color: #f3f0ff; border-color: rgba(255, 255, 255, 0.1); }
	.sheet .label { color: #c4b5fd; font-size: 0.68rem; font-weight: 900; letter-spacing: 0.04em; }
	.sheet input:not([type=checkbox]), .sheet select { background: rgba(255, 255, 255, 0.06); color: #f3f0ff; border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 10px; padding: 9px 10px; font: 700 0.9rem var(--font); }
	.sheet option { color: #111; }
	.intro { margin: 0 0 4px; font-size: 0.84rem; line-height: 1.45; color: #ddd6fe; }
	.place { display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px; }
	.place > div { display: flex; flex-direction: column; gap: 6px; }
	.check { display: flex; gap: 8px; align-items: center; font-weight: 800; font-size: 0.84rem; margin-top: 4px; }
	.check input { width: 18px; height: 18px; flex: none; margin: 0; }
	.preview { margin: 2px 0; padding: 8px 10px; border-radius: 10px; background: rgba(255, 255, 255, 0.07); font-weight: 800; font-size: 0.82rem; }
	.demo { margin: 0; font-size: 0.72rem; color: #a5a1c2; line-height: 1.4; }
	.go { margin-top: 4px; padding: 11px; border: 0; border-radius: 12px; background: linear-gradient(135deg, #8b5cf6, #6d28d9); color: #fff; font: 900 0.92rem var(--font); cursor: pointer; }
	.go:disabled { opacity: 0.45; cursor: not-allowed; }
	.bad { color: #fca5a5; font-weight: 800; margin: 0; }
	.back { display: inline-block; margin-top: 14px; font-weight: 800; color: var(--teal-dk); text-decoration: none; }
	@media (max-width: 420px) { .place { grid-template-columns: 1fr; } }
</style>
