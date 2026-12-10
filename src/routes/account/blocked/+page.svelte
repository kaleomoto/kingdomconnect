<!-- 🚫 Blocked accounts: blocking only changes what you see, and can be undone here -->
<script>
	import { enhance } from '$app/forms';
	import Avatar from '#lib/components/Avatar.svelte';
	let { data, form } = $props();
	const LABEL = { person: 'Person', church: 'Church', business: 'Business' };
</script>

<svelte:head><title>Blocked accounts · Kingdom Connect</title></svelte:head>

<h1>🚫 Blocked accounts</h1>
<p class="muted">Their posts, matches and search results stay out of your sight. Nothing changes for them, and they aren’t told.</p>
{#if form?.unblocked}<p class="ok" role="status">Unblocked {form.unblocked}</p>{/if}
{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

{#if data.blocked.length}
	<ul class="list" aria-label="Blocked accounts">
		{#each data.blocked as b (b.type + b.id)}
			<li class="row" data-blocked={b.name}>
				<Avatar name={b.name} kind={b.type} pic={b.photo} size={38} />
				<span class="name">{b.name}</span>
				<span class="tag {b.type}" data-blocked-kind>{LABEL[b.type].toUpperCase()}</span>
				<form method="POST" action="?/unblock" use:enhance>
					<input type="hidden" name="type" value={b.type} /><input type="hidden" name="id" value={b.id} />
					<button class="unblock" aria-label={`Unblock ${b.name}`}>Unblock</button>
				</form>
			</li>
		{/each}
	</ul>
{:else}
	<p class="empty">You haven’t blocked anyone.</p>
{/if}

<style>
	h1 { font-size: 1.35rem; margin: 0 0 6px; }
	.list { list-style: none; padding: 0; margin: 14px 0 0; display: flex; flex-direction: column; gap: 8px; }
	.row { display: flex; align-items: center; gap: 10px; background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 9px 12px; }
	.name { flex: 1; min-width: 0; font-weight: 800; font-size: 0.85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.tag { font-size: 0.55rem; font-weight: 900; border-radius: 99px; padding: 2px 7px; color: var(--teal-dk); background: var(--teal-bg); }
	.tag.church { color: #7c3aed; background: #7c3aed18; }
	.tag.business { color: #b45309; background: #f59e0b22; }
	.unblock { padding: 5px 10px; border: 1px solid color-mix(in srgb, var(--teal) 35%, transparent); border-radius: 8px; font: 800 0.68rem var(--font); color: var(--teal-dk); background: color-mix(in srgb, var(--teal) 10%, transparent); cursor: pointer; }
	.empty { text-align: center; padding: 20px 0; color: var(--text-soft); font-weight: 700; font-size: 0.85rem; }
</style>
