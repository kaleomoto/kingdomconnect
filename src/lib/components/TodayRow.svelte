<!-- The Today row at the top of Home (file 11), after the prototype: a "+ Prayer" bubble, then live churches
     (with a red LIVE ring), my services later today, my prayer requests, today's events and other people's
     prayers. Tapping a bubble opens the Today viewer: tap the right or left side, or press → and ←, to move. -->
<script>
	import { enhance } from '$app/forms';
	import Avatar from './Avatar.svelte';
	let { items = [], me, form = null } = $props();

	const MAX = 280, MIN = 5;
	const PRAYER_ACTIONS = ['prayer', 'pray', 'unpray'];
	let open = $state(null); // index in the viewer, or null
	let sharing = $state(false);
	let text = $state('');
	let anonymous = $state(false);
	let viewer = $state();
	const left = $derived(MAX - text.length);
	const ok = $derived(text.trim().length >= MIN && left >= 0);
	const item = $derived(open == null ? null : items[open] ?? null);
	const ICON = { live: '⛪', service: '⛪', event: '📅', prayer: '🙏' };
	const aria = (it) => it.kind === 'live' ? `${it.title}, live now` : it.kind === 'service' ? `${it.title}, ${it.subtitle}` : it.kind === 'event' ? `${it.title}, ${it.label}` : `Prayer request from ${it.mine ? 'you' : it.label}`;
	const short = (n) => n.replace(/(\s+(Church|Chapel|Fellowship|Community|Baptist))+$/i, '');
	const next = () => { if (open == null) return; open = open < items.length - 1 ? open + 1 : null; };
	const prev = () => { if (open != null && open > 0) open -= 1; };
	function key(e) {
		if (open == null) return;
		if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
		else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
		else if (e.key === 'Escape') open = null;
	}
	$effect(() => { if (open != null && viewer) viewer.focus(); });
	// After praying or removing, stay on the same story (or close if it's gone)
	const stay = () => async ({ update }) => { const at = open; await update({ reset: false }); open = at != null && at < items.length ? at : null; };
	const shared = () => async ({ result, update }) => { await update({ reset: false }); if (result.type === 'success') { sharing = false; text = ''; anonymous = false; } };
	const ends = (iso) => { const m = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
</script>

<svelte:window onkeydown={key} />

<section class="today" aria-label="Today" data-today>
	<div class="head"><h2>Today</h2><span class="muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</span></div>
	{#if PRAYER_ACTIONS.includes(form?.action) && form.message}<p class="ok" role="status" data-today-message>{form.message}</p>{/if}
	{#if PRAYER_ACTIONS.includes(form?.action) && form.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
	<ul class="row" role="list">
		<li>
			<button class="bubble add" onclick={() => (sharing = true)} aria-label="Share a prayer request">
				<span class="ring dashed"><Avatar name={me.name} pic={me.photo} size={50} /><span class="plus" aria-hidden="true">+</span></span>
				<span class="lbl">Prayer</span>
			</button>
		</li>
		{#each items as it, i (it.id)}
			<li data-today-item={it.kind} data-today-id={it.id}>
				<button class="bubble" onclick={() => (open = i)} aria-label={aria(it)}>
					<span class="ring {it.kind}" data-live-ring={it.kind === 'live' ? '' : undefined}>
						<span class="inner">
							{#if it.kind === 'prayer' && !it.anonymous && (it.mine ? me : it.author)}
								<Avatar name={it.mine ? me.name : it.author.name} pic={it.mine ? me.photo : it.author.photo} size={48} />
							{:else}<span class="emoji" aria-hidden="true">{ICON[it.kind]}</span>{/if}
						</span>
						{#if it.kind === 'live'}<span class="live" aria-hidden="true">LIVE</span>{/if}
					</span>
					<span class="lbl">{it.kind === 'live' || it.kind === 'service' ? short(it.title) : it.label}</span>
				</button>
			</li>
		{/each}
	</ul>
</section>

{#if sharing}
	<div class="sheet-bg" role="presentation" onclick={(e) => e.target === e.currentTarget && (sharing = false)}>
		<form method="POST" action="?/prayer" class="sheet" use:enhance={shared} role="dialog" aria-modal="true" aria-label="Prayer request">
			<h2>🙏 Prayer request</h2>
			<p class="muted">Shows at the top of everyone's Home for 24 hours, then disappears. You'll see who prayed.</p>
			<textarea name="text" bind:value={text} rows="4" maxlength={MAX + 20} placeholder="What can we pray with you about today?" aria-label="Prayer request"></textarea>
			<div class="opts">
				<label><input type="checkbox" name="anonymous" bind:checked={anonymous} /> Share without my name</label>
				<span class="count" class:over={left < 0}>{left}</span>
			</div>
			<button class="btn purple" disabled={!ok}>🙏 Share for 24 hours</button>
			<button type="button" class="link" onclick={() => (sharing = false)}>Cancel</button>
		</form>
	</div>
{/if}

{#if item}
	<div class="viewer-bg">
		<div class="viewer {item.kind}" bind:this={viewer} tabindex="-1" role="dialog" aria-modal="true" aria-label={`Today: ${item.title}`} data-today-viewer={item.id}>
			<div class="bars" aria-hidden="true">{#each items as _, i (i)}<span class:on={i <= open}></span>{/each}</div>
			<div class="vhead">
				<div class="vwho">
					<strong>{#if item.kind === 'live'}<span class="tag">LIVE</span>{/if}{item.title}</strong>
					<small>{item.kind === 'prayer' ? `Disappears in ${ends(item.endsAt)}` : item.subtitle}</small>
				</div>
				<button class="close" onclick={() => (open = null)} aria-label="Close">✕</button>
			</div>
			<div class="stage">
				<button class="side l" onclick={prev} disabled={open === 0} aria-label="Previous">{open > 0 ? '‹' : ''}</button>
				<button class="side r" onclick={next} aria-label={open < items.length - 1 ? 'Next' : 'Close'}>›</button>
				<div class="content" data-today-content>
					{#if item.kind === 'prayer'}<div class="big" aria-hidden="true">🙏</div><p class="ptext">{item.body}</p>
					{:else if item.kind === 'live'}<div class="big" aria-hidden="true">🔴</div><p class="ptext">{item.subtitle}</p><p>{item.title} is streaming now{item.city ? ` from ${item.city}` : ''}. Worship with them wherever you are.</p>
					{:else if item.kind === 'service'}<div class="big" aria-hidden="true">⛪</div><p class="ptext">{item.subtitle}</p>
					{:else}<div class="big" aria-hidden="true">📅</div><p class="ptext">{item.title}</p><p>{item.subtitle}</p>{/if}
				</div>
			</div>
			{#if form?.action === 'pray' && form.message}<p class="vmsg" role="status">{form.message}</p>{/if}
			<div class="foot">
				{#if item.kind === 'prayer' && !item.mine}
					{#if item.iPrayed}
						<button class="vbtn" disabled aria-pressed="true">🙏 You prayed · {item.praying} praying</button>
					{:else}
						<form method="POST" action="?/pray" use:enhance={stay}><input type="hidden" name="requestId" value={item.id} /><button class="vbtn solid">🙏 I prayed for this{item.praying ? ` · ${item.praying} praying` : ''}</button></form>
					{/if}
					{#if item.author}<a class="vbtn" href={`/u/${item.author.handle}`}>View {item.author.name.split(' ')[0]}'s profile</a>{/if}
				{:else if item.kind === 'prayer'}
					<p class="who">{item.prayedBy.length ? `🙏 ${item.prayedBy.length} praying: ${item.prayedBy.slice(0, 4).join(', ')}${item.prayedBy.length > 4 ? ` and ${item.prayedBy.length - 4} more` : ''}` : 'No one has prayed yet — your church family will see this today.'}</p>
					<form method="POST" action="?/unpray" use:enhance={stay}><input type="hidden" name="requestId" value={item.id} /><button class="vbtn">Remove my request</button></form>
				{:else if item.kind === 'live'}
					{#if item.streamUrl}<a class="vbtn solid" href={item.streamUrl} target="_blank" rel="noopener noreferrer nofollow">▶ Watch live</a>{/if}
					<a class="vbtn" href={`/org/${item.handle}`}>Open church page</a>
				{:else if item.kind === 'service'}
					<a class="vbtn solid" href={`/org/${item.handle}`}>Open church page</a>
				{:else}
					<a class="vbtn solid" href={`/p/${item.postId}`}>See event</a>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.today { margin: 0 0 14px; padding-bottom: 10px; border-bottom: 1px solid var(--border); }
	.head { display: flex; align-items: baseline; justify-content: space-between; }
	.head h2 { font-size: 1rem; margin: 0 0 8px; }
	.head span { font-size: 0.7rem; font-weight: 700; }
	.row { list-style: none; margin: 0; padding: 2px 0; display: flex; gap: 12px; overflow-x: auto; scrollbar-width: none; }
	.bubble { width: 66px; background: none; border: none; padding: 0; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; }
	.ring { position: relative; width: 62px; height: 62px; border-radius: 10px; padding: 2px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; }
	.ring.dashed { border: 2px dashed var(--border); background: var(--card, #fff); }
	.ring.live { background: conic-gradient(#ef4444, #f97316, #ef4444); }
	.ring.service { background: conic-gradient(#a78bfa, #7c3aed, #a78bfa); }
	.ring.event { background: conic-gradient(#38bdf8, #0369a1, #38bdf8); }
	.ring.prayer { background: conic-gradient(#f0abfc, #a855f7, #f0abfc); }
	.inner { width: 100%; height: 100%; border-radius: 8px; background: #fff; display: flex; align-items: center; justify-content: center; overflow: hidden; }
	.emoji { font-size: 26px; }
	.plus { position: absolute; right: -4px; bottom: -4px; width: 22px; height: 22px; border-radius: 50%; background: var(--teal); color: #fff; border: 2px solid #fff; display: flex; align-items: center; justify-content: center; font-weight: 900; }
	.live { position: absolute; left: 50%; bottom: -7px; transform: translateX(-50%); background: #ef4444; color: #fff; font-weight: 900; font-size: 9px; letter-spacing: 0.6px; padding: 1px 6px; border-radius: 5px; border: 2px solid #fff; }
	.lbl { font-size: 11px; font-weight: 800; width: 100%; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text); margin-top: 2px; }
	.sheet-bg, .viewer-bg { position: fixed; inset: 0; z-index: 3000; background: rgba(0, 0, 0, 0.6); display: flex; justify-content: center; align-items: flex-end; }
	.sheet { background: #fff; width: 100%; max-width: 480px; border-radius: 20px 20px 0 0; padding: 18px; display: flex; flex-direction: column; gap: 10px; }
	.sheet h2 { margin: 0; font-size: 1.05rem; }
	.sheet p { margin: 0; font-size: 0.8rem; font-weight: 700; }
	.opts { display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem; font-weight: 800; }
	.count { font-weight: 800; color: var(--text-soft); }
	.count.over { color: #dc2626; }
	.btn.purple { background: linear-gradient(135deg, #7c3aed, #a855f7); }
	.viewer-bg { align-items: stretch; background: rgba(0, 0, 0, 0.85); }
	.viewer { position: relative; width: 100%; max-width: 480px; display: flex; flex-direction: column; color: #fff; outline: none; background: linear-gradient(160deg, #3b0764, #6b21a8 45%, #1e1b4b); }
	.viewer.live { background: linear-gradient(160deg, #450a0a, #7f1d1d 45%, #1c1917); }
	.viewer.service { background: linear-gradient(160deg, #2e1065, #4c1d95 50%, #1e1b4b); }
	.viewer.event { background: linear-gradient(160deg, #0c4a6e, #075985 50%, #0f172a); }
	.bars { display: flex; gap: 3px; padding: 10px 12px 0; }
	.bars span { flex: 1; height: 3px; border-radius: 99px; background: rgba(255, 255, 255, 0.3); }
	.bars span.on { background: #fff; }
	.vhead { display: flex; align-items: center; gap: 10px; padding: 12px 14px; }
	.vwho { flex: 1; display: flex; flex-direction: column; min-width: 0; }
	.vwho small { color: rgba(255, 255, 255, 0.7); font-weight: 700; }
	.tag { background: #ef4444; border-radius: 4px; padding: 1px 5px; font-size: 10px; margin-right: 6px; }
	.close { background: rgba(255, 255, 255, 0.12); border: none; color: #fff; width: 36px; height: 36px; border-radius: 50%; cursor: pointer; font-size: 18px; }
	.stage { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; padding: 10px 26px; }
	.side { position: absolute; top: 0; bottom: 0; width: 28%; background: none; border: none; color: rgba(255, 255, 255, 0.5); font-size: 28px; cursor: pointer; z-index: 1; }
	.side.l { left: 0; text-align: left; padding-left: 6px; }
	.side.r { right: 0; text-align: right; padding-right: 6px; }
	.content { text-align: center; max-width: 380px; pointer-events: none; }
	.big { font-size: 44px; margin-bottom: 12px; }
	.ptext { font-weight: 800; font-size: 1.3rem; line-height: 1.45; margin: 0 0 6px; }
	.content p:not(.ptext) { color: rgba(255, 255, 255, 0.75); font-weight: 700; }
	.foot { padding: 12px 16px 18px; display: flex; flex-direction: column; gap: 10px; }
	.foot form { display: flex; }
	.vbtn { flex: 1; padding: 12px 16px; border-radius: 14px; cursor: pointer; border: 1px solid rgba(255, 255, 255, 0.35); background: rgba(255, 255, 255, 0.08); color: #fff; font-weight: 900; font-size: 14px; text-align: center; text-decoration: none; }
	.vbtn.solid { background: #fff; color: #1c1917; border: none; }
	.vmsg { margin: 0 16px; text-align: center; font-weight: 800; background: rgba(255, 255, 255, 0.12); border-radius: 12px; padding: 8px; }
	.who { text-align: center; font-weight: 800; font-size: 0.85rem; margin: 0; }
</style>
