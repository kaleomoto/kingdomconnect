<script>
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import ReplyRate from '#lib/components/ReplyRate.svelte';
	import PostCard from '#lib/components/PostCard.svelte';
	import Testimonials from '#lib/components/Testimonials.svelte';
	import { enhance } from '$app/forms';
	import { formatEntry } from '#lib/units.js';
	import { countryName, regionName } from '#lib/places.js';
	let { data, form } = $props();
	const p = $derived(data.p);
	const first = $derived(p.name.split(' ')[0]);
	// "Honolulu, HI" in the US; "Lagos, Lagos, Nigeria" elsewhere
	const place = $derived(!p.city ? '' : p.country === 'US' ? [p.city, p.region].filter(Boolean).join(', ') : [p.city, p.region && regionName(p.country, p.region), countryName(p.country)].filter(Boolean).join(', '));
	let allChurches = $state(false);
	const churches = $derived(allChurches ? p.churches : p.churches.slice(0, 2));
	let sendOpen = $state(false);
	let menuOpen = $state(false);
	let confirmBlock = $state(false);
	// The menu closes after blocking or unblocking, and the status line says what happened
	const closeAfter = () => async ({ update }) => { await update({ reset: false }); menuOpen = false; confirmBlock = false; };
	const TABS = [
		{ id: 'posts', label: 'Posts', icon: 'grid' },
		{ id: 'offers', label: 'Offers', icon: 'offer' },
		{ id: 'needs', label: 'Needs', icon: 'need' },
		{ id: 'testimonials', label: 'Testimonials', icon: 'quote' }
	];
	const n = (v) => Number(v).toLocaleString('en-US');
	const parts = (token, amount) => { const s = formatEntry(token, amount); const i = s.lastIndexOf(' '); return [s.slice(0, i), s.slice(i + 1)]; };
</script>

<svelte:head><title>{p.name} (@{p.handle}.tru) · Kingdom Connect</title></svelte:head>

{#if data.saved && p.isOwn}<p class="saved" role="status">✓ Profile saved</p>{/if}
{#if form?.action === 'block'}<p class="saved blocked" role="status">🚫 Blocked {p.name}</p>{/if}
{#if form?.action === 'unblock'}<p class="saved" role="status">Unblocked {p.name}</p>{/if}
{#if form?.error && form?.action !== 'testimonial'}<p class="error" role="alert">⚠ {form.error}</p>{/if}

<div class="profile" data-profile>
	<div class="head">
		<a class="photo" href={p.isOwn ? '/profile/edit' : undefined} aria-label={p.isOwn ? 'Change your photo' : undefined}>
			<Avatar name={p.name} size={74} pic={p.photo} />
			{#if p.isOwn}<span class="cam" aria-hidden="true"><Icon name="camera" size={13} sw={2.2} /></span>{/if}
		</a>
		<div class="counts">
			<a href="?tab=posts" data-sveltekit-noscroll data-sveltekit-replacestate data-profile-count="Posts" aria-label={`${n(p.counts.posts)} Posts`}><strong>{n(p.counts.posts)}</strong><span>Posts</span></a>
			<a href={`/u/${p.handle}/supporters`} data-profile-count="Supporters" aria-label={`${n(p.counts.supporters)} Supporters`}><strong>{n(p.counts.supporters)}</strong><span>Supporters</span></a>
			<a href={`/u/${p.handle}/supporting`} data-profile-count="Supporting" aria-label={`${n(p.counts.supporting)} Supporting`}><strong>{n(p.counts.supporting)}</strong><span>Supporting</span></a>
		</div>
	</div>

	<div class="namerow">
		<h1 class="name">{p.name}</h1>
		<!-- More options (file 02): blocking and reporting on others' profiles, your blocked accounts on your own -->
		<div class="opts">
			<button class="optbtn" aria-label="More options" aria-haspopup="menu" aria-expanded={menuOpen} onclick={() => { menuOpen = !menuOpen; confirmBlock = false; }}><Icon name="dots" size={20} sw={2.6} /></button>
			{#if menuOpen}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div class="scrim" aria-hidden="true" onclick={() => (menuOpen = false)}></div>
				<div class="menu" role="menu" aria-label="More options">
					{#if p.isOwn}
						<a role="menuitem" class="mi" href="/account/blocked" data-blocked-count={data.blockCount}>🚫 Blocked accounts <span class="count">{data.blockCount}</span></a>
					{:else}
						<div class="mi-block">
							{#if data.blocked}
								<form method="POST" action="?/unblock" use:enhance={closeAfter}><button role="menuitem" class="chip on">🚫 Blocked — Tap to Unblock</button></form>
							{:else if confirmBlock}
								<form method="POST" action="?/block" class="row2" use:enhance={closeAfter}>
									<button role="menuitem" class="chip danger">Confirm Block</button>
									<button type="button" class="chip" onclick={() => (confirmBlock = false)}>Cancel</button>
								</form>
							{:else}
								<button role="menuitem" class="chip" onclick={() => (confirmBlock = true)}>🚫 Block</button>
							{/if}
						</div>
						<a role="menuitem" class="mi" href={`/u/${p.handle}/report`}>🚩 Report time or money fraud</a>
					{/if}
				</div>
			{/if}
		</div>
	</div>
	<p class="handle">@{p.handle}.tru</p>

	{#if p.churches.length || place}
		<p class="where" data-profile-where>
			{#each churches as c, i (c.id)}{#if i > 0}<span class="dot" aria-hidden="true">·</span>{/if}<span class="church">{c.name}</span>{/each}
			{#if p.churches.length > 2 && !allChurches}<button class="more" onclick={() => (allChurches = true)}>+{p.churches.length - 2} more</button>{/if}
			{#if place}{#if p.churches.length}<span class="dot" aria-hidden="true">·</span>{/if}<span data-profile-place>{place}</span>{/if}
		</p>
	{/if}
	{#if p.jobTitle}<p class="job" data-profile-job>{p.jobTitle}</p>{/if}
	{#if data.marriage?.linked}
		<p class="married" data-profile-married>
			<span aria-hidden="true">💍</span>Married to <a href={`/u/${data.marriage.spouse.handle}`}>{data.marriage.spouse.name}</a>
			{#if p.isOwn}<a class="manage" href="/account/marriage">Manage</a>{/if}
		</p>
	{:else if data.marriage}
		<a class="married pending" href="/account/marriage" data-profile-marriage-pending>
			<span aria-hidden="true">💍</span>
			{#if data.marriage.iRequested}Waiting for them to confirm · {data.marriage.spouse.name}{:else}{data.marriage.spouse.name} wants to link as married · Review{/if}
		</a>
	{/if}
	{#if p.bio}
		<p class="bio" data-profile-bio>{p.bio}</p>
	{:else if p.isOwn}
		<a class="addbio" href="/profile/edit"><Icon name="plus" size={14} sw={2.4} />Add a bio</a>
	{/if}
	{#if p.website}
		<a class="web" href={`https://${p.website}`} target="_blank" rel="noopener noreferrer nofollow ugc" data-profile-website><Icon name="link" size={14} sw={2.1} />{p.website}</a>
	{/if}

	<div class="chips">
		<span class="pchip"><ReplyRate rate={data.replyRate} small /></span>
		<span class="pchip"><Icon name="heart" size={13} sw={2.1} />{n(p.counts.loves)} {p.counts.loves === 1 ? 'love' : 'loves'}</span>
		{#if p.iSupport}<span class="pchip support">💛 You support {first}</span>{/if}
	</div>

	{#if p.isOwn}
		<div class="btns">
			<a class="pbtn" href="/profile/edit">Edit profile</a>
			<a class="pbtn" href="/feed#compose"><Icon name="plus" size={16} sw={2.3} />New post</a>
		</div>
		{#if data.wallet}
			<a class="wallet" href="/wallet" data-profile-wallet>
				<span class="bals">
					{#each [['TRUG', '#B5328A'], ['TRUT', '#0E7490'], ['TRUC', '#B45309']] as [t, color]}
						{@const [num, unit] = parts(t, data.wallet[t])}
						<span><strong style={`color:${color}`}>{num}</strong><small>{unit}</small></span>
					{/each}
				</span>
				<span class="wl">Wallet</span><Icon name="chevRight" size={18} />
			</a>
		{/if}
	{:else}
		<div class="btns">
			<a class="pbtn connect" class:couple={!!data.coupleConnect} href={`/connect/to/${p.handle}`}
				data-couple-connect={data.coupleConnect ? '' : undefined} title={data.coupleConnect ? `Message ${data.coupleConnect.name} together` : undefined}><Icon name="message" size={16} sw={2.1} />Connect</a>
			<button class="pbtn" onclick={() => (sendOpen = !sendOpen)} aria-expanded={sendOpen}>Send money<Icon name={sendOpen ? 'chevUp' : 'chevDown'} size={15} sw={2.2} /></button>
		</div>
		{#if sendOpen}
			<div class="btns send">
				{#each [['TRUG', 'TRUg', '#B5328A'], ['TRUT', 'TRUt', '#0E7490'], ['TRUC', 'TRUc', '#B45309']] as [t, label, color]}
					<a class="pbtn small" style={`color:${color}`} href={`/wallet?to=${p.handle}&token=${t}`} aria-label={`Send ${label}`}>{label}</a>
				{/each}
			</div>
		{/if}
	{/if}

	<div class="tabs" role="tablist" aria-label="Profile sections">
		{#each TABS as t}
			<a role="tab" href={`?tab=${t.id}`} aria-selected={data.tab === t.id} data-sveltekit-noscroll data-sveltekit-replacestate>
				<Icon name={t.icon} size={20} sw={data.tab === t.id ? 2 : 1.8} />{t.label}
			</a>
		{/each}
	</div>

	<div role="tabpanel" aria-label={TABS.find((t) => t.id === data.tab).label} data-tab={data.tab}>
		{#if form?.action === 'love' && form?.error}<p class="error" role="alert">⚠ {form.error}</p>{/if}
		{#if data.tab === 'posts'}
			{#each data.posts as post (post.id)}
				<PostCard {post} action="?/love" />
			{:else}
				<div class="empty">No posts yet{#if p.isOwn}<div><a class="pbtn teal" href="/feed#compose"><Icon name="plus" size={16} sw={2.3} />New post</a></div>{/if}</div>
			{/each}
		{:else if data.tab === 'offers' || data.tab === 'needs'}
			{@const kind = data.tab === 'offers' ? 'offer' : 'need'}
			{@const items = kind === 'offer' ? data.offers : data.needs}
			{#each items as it, i (it.item)}
				<div class="item" data-profile-item={kind}>
					<span class="tile" aria-hidden="true" style={`background:${it.color ?? (kind === 'offer' ? '#059669' : '#b45309')}1A`}>{it.emoji ?? (kind === 'offer' ? '✦' : '◎')}</span>
					<span class="what"><strong>{it.item}</strong><small>{it.category ?? (kind === 'offer' ? 'Offer' : 'Need')}</small></span>
					{#if !p.isOwn}<a class="act" href={`/connect/to/${p.handle}`}>{kind === 'offer' ? 'Request' : 'I can help'}</a>{/if}
				</div>
			{:else}
				<div class="empty">
					{p.isOwn ? `Add what you ${kind === 'offer' ? 'can offer' : 'need'} so people can find you.` : `${first} hasn’t listed any ${data.tab} yet.`}
					{#if p.isOwn}<div><a class="pbtn" href="/match">Add in Match</a></div>{/if}
				</div>
			{/each}
		{:else}
			<Testimonials t={data.testimonials} name={p.name} {form} keep="tab=testimonials" />
		{/if}
	</div>
</div>

<style>
	.saved { margin: 0 0 10px; padding: 10px 14px; border-radius: 12px; background: var(--offer-bg); color: #15803d; font-weight: 800; font-size: 0.9rem; }
	.profile { background: #fff; border: 1px solid var(--border); border-radius: var(--radius); padding: 18px 18px 0; overflow: hidden; }
	.head { display: flex; align-items: center; gap: 18px; padding-top: 4px; }
	.photo { width: 86px; height: 86px; border-radius: 10px; border: 3px solid var(--teal); padding: 3px; flex-shrink: 0; position: relative; display: block; }
	.cam { position: absolute; right: -7px; bottom: -7px; width: 26px; height: 26px; border-radius: 50%; background: var(--teal-dk); border: 2.5px solid #fff; color: #fff; display: flex; align-items: center; justify-content: center; }
	.counts { flex: 1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; text-align: center; }
	.counts a { text-decoration: none; color: var(--text); padding: 4px 0; border-radius: 10px; min-width: 0; }
	.counts a:hover { background: var(--bg); }
	.counts strong { display: block; font-size: 1.15rem; font-weight: 800; font-variant-numeric: tabular-nums; }
	.counts span { font-size: 0.75rem; font-weight: 600; color: var(--text-soft); }
	.namerow { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
	.opts { position: relative; margin-top: 6px; flex-shrink: 0; }
	.optbtn { width: 40px; height: 40px; border: none; border-radius: 20px; background: transparent; color: var(--text-md); cursor: pointer; display: flex; align-items: center; justify-content: center; }
	.optbtn[aria-expanded='true'], .optbtn:hover { background: #f3f4f6; }
	.scrim { position: fixed; inset: 0; z-index: 40; }
	.menu { position: absolute; right: -8px; top: 44px; z-index: 41; background: #fff; border: 1px solid var(--border); border-radius: 14px; box-shadow: 0 12px 32px rgba(17, 20, 24, 0.14); padding: 6px; min-width: 236px; }
	.menu form { margin: 0; }
	.mi { display: flex; align-items: center; gap: 6px; width: 100%; padding: 10px 12px; border-radius: 10px; color: var(--text); font: 700 0.88rem var(--font); text-decoration: none; }
	.mi:hover { background: #f3f4f6; }
	.mi .count { margin-left: auto; color: var(--text-soft); font-weight: 700; }
	.mi-block { padding: 6px 6px 8px; }
	.row2 { display: flex; gap: 6px; }
	.chip { padding: 8px 16px; border: 1px solid var(--border); border-radius: 99px; background: #fff; color: var(--text-soft); font: 800 0.75rem var(--font); cursor: pointer; }
	.chip.danger { border: none; background: var(--red); color: #fff; font-weight: 900; }
	.chip.on { border-color: color-mix(in srgb, var(--red) 35%, transparent); background: rgba(239, 68, 68, 0.12); color: var(--red); font-weight: 900; }
	.saved.blocked { color: var(--red); }
	.name { font-size: 1.15rem; font-weight: 800; letter-spacing: -0.01em; margin: 12px 0 0; line-height: 1.25; }
	.handle { margin: 1px 0 0; font-size: 0.82rem; font-weight: 500; color: var(--text-soft); }
	.where { margin: 6px 0 0; font-size: 0.82rem; color: var(--text-md); }
	.church { font-weight: 600; }
	.dot { margin: 0 6px; }
	.more { background: none; border: none; padding: 0 0 0 6px; cursor: pointer; font: 700 0.82rem var(--font); color: var(--teal-dk); }
	.job { margin: 6px 0 0; font-size: 0.85rem; font-weight: 600; color: var(--text-md); }
	.bio { margin: 8px 0 0; font-size: 0.9rem; line-height: 1.5; color: #1f2328; white-space: pre-line; overflow-wrap: anywhere; }
	.addbio, .web { display: inline-flex; align-items: center; gap: 5px; margin-top: 8px; font-size: 0.82rem; font-weight: 700; color: var(--teal-dk); text-decoration: none; }
	.web { margin-top: 4px; overflow-wrap: anywhere; }
	.chips { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
	.pchip { display: inline-flex; align-items: center; gap: 5px; font-size: 0.75rem; font-weight: 700; color: var(--text-md); background: #f3f4f6; border-radius: 99px; padding: 5px 10px; white-space: nowrap; }
	.pchip.support { color: #b5328a; background: #fdf2f8; }
	.btns { display: flex; gap: 8px; margin-top: 14px; }
	.btns.send { margin-top: 8px; gap: 6px; }
	.pbtn { flex: 1; height: 38px; border: none; border-radius: 12px; background: #f3f4f6; color: var(--text); font: 700 0.88rem var(--font); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; text-decoration: none; padding: 0 12px; }
	.pbtn:hover { background: #e9eaec; }
	.pbtn.connect, .pbtn.teal { background: var(--teal-dk); color: #fff; }
	.pbtn.connect.couple { background: #C2185B; }
	.married { display: flex; align-items: center; gap: 6px; margin: 6px 0 0; font-size: 13.5px; font-weight: 600; color: var(--text-md); }
	.married a { font-weight: 800; color: #C2185B; text-decoration: none; }
	.married .manage { color: var(--text-soft); font-size: 12.5px; font-weight: 700; padding-left: 4px; }
	a.married.pending { color: #9D1149; text-decoration: none; background: #FCE4EC; border-radius: 10px; padding: 6px 10px; width: fit-content; }
	.pbtn.small { height: 34px; font-size: 0.82rem; background: #fff; border: 1px solid var(--border); }
	.wallet { margin-top: 12px; display: flex; align-items: center; gap: 10px; padding: 12px 14px; border: 1px solid #eef0f2; border-radius: 16px; background: #fff; text-decoration: none; color: var(--text-soft); }
	.bals { flex: 1; display: flex; gap: 16px; flex-wrap: wrap; min-width: 0; }
	.bals strong { display: block; font-size: 1rem; font-weight: 800; font-variant-numeric: tabular-nums; }
	.bals small { font-size: 0.7rem; font-weight: 700; color: var(--text-soft); }
	.wl { font-size: 0.82rem; font-weight: 700; color: var(--text-md); }
	.tabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 16px -18px 0; border-bottom: 1px solid #eef0f2; border-top: 1px solid #eef0f2; }
	.tabs a { height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; color: var(--text-soft); font-size: 0.7rem; font-weight: 700; text-decoration: none; }
	.tabs a[aria-selected='true'] { color: var(--text); font-weight: 800; box-shadow: inset 0 -2.5px 0 var(--teal-dk); }
	[role='tabpanel'] { margin: 0 -18px; padding: 12px 18px 6px; background: #fff; }
	[role='tabpanel'][data-tab='posts'] { background: var(--bg); padding-top: 12px; }
	.empty { text-align: center; padding: 34px 0; color: var(--text-soft); font-size: 0.9rem; font-weight: 600; }
	.empty .pbtn { flex: none; display: inline-flex; padding: 0 18px; margin-top: 12px; }
	.item { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid #f3f4f6; }
	.item:last-child { border-bottom: none; }
	.tile { width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 20px; flex-shrink: 0; }
	.what { flex: 1; min-width: 0; display: flex; flex-direction: column; }
	.what strong { font-size: 0.95rem; font-weight: 700; text-transform: capitalize; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.what small { font-size: 0.8rem; font-weight: 500; color: var(--text-soft); }
	.act { display: inline-flex; align-items: center; text-decoration: none; height: 34px; padding: 0 14px; border-radius: 17px; border: 1.5px solid var(--teal-dk); background: #fff; color: var(--teal-dk); font: 700 0.82rem var(--font); cursor: pointer; flex-shrink: 0; }
</style>
