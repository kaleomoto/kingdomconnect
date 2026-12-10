<!-- A member's photo, or their initials on a soft tint, in a rounded square like the logo's tiles (from the prototype) -->
<script>
	let { name = '?', size = 40, kind = 'person', pic = null } = $props();
	const TINTS = [['#DFF4F1', '#0D847E'], ['#E0F2FE', '#075985'], ['#FEF3C7', '#92400E'], ['#DCFCE7', '#166534'], ['#FFE4E6', '#9F1239'], ['#EDE9FE', '#5B21B6'], ['#FFEDD5', '#9A3412'], ['#CFFAFE', '#155E75']];
	const tint = $derived(TINTS[(name || '?').charCodeAt(0) % TINTS.length]);
	const initials = $derived((name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase());
	const org = { church: ['#7c3aed', '⛪'], business: ['#d97706', '🏢'] };
	const radius = $derived(Math.max(2, Math.round(size * 0.09)));
</script>

{#if kind !== 'person'}
	<span class="av org" aria-hidden="true" style={`--s:${size}px;--c:${org[kind][0]};border-radius:${kind === 'church' ? '50%' : Math.round(size * 0.25) + 'px'}`}>{org[kind][1]}</span>
{:else if pic}
	<img class="av" src={pic} alt="" width={size} height={size} loading="lazy" style={`--s:${size}px;border-radius:${radius}px`} data-photo />
{:else}
	<span class="av" aria-hidden="true" style={`--s:${size}px;background:${tint[0]};color:${tint[1]};border-radius:${radius}px`}>{initials}</span>
{/if}

<style>
	.av { width: var(--s); height: var(--s); flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: calc(var(--s) * 0.36); letter-spacing: -0.01em; }
	img.av { object-fit: cover; display: block; background: var(--panel); }
	.org { background: color-mix(in srgb, var(--c) 10%, white); border: 1.5px solid color-mix(in srgb, var(--c) 35%, white); font-size: calc(var(--s) * 0.44); }
</style>
