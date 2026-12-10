<script>
	import { untrack } from 'svelte';
	import ChurchPicker from '#lib/components/ChurchPicker.svelte';
	import PlaceFields from '#lib/components/PlaceFields.svelte';
	import BioField from '#lib/components/BioField.svelte';
	import { blockedWordsInAll, filterMessage } from '#lib/wordfilter.js';
	let { data, form } = $props();
	const me = untrack(() => data.me);
	let bio = $state(me.bio);
	let jobTitle = $state(me.jobTitle);
	let website = $state(me.website);
	let country = $state(me.country);
	let region = $state(me.region);
	let city = $state(me.city);
	let churches = $state(untrack(() => data.churches));
	const hits = $derived(blockedWordsInAll(bio, jobTitle, website));
</script>

<svelte:head><title>Set up your profile · Kingdom Connect</title></svelte:head>

<section class="hello">
	<span class="mark" aria-hidden="true">✚</span>
	<h1>Welcome, {data.user.name.split(' ')[0]}!</h1>
	<p class="muted">Tell the community a little about you. All of this is optional, and you can change it any time in Edit profile.</p>
</section>

<form method="POST" class="card">
	<ChurchPicker bind:chosen={churches} home={{ country, region, city }} />
	<BioField bind:value={bio} label="Bio (optional)" />
	<div class="field"><label class="label" for="jobTitle">Job title</label><input id="jobTitle" name="jobTitle" bind:value={jobTitle} maxlength="60" placeholder="e.g. Carpenter & Musician" /></div>
	<div class="field"><label class="label" for="website">Website (optional)</label><input id="website" name="website" bind:value={website} maxlength="100" placeholder="yoursite.com" inputmode="url" autocomplete="url" /></div>
	<span class="label">Where you live</span>
	<PlaceFields bind:country bind:region bind:city />
	<p class="note">Church leader? You can <strong>claim your church page</strong> after joining — verifying your website makes you an admin.</p>
	{#if hits.length}<p class="error" role="alert" data-filter-note>⚠ {filterMessage(hits)}</p>{/if}
	{#if form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
	<button class="btn block enter" formaction="?/enter" disabled={hits.length > 0}>Enter Community</button>
	<button class="skip" formaction="?/skip" formnovalidate>Skip for now</button>
</form>

<style>
	.hello { text-align: center; padding: 12px 0 6px; }
	.hello h1 { margin: 10px 0 4px; }
	.hello p { max-width: 42ch; margin: 0 auto; }
	.mark { display: inline-flex; width: 48px; height: 48px; border-radius: 14px; align-items: center; justify-content: center; color: #fff; background: linear-gradient(135deg, var(--teal-dk), var(--teal)); font-size: 1.4rem; }
	form { margin-top: 14px; }
	.note { background: #fff8ee; border: 1px solid #f97316; border-radius: 14px; padding: 10px 12px; font-size: 0.8rem; font-weight: 700; color: #92400e; line-height: 1.6; }
	.enter { border-radius: 99px; padding: 14px; margin-top: 8px; }
	.skip { display: block; width: 100%; margin-top: 6px; background: none; border: none; color: var(--text-soft); font: 700 0.85rem var(--font); padding: 10px; cursor: pointer; }
</style>
