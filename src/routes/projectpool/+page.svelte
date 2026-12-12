<!-- ⏱️ ProjectPool (file 19): time what you do, then a witness confirms it and the TRUtyu earned is minted -->
<script>
	import { enhance } from '$app/forms';
	import TimerCard from '#lib/components/TimerCard.svelte';
	import { VERSE, clockText, durationText } from '#lib/job-weights.js';
	import { formatTrutyu, groupDigits } from '#lib/units.js';

	let { data, form } = $props();

	// How far this page's clock is from the server's, so a running timer reads the right time
	let skew = $state(0);
	$effect(() => { skew = Date.now() - data.board.now; });

	const all = $derived([...data.board.offers, ...data.board.personal]);
	const running = $derived(all.find((t) => t.running));
	const claiming = $derived(all.find((t) => t.claiming));
	let step = $state('verse'); // the verse first, then choosing a witness
	$effect(() => { if (!claiming) step = 'verse'; });
	let witness = $state('');
	let handle = $state('');
	let reviewing = $state(/** @type {string | null} */ (null));
	let note = $state('');
	let newTimer = $state('');
	const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
	const STATUS = { pending: '⏳ Awaiting', approved: '✅ Verified by', rejected: '✗ Rejected by', reversed: '↩ Reversed' };
</script>

<svelte:head><title>ProjectPool · Kingdom Connect</title></svelte:head>

<section class="hero">
	<h1>⏱️ ProjectPool</h1>
	<p>60 TRUtyu/hour = 1 TRUtyu/minute × job multiplier. Claims need a community witness before release.</p>
	<div class="bals">
		<div><span class="cap">TRUtyu balance</span><strong class="mono" data-trutyu-balance>{BigInt(data.trutys) % 1_000_000n === 0n ? groupDigits(BigInt(data.trutys) / 1_000_000n) : formatTrutyu(data.trutys)}</strong></div>
		<div><span class="cap">TRUcys balance</span><strong class="mono">{groupDigits(BigInt(data.trucys) / 1_000_000_000_000n)}</strong></div>
	</div>
	<a class="convert" href="/wallet">🏦 Convert TRUtyu → TRUcys via Jubilee Supply</a>
	{#if data.debt !== '0'}<p class="debt" data-time-debt>You owe {groupDigits(data.debt)} TRUtyu from a reversed claim. It comes out of your next approved claims first.</p>{/if}
</section>

{#if form?.error && !form?.name && !form?.claim}<p class="error" role="alert">{form.error}</p>{/if}
{#if form?.message && !form?.name && !form?.claim && !form?.added}<p class="ok" role="status">{form.message}</p>{/if}

<h2>🤲 Proof of Act</h2>
<p class="muted">Public · Witness required · Earns TRUtyu</p>
{#each data.board.offers as t (t.name)}
	<TimerCard timer={t} {skew} {form} otherRunning={!!running && running.name !== t.name} />
{:else}
	<div class="card muted">No community offers yet. <a href="/match">Add offers in MatchConnect</a> to start earning TRUtyu.</div>
{/each}

<h2>🔒 Personal</h2>
<p class="muted">Private · Witness required · Earns TRUtyu</p>
{#each data.board.personal as t (t.name)}
	<div class="pt">
		<TimerCard timer={t} {skew} {form} otherRunning={!!running && running.name !== t.name} />
		{#if t.custom && t.ms === 0}
			<form method="POST" action="?/removeTimer" use:enhance class="rm"><input type="hidden" name="name" value={t.name} /><button class="link" aria-label={`Remove ${t.name}`}>Remove</button></form>
		{/if}
	</div>
{/each}
<form class="add card" method="POST" action="?/addTimer" use:enhance={() => async ({ result, update }) => { await update(); if (result.type === 'success') newTimer = ''; }}>
	<label class="cap" for="new-timer">+ Add personal timer</label>
	<div class="row">
		<input id="new-timer" name="timer" bind:value={newTimer} placeholder="e.g. reading, prayer, language practice…" aria-label="New personal timer" />
		<button class="btn" disabled={!newTimer.trim()}>Add</button>
	</div>
	{#if form?.added}<p class="ok" role="status">{form.message}</p>{/if}
</form>

<h2>📒 Your claims</h2>
<p class="muted">Your Proof of Act claims — waiting on a witness, verified, or rejected. Every entry is kept on your ledger.</p>
{#each data.claims as c (c.id)}
	<div class="card claim" data-claim={c.status}>
		<div class="row between"><strong class="cap-name">{c.name}</strong><span class="badge {c.status}">{STATUS[c.status]} {c.status === 'reversed' ? '' : c.person}</span></div>
		<div class="muted">⏱ {clockText(c.ms)} · {groupDigits(c.earned)} TRUtyu · {when(c.endedAt)}</div>
		{#if c.status === 'approved'}<div class="ok small">+{groupDigits(c.minted)} TRUtyu minted{#if c.debtPaid && c.debtPaid !== '0'} · {groupDigits(c.debtPaid)} kept for what you owed{/if}</div>{/if}
		{#if c.note}<div class="note" data-claim-note>“{c.note}”</div>{/if}
	</div>
{:else}
	<div class="card muted">📒 No claims yet. Track your work, then claim to start building your ledger.</div>
{/each}

<h2>🤝 Witness requests</h2>
<p class="muted">Community members have asked you to be the witness for their Proof of Act. Confirming what you saw releases their TRUtyu.</p>
{#each data.requests as r (r.id)}
	<div class="card req" data-witness-request={r.person}>
		<div class="row between"><span><strong>{r.person}</strong> asking you to witness their work</span><span class="badge pending">⏳ Pending</span></div>
		<div class="muted">🔨 <span class="cap-name">{r.name}</span> · ⏱ {clockText(r.ms)} · {groupDigits(r.earned)} TRUtyu</div>
		{#if reviewing === r.id}
			<div class="review" role="group" aria-label="Verify work claim">
				<h3>✅ Verify Work Claim</h3>
				<div class="box">
					<strong>{data.myName} — you are the witness for:</strong>
					<div>👤 <strong>{r.person}</strong></div>
					<div>🔨 <span class="cap-name">{r.name}</span></div>
					<div>⏱ {clockText(r.ms)} · {when(r.startedAt)} → {when(r.endedAt)}</div>
					<div>💰 <strong>{groupDigits(r.earned)} TRUtyu</strong> to release</div>
				</div>
				<p class="muted">By approving, you confirm this work was performed as described. This is recorded permanently in the ledger.</p>
				<form method="POST" use:enhance={() => async ({ result, update }) => { await update(); if (result.type === 'success') { reviewing = null; note = ''; } }}>
					<input type="hidden" name="claim" value={r.id} />
					<label class="cap" for={`note-${r.id}`}>Witness note (optional)</label>
					<input id={`note-${r.id}`} name="note" bind:value={note} placeholder="e.g. I can confirm the carpentry was completed…" />
					<div class="row acts">
						<button class="btn approve" formaction="?/approve">✅ Approve &amp; Release</button>
						<button class="btn reject" formaction="?/reject">✗ Reject</button>
					</div>
					<button class="report" formaction="?/reject" name="report" value="true">🚩 Reject &amp; report — this work didn't happen as claimed</button>
				</form>
			</div>
		{:else}
			<button class="btn secondary small-btn" onclick={() => { reviewing = r.id; note = ''; }}>Review &amp; Verify</button>
		{/if}
		{#if form?.claim === r.id && form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	</div>
{:else}
	<div class="card muted">🤝 No pending witness requests. When someone asks you to witness their work, it will appear here.</div>
{/each}
{#if form?.claim && form?.message}<p class="ok" role="status">{form.message}</p>{/if}

<p class="muted small">Job weight multipliers: custom items use their category's average · anything else ×1 · higher multipliers earn more TRUtyu per minute.</p>
<p><a href="/me">← Back to Me</a></p>

{#if claiming}
	<div class="scrim"></div>
	{#if step === 'verse'}
		<div class="sheet dark" role="dialog" aria-modal="true" aria-label="Before you claim">
			<div class="cross">✝️</div>
			<h2>In the name of Yeshua Hamashiach</h2>
			<p>TRUCoin was developed in the name of Yeshua Hamashiach to bring heaven to earth. Please be true in your time tracking — may heaven redeem every minute used to glorify Him, and may your labor be as an offering, holy and acceptable before God.</p>
			<p class="verse" data-verse>“{VERSE}” — Col 3:23</p>
			<button class="btn block" onclick={() => (step = 'witness')}>Proceed to Claim →</button>
			<form method="POST" action="?/cancelClaim" use:enhance><input type="hidden" name="name" value={claiming.name} /><button class="ghost">Cancel</button></form>
		</div>
	{:else}
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Request a Witness">
			<h2>🤝 Request a Witness</h2>
			<div class="summary">
				<strong>Claim Summary</strong>
				<div>🔨 <strong class="cap-name">{claiming.name}</strong></div>
				<div>⏱ {durationText(claiming.ms)} worked ({clockText(claiming.ms)})</div>
				<div>💰 <strong>{groupDigits(claiming.earned)} TRUtyu</strong> earned</div>
			</div>
			<p class="muted">A witness must verify your claim before TRUtyu is released to your wallet. Select a community member who can confirm your work.</p>
			<form method="POST" action="?/sendClaim" use:enhance>
				<input type="hidden" name="name" value={claiming.name} />
				<label class="cap" for="witness">Select witness</label>
				<select id="witness" name="witness" bind:value={witness}>
					<option value="">— choose a witness —</option>
					{#each data.witnesses as w (w.id)}<option value={w.handle}>{w.name} · {w.job || 'Community member'}</option>{/each}
				</select>
				<label class="cap" for="witness-handle">Or type their .tru name</label>
				<input id="witness-handle" name="handle" bind:value={handle} placeholder="username" autocomplete="off" />
				{#if form?.name === claiming.name && form?.error}<p class="error" role="alert">{form.error}</p>{/if}
				<button class="btn block" disabled={!witness && !handle.trim()}>Send to Witness →</button>
			</form>
			<form method="POST" action="?/cancelClaim" use:enhance><input type="hidden" name="name" value={claiming.name} /><button class="ghost dark-text">Cancel</button></form>
		</div>
	{/if}
{/if}

<style>
	.hero { background: linear-gradient(135deg, #0b3b46, #0e7490); color: #fff; border-radius: 20px; padding: 18px; margin-bottom: 14px; }
	.hero h1 { margin: 0 0 4px; font-size: 1.4rem; }
	.hero p { margin: 0 0 12px; font-size: 0.82rem; opacity: 0.85; }
	.bals { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
	.bals div { background: rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 9px 11px; display: flex; flex-direction: column; }
	.bals strong { font-size: 1.05rem; }
	.cap { font-size: 0.66rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.8; }
	.convert { display: block; margin-top: 10px; color: #fff; font-weight: 800; font-size: 0.82rem; }
	.debt { margin-top: 10px !important; background: rgba(255, 255, 255, 0.12); padding: 8px 10px; border-radius: 10px; }
	h2 { font-size: 1.05rem; margin: 18px 0 2px; }
	.pt { position: relative; }
	.rm { position: absolute; right: 14px; top: 10px; }
	.add .cap { display: block; color: var(--text-soft); margin-bottom: 8px; }
	.add input { flex: 1; min-width: 0; }
	.between { justify-content: space-between; }
	.cap-name { text-transform: capitalize; }
	.badge { font: 800 0.72rem var(--font); border-radius: 99px; padding: 3px 9px; background: var(--panel); }
	.badge.approved { background: #ecfdf5; color: #15803d; }
	.badge.rejected { background: #fef2f2; color: var(--red); }
	.badge.pending { background: var(--truc-bg); color: var(--truc); }
	.note { margin-top: 6px; font-style: italic; color: var(--text-md); font-size: 0.85rem; }
	.small { font-size: 0.78rem; }
	.review h3 { margin: 12px 0 8px; font-size: 1rem; }
	.box { background: #fff8f0; border: 1px solid #f97316; border-radius: 14px; padding: 12px; line-height: 1.7; font-size: 0.85rem; margin-bottom: 10px; }
	.review input { width: 100%; margin-bottom: 10px; }
	.review .cap { display: block; color: var(--text-soft); margin-bottom: 4px; }
	.acts .btn { flex: 1; }
	.approve { background: linear-gradient(135deg, #15803d, #34d399); }
	.reject { background: #fff5f5; color: var(--red); border: 1px solid #fecaca; }
	.report { width: 100%; margin-top: 8px; padding: 10px; border: 1px dashed #f8a5a5; border-radius: 12px; background: transparent; color: var(--red); font: 900 0.78rem var(--font); cursor: pointer; }
	.small-btn { padding: 7px 12px; font-size: 0.8rem; margin-top: 8px; }
	.link { background: none; border: none; color: var(--text-soft); font: 800 0.75rem var(--font); cursor: pointer; }
	.scrim { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.45); z-index: 40; }
	.sheet { position: fixed; left: 50%; bottom: 0; transform: translateX(-50%); width: min(640px, 100%); max-height: 90vh; overflow: auto; background: #fff; border-radius: 20px 20px 0 0; padding: 20px; z-index: 41; }
	.sheet.dark { background: #0b2730; color: #fff; text-align: center; }
	.sheet.dark p { color: rgba(255, 255, 255, 0.78); font-size: 0.85rem; line-height: 1.7; }
	.cross { font-size: 2.4rem; }
	.verse { color: var(--teal) !important; font-style: italic; font-weight: 800; font-size: 0.8rem !important; }
	.ghost { width: 100%; margin-top: 10px; padding: 9px; border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 12px; background: transparent; color: rgba(255, 255, 255, 0.6); font: 800 0.8rem var(--font); cursor: pointer; }
	.ghost.dark-text { color: var(--text-soft); border-color: var(--border); }
	.summary { background: var(--trut-bg); border-radius: 14px; padding: 12px; line-height: 1.6; font-size: 0.88rem; margin-bottom: 12px; }
	.sheet select, .sheet input { width: 100%; margin-bottom: 12px; }
	.sheet .cap { display: block; color: var(--text-soft); margin-bottom: 4px; }
</style>
