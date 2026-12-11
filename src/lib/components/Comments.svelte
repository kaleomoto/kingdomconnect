<!-- Comments and replies under a post, with @tags and TRUgv for their writers (file 04) -->
<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Avatar from './Avatar.svelte';
	import RichText from './RichText.svelte';
	import TagInput from './TagInput.svelte';
	import { blockedWordsInAll, filterMessage } from '#lib/wordfilter.js';
	let { post, actionBase = '/feed', onstatus } = $props();

	let open = $state(false);
	let body = $state('');
	let replyTo = $state(null); // the comment being answered
	let reply = $state('');
	let giving = $state(null); // the comment or reply TRUgv is being sent to
	let amount = $state('');
	let form = $state(), replyForm = $state();

	const voice = $derived.by(() => {
		const a = page.data.acting;
		const v = a?.current && a.voices.find((x) => `${x.type}:${x.id}` === a.current);
		return v ?? null;
	});
	const meName = $derived(voice?.name ?? page.data.user?.name ?? '');
	const hits = $derived(blockedWordsInAll(body));
	const replyHits = $derived(blockedWordsInAll(reply));
	const ready = $derived(body.trim().length > 0 && hits.length === 0);
	const replyReady = $derived(reply.trim().length > 0 && replyHits.length === 0);
	const n = $derived(post.commentCount ?? 0);

	const done = (reset) => async ({ result, update }) => {
		if (result.type === 'success') { reset?.(); if (result.data?.message) onstatus?.(result.data.message, 'ok'); }
		else if (result.type === 'failure') onstatus?.(result.data?.error ?? 'Something went wrong', 'error');
		await update({ reset: false, invalidateAll: true });
	};
</script>

<div class="comments">
	<button type="button" class="toggle" aria-expanded={open} onclick={() => (open = !open)}>
		💬 {n > 0 ? `${n} comment${n === 1 ? '' : 's'}` : 'Add a comment'} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
	</button>

	{#if open}
		{#if voice}<p class="as" data-commenting-as>Commenting as <b>{voice.name}</b> · change it in the top bar</p>{/if}
		<form bind:this={form} method="POST" action={`${actionBase}?/comment`} class="row write" use:enhance={() => done(() => (body = ''))}>
			<input type="hidden" name="postId" value={post.id} />
			<Avatar name={meName} size={28} kind={voice?.type ?? 'person'} />
			<TagInput bind:value={body} label="Write a comment" placeholder={voice ? `Comment as ${voice.name}… type @ to tag` : 'Write a comment… type @ to tag'}
				onenter={() => ready && form.requestSubmit()} />
			<button class="post" disabled={!ready}>Post</button>
		</form>
		{#if hits.length}<p class="error" role="alert" data-filter-note>⚠ {filterMessage(hits)}</p>{/if}

		<ul class="list">
			{#each post.comments ?? [] as c (c.id)}
				<li class="comment" data-comment={c.id}>
					{@render one(c, false)}
					{#if c.replies.length}
						<ul class="replies">
							{#each c.replies as r (r.id)}<li class="comment reply" data-reply={r.id}>{@render one(r, true)}</li>{/each}
						</ul>
					{/if}
					{#if replyTo === c.id}
						<form bind:this={replyForm} method="POST" action={`${actionBase}?/comment`} class="row write replybox" use:enhance={() => done(() => { reply = ''; replyTo = null; })}>
							<input type="hidden" name="postId" value={post.id} />
							<input type="hidden" name="parentId" value={c.id} />
							<TagInput bind:value={reply} name="body" label={`Reply to ${c.authorName}`} placeholder="Write a reply… type @ to tag"
								onenter={() => replyReady && replyForm.requestSubmit()} />
							<button class="post" disabled={!replyReady}>Reply</button>
						</form>
						{#if replyHits.length}<p class="error" role="alert" data-filter-note>⚠ {filterMessage(replyHits)}</p>{/if}
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

{#snippet one(c, isReply)}
	<div class="head">
		<Avatar name={c.authorName} size={isReply ? 24 : 30} pic={c.authorPhoto} kind={c.authorType} />
		<div class="bubble">
			<p class="by">
				{#if c.authorType === 'person'}<a href={`/u/${c.authorHandle}`}>{c.authorName}</a>{:else}<span>{c.authorName}</span>{/if}
				{#if c.authorType !== 'person'}<span class="kind">{c.authorType === 'church' ? '⛪ CHURCH' : '🏪 BUSINESS'}</span>{/if}
			</p>
			<p class="text"><RichText text={c.body} tags={post.tags} /></p>
		</div>
	</div>
	<div class="actions">
		{#if !isReply}<button type="button" class="link" onclick={() => { replyTo = replyTo === c.id ? null : c.id; reply = ''; }}>↩ Reply</button>{/if}
		{#if c.canGift}<button type="button" class="link" aria-expanded={giving === c.id} onclick={() => { giving = giving === c.id ? null : c.id; amount = ''; }}>💛 Send TRUgv</button>{/if}
		{#if BigInt(c.gifted) > 0n}<span class="muted gifted">💛 {Number(c.gifted).toLocaleString('en-US')} TRUgv</span>{/if}
		{#if c.canDelete}
			<form method="POST" action={`${actionBase}?/deleteComment`} use:enhance={() => done()}>
				<input type="hidden" name="commentId" value={c.id} />
				<button class="link danger" aria-label={isReply ? 'Delete my reply' : 'Delete my comment'}>Delete</button>
			</form>
		{/if}
	</div>
	{#if giving === c.id}
		<form method="POST" action={`${actionBase}?/gift`} class="row gift" use:enhance={() => done(() => { giving = null; amount = ''; })}>
			<input type="hidden" name="commentId" value={c.id} />
			<input name="amount" inputmode="numeric" bind:value={amount} placeholder="5" aria-label={`TRUgv to send to ${c.authorName}`} />
			<button class="btn small" disabled={!/^\d+$/.test(amount) || amount === '0'}>Send</button>
		</form>
	{/if}
{/snippet}

<style>
	.comments { margin-top: 8px; border-top: 1px solid var(--border); padding-top: 6px; }
	.toggle { background: none; border: none; padding: 6px 0; font: 700 0.82rem var(--font); color: var(--text-soft); cursor: pointer; }
	.as { font-size: 0.72rem; font-weight: 700; color: var(--text-soft); margin: 4px 0 6px; }
	.write { gap: 8px; align-items: center; flex-wrap: nowrap; margin-bottom: 10px; }
	.write :global(input) { border-radius: 99px; padding: 8px 12px; font-size: 0.85rem; }
	.post { padding: 8px 14px; border: none; border-radius: 99px; background: linear-gradient(135deg, var(--teal), var(--teal-dk)); color: #fff; font: 900 0.82rem var(--font); cursor: pointer; flex-shrink: 0; }
	.post:disabled { background: #eee; color: var(--text-soft); cursor: default; }
	.list, .replies { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
	.replies { margin: 8px 0 0 38px; }
	.replybox { margin: 8px 0 0 38px; }
	.head { display: flex; gap: 8px; align-items: flex-start; }
	.bubble { background: var(--panel); border-radius: 14px; padding: 6px 12px; min-width: 0; }
	.by { margin: 0; font-size: 0.78rem; font-weight: 800; display: flex; gap: 6px; align-items: center; }
	.by a { color: var(--text); text-decoration: none; }
	.kind { font-size: 0.6rem; font-weight: 900; color: #7c3aed; }
	.text { margin: 2px 0 0; font-size: 0.88rem; white-space: pre-wrap; overflow-wrap: anywhere; }
	.actions { display: flex; gap: 12px; align-items: center; margin: 2px 0 0 38px; }
	.actions form { margin: 0; }
	.link { background: none; border: none; padding: 2px 0; font: 800 0.75rem var(--font); color: var(--text-soft); cursor: pointer; }
	.danger { color: var(--red); }
	.gifted { font-size: 0.72rem; font-weight: 800; }
	.gift { gap: 6px; margin: 6px 0 0 38px; }
	.gift input { width: 90px; padding: 6px 10px; }
	.btn.small { padding: 6px 12px; font-size: 0.8rem; }
</style>
