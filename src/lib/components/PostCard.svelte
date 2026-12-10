<script lang="ts">
	import Avatar from './Avatar.svelte';
	import Icon from './Icon.svelte';
	import VerifiedBadge from './VerifiedBadge.svelte';
	import type { Post } from '#lib/data/types.js';

	let { post }: { post: Post } = $props();

	let loved = $state(false);
	let loves = $derived(post.loves + (loved ? 1 : 0));

	const kindLabel = { need: 'Need', offer: 'Offer', project: 'Project', event: 'Event' } as const;
	const fmt = (n: number) => n.toLocaleString('en-US');
</script>

<article>
	<header>
		<Avatar initials={post.author.initials} tone={post.author.tone} />
		<div class="who">
			<div class="name-row">
				<span class="name">{post.author.name}</span>
				{#if post.author.verifiedChurch}<VerifiedBadge />{/if}
			</div>
			<div class="meta">
				{#if post.author.church}<span>{post.author.church}</span><span aria-hidden="true">·</span>{/if}
				<span>{post.ago}</span>
				{#if post.boosted}
					<span aria-hidden="true">·</span>
					<span class="boosted"><Icon name="boost" size={12} stroke={2.2} />Boosted</span>
				{/if}
			</div>
		</div>
		{#if post.kind === 'event'}
			<button type="button" class="icon-btn" aria-label="More options"><Icon name="more" size={20} /></button>
		{:else}
			<span class="chip {post.kind}">{kindLabel[post.kind]}</span>
		{/if}
	</header>

	{#if post.kind === 'project'}
		<h2 class="title">{post.title}</h2>
	{/if}
	{#if post.text}<p class="text" class:tight={post.kind === 'project'}>{post.text}</p>{/if}

	{#if post.kind === 'event'}
		<div class="event">
			<div class="when">{post.event.when}</div>
			<div class="event-title">{post.event.title}</div>
			<div class="place"><Icon name="pin" size={14} stroke={2} />{post.event.place}</div>
			<div class="event-foot">
				<div class="going">
					<div class="stack">
						{#each post.event.going as p (p.initials)}
							<Avatar initials={p.initials} tone={p.tone} size={30} ring="var(--deep)" />
						{/each}
					</div>
					<span>{post.event.goingCount} going · {post.event.spotsLeft} spots left</span>
				</div>
				<button type="button" class="rsvp">RSVP</button>
			</div>
		</div>
	{:else if post.kind === 'need' || post.kind === 'offer'}
		<div class="tags">
			{#each post.tags as tag (tag)}<span class="tag">{tag}</span>{/each}
		</div>
	{:else if post.kind === 'project'}
		{@const pct = Math.min(100, Math.round((post.raised / post.goal) * 100))}
		<div class="project">
			<div
				class="bar"
				role="progressbar"
				aria-valuenow={pct}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-label="Funding progress"
			>
				<span style:width="{pct}%"></span>
			</div>
			<div class="raised">
				<strong>{fmt(post.raised)} TRUgv</strong>
				<span>of {fmt(post.goal)} goal · {pct}%</span>
			</div>
		</div>
	{/if}

	<footer>
		<button
			type="button"
			class="action first"
			class:loved
			aria-pressed={loved}
			aria-label="Love, {loves} loves"
			onclick={() => (loved = !loved)}
		>
			<Icon name="love" size={22} stroke={1.9} filled={loved} />{loves}
		</button>
		<button type="button" class="action" aria-label="Comments, {post.comments}">
			<Icon name="comment" size={21} stroke={1.9} />{post.comments}
		</button>
		{#if post.kind === 'event'}
			<button type="button" class="icon-btn" aria-label="Share"><Icon name="share" size={21} stroke={1.9} /></button>
		{/if}
		<span class="spacer"></span>
		{#if post.kind === 'need'}
			<button type="button" class="outline">I can help</button>
		{:else if post.kind === 'project'}
			<button type="button" class="outline">Back this</button>
		{:else if post.trugGiven}
			<span class="trug">{fmt(post.trugGiven)} TRUg given</span>
		{/if}
	</footer>
</article>

<style>
	article {
		padding: 14px 16px 6px;
		border-bottom: 1px solid var(--line);
		background: var(--paper);
	}
	header {
		display: flex;
		gap: 10px;
		align-items: center;
	}
	.who {
		flex: 1;
		min-width: 0;
	}
	.name-row {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.name {
		font-weight: 700;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 13px;
		color: var(--gray);
		margin-top: 1px;
	}
	.boosted {
		display: inline-flex;
		align-items: center;
		gap: 3px;
	}
	.icon-btn {
		width: 40px;
		height: 40px;
		border: none;
		background: transparent;
		border-radius: 20px;
		color: var(--gray);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}
	footer .icon-btn {
		color: var(--slate);
	}
	.chip {
		font-size: 12px;
		font-weight: 700;
		border-radius: 99px;
		padding: 4px 10px;
	}
	.chip.need { color: #9a3412; background: #ffedd5; }
	.chip.offer { color: #166534; background: #dcfce7; }
	.chip.project { color: #5b21b6; background: #ede9fe; }
	.chip.event { color: var(--accent); background: var(--accent-soft); }
	.title {
		font-size: 17px;
		font-weight: 800;
		letter-spacing: -0.01em;
		margin: 10px 0 0;
	}
	.text {
		margin: 10px 0 12px;
		line-height: 1.5;
		color: var(--body);
	}
	.text.tight {
		margin: 4px 0 10px;
	}
	.event {
		border-radius: 18px;
		background: var(--deep);
		color: #fff;
		padding: 18px 18px 16px;
	}
	.when {
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.08em;
		color: #9ff5ee;
	}
	.event-title {
		font-size: 23px;
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.2;
		margin-top: 6px;
	}
	.place {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
		color: #cfe9e6;
		margin-top: 6px;
	}
	.event-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-top: 16px;
		gap: 10px;
	}
	.going {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: #cfe9e6;
	}
	.stack {
		display: flex;
	}
	.stack :global(.avatar + .avatar) {
		margin-left: -8px;
	}
	.rsvp {
		height: 36px;
		padding: 0 16px;
		border: none;
		border-radius: 18px;
		background: #fff;
		color: var(--deep);
		font-size: 14px;
		font-weight: 800;
	}
	.tags {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		margin-top: -2px;
	}
	.tag {
		font-size: 13px;
		font-weight: 600;
		color: var(--slate);
		background: var(--mist);
		border-radius: 99px;
		padding: 6px 12px;
	}
	.bar {
		height: 8px;
		border-radius: 99px;
		background: var(--mist);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--trug);
		border-radius: inherit;
	}
	.raised {
		display: flex;
		gap: 6px;
		align-items: baseline;
		margin-top: 8px;
		font-size: 13px;
		color: var(--gray);
		font-variant-numeric: tabular-nums;
	}
	.raised strong {
		font-size: 15px;
		font-weight: 800;
		color: var(--trug);
	}
	footer {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-top: 6px;
	}
	.action {
		height: 40px;
		padding: 0 8px;
		border: none;
		background: none;
		display: flex;
		align-items: center;
		gap: 6px;
		color: var(--slate);
		font-size: 14px;
		font-weight: 600;
	}
	.action.first {
		padding-left: 0;
	}
	.action.loved {
		color: var(--alert);
	}
	.spacer {
		flex: 1;
	}
	.outline {
		height: 36px;
		padding: 0 16px;
		border-radius: 18px;
		border: 1.5px solid var(--accent);
		background: var(--paper);
		color: var(--accent);
		font-size: 14px;
		font-weight: 700;
	}
	.trug {
		font-size: 13px;
		font-weight: 700;
		color: var(--trug);
	}
</style>
