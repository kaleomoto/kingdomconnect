<!-- Privacy Policy (file 27). Plain-language draft that matches what the app actually collects; a lawyer must
     review it before launch. Update it whenever the app starts collecting or sharing something new. -->
<script>
	import LegalPage from '#lib/components/LegalPage.svelte';
	import { MIN_AGE, CONTACT_EMAIL, COMPANY, PARENT_COMPANY } from '#lib/legal.js';
	const summary = [
		'We collect what you give us (your account, profile, posts and messages) and what the app needs to run (your coins and how you use it).',
		'Your profile, posts and wallet address are public to members. Your email, password and private messages are not.',
		'We use the needs and offers on your profile to show you ads in the app. Advertisers don’t learn who you are unless you interact with their ad.',
		'We don’t sell your personal information.',
		'We share it only with our parent company and the services that run Kingdom Connect for us, or when the law requires it.',
		'You can see, change or delete your information. Money records are kept as long as the law requires.'
	];
</script>

<LegalPage title="Privacy Policy" icon="🔒" {summary}>
	<p>Your trust matters to us. This policy explains what {COMPANY} (“Kingdom Connect”, “we”, “us”) collects, why, who can see it, and the choices you have. {COMPANY} is a subsidiary of {PARENT_COMPANY}, the holding company that is building Kingdom Connect. {COMPANY} is responsible for your information.</p>

	<h2>1. What we collect</h2>
	<h3>What you give us</h3>
	<ul>
		<li><strong>Your account:</strong> name, .tru username, email address and password. We store your password scrambled (hashed), so no one at Kingdom Connect can read it.</li>
		<li><strong>Your profile</strong>, if you add it: photo, bio, job, website, churches, city, state, country and time zone, and the offers and needs you choose.</li>
		<li><strong>What you post and send:</strong> posts, photos, comments, testimonials, prayer requests, events, projects, storefront items, messages and group chats.</li>
		<li><strong>Your choices:</strong> loves, Supporters you pin, RSVPs, people you block, and reports you send us.</li>
		<li><strong>Google or Apple sign-in</strong>, if you use it: the ID they give us for you and the email they share (Apple may give us a private relay email instead).</li>
	</ul>
	<h3>What the app records as you use it</h3>
	<ul>
		<li><strong>Your coins:</strong> every TRUg, TRUt and TRUc you receive, send, buy, earn or withdraw, with who it was with, the amount and when.</li>
		<li><strong>Purchases and memberships:</strong> the amount, date and the payment provider’s reference. Your card details go straight to the payment provider. We never see or store your full card number.</li>
		<li><strong>Sign-in sessions:</strong> a cookie that keeps you signed in.</li>
		<li><strong>Basic activity</strong>, like post views and when you last opened the app (for your daily grants).</li>
	</ul>
	<h3>What we don’t collect</h3>
	<ul>
		<li>We don’t track your GPS location. Distances in search come from the city or ZIP code you type in.</li>
		<li>We don’t use advertising cookies or trackers from other companies. The ads you see are chosen inside Kingdom Connect.</li>
		<li>We don’t ask for your contacts, camera or microphone.</li>
	</ul>

	<h2>2. Why we use it</h2>
	<ul>
		<li>To run Kingdom Connect: your account, profile, feed, search, matches, messages and wallet.</li>
		<li>To pay your daily grants and keep the coin ledger correct.</li>
		<li>To take payments and manage memberships.</li>
		<li>To choose which ads to show you in the app, based on your needs and offers.</li>
		<li>To keep the community safe: checking words before they’re posted, looking into reports, and stopping fraud and abuse.</li>
		<li>To answer you when you contact us.</li>
		<li>To follow the law.</li>
	</ul>

	<h2>3. Who can see what</h2>
	<ul>
		<li><strong>Public to members:</strong> your name, .tru name, photo, profile details you add, posts, comments, testimonials, Supporters, churches, and your wallet address.</li>
		<li><strong>Only the people in the chat:</strong> your messages. We don’t read them, except when a member reports a conversation, to keep someone safe, or when the law requires it.</li>
		<li><strong>Only you:</strong> your email address, your blocks, your reports, and your full wallet history.</li>
		<li><strong>Church and business pages:</strong> their admins and treasurers can see their page’s wallet history, including gifts you send the page.</li>
	</ul>

	<h2 id="ads">4. Ads in Kingdom Connect</h2>
	<ul>
		<li><strong>Ads are chosen using your needs and offers.</strong> Kingdom Connect shows ads inside the app. We use the needs and offers on your profile to pick ads that fit you. For example, if you need car repairs, you may see an ad from a repair business.</li>
		<li><strong>Your identity is kept private.</strong> Advertisers don’t get your name, .tru name, email or profile from us. They see only totals, like how many people saw or tapped their ad.</li>
		<li><strong>Unless you interact with the ad.</strong> If you tap through to the advertiser, message them, follow them or buy from them, they can see who you are (your name, .tru name and public profile), just like any member you deal with.</li>
		<li><strong>The matching happens inside Kingdom Connect.</strong> We don’t send your needs and offers to outside ad networks.</li>
		<li><strong>You’re in control.</strong> Change or remove your needs and offers at any time, and the ads you see change with them.</li>
	</ul>

	<h2>5. Who we share it with</h2>
	<p>We don’t sell your personal information, and advertisers don’t get it from us unless you interact with their ad (see <a href="#ads">Ads in Kingdom Connect</a>). We share it only with:</p>
	<ul>
		<li><strong>Our parent company, {PARENT_COMPANY}</strong>, which is building Kingdom Connect with us. It may use your information only to build and run Kingdom Connect, and it follows this policy.</li>
		<li><strong>Services that run Kingdom Connect for us:</strong> our hosting provider (Vercel), our database provider (Supabase) and our card payment provider. They may use your information only to provide their service to us.</li>
		<li><strong>Google or Apple</strong>, only if you choose to sign in with them.</li>
		<li><strong>BNB Smart Chain</strong>, only if you deposit or withdraw TRUc. Blockchains are public: the addresses and amounts can be seen by anyone, forever. The ledger fingerprints we post there don’t contain personal information.</li>
		<li><strong>The law:</strong> when we must, to answer a valid legal request, or to protect someone from harm.</li>
		<li><strong>A new owner</strong>, if Kingdom Connect is ever merged or sold. This policy would still protect your information.</li>
	</ul>

	<h2>6. How long we keep it</h2>
	<ul>
		<li>We keep your information while your account is open.</li>
		<li>When you delete your account, we delete your profile, posts, comments, messages, prayer requests, testimonials, loves and supports.</li>
		<li>We keep money records (coin transactions, purchases and withdrawals) as long as the law requires, because they’re financial records. They’re no longer linked to a public profile.</li>
		<li>Fraud reports and safety records may be kept longer, to protect the community.</li>
	</ul>

	<h2>7. Your choices and rights</h2>
	<ul>
		<li><strong>See and change</strong> your profile at any time from your profile page.</li>
		<li><strong>Download</strong> your wallet history as a statement (Wallet → Download statement).</li>
		<li><strong>Block</strong> anyone, so you no longer see them.</li>
		<li><strong>Delete</strong> your account, or ask for a copy of your information, by emailing <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</li>
		<li>Depending on where you live (for example California or the EU), you may have more rights, like knowing what we hold about you, correcting it, deleting it, or objecting to how we use it. Contact us and we’ll help. We won’t treat you differently for using your rights.</li>
	</ul>

	<h2>8. Children</h2>
	<p>Kingdom Connect isn’t for children under {MIN_AGE}. We don’t knowingly collect information from them. If we learn a child under {MIN_AGE} has joined, we’ll delete their account. If you think that has happened, please tell us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>

	<h2>9. Keeping it safe</h2>
	<p>We use encrypted connections and scrambled (hashed) passwords, and we limit who on our team can reach your information. No system is perfectly secure, so please use a strong password that you don’t use anywhere else.</p>

	<h2>10. Changes</h2>
	<p>If we change this policy, we’ll update the date at the top. For important changes, we’ll tell you in the app before they apply.</p>

	<h2>11. Contact us</h2>
	<p>Questions about your privacy? Reach us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
</LegalPage>
