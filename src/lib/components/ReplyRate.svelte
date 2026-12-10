<!-- How reliably someone answers: green from 70%, yellow from 40%, red below (file 07) -->
<script>
	let { rate, small = false } = $props();
	const color = $derived(rate >= 70 ? 'green' : rate >= 40 ? 'yellow' : 'red');
	const hex = { green: '#22c55e', yellow: '#eab308', red: '#ef4444' };
</script>

<span class="rr" class:small data-reply-rate={rate} data-color={color} style={`--c:${hex[color]}`}>
	<span class="dot" aria-hidden="true"></span>{rate}% reply rate
</span>

<style>
	.rr { display: inline-flex; align-items: center; gap: 5px; font-weight: 800; font-size: 0.78rem; color: color-mix(in srgb, var(--c) 75%, black); }
	.small { font-size: 0.7rem; }
	.dot { width: 9px; height: 9px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 2px color-mix(in srgb, var(--c) 25%, transparent); }
</style>
