<!-- One match: who they are, what of theirs meets your needs, and what of yours meets theirs (after the prototype) -->
<script>
	import Avatar from './Avatar.svelte';
	let { m } = $props();
	const offers = $derived((m.matchedOffers.length ? m.matchedOffers : m.offers).slice(0, 2));
	const needs = $derived((m.matchedNeeds.length ? m.matchedNeeds : m.needs).slice(0, 2));
	const org = $derived(m.kind !== 'person');
</script>

<article class="mcard" class:org data-match={m.name} data-kind={m.kind}>
	{#if m.mine}<span class="yours">YOURS</span>{/if}
	<Avatar name={m.name} size={64} kind={m.kind} />
	<h3>{m.name}</h3>
	{#if org}
		<p class="tag" style={`--c:${m.kind === 'church' ? '#7c3aed' : '#b45309'}`}>{m.kind === 'church' ? 'CHURCH' : 'BUSINESS'}{m.city ? ` · ${m.city}` : ''}</p>
	{:else}
		<p class="tag muted">@{m.handle}.tru{m.city ? ` · ${m.city}` : ''}</p>
	{/if}
	{#if offers.length}<p class="line"><span class="o">Offers:</span> {offers.join(', ')}</p>{/if}
	{#if needs.length}<p class="line"><span class="n">Needs:</span> {needs.join(', ')}</p>{/if}
	{#if m.mine && !m.offers.length && !m.needs.length}<p class="line hint">No offers or needs yet — add them so others can match</p>{/if}
	{#if !m.mine && m.handle && m.couple}
		<a class="go couple" href={`/connect/to/${m.handle}`} aria-label={`Connect with ${m.couple}`} data-couple-connect>💍 CONNECT</a>
	{:else if !m.mine && m.handle}<a class="go" href={`/connect/to/${m.handle}`} aria-label={`Connect with ${m.name}`}>CONNECT</a>{/if}
	{#if !org}<a class="go plain" href={`/u/${m.handle}`}>See profile</a>{/if}
</article>

<style>
	.go.couple { background: #C2185B; color: #fff; }
	.mcard { position: relative; flex-shrink: 0; width: 156px; background: #fff; border: 1px solid var(--border); border-radius: 18px; padding: 14px 12px; text-align: center; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06); display: flex; flex-direction: column; align-items: center; scroll-snap-align: start; }
	.mcard.org { border-color: color-mix(in srgb, #7c3aed 25%, white); }
	.mcard[data-kind='business'] { border-color: color-mix(in srgb, #b45309 25%, white); }
	h3 { font-size: 0.82rem; font-weight: 900; margin: 8px 0 2px; line-height: 1.2; overflow-wrap: anywhere; }
	.tag { font-size: 0.6rem; font-weight: 900; letter-spacing: 0.4px; margin: 0 0 6px; color: var(--c, inherit); overflow-wrap: anywhere; }
	.line { font-size: 0.62rem; font-weight: 700; color: var(--text-md); margin: 0 0 2px; line-height: 1.4; }
	.o { color: var(--offer); font-weight: 800; }
	.n { color: var(--need); font-weight: 800; }
	.hint { color: var(--teal-dk); font-weight: 800; }
	.go { margin-top: auto; width: 100%; padding: 6px 0; border-radius: 99px; background: linear-gradient(135deg, var(--teal), var(--teal-dk)); color: #fff; font-weight: 900; font-size: 0.7rem; letter-spacing: 0.4px; text-decoration: none; }
	.mcard .go { margin-top: 8px; }
	.mcard .go + .go { margin-top: 4px; }
	.go.plain { background: none; color: var(--teal-dk); }
	.yours { position: absolute; top: 10px; left: 10px; background: var(--teal-dk); color: #fff; border-radius: 99px; padding: 2px 7px; font-weight: 900; font-size: 0.5rem; letter-spacing: 0.5px; }
</style>
