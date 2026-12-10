@community @churches
Feature: Church pages
  As a church member or leader
  I want my church to have a page with its people, posts, offers, needs, wallet and live services
  So that the congregation can serve one another and the wider community can find it

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Members join and leave churches

    Scenario: Joining a church
      When I join "Grace Community Church"
      Then I see "Joined Grace Community Church"
      And I am listed under the church's Members
      And the church appears on my profile

    Scenario: A member can belong to at most 10 churches
      Given I belong to 10 churches
      When I try to join another
      Then I am not added

    Scenario: Leaving a church
      Given I belong to "Grace Community Church"
      When I leave it
      Then I am no longer listed under its Members

  Rule: A church page has a feed, members, offers, needs and a wallet

    Scenario: Visiting a church page
      When I open "Grace Community Church"
      Then I see tabs for the Feed, Members, Offers and Needs with their counts
      And the church's Supporters and Testimonials

    Scenario: The church's offers and needs gather its members' lists
      Given members of "Grace Community Church" offer "meal prep" and need "rides to appointments"
      When I open the church's Offers and Needs tabs
      Then I see "meal prep" under Offers and "rides to appointments" under Needs

    Scenario: Admins post as the church
      Given I am an admin of "Grace Community Church"
      When I create a post as the church
      Then it is shown as written by "Grace Community Church"

    Scenario: Admins and moderators edit the church's own offers and needs in one step
      Given I am a moderator of "Grace Community Church"
      When I change the church's offers and needs and save
      Then the changes are saved together

  Rule: Real churches are claimed and verified by Kingdom Connect

    Scenario: Claiming a church sends it for review
      When I tap "Claim This Church" on "Cornerstone Baptist" and give its website
      Then I see "🙏 Claim submitted — Kingdom Connect Admin will review it."
      And I am not an admin yet

    Scenario: Only one pending claim per church per person
      Given I already have a pending claim on "Cornerstone Baptist"
      When I claim it again
      Then I see "You already have a pending claim for this church."

    Scenario: An approved claim makes the claimer an admin
      Given my claim on "Cornerstone Baptist" is pending
      When a Kingdom Connect admin approves it
      Then I am an admin of "Cornerstone Baptist"
      And a notice in Connect tells me my claim was approved and I'm now an admin

    Scenario: A denied claim can be made again
      Given my claim was denied
      Then I see "Claim Again" on the church page

  Rule: Church admins manage roles

    Scenario Outline: Each role can do different things
      Given I am a <role> of "Grace Community Church"
      Then I <can> manage the church's team
      And I <wallet> move the church's wallet funds

      Examples:
        | role      | can    | wallet  |
        | admin     | can    | can     |
        | moderator | can't  | can't   |
        | treasurer | can't  | can     |

  Rule: Treasurers handle the church's money, but not its team
    A treasurer is trusted with the church's wallet: they can see its balances and history, withdraw
    to their own wallet, and send to any member, the same as an admin. What they can't do is add or
    remove team members or change anyone's role; only admins can.

    Scenario: A treasurer sees the church wallet
      Given I am a treasurer of "Grace Community Church"
      When I open the church's Wallet tab
      Then I see "Church Wallet — only admins and treasurers can see balances and withdraw funds."
      And I see the church's balances and history

    Scenario: A treasurer withdraws to their own wallet
      Given I am a treasurer of "Grace Community Church"
      And the church wallet holds 5,000 TRUgv
      When I withdraw 100 TRUgv to my wallet
      Then I receive 100 TRUgv
      And the church wallet holds 4,900 TRUgv
      And the church's history shows "Withdrawal by Kaleo Test"

    Scenario: A treasurer moves church funds to a member
      Given I am a treasurer of "Grace Community Church"
      When I send 250 TRUgv from the church wallet to Marcus
      Then Marcus receives 250 TRUgv
      And the church's history shows "Sent to Marcus T. by Kaleo Test"

    Scenario: A treasurer can't manage the team
      Given I am a treasurer of "Grace Community Church"
      Then I don't see the church's Admin tab
      And I can't add or remove team members or change roles

    Scenario Outline: Who can move the church's funds
      Given I am <who> of "Grace Community Church"
      When I try to withdraw from the church wallet
      Then <result>

      Examples:
        | who               | result                                                                    |
        | an admin          | the withdrawal goes through                                               |
        | a treasurer       | the withdrawal goes through                                               |
        | a moderator       | I see "Church wallet balances are visible to admins and treasurers only." |
        | a member          | I see "Church wallet balances are visible to admins and treasurers only." |

  Rule: People give to churches directly

    Scenario Outline: Donating to a church wallet
      Given I have enough <currency>
      When I donate 50 <currency> to "Grace Community Church" with the note "For the food pantry"
      Then 50 <currency> goes straight into the church's wallet
      And the donation is recorded on the chain

      Examples:
        | currency |
        | TRUgv    |
        | TRUtyu   |
        | TRUcys   |

    Scenario: Donating more than I have
      When I try to donate more TRUgv than I have
      Then I see "Not enough TRUgv in your wallet"

    Scenario: A church can't donate to itself
      Given I'm paying from the church's own wallet
      When I try to donate to the same church
      Then I see "You're spending from this church's own wallet — switch wallets to donate"

    Scenario: Withdrawing more than the church holds
      Given I am an admin of "Grace Community Church"
      When I withdraw more than the church wallet holds
      Then I see "Insufficient church funds"

  Rule: Churches go live and show their weekly services

    Scenario: An admin starts a live stream
      Given I am an admin of "Grace Community Church"
      When I go live with a stream link
      Then everyone sees the church's LIVE banner
      And I see "🔴 Grace Community Church is live"
      And members and supporters are told the church went live

    Scenario: Ending the stream
      When I end the live stream
      Then I see "⏹ Live ended"

    Scenario: A scheduled service counts as live in the church's own time zone
      Given a church in Lagos holds a service Sunday at 9:00 AM Lagos time
      Then it shows as live at 9:00 AM in Lagos, not at 9:00 AM in Honolulu

  Rule: Kingdom Connect admins can delete and restore church pages

    Scenario: Deleting a church page
      Given I am a Kingdom Connect admin
      When I delete "The River Church" with a reason and choose one of its admins to receive its funds
      Then its wallet balance moves to that admin
      And the church is hidden from search
      And the church's admins are warned in Connect with a way to petition for recovery

    Scenario: Petitioning to recover a deleted church
      Given "The River Church" was deleted and I was one of its admins
      When I petition for recovery with a message
      Then the petition goes to the Kingdom Connect admins

    Scenario Outline: Admins decide a petition
      Given a recovery petition for "The River Church" is pending
      When a Kingdom Connect admin <decision> it
      Then the church page is <result>
      And the petitioner is told in Connect

      Examples:
        | decision  | result            |
        | approves  | restored          |
        | denies    | still deleted     |

    Scenario: Restoring a church directly
      Given I am a Kingdom Connect admin
      When I restore a deleted church
      Then its page is back without a petition
