<!-- A business's page (file 10), after the prototype's BusinessPage: header, then Store, Feed, Orders, Team
     and Wallet. Items take any mix of dollars, TRUgv, TRUtyu and TRUcys. TRUcoin purchases wait in escrow
     until the buyer accepts delivery; dollar orders are paid outside the app and confirmed by both sides. -->
<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Avatar from '#lib/components/Avatar.svelte';
	import PostCard from '#lib/components/PostCard.svelte';
	import Testimonials from '#lib/components/Testimonials.svelte';
	import { formatEntry } from '#lib/units.js';
	let { data, form } = $props();

	const b = $derived(data.biz);
	const UNITS = [['TRUgv', 'TRUG'], ['TRUtyu', 'TRUT'], ['TRUcys', 'TRUC']];
	const CUR_LABEL = { USD: 'USD ($)', TRUG: 'TRUgv', TRUT: 'TRUtyu', TRUC: 'TRUcys' };
	const STATUS = {
		escrowed: '🔒 In escrow', awaiting_usd_payment: '💵 Awaiting your payment', pending_seller_confirmation: '⏳ Waiting on seller',
		awaiting_delivery: '📦 Awaiting delivery', released: '✅ Released to seller', complete: '✅ Complete', disputed: '⚠ Disputed', refunded: '↩ Refunded'
	};
	const place = $derived([b.city, b.region].filter(Boolean).join(', '));
	const tabs = $derived([['store', '🛍 Store'], ['feed', 'Feed'], ['orders', 'Orders'], ['testimonials', 'Testimonials'], ['team', `Team (${b.team.length})`], ['wallet', 'Wallet']]);
	const act = (n) => (data.tab ? `?tab=${data.tab}&/${n}` : `?/${n}`);
	const done = () => async ({ update }) => { await update({ reset: true }); };
	const keep = () => async ({ update }) => { await update({ reset: false }); };
	const price = (cur, v) => (cur === 'USD' ? `$${(Number(v) / 100).toFixed(2)}` : formatEntry(cur, v));
	const money = (o) => price(o.currency, o.total);
	const when = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	const typed = (cur, v) => (v == null ? '' : cur === 'USD' ? (Number(v) / 100).toFixed(2) : formatEntry(cur, v).replace(/ \S+$/, '').replace(/,/g, ''));
	const site = $derived(b.website ? (/^https?:\/\//i.test(b.website) ? b.website : `https://${b.website}`) : null);
</script>

{#snippet orderRow(o, seller)}
	<li data-order={o.itemName} data-order-status={o.status}>
		<div class="what">
			<strong>{o.qty} × {o.itemName}</strong>
			<small class="muted">{money(o)} · {when(o.createdAt)}{seller ? ` · ${o.buyer}` : ''}{o.releasesAt ? ` · releases to the seller ${when(o.releasesAt)}` : ''}</small>
			<span class="status {o.status}">{STATUS[o.status]}</span>
		</div>
		{#if !seller}
			{#if o.status === 'escrowed' || o.status === 'awaiting_delivery'}
				<form method="POST" action={act('accept')} use:enhance={done}><input type="hidden" name="orderId" value={o.id} /><button class="btn small">Accept delivery</button></form>
			{/if}
			{#if o.status === 'awaiting_usd_payment'}
				<form method="POST" action={act('markpaid')} use:enhance={done}><input type="hidden" name="orderId" value={o.id} /><button class="btn small">Mark as paid</button></form>
			{/if}
			{#if o.status === 'escrowed'}
				<details class="dispute"><summary>Dispute</summary>
					<form method="POST" action={act('dispute')} use:enhance={done}>
						<input type="hidden" name="orderId" value={o.id} />
						<textarea name="reason" maxlength="1000" placeholder="What went wrong?" aria-label="Dispute reason" required></textarea>
						<button class="btn secondary small">File dispute</button>
					</form>
				</details>
			{/if}
		{:else if o.status === 'pending_seller_confirmation'}
			<form method="POST" action={act('confirmpaid')} use:enhance={done}><input type="hidden" name="orderId" value={o.id} /><button class="btn small">Confirm payment received</button></form>
		{/if}
	</li>
{/snippet}

{#snippet itemForm(it)}
	<div class="grid">
		<label>Name<input name="name" maxlength="80" value={it?.name ?? ''} required /></label>
		<label>Stock <small class="muted">(empty = unlimited)</small><input name="stock" inputmode="numeric" value={it?.stock ?? ''} /></label>
		<label>Price in USD ($)<input name="usd" inputmode="decimal" placeholder="—" value={typed('USD', it?.prices.USD)} /></label>
		<label>Price in TRUgv<input name="trug" inputmode="numeric" placeholder="—" value={typed('TRUG', it?.prices.TRUG)} /></label>
		<label>Price in TRUtyu<input name="trut" inputmode="decimal" placeholder="—" value={typed('TRUT', it?.prices.TRUT)} /></label>
		<label>Price in TRUcys<input name="truc" inputmode="numeric" placeholder="—" value={typed('TRUC', it?.prices.TRUC)} /></label>
	</div>
	<label>Description<textarea name="description" maxlength="1000">{it?.description ?? ''}</textarea></label>
	<label>Photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
{/snippet}

<section class="hero" data-business={b.name}>
	<div class="top">
		<Avatar name={b.name} size={60} kind="business" />
		<div class="id">
			<h1>{b.name}</h1>
			<p><span class="kind">🏪 {b.category ?? 'BUSINESS'}</span>{place ? ` · ${place}` : ''} · <span class="mono">@{b.handle}.tru</span></p>
			{#if site}<a class="site" href={site} target="_blank" rel="noopener noreferrer nofollow ugc">{b.website}</a>{/if}
			{#if b.address}<p class="addr">📍 {b.address}</p>{/if}
		</div>
	</div>
	{#if b.description}<p class="desc">{b.description}</p>{/if}
	<div class="actions">
		{#if b.isAdmin}<span class="pill gold-b" data-my-role="admin">Admin</span>{/if}
		{#if b.roles.includes('moderator')}<span class="pill blue-b">Moderator</span>{/if}
		{#if b.roles.includes('treasurer')}<span class="pill">Treasurer</span>{/if}
	</div>
</section>

{#if page.url.searchParams.get('created') && b.isAdmin}<p class="ok" role="status" data-created>✅ Business page created! You're its admin.</p>{/if}
{#if form?.message && form?.action !== 'testimonial'}<p class="ok" role="status">{form.message}</p>{/if}
{#if form?.error && form?.action !== 'testimonial'}<p class="error" role="alert">⚠ {form.error}</p>{/if}

<nav class="tabs" role="tablist" aria-label="Business sections">
	{#each tabs as [k, l] (k)}
		<a role="tab" href={`?tab=${k}`} aria-selected={data.tab === k} data-tab={k} data-sveltekit-noscroll data-sveltekit-replacestate>{l}</a>
	{/each}
</nav>

{#if data.tab === 'store'}
	{#if b.canEdit}
		<details class="card add">
			<summary>+ Add an item</summary>
			<form method="POST" action={act('additem')} enctype="multipart/form-data" class="itemform" use:enhance={done}>
				{@render itemForm(null)}
				<button class="btn">Add to storefront</button>
			</form>
		</details>
	{/if}
	{#if data.spend.type !== 'person'}<p class="warn">Paying from {data.spend.name}'s wallet.</p>{/if}
	<ul class="store" data-storefront>
		{#each data.items as it (it.id)}
			{@const curs = Object.entries(it.prices).filter(([, v]) => v != null).map(([c]) => c)}
			<li class="card item" data-store-item={it.name}>
				{#if it.photo}<img src={it.photo} alt={it.name} data-item-photo />{/if}
				<div class="body">
					<strong>{it.name}</strong>
					{#if it.description}<p class="muted">{it.description}</p>{/if}
					<div class="prices">{#each curs as c (c)}<span class="price" data-price={c}>{price(c, it.prices[c])}</span>{/each}</div>
					<small class="stock" data-stock={it.stock ?? 'unlimited'}>{it.stock == null ? '∞ Unlimited stock' : it.stock === 0 ? 'Sold out' : `${it.stock} in stock`}</small>
					{#if it.stock !== 0}
						<form method="POST" action={act('buy')} class="buy" use:enhance={keep}>
							<input type="hidden" name="itemId" value={it.id} />
							<input name="qty" type="number" min="1" max={it.stock ?? 1000} value="1" aria-label={`How many ${it.name}`} />
							<select name="currency" aria-label={`Pay for ${it.name} with`}>{#each curs as c (c)}<option value={c}>{CUR_LABEL[c]}</option>{/each}</select>
							<button class="btn small">Buy</button>
						</form>
					{/if}
					{#if b.canEdit}
						<details class="edit"><summary>Edit</summary>
							<form method="POST" action={act('edititem')} enctype="multipart/form-data" class="itemform" use:enhance={keep}>
								<input type="hidden" name="itemId" value={it.id} />
								{@render itemForm(it)}
								<button class="btn small">Save changes</button>
							</form>
							<form method="POST" action={act('deleteitem')} use:enhance={done}><input type="hidden" name="itemId" value={it.id} /><button class="link danger">Delete item</button></form>
						</details>
					{/if}
				</div>
			</li>
		{:else}
			<li class="card muted">Nothing for sale yet.</li>
		{/each}
	</ul>
	<p class="muted small">🔒 TRUcoin payments are held in escrow until you accept delivery. If you don't accept or dispute within 7 days, they're released to the seller.</p>
	{#if data.mine.length}
		<h2>Your orders</h2>
		<ul class="card orders" data-my-orders>{#each data.mine as o (o.id)}{@render orderRow(o, false)}{/each}</ul>
	{/if}
{:else if data.tab === 'feed'}
	{#if b.canEdit}
		<form method="POST" action={act('post')} class="card compose" use:enhance={done}>
			<label for="biz-post">Post as {b.name}</label>
			<select name="type" aria-label="Post type"><option value="post">Post</option><option value="offer">🤝 Offer</option><option value="need">🙏 Need</option></select>
			<textarea id="biz-post" name="content" maxlength="5000" placeholder="Share news with the community" required></textarea>
			<button class="btn">Post as the business</button>
		</form>
	{/if}
	{#each data.posts as post (post.id)}
		<PostCard {post} action={act('love')} />
	{:else}
		<div class="card muted">No posts yet.</div>
	{/each}
{:else if data.tab === 'orders'}
	<h2>Your orders</h2>
	<ul class="card orders" data-my-orders>
		{#each data.mine as o (o.id)}{@render orderRow(o, false)}{:else}<li class="muted">You haven't ordered from {b.name} yet.</li>{/each}
	</ul>
	{#if b.canSpend}
		<h2>Sales</h2>
		<ul class="card orders" data-sales>
			{#each data.sales as o (o.id)}{@render orderRow(o, true)}{:else}<li class="muted">No sales yet.</li>{/each}
		</ul>
	{/if}
{:else if data.tab === 'testimonials'}
	<Testimonials t={data.testimonialList} name={b.name} {form} keep="tab=testimonials" />
{:else if data.tab === 'team'}
	<section class="card" data-team>
		<ul class="people">
			{#each b.team as t (t.id + t.role)}
				<li data-team-member={t.name}><a href={`/u/${t.handle}`}><Avatar name={t.name} size={30} /><span>{t.name}</span></a><span class="role {t.role}">{t.role}</span>
					{#if b.isAdmin}
						<form method="POST" action={act('role')} use:enhance={done}>
							<input type="hidden" name="handle" value={t.handle} /><input type="hidden" name="role" value={t.role} /><input type="hidden" name="remove" value="true" />
							<button class="link" aria-label={`Remove ${t.name} as ${t.role}`}>Remove</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
		{#if b.isAdmin}
			<form method="POST" action={act('role')} class="row wrap" use:enhance={done}>
				<input name="handle" placeholder="@username.tru" aria-label="Team member" required />
				<select name="role" aria-label="Role"><option value="moderator">Moderator</option><option value="treasurer">Treasurer</option><option value="admin">Admin</option></select>
				<button class="btn secondary">Add to team</button>
			</form>
			<p class="muted small">Admins run everything. Moderators post and manage the storefront. Treasurers handle the wallet but not the team.</p>
		{/if}
	</section>
{:else if data.tab === 'wallet'}
	{#if b.wallet}
		<p class="warn" data-wallet-note>Business Wallet — only admins and treasurers can see balances and withdraw funds.</p>
		<div class="bals" data-business-balances>
			{#each UNITS as [u, t] (t)}<div data-bal={t}><span>{u}</span><strong>{formatEntry(t, b.wallet.balances[t])}</strong></div>{/each}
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
		<ul class="card history" data-business-history>
			{#each b.wallet.history as h (h.seq + h.token + h.amount)}
				<li><span>{h.memo}<small class="muted"> · {when(h.at)}</small></span><span class="amt" class:out={BigInt(h.amount) < 0n}>{BigInt(h.amount) > 0n ? '+' : ''}{formatEntry(h.token, h.amount)}</span></li>
			{:else}
				<li class="muted">No transactions yet.</li>
			{/each}
		</ul>
	{:else}
		<p class="card muted" data-wallet-locked>Business wallet balances are visible to admins and treasurers only.</p>
	{/if}
{/if}

<style>
	h1 { margin: 0; font-size: 1.3rem; }
	h2 { font-size: 0.95rem; margin: 14px 0 8px; }
	.hero { background: linear-gradient(135deg, #0f2e2a, #134e4a); color: #fff; border-radius: 24px; padding: 20px; margin-bottom: 14px; }
	.top { display: flex; gap: 14px; align-items: center; }
	.hero p { margin: 3px 0 0; font-size: 0.8rem; color: rgba(255, 255, 255, 0.75); }
	.hero .desc { margin-top: 12px; font-size: 0.85rem; line-height: 1.5; }
	.kind { font-weight: 900; font-size: 0.7rem; color: #fcd34d; text-transform: uppercase; }
	.site { font-size: 0.75rem; color: #5eead4; }
	.actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
	.actions:empty { display: none; }
	.pill { padding: 6px 14px; border-radius: 99px; font-weight: 900; font-size: 11px; border: 1px solid rgba(255, 255, 255, 0.2); color: rgba(255, 255, 255, 0.8); }
	.gold-b { color: #fcd34d; border-color: rgba(230, 168, 23, 0.4); }
	.blue-b { color: #7dd3fc; border-color: rgba(14, 165, 233, 0.4); }
	.tabs { display: flex; gap: 6px; overflow-x: auto; margin: 0 0 12px; }
	.tabs a { flex-shrink: 0; padding: 8px 12px; border-radius: 99px; border: 1px solid var(--border); text-decoration: none; color: var(--text-md); font-weight: 800; font-size: 0.78rem; background: var(--panel); }
	.tabs a[aria-selected='true'] { background: #134e4a; color: #fff; border-color: #134e4a; }
	.add summary, .edit summary, .dispute summary { cursor: pointer; font-weight: 800; font-size: 0.82rem; }
	.itemform { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
	.itemform label { display: flex; flex-direction: column; gap: 3px; font-size: 0.72rem; font-weight: 800; color: var(--text-md); }
	.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
	.store { list-style: none; padding: 0; margin: 0 0 10px; display: flex; flex-direction: column; gap: 10px; }
	.item { display: flex; gap: 12px; }
	.item img { width: 96px; height: 96px; object-fit: cover; border-radius: 12px; flex-shrink: 0; }
	.body { flex: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
	.body p { margin: 0; font-size: 0.8rem; }
	.prices { display: flex; gap: 6px; flex-wrap: wrap; }
	.price { font-family: 'Courier New', monospace; font-weight: 800; font-size: 0.8rem; background: var(--teal-bg); color: var(--teal-dk); border-radius: 8px; padding: 2px 8px; }
	.stock { font-weight: 800; color: var(--text-soft); }
	.buy { display: flex; gap: 6px; align-items: center; }
	.buy input { width: 64px; }
	.orders, .people, .history { list-style: none; padding: 10px 14px; margin: 0 0 12px; }
	.orders li, .people li, .history li { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
	li:last-child { border-bottom: none; }
	.what { flex: 1; display: flex; flex-direction: column; min-width: 160px; }
	.status { font-size: 0.72rem; font-weight: 900; }
	.status.disputed { color: #b45309; }
	.status.refunded { color: #b91c1c; }
	.dispute form { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
	.people a { display: flex; align-items: center; gap: 8px; color: inherit; text-decoration: none; font-weight: 700; flex: 1; }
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
	textarea { min-height: 60px; }
	.small { font-size: 0.75rem; }
	.link.danger { color: #b91c1c; }
</style>
