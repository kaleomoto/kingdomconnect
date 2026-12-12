<!-- Community Guidelines (file 27): a one-sheet of what's welcome, what's removed, and what happens -->
<script>
	import LegalPage from '#lib/components/LegalPage.svelte';
	import { CONTACT_EMAIL, COMPANY, PARENT_COMPANY } from '#lib/legal.js';
	const summary = [
		'Love one another: be kind, even when you disagree.',
		'Keep it modest: suggestive content, and pictures of people in bikinis or underwear, are removed and could result in a temporary ban.',
		'Be honest: no scams, fake offers or pretending to be someone else.',
		'Keep it safe and legal, and respect people’s privacy.'
	];
</script>

<LegalPage title="Community Guidelines" icon="🕊️" {summary}>
	<p>Kingdom Connect is a family-friendly place for Christians to encourage each other, meet needs and give generously. It is run by {COMPANY}, a subsidiary of {PARENT_COMPANY}, and these guidelines are part of our <a href="/terms">Terms of Service</a>. These guidelines apply to everything: profiles, photos, posts, comments, messages, prayer requests, testimonials, events, projects, church and business pages, and storefront items.</p>
	<p class="verse"><em>“Finally, brothers, whatever things are true, whatever things are honorable, whatever things are just, whatever things are pure, whatever things are lovely, whatever things are of good report; if there is any virtue, and if there is any praise, think about these things.”</em> — Philippians 4:8 (WEB)</p>

	<h2 id="modest">👗 Keep it modest</h2>
	<div class="callout red" data-modesty-rule>
		<p><strong>Suggestive themes, and pictures of people in bikinis or underwear, will be removed and could result in a temporary ban.</strong></p>
	</div>
	<ul>
		<li>No suggestive poses, captions, jokes or themes.</li>
		<li>No photos of people in bikinis, lingerie or underwear, including in profile photos, posts, store items and ads.</li>
		<li>No nudity or sexual content of any kind. This leads to a permanent ban.</li>
		<li>Anything that sexualizes a child is reported to the authorities, and the account is closed for good.</li>
	</ul>

	<h2>❤️ Love one another</h2>
	<ul>
		<li>Be kind and respectful, even when you disagree about theology, politics or anything else.</li>
		<li>No bullying, harassment, threats or name-calling.</li>
		<li>No hate toward anyone because of their race, ethnicity, nationality, sex, age or disability.</li>
		<li>No swearing or crude language. Our word filter catches most of it before it’s posted.</li>
	</ul>

	<h2>🤝 Be honest</h2>
	<ul>
		<li>Be who you say you are. Don’t pretend to be another person, church, ministry or business.</li>
		<li>No scams, pyramid schemes, fake needs or offers you don’t mean to keep.</li>
		<li>Describe storefront items and projects truthfully, and deliver what you promise.</li>
		<li>Don’t use bots, fake accounts or fake ad views to earn coins.</li>
		<li>Don’t ask people to pay you outside the app to get around our safety features.</li>
	</ul>

	<h2>🛡️ Keep it safe and legal</h2>
	<ul>
		<li>No violence, or encouraging anyone to hurt themselves or others.</li>
		<li>Nothing illegal: no drugs, weapons sales, stolen goods or gambling.</li>
		<li>Don’t post anyone’s private information (address, phone number, private messages) without their permission.</li>
		<li>Treat prayer requests with care. Don’t share someone’s request outside Kingdom Connect.</li>
		<li>Only post photos and content you own or have permission to use.</li>
	</ul>

	<h2>📣 No spam</h2>
	<ul>
		<li>Don’t post the same thing over and over, or flood people’s messages.</li>
		<li>Keep posts on topic: offers, needs, encouragement, events and the life of the church.</li>
	</ul>

	<h2>What happens if a guideline is broken</h2>
	<ol>
		<li><strong>The content is removed</strong>, and you’re told which guideline it broke.</li>
		<li><strong>A temporary ban</strong> for repeated or more serious problems, such as suggestive content or pictures of people in bikinis or underwear. During a ban you can’t post, comment, message or send coins.</li>
		<li><strong>A permanent ban</strong> for the most serious problems (like nudity, threats, scams or anything that harms a child) or when problems keep happening after a temporary ban.</li>
	</ol>
	<p>We look at each case fairly. If you think we made a mistake, tell us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and we’ll take another look.</p>

	<h2>See something wrong?</h2>
	<ul>
		<li><strong>Block</strong> anyone from their profile, and you won’t see them anymore.</li>
		<li><strong>Report</strong> fraud from the person’s profile: tap ⋯ (More options), then 🚩 Report.</li>
		<li><strong>Tell us</strong> about anything else at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</li>
	</ul>
	<p>Thank you for helping keep Kingdom Connect a place where everyone can grow in faith and love.</p>
</LegalPage>

<style>
	.verse { background: #f8fafc; border-left: 4px solid var(--teal); padding: 8px 14px; border-radius: 8px; color: var(--text-md, inherit); }
	ol { margin: 6px 0 12px; padding-left: 22px; }
	ol li { margin: 6px 0; }
</style>
