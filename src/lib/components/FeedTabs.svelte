<script lang="ts">
	import type { FeedTab } from '#lib/data/types.js';

	let { active = $bindable() }: { active: FeedTab } = $props();

	const tabs: { id: FeedTab; label: string }[] = [
		{ id: 'for-you', label: 'For you' },
		{ id: 'supporting', label: 'Supporting' },
		{ id: 'my-church', label: 'My church' },
		{ id: 'nearby', label: 'Nearby' }
	];
</script>

<div role="tablist" aria-label="Feeds" class="tabs">
	{#each tabs as tab (tab.id)}
		<button
			type="button"
			role="tab"
			aria-selected={active === tab.id}
			class:active={active === tab.id}
			onclick={() => (active = tab.id)}
		>
			{tab.label}
		</button>
	{/each}
</div>

<style>
	.tabs {
		display: flex;
		gap: 22px;
		padding: 0 16px;
		border-bottom: 1px solid var(--line);
		position: sticky;
		top: 60px;
		background: var(--paper);
		z-index: 1;
	}
	button {
		border: none;
		background: none;
		padding: 10px 0 12px;
		font-size: 15px;
		font-weight: 600;
		color: var(--gray);
	}
	button.active {
		font-weight: 700;
		color: var(--ink);
		box-shadow: inset 0 -2.5px 0 var(--accent);
	}
</style>
