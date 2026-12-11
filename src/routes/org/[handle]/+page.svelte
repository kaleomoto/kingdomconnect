<!-- A church's or business's page: its name and posts (file 04; the full pages come with files 09 and 10) -->
<script>
	import Avatar from '#lib/components/Avatar.svelte';
	import PostCard from '#lib/components/PostCard.svelte';
	let { data } = $props();
</script>

<svelte:head><title>{data.org.name} · Kingdom Connect</title></svelte:head>

<section class="card head">
	<Avatar name={data.org.name} size={56} kind={data.org.type} />
	<div>
		<h1>{data.org.name}</h1>
		<p class="muted"><span class="kind">{data.org.type === 'church' ? '⛪ CHURCH' : '🏪 BUSINESS'}</span> <span class="mono">@{data.org.handle}.tru</span></p>
	</div>
</section>

{#each data.posts as post (post.id)}
	<PostCard {post} action="?/love" />
{:else}
	<div class="card muted">No posts yet.</div>
{/each}

<style>
	.head { display: flex; gap: 14px; align-items: center; }
	h1 { margin: 0; font-size: 1.3rem; }
	p { margin: 2px 0 0; font-size: 0.85rem; }
	.kind { font-weight: 900; font-size: 0.7rem; color: #7c3aed; }
</style>
