<!-- Terms of Service (file 27). Plain-language draft: a lawyer must review it before launch. -->
<script>
	import LegalPage from '#lib/components/LegalPage.svelte';
	import { MIN_AGE, CONTACT_EMAIL, COMPANY, PARENT_COMPANY } from '#lib/legal.js';
	const summary = [
		`You must be at least ${MIN_AGE} to join. You need a parent’s or guardian’s permission to buy anything if you’re under 18.`,
		'Be kind and honest, and follow the Community Guidelines. We can remove content and suspend accounts that don’t.',
		'You own what you post. You let us show it in the app so the community can see it.',
		'TRUcoin (TRUg, TRUt and TRUc) is for use inside Kingdom Connect. It isn’t money in a bank and isn’t an investment.',
		'Purchases are final, except where the law says otherwise. Memberships renew every month until you cancel.',
		'Things members sell or offer each other are between them. We aren’t a party to those deals.'
	];
</script>

<LegalPage title="Terms of Service" icon="📜" {summary}>
	<p>Welcome to Kingdom Connect, a community where Christians meet, help each other, give and trade. These terms are the agreement between you and {COMPANY} (“Kingdom Connect”, “we”, “us”) when you use the app or website. {COMPANY} is a subsidiary of {PARENT_COMPANY}, the holding company that is building Kingdom Connect. Please read them. If you don’t agree, please don’t use Kingdom Connect.</p>

	<h2>1. Joining</h2>
	<ul>
		<li><strong>Age.</strong> You must be at least {MIN_AGE} years old to use Kingdom Connect. If you’re under 18, you need a parent’s or guardian’s permission to buy TRUgac or a membership.</li>
		<li><strong>One real you.</strong> Use your real name or the name people know you by. Don’t pretend to be someone else, a church or a business you don’t represent.</li>
		<li><strong>Your account is yours to protect.</strong> Keep your password private. You’re responsible for what happens on your account. Tell us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> if you think someone else is using it.</li>
		<li><strong>Your .tru name.</strong> Usernames can’t be offensive or pretend to be someone else. We can change or take back a name that breaks these rules.</li>
	</ul>

	<h2>2. How to behave</h2>
	<p>Everything you post, send or sell must follow our <a href="/guidelines">Community Guidelines</a>. In short: be kind, keep it modest, be honest, and keep it legal.</p>
	<p>If you break the terms or the guidelines, we can remove content, limit features, suspend your account for a while (a temporary ban) or close it. We try to warn you first, but we don’t have to when someone could be harmed or the law requires us to act.</p>

	<h2>3. What you post</h2>
	<ul>
		<li><strong>You keep ownership</strong> of your posts, photos, testimonials and other content.</li>
		<li><strong>You give us permission</strong> to store, show and share that content inside Kingdom Connect, to the people you share it with, so the app can work. This permission ends when you delete the content or your account, except for copies other members already shared or that the law requires us to keep.</li>
		<li><strong>Only post what you have the right to post.</strong> Don’t upload photos or other material that belongs to someone else without their permission.</li>
		<li><strong>Others can see what you make public.</strong> Your name, .tru name, profile, posts and wallet address can be seen by other members.</li>
	</ul>

	<h2>4. TRUcoin: TRUg, TRUt and TRUc</h2>
	<p>Kingdom Connect has its own coins for loving, giving and trading time inside the community.</p>
	<ul>
		<li><strong>TRUg</strong> (giftable credits, counted in TRUgac and TRUgv) is for loving, boosting and giving. You get some free every day, and you can buy more.</li>
		<li><strong>TRUt</strong> (time) is earned by giving your time to the community.</li>
		<li><strong>TRUc</strong> (covenant) is the community’s token. Members with a verified ID, in states where it’s allowed, can withdraw it to BNB Smart Chain.</li>
	</ul>
	<div class="callout">
		<p><strong>Please understand:</strong> TRUcoin isn’t a bank deposit, isn’t insured, and isn’t an investment. We don’t promise it will be worth anything outside Kingdom Connect. Each coin has a fixed supply cap, and once a cap is reached no more of that coin is made.</p>
	</div>
	<ul>
		<li><strong>Credits mode.</strong> Until you verify your ID, and in states that don’t allow trading, your coins are credits: you can use them in the app but can’t cash them out. In credits mode you can buy up to $2,000 of TRUgac a day.</li>
		<li><strong>Sends are final.</strong> Check the name or address before you send. We can’t undo a send to the wrong person.</li>
		<li><strong>The ledger is permanent.</strong> Every coin movement is recorded in our ledger. A fingerprint of it is posted to a public blockchain so anyone can check it hasn’t been changed.</li>
		<li><strong>Misuse.</strong> We can hold or reverse coins gained through fraud, bugs, fake ad views or breaking these terms.</li>
	</ul>

	<h2>5. Buying TRUgac and memberships</h2>
	<ul>
		<li><strong>Payments</strong> are handled by our card payment provider. We never see or store your full card number.</li>
		<li><strong>TRUgac purchases are final.</strong> We don’t give refunds, except where the law requires it or we made a mistake.</li>
		<li><strong>Memberships renew automatically.</strong> Kingdom Pro ($10/month) and Kingdom Pro+ ($25/month) are billed monthly and renew each month at that price until you cancel. Before you subscribe, you agree to automatic renewal.</li>
		<li><strong>Cancel anytime</strong> under Me → Kingdom Membership. You keep your plan until the end of the month you paid for. We don’t refund part of a month.</li>
		<li><strong>Changing plans</strong> starts a new month on the new plan, and the days left on your old plan are settled in TRUgv, as shown before you confirm.</li>
		<li><strong>Prices can change.</strong> We’ll tell you before a new price applies to your membership, and you can cancel before it does.</li>
	</ul>

	<h2>6. Dealing with other members</h2>
	<ul>
		<li>Offers, needs, storefront items, projects and pledges are between the members, churches and businesses involved. We aren’t the buyer or the seller, and we don’t guarantee what anyone offers.</li>
		<li>Storefront items paid in dollars are paid outside the app, directly to the seller. Items paid in TRUcoin are held in escrow and released to the seller after 7 days, unless the buyer opens a dispute.</li>
		<li>Meeting someone in person? Meet in a public place and use good judgment.</li>
		<li>Report fraud from the person’s profile. We look at every report.</li>
	</ul>

	<h2>7. Churches and businesses</h2>
	<p>If you create or manage a church or business page, you confirm you’re allowed to represent it. Page admins are responsible for the page, its roles (admins, moderators, treasurers) and its wallet.</p>

	<h2>8. Things you must not do</h2>
	<ul>
		<li>Break the law, or help someone else break it.</li>
		<li>Scam, mislead or take advantage of anyone.</li>
		<li>Hack, overload, scrape or copy the app, or get around its limits and safety features.</li>
		<li>Use bots, fake accounts or fake ad views to earn coins.</li>
		<li>Sell, rent or transfer your account.</li>
	</ul>

	<h2>9. Our part</h2>
	<ul>
		<li>We work hard to keep Kingdom Connect running and safe, but it’s provided “as is”. It may sometimes be down or have mistakes.</li>
		<li>We can change or stop features. If we make a big change that affects your coins or membership, we’ll tell you first.</li>
		<li>As far as the law allows, we aren’t responsible for indirect losses, for what other members do, or for more than the amount you paid us in the 12 months before the problem.</li>
	</ul>

	<h2>10. Ending your account</h2>
	<p>You can stop using Kingdom Connect at any time. To delete your account, email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We can suspend or close accounts that break these terms. When an account is closed, the money records the law requires us to keep are kept, as our <a href="/privacy">Privacy Policy</a> explains.</p>

	<h2>11. Changes to these terms</h2>
	<p>If we change these terms, we’ll update the date at the top. For important changes, we’ll let you know in the app and may ask you to agree again. Using Kingdom Connect after a change means you accept the new terms.</p>

	<h2>12. Questions</h2>
	<p>Have a question or a complaint? Reach us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We’ll try to sort it out with you.</p>
</LegalPage>
