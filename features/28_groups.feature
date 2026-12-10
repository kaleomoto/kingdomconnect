@community @groups
Feature: Groups
  As a member or a business
  I want groups that work like Facebook groups, with their own .tru name, wallet and Market
  So that people who share an interest can post, give and sell to each other in one place

  Anyone can start a group and becomes its admin. People and businesses can be members.
  A public group can be seen and joined by anyone. A private group shows only its name,
  description, admin and size to people outside it; joining takes the admin's approval,
  or an invitation that the invited person or business accepts.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Whoever creates a group is its admin

    Scenario: Creating a group
      When I create the group "Test Prayer Circle" as private
      Then I see "👥 "Test Prayer Circle" is ready — you're the admin"
      And the group's page shows "⭐ You're the admin"
      And the group has an Admin tab that only I can see

    Scenario: The admin can't leave their own group
      Given I created a group
      When I try to leave it
      Then I see "You're the admin, so you can't leave your own group"

    Scenario: Groups are found from Discover
      When I open Discover
      Then I see a Groups tile
      And the Groups page lists my invitations, my groups and groups to find

  Rule: Every group has its own .tru name

    Scenario Outline: A group's .tru name is unique across everyone
      When I name a new group "<name>"
      Then I see "<result>"

      Examples:
        | name               | result                                 |
        | Test Prayer Circle | ✓ @testprayercircle.tru is available   |
        | Kingdom Makers     | ✗ @kingdommakers.tru is already taken  |
        | Marcus T           | ✗ @marcust.tru is already taken        |

    Scenario: A group can be tagged
      When I write "check out @kingdommakers.tru" in a post
      Then the tag suggestions include the group, marked GROUP
      And tapping the tag opens the group's page

    Scenario: Search finds groups
      When I search for "moms"
      Then "Moms in Prayer" shows as a group
      And tapping it opens the group's page

    Scenario: A filtered word can't be a group name
      When I name a new group with a filtered word
      Then the Create Group button is disabled

  Rule: Public groups are open; private groups are invite or approval only

    Scenario: Joining a public group
      Given "Kingdom Makers & Sellers" is public
      When I tap "👥 Join Group"
      Then I see "👥 You joined Kingdom Makers & Sellers"

    Scenario: Looking at a public group before joining
      Given I'm not in "Kingdom Makers & Sellers"
      Then I can read its posts, members, Market and wallet
      But I see "Join the group to buy and sell here."

    Scenario: A private group is closed to people outside it
      Given I'm not in "Moms in Prayer"
      When I open the group
      Then I see "This group is private"
      And I can't see its posts, members, Market or wallet

    @prototype-simulation
    Scenario: Asking to join a private group
      When I tap "🔒 Request to Join" on "Moms in Prayer"
      Then I see "Request sent — waiting for Grace O."
      When Grace O. approves my request
      Then I see "✅ You're in — welcome to Moms in Prayer"
      And I can read the group's posts

    Scenario: Cancelling a request
      Given I asked to join a private group
      When I tap "Cancel request"
      Then the admin no longer sees my request

    Scenario: The admin approves or declines requests
      Given I'm the admin of a private group
      And Marcus T. asked to join
      When I tap "Approve" on the Admin tab
      Then I see "✅ Marcus T. joined" and the group's name

    Scenario: Going public lets everyone waiting in
      Given my private group has requests waiting
      When I make it public and save
      Then everyone who asked becomes a member

  Rule: Members invite people and businesses, who accept to join

    @prototype-simulation
    Scenario: Inviting someone
      Given I'm a member of "Test Prayer Circle"
      When I invite Priya S.
      Then I see "📨 Invited Priya S. to Test Prayer Circle"
      And Priya shows as "Invited ✓"
      When she accepts
      Then she is a member and my Activity says she joined

    Scenario: Accepting an invitation to a private group
      Given Marcus T. invited me to "Men's Bible Study"
      When I tap "Accept" under Invitations
      Then I see "👥 You joined Men's Bible Study"
      And I can read its private posts

    Scenario: Declining an invitation
      When I tap "Decline" on an invitation
      Then I see "Invitation declined"
      And I don't join the group

  Rule: Businesses can be members

    @prototype-simulation
    Scenario: Inviting a business
      When I invite "Grace & Grain Bakery" to my group
      And the business accepts
      Then "Grace & Grain Bakery" shows on the Members tab, marked BUSINESS

    Scenario: Joining as a business I run
      Given I'm the admin of the business "Kaleo Test Shop"
      When I tap "🏢 Join as Kaleo Test Shop" on "Kingdom Makers & Sellers"
      Then I see "👥 Kaleo Test Shop joined Kingdom Makers & Sellers"
      And I can still join the group as myself

    Scenario: Posting as a member business
      Given my business "Kaleo Test Shop" is a member of "Kingdom Makers & Sellers" and I'm not
      When I write a post in the group
      Then the post window starts with "Kaleo Test Shop" picked under Post as
      And posting as myself says "Join Kingdom Makers & Sellers yourself to post as you"

  Rule: Every member can post in the group

    Scenario: Writing a post in a group
      Given I'm a member of "Test Prayer Circle"
      When I tap "Write something to Test Prayer Circle…" and post
      Then I see "✅ Posted in Test Prayer Circle"
      And the post window said where it was going and had no boost

    Scenario: Group posts reach members' Home feeds
      Given I'm a member of "Men's Bible Study"
      Then its posts show in my Home feed, tagged "👥 Men's Bible Study"
      And tapping the tag opens the group

    Scenario: Group posts stay inside private groups
      Given I'm not in "Moms in Prayer"
      Then its posts don't show in my feed, on profiles, in search or on the calendar

    Scenario: Posts in private groups can't be shared outside them
      Given a post in a private group
      Then it has no Share button

    Scenario: Group posts aren't boosted
      Then a post in a group has no Boost button

    @prototype-simulation
    Scenario: Only members answer group posts
      When I post in my group and Priya S. is its only other member
      Then the simulated reply comes from Priya

    Scenario: The admin can remove posts
      Given Priya S. posted in my group
      When I tap "🛡 Remove (admin)" and then "Remove"
      Then I see "🛡 Removed from" and the group's name
      And my own posts don't show the admin Remove

  Rule: Members can sell things in the group's Market

    Scenario: Listing something for sale
      Given I'm a member of "Kingdom Makers & Sellers"
      When I tap "+ Sell Something" and list "Prayer journal" for 2,000 TRUgv
      Then it shows in the Market with me as the seller

    Scenario Outline: Who can sell
      Given I'm <who>
      Then I can sell as <seller>

      Examples:
        | who                                    | seller                               |
        | a member                               | myself                               |
        | the admin of a member business         | the business                         |
        | the group's admin                      | the group, with proceeds to its wallet |

    Scenario: Buying with tokens waits in escrow
      Given I'm a member of "Kingdom Makers & Sellers"
      When I buy "Banana bread loaf" for 3,000 TRUgv
      Then I see "Paid 3,000 TRUgv" and that it's held in escrow
      And the order shows under "Your orders here"
      When I tap "✅ Accept Delivery"
      Then Rachel T. receives 3,000 TRUgv
      And the listing has one fewer left

    Scenario: A business seller is paid into its wallet
      When I buy "Oak cutting board" for 40 TRUcys and accept delivery
      Then Faithful Hands Woodworks' wallet gets 40 TRUcys
      And its history shows "Sale: Oak cutting board ×1"

    Scenario: Dollar orders are paid outside the app
      When I order something priced in dollars
      Then I'm told to pay the seller outside the app and tap "I've Paid"
      And the seller confirms the payment under "Your sales here"

    Scenario: I can't buy my own listing
      Then my own listings have no Buy button

    Scenario: The seller or the admin can take a listing down
      When I tap "Remove listing" on my listing
      Then it's no longer in the Market

    Scenario: Disputes go to Kingdom Connect
      When I dispute a group order with a reason
      Then the order is frozen and shows in the admin's dispute queue

  Rule: Every group has a wallet; only the admin moves money out

    Scenario: Giving to a group
      When I give 500 TRUgv to "Kingdom Makers & Sellers"
      Then I see "🎁 Gave 500 TRUgv to Kingdom Makers & Sellers"
      And the group wallet shows 48,500 TRUgv
      And its history shows my gift

    Scenario: Giving from a church or business wallet
      Given I'm paying from my business's wallet in the header
      When I give to a group
      Then the gift comes from the business

    Scenario: The admin sends from the group wallet
      Given I'm the admin and the group wallet has 1,000 TRUgv
      When I send 200 TRUgv to Priya S.
      Then I see "📤 Sent 200 TRUgv from Test Prayer Circle to Priya S."
      And Priya receives 200 TRUgv
      And the group wallet has 800 TRUgv left

    Scenario: The admin can't overdraw the wallet
      When I try to send more than the group wallet holds
      Then I see "⚠ The group wallet doesn't have that much TRUgv"

    Scenario: Members who aren't the admin can't send
      Given I'm a member but not the admin
      Then the wallet tab doesn't offer "Send from the group wallet"

  Rule: The admin runs the group

    Scenario: Editing the group
      When I change the group's name, description or who can see it and save
      Then I see "✓ Group updated"
      And the .tru name stays the same

    Scenario: Removing a member
      When I tap "Remove" next to a member
      Then they're no longer in the group

    Scenario: Changing the group's photo
      When I upload a group photo
      Then I see "✓ Group photo updated"
