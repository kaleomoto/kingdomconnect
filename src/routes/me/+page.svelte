<!-- Me: my own things, one tap from the bottom bar (file 12) -->
<script>
	let { data } = $props();
</script>

<svelte:head><title>Me · Kingdom Connect</title></svelte:head>

<h1>Me</h1>
<a class="card me" href={`/u/${data.user.handle}`}>
	{#if data.photo}<img src={data.photo} alt="" />{:else}<span class="avatar" aria-hidden="true">{data.user.name.slice(0, 1)}</span>{/if}
	<span><strong>{data.user.name}</strong><span class="muted">@{data.user.handle}.tru · My profile</span></span>
</a>
<div class="tiles">
	<a class="tile" href="/wallet"><span>💰 Wallet</span><span class="muted">Balances, sending and history</span></a>
	<a class="tile" href="/membership"><span>⭐ Kingdom Membership</span><span class="muted">Plans and your daily TRUgv grant</span></a>
	<a class="tile" href="/projectpool"><span>⏱️ ProjectPool</span><span class="muted">Hours for the community’s projects</span></a>
	<a class="tile" href="/market"><span>📈 Market</span><span class="muted">Trade TRUtyu and TRUcys</span></a>
	<a class="tile" href="/chain"><span>⛓ Chain</span><span class="muted">Look up any wallet address</span></a>
	<a class="tile" href="/account/verify"><span>🪪 Verify ID</span><span class="muted">{data.user.idVerified ? (data.user.tradingOpen ? "Trading on" : "Credits mode · Moved? Verify again") : "Credits mode · Open trading where it’s allowed"}</span></a>
	<a class="tile" href="/help"><span>Help & Support</span><span class="muted">Questions and contacting us</span></a>
	{#if data.admin}
		<a class="tile admin" href="/admin" data-admin-count={data.admin.total}>
			<span>🛡 Admin {#if data.admin.total}<span class="count" aria-label={`${data.admin.total} waiting for review`}>{data.admin.total}</span>{/if}</span>
			<span class="muted">{data.admin.total === 1 ? '1 item waits for review' : `${data.admin.total} items wait for review`}</span>
		</a>
	{/if}
</div>
<p class="muted addr">Your wallet address: <code>{data.address}</code></p>

<style>
	.me { display: flex; align-items: center; gap: 12px; text-decoration: none; color: var(--text); margin-bottom: 12px; }
	.me img, .avatar { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; flex: none; }
	.avatar { display: inline-flex; align-items: center; justify-content: center; background: var(--teal-bg); color: var(--teal-dk); font-weight: 900; font-size: 1.2rem; }
	.me > span { display: flex; flex-direction: column; }
	.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
	.tile { display: flex; flex-direction: column; gap: 2px; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px; text-decoration: none; color: var(--text); font-weight: 800; }
	.tile .muted { font-size: 0.78rem; font-weight: 600; }
	.tile.admin { border-color: var(--teal); }
	.count { display: inline-flex; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 99px; background: var(--red); color: #fff; font-size: 0.72rem; align-items: center; justify-content: center; }
	.addr { margin-top: 16px; font-size: 0.85rem; word-break: break-all; }
</style>
