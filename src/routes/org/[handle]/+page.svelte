<!-- A church's page (file 09), after the prototype's ChurchPage: header with join, claim and live, then
     Feed, Offers, Needs, Members, Wallet and Admin tabs. Businesses have their own page (file 10). -->
<script>
	import { enhance } from '$app/forms';
	import Avatar from '#lib/components/Avatar.svelte';
	import PostCard from '#lib/components/PostCard.svelte';
	import BusinessPage from './BusinessPage.svelte';
	import Testimonials from '#lib/components/Testimonials.svelte';
	import { formatEntry } from '#lib/units.js';
	let { data, form } = $props();

	const c = $derived(data.church);
	const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const UNITS = [['TRUgv', 'TRUG'], ['TRUtyu', 'TRUT'], ['TRUcys', 'TRUC']];
	let claimOpen = $state(false);
	let deleting = $state(false);
	const place = $derived(c ? [c.city, c.region].filter(Boolean).join(', ') : '');
	const tabs = $derived(c ? [
		['feed', `Feed (${c.counts.feed})`], ['offers', `Offers (${c.counts.offers})`], ['needs', `Needs (${c.counts.needs})`],
		['members', `Members (${c.counts.members})`], ['wallet', 'Wallet'], ...(c.canEdit ? [['admin', 'Admin']] : [])
	] : []);
	const act = (n) => (data.tab ? `?tab=${data.tab}&/${n}` : `?/${n}`);
	const done = () => async ({ update }) => { claimOpen = false; deleting = false; await update({ reset: true }); };
	const when = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
</script>

<svelte:head><title>{data.org.name} · Kingdom Connect</title></svelte:head>

{#if data.biz}
	<BusinessPage {data} {form} />
{:else}
	<section class="hero" data-church={c.name}>
		{#if c.live.live}
			<div class="live" data-live-banner>
				<span class="dot" aria-hidden="true"></span><strong>LIVE</strong> · {c.live.name}
				{#if c.live.streamUrl}<a href={c.live.streamUrl} target="_blank" rel="noopener noreferrer nofollow">Watch</a>{/if}
			</div>
		{/if}
		<div class="top">
			<Avatar name={c.name} size={60} kind="church" />
			<div class="id">
				<h1>{c.name}</h1>
				<p><span class="kind">⛪ CHURCH</span>{place ? ` · ${place}` : ''} · <span class="mono">@{c.handle}.tru</span></p>
				{#if c.website}<a class="site" href={`https://${c.website}`} target="_blank" rel="noopener noreferrer nofollow ugc">{c.website}</a>{/if}
			</div>
		</div>
		{#if !c.deleted}
			<div class="actions">
				{#if c.isMember}
					<form method="POST" action={act('leave')} use:enhance={done}><button class="pill ghost">Leave</button></form>
				{:else}
					<form method="POST" action={act('join')} use:enhance={done}><button class="pill join">+ Join This Church</button></form>
				{/if}
				{#if !c.claimed && !c.isAdmin}
					{#if c.claim?.status === 'pending'}
						<span class="pill badge" data-claim-pending>⏳ Claim Pending Review</span>
					{:else}
						<button class="pill gold" onclick={() => (claimOpen = !claimOpen)} aria-expanded={claimOpen}>{c.claim?.status === 'denied' ? 'Claim Again' : 'Claim This Church'}</button>
					{/if}
				{/if}
				{#if c.isAdmin}<span class="pill badge gold-b">Admin</span>{:else if c.isModerator}<span class="pill badge blue-b">Moderator</span>{/if}
				{#if c.isTreasurer}<span class="pill badge">Treasurer</span>{/if}
			</div>
			{#if claimOpen}
				<form method="POST" action={act('claim')} class="claim" use:enhance={done}>
					<p>Do you lead {c.name}? Tell us its website. Kingdom Connect Admin will check it and make you its admin.</p>
					{#if c.claim?.status === 'denied' && c.claim.reason}<p class="why">Your last claim was denied: {c.claim.reason}</p>{/if}
					<input name="website" placeholder="e.g. gracecommunity.org" aria-label="Church website" required />
					<button class="pill gold">Submit Claim</button>
				</form>
			{/if}
			{#if c.canEdit}
				{#if c.live.manual}
					<form method="POST" action={act('endlive')} class="golive" use:enhance={done}><button class="pill ghost">⏹ End live</button></form>
				{:else}
					<form method="POST" action={act('golive')} class="golive" use:enhance={done}>
						<input name="streamUrl" placeholder="Stream link (YouTube, Facebook…)" aria-label="Stream link" />
						<button class="pill red">🔴 Go Live</button>
					</form>
				{/if}
			{/if}
		{/if}
	</section>

	{#if form?.message && form?.action !== 'testimonial'}<p class="ok" role="status">{form.message}</p>{/if}
	{#if form?.error && form?.action !== 'testimonial'}<p class="error" role="alert">{form.error}</p>{/if}

	{#if c.deleted}
		<section class="card deleted" data-church-deleted>
			<h2>This church page was deleted</h2>
			<p>Kingdom Connect removed it{c.deletedReason ? `: ${c.deletedReason}` : ''}. It doesn’t show in search, and members can’t find it.</p>
			{#if c.isAdmin}
				<form method="POST" action={act('petition')} use:enhance={done}>
					<label for="petition">Petition for recovery</label>
					<textarea id="petition" name="message" maxlength="1000" placeholder="Tell Kingdom Connect why the page should come back"></textarea>
					<button class="btn">Send petition</button>
				</form>
			{/if}
			{#if c.isStaff}
				<form method="POST" action={act('staffrestore')} use:enhance={done}><button class="btn secondary">Restore this church</button></form>
			{/if}
		</section>
	{:else}
		{#if c.isStaff}
			<details class="card staff" bind:open={deleting}>
				<summary>🛡 Kingdom Connect admin: delete this page</summary>
				<form method="POST" action={act('staffdelete')} use:enhance={done}>
					<label>Reason<input name="reason" required maxlength="300" /></label>
					<label>Send its funds to
						<select name="fundsTo">
							{#each c.team.filter((t) => t.role === 'admin') as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
						</select>
					</label>
					<button class="btn danger">Delete church</button>
				</form>
			</details>
		{/if}

		<nav class="tabs" role="tablist" aria-label="Church sections">
			{#each tabs as [k, l] (k)}
				<a role="tab" href={`?tab=${k}`} aria-selected={data.tab === k} data-tab={k} data-sveltekit-noscroll data-sveltekit-replacestate>{l}</a>
			{/each}
		</nav>

		{#if data.tab === 'feed'}
			{#if c.canEdit}
				<form method="POST" action={act('post')} class="card compose" use:enhance={done}>
					<label for="church-post">Post as {c.name}</label>
					<select name="type" aria-label="Post type">
						<option value="post">Post</option><option value="offer">🤝 Offer</option><option value="need">🙏 Need</option><option value="testimony">✨ Testimony</option>
					</select>
					<textarea id="church-post" name="content" maxlength="5000" placeholder="Share news with the community" required></textarea>
					<button class="btn">Post as the church</button>
				</form>
			{/if}
			{#each data.posts as post (post.id)}
				<PostCard {post} action={act('love')} />
			{:else}
				<div class="card muted">No posts yet.</div>
			{/each}
		{:else if data.tab === 'offers' || data.tab === 'needs'}
			{@const list = data.tab === 'offers' ? c.offers : c.needs}
			<ul class="card items" data-items={data.tab}>
				{#each list as it (it.item)}
					<li data-item={it.item}>
						<strong>{it.item}</strong>
						<span class="muted">{it.church ? 'The church' : ''}{it.church && it.members.length ? ' · ' : ''}{it.members.length ? `${it.members.length} ${it.members.length === 1 ? 'member' : 'members'}: ${it.members.slice(0, 3).join(', ')}${it.members.length > 3 ? '…' : ''}` : ''}</span>
					</li>
				{:else}
					<li class="muted">No {data.tab} yet.</li>
				{/each}
			</ul>
		{:else if data.tab === 'members'}
			<ul class="card people" data-members>
				{#each c.members as m (m.id)}
					<li data-member={m.name}>
						<a href={`/u/${m.handle}`}><Avatar name={m.name} pic={m.photo} size={34} /><span>{m.name}</span></a>
						{#each m.roles as r (r)}<span class="role {r}">{r}</span>{/each}
					</li>
				{:else}
					<li class="muted">No members yet.</li>
				{/each}
			</ul>
		{:else if data.tab === 'wallet'}
			<form method="POST" action={act('donate')} class="card money" use:enhance={done}>
				<h2>Donate to {c.name}</h2>
				<p class="muted">From {data.spend.type === 'person' ? 'your wallet' : data.spend.name}. It goes straight into the church’s wallet.</p>
				<div class="row">
					<input name="amount" inputmode="decimal" placeholder="Amount" aria-label="Donation amount" required />
					<select name="token" aria-label="Currency">{#each UNITS as [u] (u)}<option>{u}</option>{/each}</select>
				</div>
				<input name="note" maxlength="140" placeholder="Note (optional), e.g. For the food pantry" aria-label="Donation note" />
				<button class="btn">Donate</button>
			</form>
			{#if c.wallet}
				<p class="warn" data-wallet-note>Church Wallet — only admins and treasurers can see balances and withdraw funds.</p>
				<div class="bals" data-church-balances>
					{#each UNITS as [u, t] (t)}<div data-bal={t}><span>{u}</span><strong>{formatEntry(t, c.wallet.balances[t])}</strong></div>{/each}
				</div>
				<form method="POST" action={act('withdraw')} class="card money" use:enhance={done}>
					<h2>Withdraw to my wallet</h2>
					<div class="row">
						<input name="amount" inputmode="decimal" placeholder="Amount" aria-label="Withdrawal amount" required />
						<select name="token" aria-label="Withdrawal currency">{#each UNITS as [u] (u)}<option>{u}</option>{/each}</select>
					</div>
					<button class="btn secondary">Withdraw</button>
				</form>
				<form method="POST" action={act('sendfunds')} class="card money" use:enhance={done}>
					<h2>Send to a member</h2>
					<input name="to" placeholder="@username.tru" aria-label="Send to" required />
					<div class="row">
						<input name="amount" inputmode="decimal" placeholder="Amount" aria-label="Send amount" required />
						<select name="token" aria-label="Send currency">{#each UNITS as [u] (u)}<option>{u}</option>{/each}</select>
					</div>
					<button class="btn secondary">Send</button>
				</form>
				<ul class="card history" data-church-history>
					{#each c.wallet.history as h (h.seq + h.token + h.amount)}
						<li><span>{h.memo}<small class="muted"> · {when(h.at)}</small></span><span class="amt" class:out={BigInt(h.amount) < 0n}>{BigInt(h.amount) > 0n ? '+' : ''}{formatEntry(h.token, h.amount)}</span></li>
					{:else}
						<li class="muted">No transactions yet.</li>
					{/each}
				</ul>
			{:else}
				<p class="card muted" data-wallet-locked>Church wallet balances are visible to admins and treasurers only.</p>
			{/if}
		{:else if data.tab === 'admin'}
			<form method="POST" action={act('items')} class="card" use:enhance={done}>
				<h2>The church’s offers and needs</h2>
				<label>Offers (one per line)<textarea name="offers" aria-label="Church offers">{c.own.offers.join('\n')}</textarea></label>
				<label>Needs (one per line)<textarea name="needs" aria-label="Church needs">{c.own.needs.join('\n')}</textarea></label>
				<button class="btn">Save offers and needs</button>
			</form>
			<section class="card">
				<h2>Weekly services</h2>
				<p class="muted">Times are in the church’s own time zone ({c.live.tz}). The page shows LIVE while a service is on.</p>
				<ul class="services">
					{#each c.services as s (s.id)}
						<li><span>{s.name} · {s.label}</span>
							<form method="POST" action={act('unservice')} use:enhance={done}><input type="hidden" name="serviceId" value={s.id} /><button class="link">Remove</button></form>
						</li>
					{/each}
				</ul>
				<form method="POST" action={act('service')} class="row wrap" use:enhance={done}>
					<input name="name" placeholder="Sunday Worship" aria-label="Service name" />
					<select name="day" aria-label="Day">{#each DAYS as d, i (d)}<option value={i}>{d}</option>{/each}</select>
					<input name="start" type="time" aria-label="Starts" required /><input name="end" type="time" aria-label="Ends" required />
					<button class="btn secondary">Add service</button>
				</form>
			</section>
			{#if c.canManageTeam}
				<section class="card" data-team>
					<h2>Team</h2>
					<ul class="people">
						{#each c.team as t (t.id + t.role)}
							<li><span>{t.name}</span><span class="role {t.role}">{t.role}</span>
								<form method="POST" action={act('role')} use:enhance={done}>
									<input type="hidden" name="handle" value={t.handle} /><input type="hidden" name="role" value={t.role} /><input type="hidden" name="remove" value="true" />
									<button class="link" aria-label={`Remove ${t.name} as ${t.role}`}>Remove</button>
								</form>
							</li>
						{/each}
					</ul>
					<form method="POST" action={act('role')} class="row wrap" use:enhance={done}>
						<input name="handle" placeholder="@username.tru" aria-label="Team member" required />
						<select name="role" aria-label="Role"><option value="moderator">Moderator</option><option value="treasurer">Treasurer</option><option value="admin">Admin</option></select>
						<button class="btn secondary">Add to team</button>
					</form>
				</section>
			{/if}
		{/if}

		<section class="card side" data-supporters>
			<h2>Supporters ({c.supporters.length})</h2>
			{#if c.supporters.length}
				<div class="faces">{#each c.supporters.slice(0, 12) as s (s.id)}<a href={`/u/${s.handle}`} title={s.name}><Avatar name={s.name} pic={s.photo} size={30} /></a>{/each}</div>
			{:else}<p class="muted">No supporters yet. Loving the church’s posts or donating makes you one.</p>{/if}
		</section>
		<section class="side" data-testimonials>
			<h2>Testimonials</h2>
			{#if data.testimonialList}<Testimonials t={data.testimonialList} name={c.name} {form} keep={`tab=${data.tab}`} />{/if}
			{#if data.testimonies.length}
				<h3>Testimonies that tag @{c.handle}.tru</h3>
				{#each data.testimonies as post (post.id)}
					<PostCard {post} action={act('love')} />
				{/each}
			{/if}
		</section>
	{/if}
{/if}

<style>
	h1 { margin: 0; font-size: 1.3rem; }
	h2 { font-size: 0.95rem; margin: 0 0 8px; }
	h3 { font-size: 0.82rem; margin: 12px 0 8px; color: var(--text-md); }
	.kind { font-weight: 900; font-size: 0.7rem; color: #c4b5fd; }
	.hero { background: linear-gradient(135deg, #1c1a2e, #2a2545); color: #fff; border-radius: 24px; padding: 20px; margin-bottom: 14px; }
	.hero .top { display: flex; gap: 14px; align-items: center; }
	.hero p { margin: 3px 0 0; font-size: 0.8rem; color: rgba(255, 255, 255, 0.7); }
	.site { font-size: 0.75rem; color: #fcd34d; }
	.live { display: flex; gap: 8px; align-items: center; background: #dc2626; border-radius: 12px; padding: 8px 12px; margin-bottom: 12px; font-size: 0.85rem; }
	.live a { margin-left: auto; color: #fff; font-weight: 800; }
	.live .dot { width: 9px; height: 9px; border-radius: 50%; background: #fff; animation: pulse 1.2s infinite; }
	@keyframes pulse { 50% { opacity: 0.3; } }
	.actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
	.pill { padding: 8px 18px; border-radius: 99px; font-weight: 900; font-size: 12px; border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.08); color: rgba(255, 255, 255, 0.75); cursor: pointer; }
	.pill.join { background: linear-gradient(135deg, var(--teal), var(--teal-dk)); color: #fff; border: none; }
	.pill.gold { border-color: rgba(230, 168, 23, 0.5); background: rgba(230, 168, 23, 0.15); color: #fcd34d; }
	.pill.red { background: #dc2626; color: #fff; border: none; }
	.pill.badge { cursor: default; font-size: 11px; padding: 6px 14px; }
	.gold-b { color: #fcd34d; border-color: rgba(230, 168, 23, 0.4); }
	.blue-b { color: #7dd3fc; border-color: rgba(14, 165, 233, 0.4); }
	.claim, .golive { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; background: rgba(255, 255, 255, 0.06); border-radius: 14px; padding: 12px; }
	.golive { flex-direction: row; }
	.golive input, .claim input { flex: 1; }
	.claim p { margin: 0; }
	.why { color: #fca5a5 !important; }
	.tabs { display: flex; gap: 6px; overflow-x: auto; margin: 0 0 12px; }
	.tabs a { flex-shrink: 0; padding: 8px 12px; border-radius: 99px; border: 1px solid var(--border); text-decoration: none; color: var(--text-md); font-weight: 800; font-size: 0.78rem; background: var(--panel); }
	.tabs a[aria-selected='true'] { background: #2a2545; color: #fff; border-color: #2a2545; }
	.items, .people, .history, .services { list-style: none; padding: 10px 14px; margin: 0 0 12px; }
	.items li, .people li, .history li, .services li { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--border); }
	.items li { flex-direction: column; align-items: flex-start; gap: 2px; }
	li:last-child { border-bottom: none; }
	.people a { display: flex; align-items: center; gap: 8px; color: inherit; text-decoration: none; font-weight: 700; flex: 1; }
	.people li > span:first-child { flex: 1; }
	.role { font-size: 0.6rem; font-weight: 900; text-transform: uppercase; border-radius: 99px; padding: 2px 8px; background: var(--teal-bg); color: var(--teal-dk); }
	.role.admin { background: #fef3c7; color: #92400e; }
	.role.treasurer { background: #fdf4ff; color: #a21caf; }
	.money { display: flex; flex-direction: column; gap: 8px; }
	.row { display: flex; gap: 8px; }
	.row.wrap { flex-wrap: wrap; }
	.row input { flex: 1; min-width: 0; }
	.warn { background: #fffbeb; border: 1px solid #f59e0b44; border-radius: 12px; padding: 8px 12px; font-size: 0.75rem; font-weight: 700; color: #92400e; }
	.bals { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 12px; }
	.bals div { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 10px; display: flex; flex-direction: column; }
	.bals span { font-size: 0.65rem; font-weight: 900; color: var(--text-soft); }
	.history li { justify-content: space-between; font-size: 0.82rem; }
	.amt { font-weight: 800; color: var(--teal-dk); white-space: nowrap; }
	.amt.out { color: #b91c1c; }
	.compose { display: flex; flex-direction: column; gap: 8px; }
	.compose label { font-weight: 800; font-size: 0.8rem; }
	textarea { min-height: 70px; }
	.side { margin-top: 14px; }
	.faces { display: flex; flex-wrap: wrap; gap: 6px; }
	.deleted { border-color: #fecaca; background: #fef2f2; display: flex; flex-direction: column; gap: 10px; }
	.deleted form { display: flex; flex-direction: column; gap: 6px; }
	.staff summary { cursor: pointer; font-weight: 800; font-size: 0.8rem; }
	.staff form { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
</style>
