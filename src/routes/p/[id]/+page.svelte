<!-- A shared post (file 01) -->
<script>
	import PostCard from '#lib/components/PostCard.svelte';
	let { data, form } = $props();
	const who = $derived(data.sharer?.name ?? 'Someone');
	const next = $derived(encodeURIComponent(data.back));
</script>

<svelte:head><title>{data.post ? `${data.post.authorName}’s post` : `${who} shared a post`} · Kingdom Connect</title></svelte:head>

{#if data.post}
	{#if data.sharer}<p class="muted shared">↗ Shared with you by {data.sharer.name}</p>{/if}
	{#if form?.action === 'love'}
		{#if form?.error}<p class="error" role="alert">⚠ {form.error}</p>{:else if form?.loved}<p class="ok" role="status">♥ Loved with {form.loved} TRUgv</p>{/if}
	{/if}
	<PostCard post={data.post} action="?/love" />
	<p><a href="/feed">← Your feed</a></p>
{:else}
	<div class="card invite" data-shared-invite>
		<div class="mark" aria-hidden="true">✚</div>
		<h1>{who} shared a post with you</h1>
		<div class="hidden-post" aria-label="Hidden post" data-post-hidden>
			<span aria-hidden="true">🔒</span>
			<p>Join Kingdom Connect to see it. Posts are only for members of the community.</p>
		</div>
		<div class="row">
			<a class="btn" href={`/signup?next=${next}`}>Sign up</a>
			<a class="btn secondary" href={`/signin?next=${next}`}>Log in</a>
		</div>
	</div>
{/if}

<style>
	.shared { margin: 0 0 8px; font-weight: 700; }
	.invite { text-align: center; padding: 28px 20px; }
	.invite h1 { font-size: 1.35rem; margin: 8px 0 14px; }
	.mark { width: 48px; height: 48px; margin: 0 auto; border-radius: 14px; background: var(--teal); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 900; }
	.hidden-post { border: 1.5px dashed var(--border); border-radius: 14px; padding: 18px 14px; margin-bottom: 16px; color: var(--text-soft); background: var(--panel); }
	.hidden-post span { font-size: 1.4rem; }
	.hidden-post p { margin: 6px 0 0; font-weight: 600; }
	.row { display: flex; gap: 10px; justify-content: center; }
	.row .btn { min-width: 120px; }
</style>
