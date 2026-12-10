<script lang="ts">
	import type { Tone } from '#lib/data/types.js';

	let {
		initials,
		tone,
		size = 42,
		ring
	}: { initials: string; tone: Tone; size?: number; ring?: string } = $props();
</script>

<span
	class="avatar"
	style:width="{size}px"
	style:height="{size}px"
	style:background={tone.bg}
	style:color={tone.fg}
	style:font-size="{Math.round(size * 0.36)}px"
	style:border={ring ? `2px solid ${ring}` : undefined}
>
	{initials}
</span>

<style>
	.avatar {
		border-radius: 50%;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-weight: 800;
		flex-shrink: 0;
		line-height: 1;
	}
</style>
