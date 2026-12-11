<!-- 💍 Marriage (file 08), after the prototype's marriage sheet: request, confirm, couple Connect, unlink -->
<script>
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Avatar from '#lib/components/Avatar.svelte';
	import { firstName } from '#lib/marriage.js';
	let { data, form } = $props();

	const m = $derived(data.marriage);
	const spouseFirst = $derived(firstName(m?.spouse?.name));
	let q = $state(page.url.searchParams.get('q') ?? '');
	let picked = $state(null); // the chosen person's id
	let role = $state(null); // 'husband' | 'wife'
	let unlinking = $state(false);
	const chosen = $derived(data.results.find((r) => r.id === picked) ?? null);
	const sendLabel = $derived(!chosen ? 'Choose your spouse' : !role ? 'Choose husband or wife' : `💍 Send request to ${firstName(chosen.name)}`);

	let timer;
	function search() {
		clearTimeout(timer);
		timer = setTimeout(() => goto(`?q=${encodeURIComponent(q.trim())}`, { reset: false, replace: true }), 250);
	}
	const message = $derived(form?.message ?? data.announce ?? null);
	const after = () => async ({ update }) => { unlinking = false; picked = null; role = null; await update(); };
</script>

<svelte:head><title>Marriage · Kingdom Connect</title></svelte:head>

<div class="top"><a href="/profile/edit" class="back">‹ Edit profile</a><h1>💍 Marriage</h1></div>
{#if message}<p class="ok" role="status" data-marriage-message>{message}</p>{/if}
{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

{#if m}
	<div class="card head" data-marriage-status={m.linked ? 'linked' : m.iRequested ? 'sent' : 'received'}>
		<Avatar name={m.spouse?.name} pic={m.spouse?.photo} size={46} />
		<div>
			<strong>You &amp; {m.spouse?.name}</strong>
			<span class="status">{m.linked ? '💍 Married · shown on both profiles' : m.iRequested ? 'Waiting for them to confirm' : 'Wants to link with you'}</span>
		</div>
	</div>

	{#if !m.linked && m.iRequested}
		<p class="note">We’ve asked {spouseFirst} to confirm. Your marriage shows on both profiles as soon as they do.</p>
		<form method="POST" action="?/cancel" use:enhance={after}><button class="btn secondary wide">Cancel request</button></form>
	{:else if !m.linked}
		<p class="note">{m.spouse?.name} wants to link your profiles as married.</p>
		<div class="two">
			<form method="POST" action="?/confirm" use:enhance={after}><button class="btn pink wide">Confirm</button></form>
			<form method="POST" action="?/decline" use:enhance={after}><button class="btn secondary wide">Decline</button></form>
		</div>
	{:else}
		<form method="POST" action="?/couple" class="card couple" use:enhance={after}>
			<input type="hidden" name="on" value={String(!m.coupleConnect)} />
			<label>
				<input type="checkbox" checked={m.coupleConnect} data-couple-connect onchange={(e) => e.currentTarget.form?.requestSubmit()} />
				<span>Have the Connect button message our marriage</span>
			</label>
			<p class="help">Your Connect buttons turn deep pink. When someone taps Connect on either of your profiles, it starts a group chat with both of you called “{m.chatName}”. You both share this setting.</p>
			<p class="what">What people see: <span class="fake" class:pink={m.coupleConnect}>Connect</span></p>
		</form>
		<p class="tip">You can also post as “{m.postName}”: in New Post, choose 💍 under Post as. Those posts show on both of your profiles.</p>
		<a class="btn secondary wide" href={`/u/${m.spouse?.handle}`}>See {spouseFirst}’s profile</a>
		{#if unlinking}
			<form method="POST" action="?/unlink" class="unlink" data-unlink-confirm use:enhance={after}>
				<p>Unlink your profiles? “Married to” comes off both profiles, and Connect goes back to messaging each of you on your own.</p>
				<div class="two">
					<button class="btn danger wide">Unlink</button>
					<button type="button" class="btn secondary wide" onclick={() => (unlinking = false)}>Cancel</button>
				</div>
			</form>
		{:else}
			<button class="btn secondary wide danger-text" onclick={() => (unlinking = true)}>Unlink marriage</button>
		{/if}
	{/if}
{:else}
	<p class="note">Link your husband’s or wife’s profile to yours. They’ll get a request, and it only shows on your profiles once they confirm.</p>
	<form method="GET" onsubmit={(e) => { e.preventDefault(); clearTimeout(timer); goto(`?q=${encodeURIComponent(q.trim())}`, { reset: false, replace: true }); }}>
		<input class="search" name="q" type="search" bind:value={q} oninput={search} autocomplete="off"
			aria-label="Search for your spouse" placeholder="Search for your spouse by name or @username.tru" />
	</form>
	<form method="POST" action="?/request" use:enhance={after}>
		{#if data.q}
			{#if data.results.length}
				<div class="people" role="radiogroup" aria-label="Your spouse">
					{#each data.results as r (r.id)}
						<label class="person" class:on={picked === r.id} class:taken={r.taken}>
							<input type="radio" name="spouse" value={r.id} disabled={r.taken} bind:group={picked} aria-label={r.name} />
							<Avatar name={r.name} pic={r.photo} size={36} />
							<span><strong>{r.name}</strong><small>@{r.handle}.tru{r.taken ? ' · already linked to a spouse' : ''}</small></span>
						</label>
					{/each}
				</div>
			{:else}
				<p class="muted">No one by that name</p>
			{/if}
		{/if}
		<p class="im" id="im-the">I'M THE</p>
		<div class="two" role="radiogroup" aria-labelledby="im-the">
			{#each [['husband', 'Husband'], ['wife', 'Wife']] as [k, l] (k)}
				<label class="role" class:on={role === k}><input type="radio" name="role" value={k} bind:group={role} />{l}</label>
			{/each}
		</div>
		<button class="btn pink wide" disabled={!chosen || !role}>{sendLabel}</button>
	</form>
{/if}

<style>
	.top { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
	.top h1 { font-size: 1.3rem; margin: 0; }
	.back { color: var(--text-soft); text-decoration: none; font-weight: 700; font-size: 0.85rem; }
	.note, .tip { color: var(--text-md); font-size: 0.85rem; line-height: 1.5; }
	.tip { background: #FCE4EC; color: #9D1149; border-radius: 12px; padding: 10px 12px; font-weight: 600; }
	.head { display: flex; align-items: center; gap: 12px; padding: 12px; margin: 8px 0; }
	.head div { display: flex; flex-direction: column; }
	.status { color: #C2185B; font-weight: 700; font-size: 0.8rem; }
	.search { width: 100%; margin: 8px 0; }
	.people { display: flex; flex-direction: column; gap: 6px; margin: 6px 0 12px; }
	.person { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1.5px solid var(--border); border-radius: 12px; cursor: pointer; background: var(--panel); }
	.person input { position: absolute; opacity: 0; pointer-events: none; }
	.person span { display: flex; flex-direction: column; }
	.person small { color: var(--text-soft); }
	.person.on { border-color: #C2185B; background: #FCE4EC; }
	.person.taken { opacity: 0.55; cursor: default; }
	.im { font-size: 0.72rem; font-weight: 800; letter-spacing: 0.06em; color: var(--text-soft); margin: 12px 0 6px; }
	.two { display: flex; gap: 8px; margin-bottom: 12px; }
	.two > * { flex: 1; }
	.role { display: flex; align-items: center; justify-content: center; height: 38px; border-radius: 11px; border: 1.5px solid var(--border); font-weight: 800; cursor: pointer; background: #fff; }
	.role input { position: absolute; opacity: 0; pointer-events: none; }
	.role.on { border-color: #C2185B; background: #FCE4EC; color: #9D1149; }
	.wide { width: 100%; display: block; text-align: center; margin-bottom: 8px; }
	.btn.pink { background: #C2185B; color: #fff; border: none; }
	.btn.pink:disabled { background: #e5e7eb; color: #9ca3af; }
	.couple { padding: 12px; margin: 8px 0; }
	.couple label { display: flex; gap: 8px; align-items: center; font-weight: 800; }
	.help { font-size: 0.8rem; color: var(--text-md); line-height: 1.5; }
	.what { font-size: 0.75rem; font-weight: 700; color: var(--text-soft); display: flex; align-items: center; gap: 8px; }
	.fake { color: #fff; background: var(--teal-dk); border-radius: 10px; padding: 6px 14px; }
	.fake.pink { background: #C2185B; }
	.unlink { background: #FEF2F2; border-radius: 14px; padding: 12px; }
	.danger-text { color: #b91c1c; }
</style>
