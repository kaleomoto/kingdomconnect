<script>
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import MatchCard from '#lib/components/MatchCard.svelte';
	import OfferNeedPicker from '#lib/components/OfferNeedPicker.svelte';
	import { countryName, regionName } from '#lib/places.js';
	let { data, form } = $props();
	const m = $derived(data.match);
	const me = $derived(m.me);
	let editingPlace = $state(false);
	let country = $state(untrack(() => data.match.me.country || 'US'));
	const regionList = $derived(data.regions[country] || null);
	const placeText = $derived(me.country ? [me.city, me.region && regionName(me.country, me.region), countryName(me.country)].filter(Boolean).join(', ') : '');
	const summary = (list) => list.slice(0, 3).join(', ') + (list.length > 3 ? ` +${list.length - 3}` : '');
</script>

<svelte:head><title>MatchConnect · Kingdom Connect</title></svelte:head>

<header class="hero">
	<h1>MatchConnect</h1>
	<p>The Body of Christ, connected</p>
</header>

<figure class="verse">
	<blockquote>“All who believed were together, and had all things in common. They sold their possessions and goods, and distributed them to all, according as anyone had need.”</blockquote>
	<figcaption>Acts 2:44–45 <span>(WEB)</span></figcaption>
</figure>

<section class="card mecard">
	<Avatar name={me.name} size={56} />
	<div class="grow">
		<strong>{me.name}</strong>
		{#if me.offers.length}<p class="sum"><span>Offers:</span> <b class="o">{summary(me.offers)}</b></p>{/if}
		{#if me.needs.length}<p class="sum"><span>Needs:</span> <b class="n">{summary(me.needs)}</b></p>{/if}
		{#if placeText && !editingPlace}<p class="sum place">📍 {placeText} · <button type="button" class="link" onclick={() => (editingPlace = true)}>Change</button></p>{/if}
	</div>
</section>

{#if !me.hasPlace || editingPlace}
	<form method="POST" action="?/place" class="card placeform" use:enhance={() => async ({ result, update }) => { await update({ reset: false }); if (result.type === 'success') editingPlace = false; }}>
		<h2>Where are you?</h2>
		<p class="muted">Matches are grouped by your city, state or region, and country.</p>
		<div class="field"><label class="label" for="country">Country</label>
			<select id="country" name="country" bind:value={country}>{#each data.countries as [code, name]}<option value={code}>{name}</option>{/each}</select></div>
		<div class="field"><label class="label" for="region">State or region</label>
			{#if regionList}<select id="region" name="region" value={me.country === country ? me.region : ''} required><option value="" disabled>Pick one</option>{#each regionList as [abbr, name]}<option value={abbr}>{name}</option>{/each}</select>
			{:else}<input id="region" name="region" value={me.country === country ? me.region ?? '' : ''} maxlength="80" />{/if}</div>
		<div class="field"><label class="label" for="city">City</label><input id="city" name="city" value={me.city ?? ''} maxlength="80" required autocomplete="address-level2" /></div>
		{#if form?.action === 'place' && form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
		<div class="row"><button class="btn">Save</button>{#if editingPlace}<button type="button" class="btn secondary" onclick={() => (editingPlace = false)}>Cancel</button>{/if}</div>
	</form>
{/if}

<section class="card">
	<h2 class="small">✏️ Your Offers & Needs</h2>
	<OfferNeedPicker kind="offer" selected={me.offers} categories={m.categories} error={form?.kind === 'offer' ? form?.error : ''} />
	<OfferNeedPicker kind="need" selected={me.needs} categories={m.categories} error={form?.kind === 'need' ? form?.error : ''} />
</section>

{#if m.yours.length}
	<section class="group">
		<div class="ghead"><div><h2>Your Churches & Businesses</h2><p>Pages you help run</p></div></div>
		<div class="strip">{#each m.yours as card (card.id)}<MatchCard m={card} />{/each}</div>
	</section>
{/if}

{#each m.groups as g (g.key)}
	<section class="group" data-group={g.key} aria-label={g.title}>
		<div class="ghead">
			<div><h2>{g.title}</h2><p>{g.subtitle}</p></div>
			<form method="POST" action="?/allow" use:enhance={() => async ({ update }) => update({ reset: false })}>
				<input type="hidden" name="group" value={g.key} />
				<input type="hidden" name="on" value={g.on ? 'false' : 'true'} />
				<span class="allow">Allow connections</span>
				<button class="switch" role="switch" aria-checked={g.on} aria-label={g.kind === 'church' ? `${g.subtitle}: ${g.title}` : g.subtitle}><span></span></button>
			</form>
		</div>
		{#if !g.on}
			<p class="off">Matching turned off for this group</p>
		{:else if g.members.length}
			<div class="strip">{#each g.members as card (card.kind + card.id)}<MatchCard m={card} />{/each}</div>
		{:else}
			<p class="none">No matches yet in this group 🌱</p>
		{/if}
	</section>
{/each}

<style>
	.hero { text-align: center; margin: 8px 0 16px; }
	.hero h1 { font-size: 1.6rem; font-weight: 900; letter-spacing: -0.5px; margin: 0; }
	.hero p { margin: 2px 0 0; color: var(--text-md); font-weight: 700; font-size: 0.8rem; }
	.verse { margin: 0 0 16px; background: color-mix(in srgb, #5fe6dd 14%, white); border: 1px solid color-mix(in srgb, #5fe6dd 45%, white); border-radius: 16px; padding: 14px 18px; text-align: center; }
	.verse blockquote { margin: 0; font-style: italic; font-weight: 700; font-size: 0.85rem; line-height: 1.6; color: var(--text-md); }
	.verse figcaption { margin-top: 6px; font-weight: 900; font-size: 0.72rem; color: var(--teal-dk); }
	.verse figcaption span { font-weight: 700; color: var(--text-md); }
	.mecard { display: flex; gap: 12px; align-items: center; }
	.grow { flex: 1; min-width: 0; }
	.sum { margin: 2px 0 0; font-size: 0.68rem; font-weight: 700; color: var(--text-md); line-height: 1.4; overflow-wrap: anywhere; }
	.o { color: var(--offer); }
	.n { color: var(--need); }
	.link { background: none; border: 0; padding: 0; color: var(--teal-dk); font: inherit; font-weight: 800; text-decoration: underline; cursor: pointer; }
	h2.small { font-size: 0.85rem; font-weight: 900; margin: 0 0 10px; }
	.placeform h2 { margin: 0; font-size: 1rem; }
	.row { display: flex; gap: 8px; }
	.group { margin-bottom: 20px; }
	.ghead { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 16px; background: #fff; border: 1px solid var(--border); border-radius: 14px; margin-bottom: 10px; }
	.ghead h2 { font-size: 0.95rem; font-weight: 900; margin: 0; }
	.ghead p { margin: 2px 0 0; font-size: 0.65rem; font-weight: 700; color: var(--text-md); }
	.ghead form { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
	.allow { font-size: 0.58rem; font-weight: 700; color: var(--text-md); }
	.switch { width: 44px; height: 24px; border-radius: 99px; border: 0; padding: 0 3px; display: flex; align-items: center; background: #d1d5db; cursor: pointer; justify-content: flex-start; }
	.switch[aria-checked='true'] { background: var(--teal-dk); justify-content: flex-end; }
	.switch span { width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2); }
	.strip { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 8px; scroll-snap-type: x proximity; scrollbar-width: none; }
	.none { font-weight: 700; color: var(--text-md); font-size: 0.85rem; margin: 6px 4px 0; }
	.off { padding: 14px 16px; background: var(--panel); border: 1px dashed var(--border); border-radius: 12px; font-weight: 700; font-size: 0.8rem; color: var(--text-md); text-align: center; margin: 0; }
</style>
