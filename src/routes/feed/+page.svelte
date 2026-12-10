<script>
	import { enhance } from '$app/forms';
	import PostCard from '#lib/components/PostCard.svelte';
	import { textIsClean } from '#lib/wordfilter.js';
	let { data, form } = $props();
	let type = $state('post');
	let content = $state('');
	let busy = $state(false);
	const TYPES = [['post', 'Post'], ['offer', '✦ Offer'], ['need', '◎ Need'], ['testimony', '🙏 Testimony']];
</script>

<svelte:head><title>Home · Kingdom Connect</title></svelte:head>

<form id="compose" method="POST" action="?/post" class="card" use:enhance={() => { busy = true; return async ({ result, update }) => { if (result.type === 'success') content = ''; await update({ reset: false }); busy = false; }; }}>
	<label class="label" for="content">Share with the community</label>
	<div class="row" role="radiogroup" aria-label="Post type" style="margin-bottom:8px">
		{#each TYPES as [k, l]}
			<button type="button" class="chip" role="radio" aria-checked={type === k} onclick={() => (type = k)}>{l}</button>
		{/each}
	</div>
	<input type="hidden" name="type" value={type} />
	<textarea id="content" name="content" bind:value={content} maxlength="5000" placeholder="What's on your heart?"></textarea>
	{#if content && !textIsClean(content)}<p class="error" role="alert">Please reword that — Kingdom Connect doesn't allow profanity or slurs.</p>{/if}
	{#if form?.action === 'post' && form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<div class="row" style="justify-content:flex-end;margin-top:8px">
		<button class="btn" disabled={busy || !content.trim() || !textIsClean(content)}>Post</button>
	</div>
</form>

{#if form?.action === 'love'}
	{#if form?.error}<p class="error" role="alert">⚠ {form.error}</p>{:else if form?.loved}<p class="ok" role="status">♥ Loved with {form.loved} TRUgv</p>{/if}
{/if}

{#each data.posts as post (post.id)}
	<PostCard {post} />
{:else}
	<div class="card muted">No posts yet. Be the first to share something.</div>
{/each}
