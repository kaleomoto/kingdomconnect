<script lang="ts" module>
	export type IconName =
		| 'search' | 'bell' | 'plus' | 'boost' | 'more' | 'pin' | 'love' | 'comment'
		| 'share' | 'home' | 'discover' | 'connect' | 'me' | 'event' | 'church'
		| 'offer' | 'wallet';
</script>

<script lang="ts">
	// 1.8px line icons, never emoji (style guide). Paths copied from the redesign.
	let {
		name,
		size = 24,
		stroke = 1.8,
		filled = false,
		label
	}: { name: IconName; size?: number; stroke?: number; filled?: boolean; label?: string } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={stroke}
	stroke-linecap="round"
	stroke-linejoin="round"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
>
	{#if name === 'search'}
		<circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
	{:else if name === 'bell'}
		<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
	{:else if name === 'plus'}
		<path d="M12 5v14M5 12h14" />
	{:else if name === 'boost'}
		<path d="M13 2 4 14h7l-1 8 9-12h-7z" />
	{:else if name === 'more'}
		<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none" />
		<circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
		<circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none" />
	{:else if name === 'pin'}
		<path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
	{:else if name === 'love'}
		<path
			d="M12 20s-7-4.4-8.8-8.6C2 8.4 4 5 7.4 5c2 0 3.5 1.1 4.6 2.6C13.1 6.1 14.6 5 16.6 5 20 5 22 8.4 20.8 11.4 19 15.6 12 20 12 20z"
			fill={filled ? 'currentColor' : 'none'}
		/>
	{:else if name === 'comment' || name === 'connect'}
		<path d="M20.5 11.5a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1.4-4.4a8.5 8.5 0 1 1 15.6-4.6z" />
	{:else if name === 'share'}
		<path d="M21 3 10.5 13.5" /><path d="M21 3 14.5 21l-4-7.5L3 9.5z" />
	{:else if name === 'home'}
		<path
			d="M3 10.2 12 3l9 7.2V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"
			fill={filled ? 'currentColor' : 'none'}
		/>
	{:else if name === 'discover'}
		<circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" />
	{:else if name === 'me'}
		<circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
	{:else if name === 'event'}
		<rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" />
	{:else if name === 'church'}
		<path d="M12 2v4M10 4h4" /><path d="M6 21V11l6-4 6 4v10" /><path d="M10 21v-4a2 2 0 0 1 4 0v4" />
	{:else if name === 'offer'}
		<path d="M11 14h2a2 2 0 0 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16" />
		<path d="m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.8-2.9l-4.2 3.9" />
		<path d="m2 15 6 6" />
	{:else if name === 'wallet'}
		<path d="M3 7a2 2 0 0 1 2-2h13v4" /><rect x="3" y="7" width="18" height="13" rx="2" />
		<circle cx="16.5" cy="13.5" r="1.2" fill="currentColor" stroke="none" />
	{/if}
</svg>
