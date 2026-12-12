<!-- The box every new member ticks when joining (file 27). The links open in a new tab so nothing typed is lost. -->
<script>
	let { checked = $bindable(false) } = $props();
</script>

<label class="agree">
	<input type="checkbox" name="agree" value="yes" bind:checked required />
	<span>I agree to the <a href="/terms" target="_blank" rel="noopener">Terms of Service</a>, the <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a> and the <a href="/guidelines" target="_blank" rel="noopener">Community Guidelines</a>.</span>
</label>

<style>
	.agree { display: flex; gap: 10px; align-items: flex-start; margin: 14px 0 4px; padding: 12px 14px; border-radius: 12px; background: var(--teal-bg); border: 1px solid color-mix(in srgb, var(--teal) 40%, white); font-size: 0.88rem; font-weight: 600; line-height: 1.45; cursor: pointer; }
	.agree input { flex: none; width: 18px; height: 18px; margin: 1px 0 0; accent-color: var(--teal-dk); }
	.agree span { flex: 1; }
	.agree a { color: var(--teal-dk); font-weight: 800; }
</style>
