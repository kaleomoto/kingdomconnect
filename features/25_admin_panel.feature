@admin
Feature: The Kingdom Connect admin panel
  As a Kingdom Connect admin
  I want one place to review reports, claims, cases, disputes and settings
  So that I can keep the community safe and the economy honest

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: The admin panel is behind a password

    Scenario: Opening the admin panel
      When I tap the Kingdom Connect logo 5 times within 2 seconds
      Then I'm asked for the "Admin password"
      When I enter the correct admin password
      Then the admin panel opens

    Scenario: A wrong password keeps it closed
      When I tap the logo 5 times and enter a wrong password
      Then the admin panel stays closed

    Scenario: Fewer taps just go home
      When I tap the logo once
      Then I go to the Home feed

    Scenario: No second password in the same session
      Given I already opened the admin panel this session
      When I tap the logo 5 times again
      Then the admin panel opens without asking again

  Rule: Admins see every tab; moderators see only reports

    Scenario: Tabs for an admin
      When I open the admin panel as an admin
      Then I see these tabs:
        | Reports            |
        | Reviewed           |
        | 👥 Moderators      |
        | 📨 Support         |
        | Posts              |
        | Churches           |
        | Petitions          |
        | Claims             |
        | Types              |
        | Disputes           |
        | 🚩 Time & money    |
        | ⚖️ Trading by state |
        | 🔏 Ledger proof    |
        | 📺 Ad checks       |

    Scenario: Tabs for a moderator
      Given I am a Kingdom Connect moderator
      When I open "🛡 Admin"
      Then I see only "Reports" and "Reviewed"

    Scenario: Counts on the tabs
      Then each tab shows how many items are waiting, such as "Reports (3)" or "Claims (1)"

  Rule: What each admin tab does

    Scenario: Posts — removing any post
      When I remove a post from the "Posts" tab
      Then I see "Post removed."

    Scenario: Churches — deleting and restoring church pages
      When I open "Churches"
      Then I can delete a church page or restore a deleted one

    Scenario: Petitions and Claims — deciding church requests
      When I open "Petitions" or "Claims"
      Then I can approve or deny each recovery petition or ownership claim
      And claims show who is claiming and the website they gave

    Scenario: Types — editing offer and need categories and job weights
      When I open "Types"
      Then I can edit the categories, their items and each job's TRUtyu-per-minute weight

    Scenario: Disputes — settling storefront orders
      When I open "Disputes"
      Then I can release a disputed order's escrow to the seller or refund the buyer

    Scenario: Time & money — reviewing Proof of Act cases and reports
      When I open "🚩 Time & money"
      Then I can release, reverse, pause or ban as described in the time integrity feature

    Scenario: Trading by state — opening and closing states
      When I open "⚖️ Trading by state"
      Then I can switch each US state on or off for trading

    Scenario: Ledger proof — fingerprints and the tamper demo
      When I open "🔏 Ledger proof"
      Then I see every fingerprint posted, can post one now, and can run the tamper demo

    Scenario: Ad checks — paused ad earners
      When I open "📺 Ad checks"
      Then I see accounts whose ad earnings are paused and can resume them or confirm misuse

    @prototype-simulation
    Scenario: Demo bot for ad checks
      When I use the demo to simulate a bot account
      Then a made-up activity log of 240 ads, one every 6 seconds, is checked and paused for review

    Scenario: Support — answering members
      When I open "📨 Support"
      Then I see members' Help & Support messages and can reply or mark them handled

  # In the prototype the admin password and the Jubilee Supply key live in the app's code. In production
  # admin access must be checked by the server, and no keys or passwords may ship in the app.
  @prototype-differs
  Rule: Admin access is checked by the server

    Scenario: The app holds no admin password
      Given someone reads the app's code
      Then they find no admin password, private key or wallet password in it
