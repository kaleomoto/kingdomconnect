<script lang="ts">
	let { size = 28 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
	<rect x="5" y="5" width="18" height="18" rx="4.5" transform="rotate(45 14 14)" fill="var(--aqua)" />
	<path
		d="M14 19.2s-4.6-2.8-5.5-5.4c-.6-1.8.6-3.8 2.6-3.8 1.3 0 2.2.7 2.9 1.6.7-.9 1.6-1.6 2.9-1.6 2 0 3.2 2 2.6 3.8-.9 2.6-5.5 5.4-5.5 5.4z"
		fill="var(--heart)"
	/>
</svg>
