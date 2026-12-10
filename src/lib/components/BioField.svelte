<!-- A bio of up to 150 characters, an emoji counting as one, with a live count (from the prototype's BioField) -->
<script>
	import { BIO_MAX, bioLength, clampBio } from '#lib/profile-rules.js';
	let { value = $bindable(''), label = 'Bio', name = 'bio' } = $props();
	const n = $derived(bioLength(value));
	function input(e) {
		const clamped = clampBio(e.currentTarget.value);
		if (clamped !== e.currentTarget.value) e.currentTarget.value = clamped;
		value = clamped;
	}
</script>

<div class="field">
	<div class="head"><label class="label" for="bio">{label}</label>
		<span class="count" class:warn={BIO_MAX - n <= 10} class:full={n >= BIO_MAX} data-bio-count aria-live="polite">{n}/{BIO_MAX}</span></div>
	<textarea id="bio" {name} {value} oninput={input} rows="4" aria-describedby="bio-hint" placeholder="A few words about you: your faith, your family, what you love to do"></textarea>
	<span id="bio-hint" class="sr-only">Up to {BIO_MAX} characters</span>
</div>

<style>
	.head { display: flex; justify-content: space-between; align-items: baseline; }
	.count { font-size: 0.72rem; font-weight: 800; color: var(--text-soft); font-variant-numeric: tabular-nums; }
	.warn { color: var(--need); }
	.full { color: var(--red); }
	textarea { resize: none; line-height: 1.45; }
</style>
