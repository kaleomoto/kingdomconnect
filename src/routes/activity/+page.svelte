<!-- Activity: who tagged me or replied to me, each opening where it happened (file 04) -->
<script>
	let { data } = $props();
	const ago = (iso) => {
		const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
		if (m < 1) return 'just now'; if (m < 60) return `${m}m`;
		const h = Math.round(m / 60); if (h < 24) return `${h}h`;
		return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	};
</script>

<svelte:head><title>Activity · Kingdom Connect</title></svelte:head>

<h1>🔔 Activity</h1>
{#each data.items as n (n.id)}
	<a class="card item" class:unread={n.unread} href={n.href} data-notification={n.kind}>
		<span class="icon" aria-hidden="true">{n.kind === 'tag' ? '@' : n.kind === 'marriage' ? '💍' : n.kind === 'live' ? '🔴' : n.kind === 'prayer' ? '🙏' : n.kind === 'testimonial' ? '💬' : n.kind === 'work' ? '⏱️' : '↩️'}</span>
		<span class="body">
			<span><strong>{n.actorName}</strong> {n.text}</span>
			{#if n.snippet}<span class="snippet muted">“{n.snippet}”</span>{/if}
		</span>
		<span class="muted when">{ago(n.at)}</span>
	</a>
{:else}
	<div class="card muted">Nothing yet. When someone tags you or replies to you, it shows up here.</div>
{/each}

<style>
	.item { display: flex; gap: 12px; align-items: flex-start; text-decoration: none; color: var(--text); margin-bottom: 8px; }
	.item.unread { border-color: var(--teal); background: var(--teal-bg); }
	.icon { width: 32px; height: 32px; border-radius: 99px; background: var(--panel); display: inline-flex; align-items: center; justify-content: center; font-weight: 900; color: var(--teal-dk); flex-shrink: 0; }
	.body { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; font-size: 0.92rem; }
	.snippet { font-size: 0.82rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.when { font-size: 0.75rem; font-weight: 700; flex-shrink: 0; }
</style>
