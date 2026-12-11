<!-- Testimonials (file 11), after the prototype: leave one (optionally favorable or unfavorable), reply,
     delete your own, and — for the page's owner — pin as many as their Kingdom Pro plan allows. -->
<script>
	import { enhance } from '$app/forms';
	import Avatar from './Avatar.svelte';
	let { t, name, form = null, keep = '' } = $props();
	// Posting keeps the page's tab: "?tab=testimonials&/testify"
	const act = (n) => `?${keep ? `${keep}&` : ''}/${n}`;
	let sentiment = $state('');
	let replying = $state(null);
	const first = $derived(String(name).split(' ')[0]);
	const done = () => async ({ update }) => { await update({ reset: true }); sentiment = ''; replying = null; };
	const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	const PLAN = { 1: 'Kingdom Pro', 3: 'Kingdom Pro+' };
</script>

<section class="testimonials" data-testimonial-list>
	{#if form?.action === 'testimonial' && form.message}<p class="ok" role="status">{form.message}</p>{/if}
	{#if form?.action === 'testimonial' && form.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}

	{#if t.canWrite}
		<form method="POST" action={act('testify')} class="write" use:enhance={done}>
			<label for="testimonial-text">Leave a testimonial for {first}</label>
			<textarea id="testimonial-text" name="content" maxlength="2000" rows="3" placeholder="Share how they served you or impacted your community…" required>{form?.action === 'testimonial' ? form.draft ?? '' : ''}</textarea>
			<div class="marks" role="radiogroup" aria-label="Mark this testimonial">
				<button type="button" role="radio" class="mark fav" aria-checked={sentiment === 'favorable'} onclick={() => (sentiment = sentiment === 'favorable' ? '' : 'favorable')}>👍 Favorable</button>
				<button type="button" role="radio" class="mark unfav" aria-checked={sentiment === 'unfavorable'} onclick={() => (sentiment = sentiment === 'unfavorable' ? '' : 'unfavorable')}>👎 Unfavorable</button>
			</div>
			<input type="hidden" name="sentiment" value={sentiment} />
			<p class="hint">Marking it favorable or unfavorable is optional. You can delete your own testimonial any time; the owner can delete it after 6 months.</p>
			<button class="btn">Post Testimonial</button>
		</form>
	{/if}

	{#each t.list as x (x.id)}
		<article class="card one" class:pinned={x.pinned} class:fav={x.sentiment === 'favorable'} class:unfav={x.sentiment === 'unfavorable'} data-testimonial={x.author.name} data-sentiment={x.sentiment ?? 'none'} data-pinned={x.pinned}>
			{#if x.pinned}<div class="pinbar">📌 Pinned Testimonial</div>{/if}
			<div class="top">
				<a href={`/u/${x.author.handle}`}><Avatar name={x.author.name} pic={x.author.photo} size={34} /></a>
				<div class="who">
					<span><a href={`/u/${x.author.handle}`}><strong>{x.author.name}</strong></a>
						{#if x.sentiment === 'favorable'}<span class="badge fav" data-mark="favorable">👍 Favorable</span>{/if}
						{#if x.sentiment === 'unfavorable'}<span class="badge unfav" data-mark="unfavorable">👎 Unfavorable</span>{/if}
					</span>
					<small class="muted">{day(x.createdAt)}{#if t.isOwner && !x.canDelete && x.ownerCanDeleteIn > 0} · 🔒 You can delete in {x.ownerCanDeleteIn}d{/if}</small>
				</div>
				<div class="acts">
					{#if t.isOwner && t.limit > 0 && !x.pinned && t.pinned < t.limit}
						<form method="POST" action={act('tpin')} use:enhance={done}><input type="hidden" name="testimonialId" value={x.id} /><button class="mini gold" aria-label={`Pin ${x.author.name}'s testimonial`}>Pin</button></form>
					{/if}
					{#if t.isOwner && x.pinned}
						<form method="POST" action={act('tunpin')} use:enhance={done}><input type="hidden" name="testimonialId" value={x.id} /><button class="mini">Unpin</button></form>
					{/if}
					{#if x.canDelete}
						<form method="POST" action={act('tdelete')} use:enhance={done}><input type="hidden" name="testimonialId" value={x.id} /><button class="mini red" aria-label={x.mine ? 'Delete my testimonial' : `Delete ${x.author.name}'s testimonial`}>Delete</button></form>
					{/if}
				</div>
			</div>
			<p class="text">{x.content}</p>
			{#if x.replies.length}
				<ul class="replies">
					{#each x.replies as r (r.id)}
						<li data-reply={r.name}><a href={`/u/${r.handle}`}><strong>{r.name}</strong></a> {r.content}</li>
					{/each}
				</ul>
			{/if}
			{#if replying === x.id}
				<form method="POST" action={act('treply')} class="reply" use:enhance={done}>
					<input type="hidden" name="testimonialId" value={x.id} />
					<input name="content" maxlength="1000" placeholder="Write a reply…" aria-label={`Reply to ${x.author.name}`} required />
					<button class="mini teal">Reply</button>
					<button type="button" class="mini" onclick={() => (replying = null)}>Cancel</button>
				</form>
			{:else}
				<button class="link" onclick={() => (replying = x.id)}>Reply</button>
			{/if}
		</article>
	{:else}
		<div class="empty">No testimonials yet{t.canWrite ? '. Be the first to share one!' : ''}</div>
	{/each}

	{#if t.isOwner}
		<p class="plan" data-pin-plan>{t.limit === 0 ? 'Subscribe to Kingdom Pro to pin testimonials' : `${t.pinned}/${t.limit} pinned · ${PLAN[t.limit] ?? 'your plan'}`}</p>
	{/if}
</section>

<style>
	.testimonials { display: flex; flex-direction: column; gap: 10px; padding: 12px 0; }
	.write { display: flex; flex-direction: column; gap: 8px; background: var(--card, #fff); border: 1px solid var(--border); border-radius: 16px; padding: 14px; }
	.write label { font-weight: 800; font-size: 0.8rem; }
	.marks { display: flex; gap: 6px; }
	.mark { flex: 1; padding: 7px; border-radius: 10px; border: 1.5px solid var(--border); background: #fff; color: var(--text-soft); font-weight: 800; font-size: 12px; cursor: pointer; }
	.mark.fav[aria-checked='true'] { border-color: #16a34a; background: #16a34a18; color: #15803d; }
	.mark.unfav[aria-checked='true'] { border-color: #dc2626; background: #dc262618; color: #b91c1c; }
	.hint { margin: 0; font-size: 0.68rem; font-weight: 700; color: var(--text-soft); }
	.one { padding: 0; overflow: hidden; border-width: 1.5px; }
	.one.fav { border-color: #16a34a66; }
	.one.unfav { border-color: #dc262666; }
	.one.pinned { border-color: var(--gold, #e6a817); }
	.pinbar { background: linear-gradient(90deg, #e6a81722, transparent); padding: 5px 14px; font-size: 0.65rem; font-weight: 900; color: #b45309; }
	.top { display: flex; gap: 9px; align-items: center; padding: 12px 14px 0; }
	.who { flex: 1; display: flex; flex-direction: column; min-width: 0; }
	.who a { color: inherit; text-decoration: none; }
	.badge { font-size: 0.6rem; font-weight: 900; border-radius: 99px; padding: 2px 8px; margin-left: 4px; }
	.badge.fav { color: #15803d; background: #16a34a18; }
	.badge.unfav { color: #b91c1c; background: #dc262618; }
	.acts { display: flex; gap: 5px; }
	.mini { border-radius: 8px; padding: 3px 9px; font-weight: 800; font-size: 0.68rem; border: 1px solid var(--border); background: #fff; cursor: pointer; }
	.mini.gold { color: #b45309; border-color: #e6a81744; background: #fffbeb; }
	.mini.red { color: #b91c1c; border-color: #dc262633; background: #fff5f5; }
	.mini.teal { color: #fff; background: var(--teal); border-color: var(--teal); }
	.text { margin: 8px 14px; font-size: 0.88rem; line-height: 1.5; white-space: pre-wrap; }
	.replies { list-style: none; margin: 0 14px 6px 30px; padding: 0 0 0 10px; border-left: 2px solid var(--border); font-size: 0.82rem; display: flex; flex-direction: column; gap: 4px; }
	.replies a { color: inherit; text-decoration: none; }
	.reply { display: flex; gap: 6px; margin: 0 14px 12px; }
	.reply input { flex: 1; }
	.one > .link { margin: 0 14px 10px; font-size: 0.72rem; font-weight: 800; }
	.plan { text-align: center; font-size: 0.68rem; font-weight: 700; color: var(--text-soft); margin: 0; }
	.empty { text-align: center; padding: 24px; color: var(--text-soft); font-weight: 700; }
</style>
