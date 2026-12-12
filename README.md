# Kingdom Connect

A faith community exchange: members offer what they have, ask for what they need, and give with TRUcoin.
This is the SvelteKit rebuild of the prototype, built from the Gherkin spec in `features/`.

This branch (`sveltekit-foundation`) is the foundation: a real server, a real Postgres database, a
double-entry ledger, and TRUc contracts on BNB Smart Chain. On top of it are sign-up and sign-in, the
feed with posts and loves, profiles, MatchConnect, Connect messages and group chats, and the wallet
with sending, history, TRUc withdrawals and deposits. Other
features come next, file by file from the spec.

## Quick start

```sh
npm install
npm run dev            # http://localhost:5173
```

With no `DATABASE_URL`, the app runs PGlite: real Postgres compiled to WebAssembly, stored in
`./.data/pglite`. Nothing else to install. Delete `.data/` to start over.

## Checks

| Command | What it checks |
|---|---|
| `npm run test:unit` | Ledger rules on a fresh in-memory Postgres (11 tests) |
| `npm run contracts:test` | The TRUc and LedgerAnchor contracts and the bridge, on a local Hardhat chain (9 tests) |
| `npm run test:spec` | The whole Gherkin spec with Cucumber; writes `reports/spec-status.md` |
| `npm run test:e2e` | A browser walk-through of the screens, against a running `npm run dev` |
| `npm run build` | Production build for Vercel |

The browser checks need Chromium for Playwright (`npx playwright install chromium`), or set
`PLAYWRIGHT_CHROMIUM_PATH` to a Chromium that's already installed.

### How the Gherkin spec runs

`features/` is a copy of the spec. Cucumber runs every scenario, 1,486 once outlines are expanded:

- **Passes**: every step ran against the app and held.
- **Pending**: a step reached a feature the app doesn't have yet, such as groups or the Supporting list.
- **Undefined**: nobody has written the step code yet. Most of the spec is here for now.
- **Failed**: the app broke a rule. Only this fails the run.

Step code lives in `features/step_definitions/`. Each scenario gets its own fresh database, cloned
from a migrated template in about 0.2 seconds. Sign-up (file 01) runs in a real browser against the
SvelteKit app, which Cucumber starts in its own process. Google and Apple are played by
`features/support/fake-providers.mjs`, which answers their sign-in pages in the browser and their
token and key endpoints on the server, with test keys. The ledger and server files (13, 29, 30)
call the server's own functions. The chain file (31) deploys fresh contracts for each scenario on a
local Hardhat chain.

To build a feature: pick its feature file, write the steps, run `npm run test:spec`, and build until
they pass.

## How it's put together

```
src/lib/units.js              Token units, caps, parsing and formatting (TRUgv, TRUtyu/TRUtys, TRUcys)
src/lib/wordfilter.js         The word filter, shared by the browser and the server
src/lib/server/db.js          One database interface: Postgres pool (Supabase) or PGlite
src/lib/server/ledger.js      The double-entry ledger: postTransaction, balances, history, hash chain
src/lib/server/money.js       Sending, daily grants, church and business withdrawals
src/lib/server/accounts.js    Sign-up, sign-in, sessions, .tru names, churches, businesses and roles
src/lib/server/oauth.js       Sign in with Google and Apple: identity tokens, connecting, joining
src/lib/server/posts.js       Posts, the feed's tabs and ranking, photos, boosts, views, fulfilled needs and loves
src/lib/feed-rules.js         The feed's post types, tabs, sorts and filters, shared by the browser and the server
src/lib/server/comments.js    Comments and replies, commenting as a church or business, TRUgv to comments
src/lib/server/tags.js        @tags: who they point at, suggestions, notifications
src/lib/tags.js               Finding @tags in text and ranking suggestions, shared by the browser and the server
src/lib/server/match.js       MatchConnect: offers and needs, scores, groups by place
src/lib/server/messages.js    Connect: 1:1 and group chats, chatgroups, favorites, notices, reply rate
src/lib/server/safety.js      Blocking, and reports of time or money fraud
src/lib/match-data.js         The offer and need categories, from the prototype
src/lib/server/checks.js      Nightly checks; a failure alerts admins and pauses TRUc withdrawals
src/lib/server/chain/         The bridge to BNB Smart Chain: withdrawals and their fees, deposits, fingerprints
src/env.js                    The server's settings (SvelteKit 3 reads them from here)
src/routes/                   Pages, form actions and the scheduled-job endpoints
db/migrations/                The database schema (applied automatically at start-up)
contracts/                    TRUc.sol, LedgerAnchor.sol, a test-only price feed, and their compiled artifacts
features/                     The Gherkin spec and its step code
```

### The ledger

- Every wallet is an account in the ledger, one per owner per token. Members have TRUg, TRUt and TRUc
  wallets plus Earned TRUgv. Churches and businesses have TRUg, TRUt and TRUc. The system wallets are
  Mint, Jubilee Supply, Storefront Escrow, Ad Budget Escrow and Bridge.
- Money only moves in transactions whose entries add up to zero for each token. The database checks
  this itself.
- The ledger only grows. Updates, deletes and truncates are refused by the database, even for an admin.
- All money moves through `postTransaction`. It checks the amounts, locks the wallets in a fixed
  order, refuses overdrafts and amounts past a token's cap, and writes the entries, balances and hash
  in one database transaction. Each request can carry a key so a repeated request pays only once.
- Amounts are whole numbers of each token's smallest unit, stored as `numeric(40,0)`. The TRUc cap is
  2.1 × 10¹⁹ TRUcys, which is more than a 64-bit number holds. Amounts travel as text, never as
  floating-point numbers.
- Each transaction stores its SHA-256 hash and the hash of the one before it. The newest hash is
  posted to the LedgerAnchor contract.
- Row level security is on for every table with no policies. A browser or phone that reached the
  database directly could read or write nothing; only the server can.

### TRUc on BNB Smart Chain

TRUc is an open BEP-20 token, capped at 21,000,000 with 12 decimals, so one on-chain unit is one
TRUcys. Only the stewards' multi-signature wallet can issue it. Day-to-day balances live in the
ledger, and every TRUc in the ledger is backed by a TRUc on chain held in Kingdom Connect's custody:
the bridge wallet plus members' deposit addresses.

- **Withdrawing**: the member pays the BNB network fee out of the TRUc they withdraw. They see a quote
  first: the network fee in TRUc and how much will arrive. Confirming within 2 minutes pays exactly
  that fee, and a quote can only be used once. The ledger then moves the whole amount out of the
  member's wallet: the fee goes to the Jubilee Supply and the rest to the Bridge wallet, which sends
  it on chain. If the send fails, a new transaction returns everything, fee included. Withdrawals over
  `WITHDRAW_REVIEW_LIMIT_TRUC` wait for a Kingdom Connect admin.
- **The fee**: the network's current cost of the transfer in BNB, turned into TRUc at the current
  prices and rounded up to a whole TRUcys. The BNB price comes from a Chainlink BNB/USD price feed
  (`BNB_USD_FEED`), and a price more than an hour old isn't used. Until the market opens, an admin sets
  the TRUc price with `npm run admin -- truc-price 0.50 --by @handle`, and it's written to the audit
  log. With either price missing, withdrawals can't start.
- **Depositing**: each verified member gets their own deposit address, derived from an extended
  public key (`DEPOSIT_XPUB`), so the server never holds those private keys. A rescan credits each
  transfer once, after `DEPOSIT_CONFIRMATIONS` blocks. A provider's webhook can trigger a rescan, but
  it never says how much to credit.
- **Agreement**: the nightly check confirms that TRUc's total supply equals the TRUc issued in the
  ledger, and that the TRUc in custody equal the total supply minus the Bridge wallet's balance. If
  either check fails, admins are alerted in the audit log and withdrawals pause until a later check
  passes.

Signing keys: locally, the Hardhat test accounts sign. On the testnet you may set
`DEV_BRIDGE_PRIVATE_KEY` and `DEV_ANCHOR_PRIVATE_KEY` in your own `.env`, never in the repo. For the
live app, replace `signerFor` in `src/lib/server/chain/bridge.js` with your key management service's
signer, so private keys never sit in the app's settings.

## Profiles, Supporters and Supporting

- **Setting up** (`/welcome`, right after joining) is optional: bio, job title, website, where you
  live and up to 10 churches. A church that isn't listed yet can be made on the spot (city and state
  needed); its maker becomes its admin and a member. One account can make 3 church pages a day.
  "Skip for now" keeps whichever words are clean and drops any with a filtered word.
- **Editing** (`/profile/edit`): name, .tru name (only if no one else has it; changes go in the audit
  log), photo, bio (150 characters, an emoji counting as one), job, website (stored as a plain
  address, always linked as `https://`), place, time zone and churches. "Save Profile" stays off while
  anything has a filtered word or the .tru name is taken; the server checks the same rules.
- **Photos** are cropped to a centered square in the browser and sent as a JPEG. The server only keeps
  square JPEGs up to 1024 pixels and 300 KB (in `profile_photos`), serves them to signed-in members
  only, and changes the address each time a photo changes.
- **Time zone**: "auto" means from where the profile says you live, never from the phone, so
  travelling doesn't change what others see. Messages show both clocks when they differ.
- **Supporters and Supporting** are one table: sending a love adds a row, and both lists read it, so
  they always agree. Only the supporter can remove their row. Each member can feature up to 100
  accounts on each list in numbered slots; pinning into a taken slot moves the rest down, and a pin
  goes when the support does.

## Joining

- The sign-up form asks for the password twice; Join stays off while they differ, and the server
  checks again.
- **Shared posts** stay hidden until the visitor joins. A share link looks like
  `https://kingdomconnect.app/#p.<postId>.<handle>` (the prototype's older `#/p/<postId>?from=<handle>`
  works too); the page sends both to `/p/<postId>?from=<handle>`. Signed out, that page says who
  shared it and offers "Sign up" and "Log in", and joining or signing in (with a password, Google or
  Apple) comes straight back to the post. Members see the post and can love it there.
  `src/lib/share-links.js` reads and makes these links.

## MatchConnect

- Members (and churches and businesses) pick offers and needs from the prototype's categories; a match
  score counts how their offers meet your needs and yours meet theirs.
- Matches come in groups, best first: one group per church on your profile (its other members, people
  only), then your city (same city, state and country), state or region, country, and App Wide (the top
  20 with any match). Each group has its own "Allow connections" switch; turning one off hides the group
  from you and you from it. Pages you help run show at the top, tagged YOURS, and blocked accounts never
  show.
- Not built yet: the 💍 CONNECT button for married couples who share their Connect, which needs
  marriages (file 08).

## Connect: messages and group chats

- **Starting a chat**: "Connect" on a profile, "CONNECT" on a match card, a search in Connect, or
  "New message" (`/connect/new`). Picking one person opens your 1:1 chat with them; there is only ever
  one per pair. Picking two or more starts a group chat, with up to 50 others; the rest aren't added.
  Churches and businesses can be messaged too, and their chats carry a CHURCH or BUSINESS tag.
- **Group chats** have an optional name (40 characters, word-filtered). Unnamed ones are called
  "Aiko, DeShawn & Priya", or "Aiko, DeShawn & 3 others" past three. Starting, renaming and leaving
  leave a note in the chat. Someone who left keeps what was said before but can't send or see more,
  and can then remove the chat from their list.
- **Times**: each message shows the sender's clock, and the reader's too when it differs
  ("10:00 AM > 12:00 PM"), using profile time zones.
- **Favorites and chatgroups**: ⭐ Favorites is the first chatgroup, open from the start, and lists
  the longest chats first (most messages; the newest wins a tie), as in the prototype. Chatgroups are
  your own folders of chats, closed until tapped, newest first; "Message everyone in …" sends to each
  chat in one once (a group chat gets it once, as a group). A favorite also stays in All chats.
- **Notices** from Kingdom Connect arrive in a chat from "Kingdom Connect Admin" that can't be answered.
- **Reply rate** on profiles counts 1:1 chats someone else started: answered ones, plus unanswered
  ones after 24 hours, as the prototype works it out: answered ÷ (answered + unanswered over 24 hours).
  Chats still inside their first 24 hours don't count yet (so 10 started, 7 answered and 1 overdue is
  7 of 8, 88%; the spec's example was changed from 70% to match). 100% when there are none. The badge
  is green at 70% and up, yellow at 40%, red below.
- Not built yet: churches' and businesses' admins reading and answering their accounts' chats, and
  blocking (file 23).

## Blocking and reporting fraud

- A profile's **⋯ More options** menu offers "🚫 Block" (then "Confirm Block"; once blocked, "🚫 Blocked —
  Tap to Unblock") and "🚩 Report time or money fraud". On your own profile it shows "🚫 Blocked
  accounts" with how many, which opens `/account/blocked` to see and undo them.
- Blocking is one-directional and only about what you see: the blocked account's posts leave your
  feed, and they leave your matches and Connect search. Nothing changes for them, and they aren't
  told. People, churches and businesses can all be blocked (church and business pages, with their
  own menus, come with files 09 and 10).
- A fraud report picks one of five reasons and needs details. It goes to the review team (the admin
  side comes with files 20 and 25), and each member can have one open report about a person at a
  time. Reports are never word-filtered, as they may need to quote what was said.
- Not built yet from file 23: keeping blocked people out of group chats and chatgroups, and showing
  their tags as plain text.

## The home feed

- Posts come in five kinds besides a plain post: ✦ Offer, ◎ Need, 🙏 Testimony, 📅 Event and 🚀 Project
  (events' dates and projects' funding come with file 05). A post can carry one photo under 4 MB
  (JPEG, PNG, WebP or GIF, checked by its first bytes), served at `/post-photo/{id}` to members only.
- A post can be boosted as it's made: the budget leaves the author's wallet into the Ad Budget Escrow
  in the same ledger transaction that makes the post, with a price per view. Deleting the post refunds
  what's left. Spending the budget on views, and campaigns, come with file 18.
- Members delete only their own posts (a page's posts, its admins). Deleted posts are hidden, not
  erased. Needs can be ticked "Need fulfilled" by their poster or the page's admins, and everyone then
  sees "✓ Need fulfilled".
- Tabs: For you, Supporting, Supporters, My church, Nearby (widening to the state when the city is
  quiet) and Needs & offers (open needs and offers that fit what you offer or need, with the reason).
  For you sorts by ✨ Top; the others by 🕒 Latest. Filters pick one kind of post, or fulfilled needs.
- Top ranks by people, not money: each person who loved a post counts once, new accounts count 0.1–0.6
  (an ID-verified one at least 0.8), inactive ones a quarter, and loves from one circle (a church, or
  else a city) count 1, ÷√2, ÷√3, …. A boost with budget left lifts a post, and events and projects
  get a small lift. The weights are `LOVE_RULES` in `src/lib/server/posts.js`.
- A view counts once per person per post, after it's been half on screen for a moment; the poster's
  own looks never count.
- Not built: the prototype's simulated replies from matching members (file 03's last rule), which the
  real app leaves to real people.

## Comments, @tags and sharing

- Posts have comments, and comments have replies (one level; a reply to a reply joins the same
  comment). Writers delete their own. A filtered word keeps the Post button off and Enter does nothing.
- Comments and replies can be sent TRUgv, like loves: it goes to the writer (who gains you as a
  supporter) or to a church's or business's wallet, never to your own comment.
- Admins and moderators of a church or business can pick it in the header's "Paying & commenting as"
  picker and comment as the page. The comment shows the page as its writer, and the database still
  records who wrote it. Paying from a page's wallet this way comes with files 09, 10 and 22.
- Typing @ suggests accounts: an exact .tru name first, then people you support or talk with, then by
  how well the name matches. ↑/↓ move, Enter or Tab tags, Esc closes. Tags link in posts, comments,
  replies and Connect messages, always to whoever has the name now; unknown, deleted and blocked
  accounts stay plain text, and email addresses are never tags. Being tagged, or getting a reply,
  shows in Activity (🔔), which opens the post.
- ↗ Share sends a post as a card into Connect: to people you support or talk with, to a group chat
  (once), or to a chatgroup (each of its chats), with an optional note. It also gives the post's link
  (`<app address>/#p.<postId>.<your name>`) to copy, and links for Messages, WhatsApp, Email,
  Facebook, X and Telegram.
- Church and business tags open a small page at `/org/<name>` with the page's posts until files 09
  and 10 bring the full pages.

## Events, the calendar and projects

- An event post has a title, a date, a start time and a description and, if wanted, an end time, a
  venue, an address and a capacity. A project needs a description too. Its card shows the date as "Fri, Dec 11, 2026"; older events whose date was typed keep it
  as typed. Members RSVP once ("📅 RSVP" → "✅ Going!"), and a full event shows "🔒 Full" and takes no
  more. The host (or the page's admins) decides whether everyone can see who's going.
- The calendar (`/calendar`, from Discover in the header) shows a month with dots on days that have
  events, the upcoming events grouped by day, or one day's events.
- A project post has a title and a funding goal in TRUgv, TRUgac, TRUtyu, TRUcys or USD. Supporters
  give TRUgv, TRUtyu or TRUcys, which go straight from the paying wallet to the owner's wallet on the
  ledger (memo "🚀 Project backing: <title>"). TRUgv, TRUgac and dollars count toward each other at
  $1 = 500 TRUgv and 1 TRUgac = 1,000,000 TRUgv; TRUtyu and TRUcys count only toward a goal in their
  own unit and otherwise show as "Also given". TRUcys gifts are whole numbers.
- Dollar goals also take pledges paid outside the app: "I've Paid" records the pledge on the project
  and notes it in the pledger's wallet history, but nothing moves on the ledger.
- Backing pays from the wallet picked in the header's "Paying & commenting as" picker when the member
  is that church's or business's admin or treasurer; a page can't back its own project from its own
  wallet. The Back button is off when the amount is more than the wallet holds.
- Backers count people, not gifts: someone who backs twice is one backer. (The prototype counted each
  gift.) The 💛 🕐 ⛓ buttons on a project open the wallet's Send with the owner filled in.

## Married couples

- 💍 Marriage (`/account/marriage`, from Edit profile) links two profiles once both agree. You search
  for your spouse, say whether you're the husband or the wife, and send a request; they confirm or
  decline it in their own Marriage page (and Activity). Until then your profile says "Waiting for them
  to confirm". Each person can be in one marriage, pending or linked, and can't ask someone they've
  blocked. Either spouse can unlink; "Married to" then comes off both profiles.
- With "Have the Connect button message our marriage" on (a setting both spouses share), the Connect
  buttons on both profiles turn deep pink and open one group chat with both of them, named
  "Husband & Wife", husband first. Each member gets one such chat per couple, whichever profile they
  start from. Someone who has blocked either spouse gets a normal one-to-one chat instead. Match cards
  show "💍 CONNECT" for such couples.
- In New Post, a linked spouse can post as the couple ("Marcus & Rachel T.": both first names and the
  husband's surname). The post shows both pictures, the husband's in front on the left, and appears on
  both profiles. The name opens the husband's profile; each picture opens that spouse's. The spouse who
  posted stays its author, so loves and TRUgv go to their wallet and lovers become their supporters.
  After unlinking, the post goes back to being only theirs.

## Church pages

- A church's page (`/org/<handle>`) has Feed, Offers, Needs, Members and Wallet tabs with counts, plus
  an Admin tab for its admins and moderators. Under them are its Supporters and its Testimonials
  (testimony posts that @tag the church).
- "+ Join This Church" adds it to the end of the member's profile list (up to 10). "Leave" closes the
  gap.
- The Offers and Needs tabs gather the church's own lists and its members', with who lists each one.
  Admins and moderators edit the church's own offers and needs together in one save, post as the
  church, and set its weekly services.
- Going live: admins and moderators add a stream link and tap "🔴 Go Live". Everyone then sees a LIVE
  banner with a Watch link, and members and supporters get a notification. A stream counts for 4
  hours or until it's ended. A weekly service also shows as live while it's on, in the church's own
  time zone (from its place), whatever the viewer's zone.
- Churches Kingdom Connect lists have no admin until someone taps "Claim This Church" and gives its
  website. Each person can have one pending claim per church.
  - A Kingdom Connect admin approves claims at `/admin/churches`. The claimer becomes the church's
    admin and gets a notice in Connect.
  - A denied claim shows "Claim Again".
- Roles: admins manage the team and the wallet; moderators edit the page but not money or team;
  treasurers see the wallet, withdraw to their own wallet and send to members, but can't manage the
  team. The Wallet tab shows balances and history to admins and treasurers only. Anyone can donate
  TRUgv, TRUtyu or TRUcys straight into the church's wallet (a "donation" on the ledger, with the
  note as its memo). A church can't donate to itself.
- A Kingdom Connect admin can delete a church page with a reason. Its balances go to one of its
  admins, and it leaves search. Its admins get a notice in Connect pointing to the page, where they
  can petition for recovery. Admins approve or deny petitions at `/admin/churches` (the petitioner is
  told in Connect), or restore a church directly.

## Business pages and storefronts

- Any member can start a business page at `/business/new` (linked from Discover's Businesses list). It
  takes a name, a username, a category, a website, an address, a place and a description. The creator
  is its admin straight away, with no claim or verification. Its username follows the same rules as
  everyone's and must be free.
- A business's page (`/org/<handle>`) has Store, Feed, Orders, Team and Wallet tabs. Roles work as for
  churches: admins manage the team and the wallet; moderators post and run the storefront; treasurers
  see the wallet, withdraw and send, but can't manage the team. Others see "Business wallet balances
  are visible to admins and treasurers only."
- Store items take any mix of a dollar, TRUgv, TRUtyu and TRUcys price, plus an optional photo and
  stock. With no stock number, an item never runs out. Admins and moderators edit and delete items.
  A deleted item leaves the storefront, but past orders keep their record of it.
- Paying with TRUcoin moves the money into the Storefront Escrow system wallet, not the business, and
  takes the stock in the same database transaction. The money stays there until one of these happens:
  - The buyer accepts delivery: it goes to the business.
  - The buyer disputes the order: it stays in escrow until a Kingdom Connect admin releases it to the
    seller or refunds the wallet that paid, at `/admin/disputes`.
  - 7 days pass with neither: the daily `/api/cron/storefront` job releases it to the seller.
- Each order is settled once. The ledger refuses a second settlement of the same order.
- Refusals: an item can't be bought beyond its stock, in a currency it isn't priced in, or by the
  business from its own wallet. A member can buy for another church or business they're an admin
  or treasurer of.
- Dollar orders are paid outside the app, and no money moves in the ledger:
  1. The buyer places the order and is told whom to pay and how much.
  2. The buyer marks it as paid.
  3. An admin or treasurer confirms the payment arrived.
  4. The buyer accepts delivery, and the order is complete.
- The business's admins and treasurers get a Connect notice for new orders, payments and disputes.
  Buyers get one when the business confirms a payment or a dispute is settled.

## Testimonials, prayer requests and the Today row

- **Testimonials** go on profiles, church pages and business pages (the Testimonials tab or section).
  - A member writes one and can mark it 👍 favorable or 👎 unfavorable, or leave it unmarked.
  - Anyone can reply to a testimonial.
  - Its writer can delete it any time; the page's owner can delete it once it's 6 months old.
  - The word filter applies. Nobody can leave one on their own profile or on a page they run.
  - The person it's about gets a notification.
- **Pinning:** the owner pins testimonials to the top, as many as their plan allows: Kingdom Free 0,
  Kingdom Pro 1, Kingdom Pro+ 3. A church's or business's admin pins with their own plan. Free members
  see "Subscribe to Kingdom Pro to pin testimonials".
- **Prayer requests** are 5 to 280 characters and can be shared without the member's name.
  - They show for 24 hours, then leave the Today row.
  - Members tap "🙏 I prayed for this". Only the author sees who prayed, and gets a notification.
  - The author can remove their request.
- **The Today row** at the top of Home holds, in order:
  1. churches streaming live, with a red LIVE ring (mine and ones I support first)
  2. my churches' services later today
  3. my prayer requests
  4. today's events (in my time zone)
  5. other people's prayers (unprayed first, then from my churches and people I support)

  Nothing from anyone I blocked shows. Tapping a bubble opens the Today viewer: tap the right or left
  side, or press → and ←, to move through it.

## Getting around: the bottom bar, search and places

- **The bottom bar** has five places: Home (the feed), Discover, Post (opens the composer), Connect and Me.
  Every page belongs to one of them, so tapping the place you're in goes back to its main page. The header
  keeps 🔍 Search, 🔔 Activity, your @name and Sign out. Pages open at the top; going back to the feed
  returns to where you were.
- **Discover** holds finding things: search, ⛪ Churches, 🏢 Businesses, 📅 Calendar, 🤝 Match and projects.
  **Me** holds your own: your profile, 💰 Wallet, ⏱️ ProjectPool, 📈 Market, ⛓ Chain and Help & Support,
  plus 🛡 Admin for admins, with how many church claims, petitions and storefront disputes wait for review.
  ProjectPool and the Market have placeholder pages until their own files (16 and 19) are built.
- **Search** (`/search`) looks through people, churches, businesses, store items and posts at once, nearest
  first: your city, then the rest of your state, then your country, then everywhere else and unknown places.
  - With nothing typed, it shows what's **Near You** (your city and state).
  - Members with no city or state are asked to add one. Nothing from anyone you blocked appears.
- **Places** come from a built-in map, copied from the prototype (`src/lib/geo-data.js`), so no outside
  service is needed. The **Near** box takes a city, "City, ST", a US ZIP code, a Canadian postal code,
  a state or a country, and sorts results by distance from it.
  - A state or country lists only what is inside it; a country is measured from its main city.
  - A town that isn't on the map is measured from its state's centre, and those distances show "≈".
- **Wallet addresses:** every member and page has one 17-character address (migration 019).
  TRUg-, TRUt- and TRUc- in front of it name a token; the ⛓ Chain page finds the wallet from any form.

## The wallet

- **Three coins, each with its color:** TRUg in magenta, TRUt in cyan and TRUc in yellow. Their units
  (TRUgac, TRUgv, TRUtyu, TRUtys, TRUcys, TRUcyu) are explained in the wallet's **Currency key** sheet, and
  `unitName()` in `src/lib/units.js` always gives a unit its proper capitals ("TRUcys", never "TRUCYS").
- **One address:** the wallet shows your 17-character address, and the TRUg-, TRUt- and TRUc- forms
  that apps outside Kingdom Connect need. Inside the app the bare address takes any coin; a prefixed one
  takes only its own.
- **Sending:** "To" takes a .tru name or a wallet address. The people, churches and businesses you
  recently messaged or sent money to are listed first, with their name and @name.tru; tapping one fills
  in To. A profile's Send money buttons open the Send window with that coin and person filled in.
- **Earned TRUgv** from ads wait in their own wallet until you tap "Deposit to my TRUg wallet"; after
  that they can be sent and loved with.
- **Statements:** "Print statement" opens every transaction in your history with its date and amount,
  ready to print; "Download statement" saves the same as a CSV file.

## Buying TRUgac and Kingdom Pro

- **Buy TRUgac** (on the TRUg card) takes any dollar amount: $1 = 500 TRUgv, $2,000 = 1 TRUgac. The
  quick amounts are $1, $5, $25, $100, $500, $2,500 and $5,000. The TRUgv is minted from the TRUg Mint,
  so it counts toward TRUg's total ever minted, and a purchase stops at the TRUg supply cap.
- **Credits mode** (no verified ID, or trading isn't open in the member's state) allows up to $2,000 of
  TRUgac a day. The window shows what's left today and hides quick amounts above $2,000.
- **Plans** (Me → ⭐ Kingdom Membership): Kingdom Free (10 TRUgv a day), Kingdom Pro ($10/month,
  170 a day) and Kingdom Pro+ ($25/month, 425 a day). Grants are paid for every day, even days the app
  wasn't opened (up to 30). Each day pays the rate of the plan that covered it, so days after a plan's
  period ended pay the free rate. Grants stop at the TRUg supply cap.
- **Changing plans mid-period** starts a new 30-day period on the new plan. Upgrading credits the
  difference in daily rates for the days left; switching down pays out the old plan's rate for them.
- **Cancelling** keeps access until the period ends ("CANCELLING"); "Reactivate Subscription" undoes it.
- **Renewal terms** (California's automatic renewal law): every buy button shows the price, that it's
  billed monthly, that it renews until cancelled and where to cancel. Nothing can be subscribed to until
  the member ticks the box agreeing to automatic renewal, and the confirmation repeats the terms.

**Payments.** A purchase or plan order is written down as pending. TRUgv is minted, or the plan starts,
only when the payment provider confirms it (`completePurchase` and `completeMembershipOrder` in
`src/lib/server/purchases.js`; both are safe to call twice). **No card payment provider is connected
yet**, so on Vercel the Buy and Subscribe buttons say payments aren't connected. For local use and the
spec, `PAYMENTS_TEST_MODE=true` turns on a test provider that confirms at once with no card. It is
ignored on Vercel.

## The Jubilee Supply exchange and separate wallets

Gherkin file 15. Both live on the wallet page.

- **Exchange** (🏦 Exchange on the TRUt card): whole TRUtyu go to the Jubilee Supply and the same number
  of TRUcys is minted to the member, always in their personal wallet, whatever the header's paying-as
  picker says. The sheet shows the TRUc supply against the 21 million TRUc cap. Near the cap only what's
  left is minted (and only that much TRUtyu is taken); at the cap the exchange is closed. The member
  ticks a box agreeing the TRUtyu can't be recovered.
- **TRUc on chain.** TRUc on the ledger must match TRUc on BNB Smart Chain, so every exchange is written
  to `jubilee_exchanges` and waits until the stewards issue the same TRUcys on chain into custody. The
  nightly chain check counts the TRUcys still waiting, so it doesn't flag them. `npm run admin --
  jubilee-waiting` shows how much is waiting; after issuing it on chain, `npm run admin -- jubilee-issued`
  marks it issued.
- **Separate wallets.** Export Wallet makes a new, empty wallet with its own TRUg, TRUt and TRUc and a
  64-character private key (letters and digits, case matters), shown once. The member sets a password
  (at least 6 characters). Only the key's SHA-256 and the password's scrypt hash are stored, so a lost
  key or password can't be recovered. Exporting doesn't connect the wallet: Connect Wallet takes the key
  and password, on any account. Connected wallets are listed with their own balances, and can be funded
  from My Wallet, chosen under "SEND FROM" in the Send window, emptied into My Wallet or disconnected.
  Unconnected wallets never appear, and sending from one is refused.
- **On the Chain** a separate wallet shows only as "Wallet" and its 17-character address; who owns it
  isn't shown, and a send from it doesn't name its owner.
- **The Jubilee Supply** can be connected the same way, with a key the operators create:
  `WALLET_PASSWORD=… npm run admin -- jubilee-key` prints a new key once (and replaces any earlier one).
  Until a steward connects it, nobody can send from it. The storefront escrow can never be connected or
  exported.

## The Market

Gherkin file 16. Me → 📈 Market (`/market`).

- **Prices.** Each token is worth its last trade, in dollars. Before its first trade it sits at its
  opening price: TRUgv $0.002 ($1 = 500 TRUgv), TRUtyu $1, TRUcys $1. A trade paid in another token is
  priced through that token (100 TRUtyu for 50 TRUgv at $0.002 a TRUgv makes TRUtyu $0.001). The chart
  shows recent trades; press and drag along it to read the price of the nearest trade.
- **Sell orders** hold the seller's tokens in the Market Escrow wallets. **Buy orders** hold the buyer's
  payment there. Cancelling returns what's held. A new order first fills against opposite orders that pay
  in the same token at that price or better: a sell order sells into the highest buy orders first, a buy
  order takes whole listings, cheapest first.
- **Paid in tokens**, a trade settles at once (a swap). A listing worth less than one whole unit of what
  it's priced in can't settle.
- **Paid in dollars**, the money changes hands outside the app: the buyer marks the payment sent, the
  tokens stay in escrow, and the seller confirms the payment arrived to release them. There is no card
  payment or dispute process for these yet.
- **TRUcys can't be split**, so trades paid in TRUcys settle in whole TRUcys: a seller sells up to the
  next whole TRUcys when they have enough (6 TRUtyu at 0.4 becomes 8 for 3 TRUcys), else rounds down; a
  buy order rounds up (19 TRUtyu at 0.4 becomes 20 for 8 TRUcys).
- **Credits mode.** Every Market action needs a verified ID from a place where trading is open, and
  says why not otherwise ("🔒 Trading isn't available until you verify your ID", or "… in Texas"). The
  place comes from `accounts.id_country` and `id_region`, which the ID check (file 17) fills in. In
  credits mode the Market page is replaced by a note on how trading opens.
- Quantities are whole TRUgv, TRUtyu and TRUcys. Every money move is one ledger transaction
  (`market_trade`); orders and trades are in `market_orders` and `market_trades`
  (`src/lib/server/market.js`).

## Credits mode and trading by state

Gherkin file 17. Selling for dollars, the Market and the Chain are on only for members whose ID is
verified and comes from a US state an admin has switched on. Everyone else is in **credits mode**: they
can buy TRUgac (up to $2,000 a day), love, boost, give, send to members and earn TRUt, but nothing can
be sold, cashed out or traded.

- **The open states** are in `trading_states`; trading opens first in Montana and Hawaii. Admins switch
  states on and off under Admin → ⚖️ Trading by state (`/admin/trading`). With none on, the screen says
  "No states — everyone is in credits mode."
- **Who can trade** is kept in `accounts.trading_open` and read with the session on every request. It
  is worked out again when the member verifies their ID and when an admin switches their state, so a
  screen that was open before a state closed is refused too ("🔒 Trading isn't available in Texas").
- **Credits mode** shows on the wallet with what the member can do and why trading is closed (ID not
  verified, "Trading isn't open in Texas yet", or "Trading isn't offered in Canada yet"). The Market and
  the Chain are replaced by "Verify your ID to see the Market" or "The Chain isn't available in Texas
  yet". The wallet's 🔏 Ledger proof card ("Verify ledger") works in credits mode too.
- **The ID check** (Me → 🪪 Verify ID, `/account/verify`) asks for the legal name as on the ID, the
  country and state, and "I'm 18 or older and this is the address on my ID". Members who moved choose
  "Moved? Verify again". Only the result is kept: verified, legal name, country, state, when and which
  provider (`accounts.id_*`). There is no ID number to keep: the check never asks for one.
- **The form is a stand-in** for a licensed ID check like Stripe Identity or Persona, which scans the
  ID and reads the state from it. No provider is connected yet; when one is, its result goes through
  `recordProviderResult` (`src/lib/server/trading.js`), which takes the state from the document, never
  from what the member typed.

## Boosts, paid views, campaigns and the Sabbath

Gherkin file 18. Anyone can pay TRUgv to put a post in front of more people, and verified viewers share
in what ads pay. The code is in `src/lib/server/ads.js`, with the page parts in
`src/lib/components/BoostSheet.svelte`, `src/lib/ad-attention.js` and `/p/[id]/campaign`.

- **A boost is a budget plus a bid per view.** The 👁 Boost button on a post opens the Boost window:
  bids run from 1 to 10,000 TRUgv per view (anything else is clamped), the budget must cover at least
  one view, and each TRUgv of bid costs $2 per 1,000 views. The budget goes into the Ad Budget Escrow
  (`post_boosts`, history line "👁 Boosted post · 4 per view"). A post can carry several boosts; views
  spend the highest bid first, and the message says where a new one runs ("· runs first (highest bid)",
  "· runs after the 10/view boost", "· added to the 4/view boost"). Cancelling refunds what's left to
  whoever paid, one bid or all of them; deleting the post refunds everything.
- **Ranking** in Top: a boost with budget left lifts a post by the log of its bid, scaled from 0.5 to 1.5
  by its loves, so a loved post gets up to 3 times the lift of an unloved one at the same bid.
- **A paid view needs real attention:** 2 seconds in a row with at least half the post on screen (or,
  for a tall post, half the screen filled) and the app in front. Scrolling away or switching apps
  restarts the clock. The browser reports it to `POST /api/ads/view`; the server pays only for a post
  the feed placed as an ad for that member in the last day, once per person per ad, never for their own
  post or a page they run, and at most 60 paid views per person per hour.
- **Every charge goes to the Jubilee Supply,** which pays ID-verified viewers 50% of it, rounded up,
  into their Earned TRUgv (up to 10,000 a day). Unverified viewers earn nothing; the charge still goes to
  the Jubilee Supply. Advertisers see charges "to the Jubilee Supply", never who viewed; the viewer's
  history notes whose ad and which post. Earned TRUgv can't be sent or loved until it's deposited.
- **Ads are spread out:** at least 4 regular posts between two ads, and never an ad first. Ads that
  don't fit go at the end as ordinary posts, and views of them aren't charged.
- **Ad checks** (`ad_reviews`) run after each paid view: more than 200 paid ads in a day, 20 in a row at
  an almost identical pace, 50 in a day with no loves, comments, RSVPs or opened posts, or paid ads in 18
  different hours. A case pauses the account's ad earnings and its deposits from Earned TRUgv, and
  advertisers aren't charged for its views. Admins review cases under Admin → 📺 Ad checks
  (`/admin/ads`): "Looks fine — resume earnings", or misuse, which returns everything it earned from ads
  to the Jubilee Supply and turns ad earnings off for 30 days.
- **Targeted campaigns** (`ad_campaigns`, from the Boost window's 🎯 link) pick cities members live in,
  with member counts, and needs or offers members list; the audience is members in one of those cities
  who list one of those needs or offers. Each person is charged for at most once per campaign, and a
  campaign that includes the viewer pays before the post's boosts. When everyone is reached or the
  budget runs out the campaign completes and refunds what's left; stopping it refunds too.
- **The Sabbath:** from Friday's sundown to Saturday's sundown where the member lives, worked out from
  their profile's place (`src/lib/sabbath.js`, an almanac sunset), nobody sees ads or boost lift, no
  TRUgv is spent on views, campaigns wait, and new boosts say "🕯️ Happy Sabbath — boosts resume at
  sundown". Members with no place on their profile use a point at 30° N, 0°.

## ProjectPool timers and Proof of Act

Gherkin file 19 (weights from file 32). Members time what they give: each offer has a public Proof of Act
timer, and there are personal timers (prayer, worship, exercising, volunteering, studying, commute, plus
any the member adds). A witness confirms each claim before its TRUtyu is minted. The code is in
`src/lib/server/projectpool.js`, `src/lib/job-weights.js` and `/projectpool`.

- **Weights** are the TRUtyu a timer earns per minute. All 497 jobs in 42 categories, the personal timers
  and a few other names are in `src/lib/job-weights-data.js`, generated from file 32's tables. A custom
  offer earns the first listed job whose name it contains, else its category's average (rounded), else 1.
  "Exercise" shares "exercising"'s weight.
- **Timers earn one TRUtyu at a time** ("You earn 1 TRUtyu every 3s" at 20 per minute), from the
  milliseconds timed, so part of a TRUtyu carries over a pause. Only one timer runs at a time ("⚠ Pause
  your active timer before starting a new one"). A session stops by itself at 10 hours. The server keeps
  when the current run began; the page reads the time from the clock, so it stays right after switching
  apps. A timer's weight is fixed when it first starts.
- **Trimming:** while paused, "✂️ Accidentally tracked a break? Adjust time" takes out time typed as
  "4:30" (4 hours 30 minutes) or "15" (minutes), and the earnings are worked out again.
- **Claiming** stops the timer, shows Colossians 3:23, then asks for a witness: someone the member
  messages, supports or is supported by, or goes to church with, or any .tru name. The claim waits under
  the witness's 🤝 Witness requests. "✅ Approve & Release" mints the TRUtyu from the Mint (tx type
  `proof_of_act`), less any TRUtyu owed from a reversed claim (`time_debts`), which comes out first; the
  member is told "verified your Proof of Act for home repair — +2400 TRUtyu". "✗ Reject" mints nothing
  and the member sees the witness's note. "🚩 Reject & report" also sends a time-fraud report to the review
  team (`fraud_reports`). TRUcys are never minted by a claim: they only come from the Jubilee Supply
  exchange.
- **Admins** change weights under Admin → ⏱️ Job weights (`/admin/weights`): whole numbers from 1 to
  100. Timers started afterwards earn the new weight, running ones keep theirs, and every change is kept
  in `job_weight_log`.

## Terms, privacy and community guidelines

- `/terms`, `/privacy` and `/guidelines` are public pages written in plain language, each with an
  "In short" box at the top. The front page (under Join) and Help & Support link to them.
- Joining, with a password or with Google or Apple, needs the box "I agree to the Terms of Service,
  the Privacy Policy and the Community Guidelines". The server checks it too. Each account records the
  version it agreed to and when (`terms_version`, `terms_accepted_at`).
- The version, the minimum age (13 for now: an open decision in file 27) and the contact email are in
  `src/lib/legal.js`. Raise `LEGAL_VERSION` whenever a page changes.
- The Community Guidelines say that suggestive themes, and pictures of people in bikinis or underwear,
  are removed and could result in a temporary ban.
- Kingdom Connect is run by Kingdom Connect Inc., a subsidiary of AO's Fronteir Inc., the holding company
  building it (`COMPANY` and `PARENT_COMPANY` in `src/lib/legal.js`). Every page names both.
- The Privacy Policy says needs and offers are used to choose the ads shown in the app, and that
  advertisers see only totals unless a member interacts with their ad. The ad system itself isn't
  built yet; when it is, it must work this way.
- These are drafts. A lawyer must review them before launch, and they still need a mailing address.

## Sign in with Google and Apple

Members can join and sign in with Google or Apple, and connect either to an existing account on their
Account page. Each button appears only once its settings are filled in.

- The server keeps each sign-in in progress (state, PKCE verifier, nonce) in the database. The
  browser holds only the state, so a reply that didn't come from the sign-in it started is refused.
- The identity token comes straight from Google's or Apple's token endpoint, and is still checked:
  signature against their published keys, issuer, audience (this app), expiry and nonce.
- An account is never found by email and taken over. If the email already has an account, its owner
  signs in with their password and connects Google or Apple on the Account page.
- New members choose their name and .tru username after Google or Apple confirms them. Their account
  has no password.
- Apple shares the person's name only the first time, and may share a private relay email instead of
  the real one. Both are handled.
- Apple replies with a form POST from its own site. `vite.config.js` trusts that origin, and
  `hooks.server.js` limits it to `/auth/apple/callback`.

**Google** (Google Cloud console → APIs & Services):
1. Set up the OAuth consent screen with the app's name, support email and privacy policy link.
2. Create an OAuth client ID of type "Web application".
3. Authorized redirect URI: `https://<your domain>/auth/google/callback`. For local testing, also add
   `http://localhost:5173/auth/google/callback`.
4. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

**Apple** (Apple Developer account → Certificates, Identifiers & Profiles):
1. Turn on "Sign in with Apple" for the app's App ID.
2. Create a Services ID (for example `app.kingdomconnect.signin`) and turn on Sign in with Apple
   for it. Add your domain and the return URL `https://<your domain>/auth/apple/callback`.
   Apple only accepts https addresses on a real domain, so Sign in with Apple can't be tried on
   localhost; use a preview deployment.
3. Create a key with Sign in with Apple enabled and download the .p8 file (Apple lets you download it once).
4. Set `APPLE_CLIENT_ID` (the Services ID), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_PRIVATE_KEY`
   (the .p8 file's contents). Keep the key in Vercel's settings, never in the repo.
5. If you use Apple's private relay emails and later send members email, register your sending
   domain with Apple's private email relay service.

Set `APP_ORIGIN` (for example `https://kingdomconnect.app`) if the site is reached by more than one
address, so the redirect URLs always match what Google and Apple have on file.

Before launch, replace the plain "Continue with Google" and "Continue with Apple" buttons in
`src/lib/components/ProviderButtons.svelte` with the official button artwork from Google's and Apple's
branding guidelines. App Store review checks the Apple button.

## Running with a local chain

```sh
npm run chain:local                     # terminal 1: Hardhat chain on :8545
npm run contracts:compile
CHAIN_RPC_URL=http://127.0.0.1:8545 npm run chain:deploy   # prints .env lines to copy
npm run dev                             # terminal 2, with those lines in .env
```

On the local chain, the deploy script issues 7,000,000 TRUc into custody to back the Jubilee Supply's
genesis, and deploys a stand-in BNB price feed at $600. Then make yourself an admin and set the TRUc
price (stop `npm run dev` first, since the local database allows one process at a time):

```sh
npm run admin -- grant-admin @yourname
npm run admin -- truc-price 0.50 --by @yourname
```
 For the testnet, set `DEPLOYER_PRIVATE_KEY`, `STEWARDS_MULTISIG`, `BRIDGE_ADDRESS` and
`ANCHOR_ADDRESS`, plus `BNB_USD_FEED` (Chainlink's BNB/USD feed for that network, from Chainlink's
docs) or a fixed `BNB_USD_PRICE` on the testnet. Then issue the genesis TRUc from the stewards' wallet.

## Deploying: Vercel and Supabase

1. Create a Supabase project. Put its pooled Postgres connection string (from the project's Connect
   panel) in `DATABASE_URL`. Migrations run when the server starts.
2. Import the repo into Vercel. It uses `@sveltejs/adapter-vercel`. Set the variables from
   `.env.example` in Vercel's project settings, including a long random `CRON_SECRET`. The server
   reads its settings through `src/env.js`; a setting that isn't listed there doesn't reach the app.
3. `vercel.json` schedules four daily jobs:
   - daily grants
   - the nightly checks
   - the chain job: post the ledger's fingerprint, catch missed deposits, retry pending withdrawals
   - the storefront job: release escrow that has waited 7 days

   Vercel calls them with `CRON_SECRET`. Daily is the most Vercel's free Hobby plan allows. Withdrawals go out
   right away and deposit notices trigger their own rescan, so daily is fine to start. Once TRUc
   goes live, run the chain job more often: change its schedule to `*/5 * * * *` on the Pro plan,
   or call `/api/cron/chain` from another scheduler.
4. Keep previews off the live database: set `DATABASE_URL` for Production only, and `PGLITE_DIR=memory`
   for Preview. Each preview then runs on its own temporary database that starts empty (and empties
   again when Vercel restarts the function), so testing never touches real members' data.
5. Pushes to `sveltekit-foundation` build previews. The live site is updated on purpose: deploy a
   chosen commit to Production (from the Vercel dashboard, or `create_deployment` with
   `target: production`). Vercel then also points the branch's preview address at that production
   deployment until the next push, so move that address back to the newest preview after a release.

## What's built, and what's next

Built: accounts, sessions and .tru names shared by people, churches and businesses; signing in with
a password, Google or Apple; optional profile setup after joining, with church pages made on the
spot; profiles (photo, bio, job, website, churches, place, time zone), Supporters and Supporting
from loves, with up to 100 numbered pins on each list; MatchConnect (offers and needs, match scores, church,
city, state, country and app-wide groups); church and
business roles (admin, moderator, treasurer), with treasurers able to withdraw and send; the home feed (five kinds of post, photos, boosts, tabs, Top and Latest,
filters, views, fulfilled needs) and loves; comments, replies, @tags, notifications and sharing
posts; events, RSVPs, the calendar and projects with backing and dollar pledges; married couples (linked
profiles, couple Connect and posts from the marriage); church pages (joining, tabs, claims,
roles, the church wallet and donations, live streams and services, deleting and recovery); business pages and storefronts (items in dollars and TRUcoin, escrow,
disputes, dollar orders); testimonials with pins by plan, prayer requests and the Today row; the bottom bar, the Discover and Me hubs,
search ranked by nearness, places on a built-in map and wallet addresses on the Chain;
Connect messages, group chats, chatgroups, notices and reply rate; the wallet with sending (to .tru names or addresses), coin colors, the currency key, earned TRUgv deposits, statements, history, daily grants, TRUc withdrawals and deposits; buying TRUgac and the three membership plans (payments through a test provider until a card provider is connected); the Jubilee Supply's TRUtyu-to-TRUcys exchange and separate wallets with private keys; the peer Market with sell and buy orders, swaps, dollar trades and live prices; credits mode, the ID check and trading by state; boosts, paid views that pay verified viewers, ad checks, targeted campaigns and the Sabbath pause; ProjectPool timers, witnessed Proof of Act claims and job weights; the
ledger, its nightly checks and its fingerprints on chain; the scheduled jobs.

Next, roughly in spec order: groups (28), the word filter's blocking rules (23), connecting a card payment provider for TRUgac and plans (14), and the admin panel (25), which will give the TRUc price a screen.

Open decisions from the spec: whether TRUt becomes an open token; the review limit for large
withdrawals; and which licensed ID check provider replaces the stand-in form (file 17). Decided: members pay the BNB network fee on
withdrawals, out of the TRUc they withdraw, and it goes to the Jubilee Supply.

## License

MIT. See `LICENSE`.
