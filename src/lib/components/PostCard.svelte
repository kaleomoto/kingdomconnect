<script>
	import { enhance } from '$app/forms';
	let { post, loveAmounts = ['1', '5', '10', '25'] } = $props();
	const TYPE = { offer: '✦ Offer', need: '◎ Need', testimony: '🙏 Testimony', post: '' };
	const ago = (iso) => {
		const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
		if (s < 60) return 'just now';
		const m = Math.round(s / 60); if (m < 60) return `${m}m`;
		const h = Math.round(m / 60); if (h < 24) return `${h}h`;
		return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	};
	let busy = $state(false);
</script>

<article class="card post" data-post-id={post.id}>
	<header>
		<a class="who" href={`/u/${post.authorHandle}`}>
			<span class="avatar" aria-hidden="true">{post.authorName.slice(0, 1).toUpperCase()}</span>
			<span><strong>{post.authorName}</strong>{" "}<span class="muted mono">@{post.authorHandle}.tru</span></span>
		</a>
		<span class="muted">{ago(post.at)}</span>
	</header>
	{#if TYPE[post.type]}<span class="type {post.type}">{TYPE[post.type]}</span>{/if}
	<p class="content">{post.content}</p>
	<footer>
		<span class="loved" data-loved>♥ {Number(post.loved).toLocaleString('en-US')} TRUgv · {post.loveCount} {post.loveCount === 1 ? 'love' : 'loves'}</span>
		{#if !post.mine}
			<form method="POST" action="/feed?/love" class="row" use:enhance={() => { busy = true; return async ({ update }) => { await update(); busy = false; }; }}>
				<input type="hidden" name="postId" value={post.id} />
				<span class="sr-only">Love with</span>
				{#each loveAmounts as a}
					<button class="chip" name="amount" value={a} disabled={busy} aria-label={`Love with ${a} TRUgv`}>♥ {a}</button>
				{/each}
			</form>
		{/if}
	</footer>
</article>

<style>
	header { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
	.who { display: flex; align-items: center; gap: 10px; color: var(--text); text-decoration: none; min-width: 0; }
	.avatar { width: 38px; height: 38px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; background: var(--teal-bg); color: var(--teal-dk); font-weight: 900; flex-shrink: 0; }
	.type { display: inline-block; font-size: 0.75rem; font-weight: 800; padding: 2px 9px; border-radius: 99px; background: var(--panel); color: var(--text-md); margin-bottom: 6px; }
	.type.offer { background: var(--teal-bg); color: var(--teal-dk); }
	.type.need { background: #fff1e6; color: #c2410c; }
	.type.testimony { background: var(--gold-bg); color: var(--gold); }
	.content { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 12px; font-size: 1rem; }
	footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
	.loved { color: #be185d; font-weight: 800; font-size: 0.85rem; }
	footer form { margin: 0; gap: 4px; }
	.chip { padding: 4px 10px; }
</style>
