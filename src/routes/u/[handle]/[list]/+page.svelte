<script>
	import { enhance } from '$app/forms';
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { PIN_MAX } from '#lib/profile-rules.js';
	import { regionName } from '#lib/places.js';
	let { data, form } = $props();
	const supporters = $derived(data.list === 'supporters');
	const first = $derived(data.who.name.split(' ')[0]);
	const TYPE = { person: null, church: ['⛪', 'Church', '#7c3aed'], business: ['🏢', 'Business', '#d97706'] };
	const T = $derived(supporters
		? { title: `💛 Supporters (${data.total})`, all: data.isOwn ? 'All supporters' : `${first}’s supporters`,
			empty: data.isOwn ? 'No supporters yet — people become your supporters when they send 💛 love to your posts.' : `${first} has no supporters yet. People become supporters when they send 💛 love.` }
		: { title: `💛 Supporting (${data.total})`, all: data.isOwn ? 'All supporting' : `${first} is supporting`,
			empty: data.isOwn ? 'Not supporting anyone yet — send a 💛 love to a post to become a supporter.' : `${first} isn’t supporting anyone yet.` });

	let query = $state('');
	const q = $derived(query.trim().toLowerCase().replace(/^@/, ''));
	const matches = (e) => !q || [e.name, e.handle, e.city, TYPE[e.type]?.[1]].some((v) => String(v ?? '').toLowerCase().includes(q));
	const pinned = $derived(data.pinned.filter(matches));
	const rest = $derived(data.rest.filter(matches));
	const where = (e) => [e.city, e.region && (e.country === 'US' ? e.region : regionName(e.country, e.region))].filter(Boolean).join(', ');

	let openFor = $state(null);
	let slot = $state('1');
	const keyOf = (e) => `${e.type}:${e.id}`;
	function toggle(e) {
		const k = keyOf(e);
		if (openFor === k) { openFor = null; return; }
		openFor = k;
		slot = String(e.slot ?? data.pinned.length + 1);
	}
	const done = () => async ({ update }) => { openFor = null; await update(); };
</script>

<svelte:head><title>{supporters ? 'Supporters' : 'Supporting'} · {data.who.name} · Kingdom Connect</title></svelte:head>

<a class="back" href={`/u/${data.who.handle}`}><Icon name="chevLeft" size={16} sw={2.4} />{data.isOwn ? 'Your profile' : data.who.name}</a>

<section class="card list" data-support-list={data.list}>
	<h1>{T.title}</h1>

	{#if supporters && !data.isOwn && data.iSupport}
		<form method="POST" action="?/stop" class="you" use:enhance>
			<span>✓ You support {first}</span>
			<input type="hidden" name="type" value="person" /><input type="hidden" name="id" value={data.who.id} />
			<button class="stopbtn">Stop supporting</button>
		</form>
	{/if}

	{#if data.total > 0}
		<label class="search"><Icon name="search" size={16} /><span class="sr-only">Search {supporters ? 'supporters' : 'supporting'}</span>
			<input type="search" bind:value={query} placeholder={`Search ${supporters ? 'supporters' : 'supporting'} — name, @username, city…`} /></label>
	{/if}
	{#if form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}

	{#snippet row(e)}
		{@const t = TYPE[e.type]}
		{@const k = keyOf(e)}
		<li class="row" class:moved={form?.moved === e.id} data-support-row={e.handle} data-slot={e.slot ?? undefined}>
			{#if e.slot}<span class="slot" aria-label={`Number ${e.slot}`}>{e.slot}</span>{/if}
			<Avatar name={e.name} size={40} kind={e.type} pic={e.photo} />
			<span class="who">
				{#if e.type === 'person' && e.handle}<a href={`/u/${e.handle}`}><strong>{e.name}</strong></a>{:else}<strong>{e.name}</strong>{/if}
				<small>{[e.handle ? `@${e.handle}.tru` : '', where(e)].filter(Boolean).join(' · ')}{#if t}<span class="tag" style={`color:${t[2]}`}>{` · ${t[0]} ${t[1]}`}</span>{/if}</small>
			</span>
			{#if data.isOwn}
				<button class="opts" aria-label={`Options for ${e.name}`} aria-expanded={openFor === k} onclick={() => toggle(e)}><Icon name="dots" size={20} /></button>
			{/if}
		</li>
		{#if data.isOwn && openFor === k}
			<li class="editor">
				<form method="POST" action="?/pin" use:enhance={done}>
					<input type="hidden" name="type" value={e.type} /><input type="hidden" name="id" value={e.id} />
					<label for={`slot-${e.id}`}>{e.slot ? 'Move to number' : 'Pin as number'}</label>
					<input id={`slot-${e.id}`} name="slot" type="number" inputmode="numeric" min="1" max={e.slot ? data.pinned.length : data.pinned.length + 1} bind:value={slot} />
					<span class="of">of {e.slot ? data.pinned.length : data.pinned.length + 1}</span>
					<button class="gold" disabled={!e.slot && data.pinned.length >= PIN_MAX}>{e.slot ? 'Move' : 'Pin'}</button>
				</form>
				{#if e.slot}
					<form method="POST" action="?/unpin" use:enhance={done}><input type="hidden" name="type" value={e.type} /><input type="hidden" name="id" value={e.id} /><button class="red">Unpin</button></form>
				{/if}
				{#if !supporters}
					<form method="POST" action="?/stop" use:enhance={done}><input type="hidden" name="type" value={e.type} /><input type="hidden" name="id" value={e.id} /><button class="red">Stop supporting</button></form>
				{/if}
				<button class="plain" onclick={() => (openFor = null)}>Cancel</button>
				{#if !e.slot && data.pinned.length >= PIN_MAX}<p class="full">Featured is full — unpin someone to make room (max {PIN_MAX}).</p>{/if}
			</li>
		{/if}
	{/snippet}

	{#if data.total === 0}
		<p class="empty">{T.empty}</p>
	{:else}
		{#if data.pinned.length}
			<h2 class="sec">Featured <span>{data.pinned.length}/{PIN_MAX}</span></h2>
			<ol class="rows" data-featured>{#each pinned as e (keyOf(e))}{@render row(e)}{/each}</ol>
		{/if}
		{#if data.rest.length}
			<h2 class="sec">{T.all}</h2>
			<ul class="rows" data-all>{#each rest as e (keyOf(e))}{@render row(e)}{/each}</ul>
		{/if}
		{#if q && !pinned.length && !rest.length}<p class="empty">No one matches “{query.trim()}”.</p>{/if}
		{#if data.isOwn}<p class="muted tip">Tap ⋯ to feature someone in a numbered spot{supporters ? '' : ' or stop supporting them'}. Only you see these controls.</p>{/if}
	{/if}
</section>

<style>
	.back { display: inline-flex; align-items: center; gap: 2px; font-weight: 800; text-decoration: none; margin-bottom: 10px; }
	h1 { font-size: 1.15rem; margin: 0 0 12px; }
	.you { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 10px; background: #fdf2f8; border: 1px solid #f9a8d4; border-radius: 12px; padding: 8px 12px; }
	.you span { font-size: 0.78rem; font-weight: 800; color: #b5328a; }
	.stopbtn { background: #fff; border: 1px solid #f9a8d4; border-radius: 99px; padding: 4px 12px; font: 800 0.72rem var(--font); color: #b5328a; cursor: pointer; }
	.search { display: flex; align-items: center; gap: 8px; border: 1.5px solid var(--border); border-radius: 12px; padding: 0 12px; color: var(--text-soft); margin-bottom: 8px; }
	.search:focus-within { outline: 2px solid var(--teal); outline-offset: 1px; }
	.search input { border: none; padding: 10px 0; outline: none; }
	.sec { display: flex; justify-content: space-between; font-size: 0.72rem; font-weight: 900; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-soft); margin: 14px 0 4px; }
	.sec span { font-variant-numeric: tabular-nums; }
	.rows { list-style: none; margin: 0; padding: 0; }
	.row { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid #f3f4f6; transition: background 0.6s; }
	.row.moved { background: var(--gold-bg); }
	.slot { width: 24px; height: 24px; border-radius: 8px; background: var(--gold-bg); color: var(--gold); font-size: 0.75rem; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; font-variant-numeric: tabular-nums; }
	.who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
	.who a { color: var(--text); text-decoration: none; }
	.who strong { font-size: 0.92rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.who small { font-size: 0.75rem; font-weight: 600; color: var(--text-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.tag { font-weight: 800; }
	.opts { width: 36px; height: 36px; border: none; background: transparent; border-radius: 18px; color: var(--text-md); cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
	.opts:hover, .opts[aria-expanded='true'] { background: #f3f4f6; }
	.editor { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 8px 10px; margin: 4px 0 6px; background: #fff; border: 1.5px solid #b7791f55; border-radius: 10px; }
	.editor form { display: flex; align-items: center; gap: 6px; margin: 0; flex-wrap: wrap; }
	.editor label { font-size: 0.75rem; font-weight: 800; color: var(--text-md); }
	.editor input[type='number'] { width: 64px; padding: 6px 8px; font-size: 0.82rem; text-align: center; }
	.of { font-size: 0.7rem; font-weight: 700; color: var(--text-soft); }
	.editor button { padding: 6px 12px; border-radius: 8px; cursor: pointer; font: 900 0.75rem var(--font); }
	.gold { border: none; background: linear-gradient(135deg, var(--gold), #d69e2e); color: #fff; }
	.gold:disabled { background: var(--panel); color: var(--text-soft); }
	.red { border: 1px solid #dc262644; background: #fff5f5; color: var(--red); }
	.plain { border: 1px solid var(--border); background: var(--panel); color: var(--text-md); }
	.full { flex-basis: 100%; margin: 2px 0 0; font-size: 0.75rem; font-weight: 700; color: var(--red); }
	.empty { color: var(--text-soft); font-size: 0.9rem; font-weight: 600; text-align: center; padding: 20px 0; margin: 0; }
	.tip { margin: 12px 0 0; }
</style>
