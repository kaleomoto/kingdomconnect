<script lang="ts">
	import Icon from './Icon.svelte';
	import type { TodayItem } from '#lib/data/types.js';

	let { items }: { items: TodayItem[] } = $props();
</script>

<ul class="today" aria-label="Today">
	{#each items as item, i (i)}
		<li>
			{#if item.kind === 'pray'}
				<button type="button" class="bubble plain" style:background={item.person.tone.bg} style:color={item.person.tone.fg}>
					{item.person.initials}
					<span class="add" aria-hidden="true"><Icon name="plus" size={12} stroke={3} /></span>
					<span class="sr-only">Add a prayer request</span>
				</button>
				<span class="label">Pray</span>
			{:else if item.kind === 'event'}
				<button type="button" class="ring fresh">
					<span class="inner event">
						<span class="day">{item.day}</span>
						<span class="date">{item.date}</span>
					</span>
				</button>
				<span class="label">{item.time}</span>
			{:else}
				<button type="button" class="ring" class:fresh={item.fresh}>
					<span class="inner" style:background={item.person.tone.bg} style:color={item.person.tone.fg}>
						{item.person.initials}
					</span>
				</button>
				<span class="label" class:muted={!item.fresh}>{item.person.name.split(' ')[0]}</span>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.today {
		display: flex;
		gap: 14px;
		padding: 6px 16px 14px;
		margin: 0;
		list-style: none;
		overflow-x: auto;
		scrollbar-width: none;
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		width: 66px;
		flex-shrink: 0;
	}
	button {
		width: 64px;
		height: 64px;
		border-radius: 50%;
		border: none;
		padding: 0;
		background: none;
	}
	.plain {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
		font-size: 19px;
	}
	.add {
		position: absolute;
		right: -1px;
		bottom: -1px;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: var(--accent);
		border: 2.5px solid var(--paper);
		display: flex;
		align-items: center;
		justify-content: center;
		color: #fff;
	}
	.ring {
		border: 2.5px solid var(--border);
		padding: 3px;
	}
	.ring.fresh {
		border-color: var(--aqua);
	}
	.inner {
		width: 100%;
		height: 100%;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
		font-size: 17px;
	}
	.inner.event {
		background: var(--deep);
		color: #fff;
		flex-direction: column;
		line-height: 1;
	}
	.day {
		font-size: 9px;
		font-weight: 700;
		letter-spacing: 0.08em;
		color: #9ff5ee;
	}
	.date {
		font-size: 18px;
		font-weight: 800;
		margin-top: 2px;
	}
	.label {
		font-size: 12px;
		font-weight: 600;
		color: var(--slate);
		white-space: nowrap;
	}
	.label.muted {
		color: var(--gray);
	}
</style>
