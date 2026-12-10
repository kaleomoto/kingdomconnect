<script>
	import PostCard from '#lib/components/PostCard.svelte';
	let { data } = $props();
</script>

<svelte:head><title>{data.who.name} · Kingdom Connect</title></svelte:head>

<section class="card profile">
	<span class="avatar" aria-hidden="true">{data.who.name.slice(0, 1).toUpperCase()}</span>
	<div>
		<h1>{data.who.name}</h1>
		<p class="muted mono">@{data.who.handle}.tru</p>
	</div>
	{#if data.user && data.user.handle !== data.who.handle}
		<a class="btn secondary" href={`/wallet?to=${data.who.handle}`}>Send TRUcoin</a>
	{:else if data.user}
		<a class="btn secondary" href="/account">Account</a>
	{/if}
</section>

{#each data.posts as post (post.id)}
	<PostCard {post} />
{:else}
	<div class="card muted">No posts yet.</div>
{/each}

<style>
	.profile { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
	.profile div { flex: 1; min-width: 0; }
	.profile h1 { margin: 0; }
	.profile p { margin: 2px 0 0; }
	.avatar { width: 56px; height: 56px; border-radius: 16px; display: inline-flex; align-items: center; justify-content: center; background: var(--teal-bg); color: var(--teal-dk); font-weight: 900; font-size: 1.4rem; }
</style>
