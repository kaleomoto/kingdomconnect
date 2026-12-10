<!-- Country, state or region, and city — the same fields Match uses, for profiles and church pages -->
<script>
	import { COUNTRIES, REGIONS_BY_COUNTRY } from '#lib/places.js';
	let { country = $bindable('US'), region = $bindable(''), city = $bindable(''), prefix = '', names = true, cityRequired = false } = $props();
	const regionList = $derived(REGIONS_BY_COUNTRY[country] ?? null);
	const id = (k) => `${prefix}${k}`;
	const n = (k) => (names ? k : undefined);
</script>

<div class="place">
	<div class="field"><label class="label" for={id('country')}>Country</label>
		<select id={id('country')} name={n('country')} bind:value={country} onchange={() => (region = '')}>
			{#each COUNTRIES as [code, label]}<option value={code}>{label}</option>{/each}
		</select></div>
	<div class="field"><label class="label" for={id('region')}>State or region</label>
		{#if regionList}
			<select id={id('region')} name={n('region')} bind:value={region}><option value="">Pick one</option>{#each regionList as [abbr, label]}<option value={abbr}>{label}</option>{/each}</select>
		{:else}
			<input id={id('region')} name={n('region')} bind:value={region} maxlength="80" />
		{/if}</div>
	<div class="field city"><label class="label" for={id('city')}>City</label>
		<input id={id('city')} name={n('city')} bind:value={city} maxlength="80" autocomplete="address-level2" required={cityRequired} /></div>
</div>

<style>
	.place { display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px; }
	.city { grid-column: 1 / -1; }
	@media (max-width: 420px) { .place { grid-template-columns: 1fr; } }
</style>
