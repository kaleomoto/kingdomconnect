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

{#if data.lists.offers.length || data.lists.needs.length}
	<section class="card lists" aria-label="Offers and needs">
		{#if data.lists.offers.length}<div><span class="label">Offers</span><p class="chips">{#each data.lists.offers as i}<span class="chip o">{i}</span>{/each}</p></div>{/if}
		{#if data.lists.needs.length}<div><span class="label">Needs</span><p class="chips">{#each data.lists.needs as i}<span class="chip n">{i}</span>{/each}</p></div>{/if}
		{#if data.user?.handle === data.who.handle}<a href="/match">Edit in MatchConnect</a>{/if}
	</section>
{/if}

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
	.lists { display: grid; gap: 8px; }
	.chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0 0; }
	.chip { border-radius: 99px; padding: 3px 10px; font-weight: 800; font-size: 0.78rem; }
	.chip.o { background: var(--offer-bg); color: var(--offer); }
	.chip.n { background: var(--need-bg); color: var(--need); }
	.avatar { width: 56px; height: 56px; border-radius: 16px; display: inline-flex; align-items: center; justify-content: center; background: var(--teal-bg); color: var(--teal-dk); font-weight: 900; font-size: 1.4rem; }
</style>
