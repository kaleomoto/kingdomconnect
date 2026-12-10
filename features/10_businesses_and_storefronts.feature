@community @businesses @storefronts
Feature: Business pages and storefronts
  As a member who runs a business
  I want a business page with a storefront that takes dollars or TRUcoin
  So that I can sell to my community safely, with buyers protected until delivery

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Whoever creates a business page runs it straight away

    Scenario: Creating a business page
      When I create the business "Kaino Boat Repair" with a category, username, website and address in Honolulu, HI
      Then the business page exists with me as its admin
      And no claim or verification step is needed

    Scenario: Business usernames follow the same rules as everyone's
      When I give the business a username another account uses
      Then the business can't be created

    Scenario Outline: Business roles
      Given I am a <role> of "Kaino Boat Repair"
      Then I <team> add or remove team members
      And I <wallet> move the business wallet's funds

      Examples:
        | role      | team  | wallet |
        | admin     | can   | can    |
        | moderator | can't | can't  |
        | treasurer | can't | can    |

  Rule: Treasurers handle the business's money, but not its team
    A treasurer can see the business wallet, withdraw to their own wallet and send to any member,
    the same as an admin, but only admins add or remove team members.

    Scenario: A treasurer withdraws business funds
      Given I am a treasurer of "Kaino Boat Repair"
      When I withdraw 200 TRUgv from the business wallet to myself
      Then I receive 200 TRUgv
      And the business's history shows "Withdrawal by Kaleo Test"

    Scenario: A treasurer sends business funds to a member
      Given I am a treasurer of "Kaino Boat Repair"
      When I send 150 TRUgv from the business wallet to Marcus
      Then Marcus receives 150 TRUgv

    Scenario: A treasurer can't manage the team
      Given I am a treasurer of "Kaino Boat Repair"
      Then I can't add or remove team members

    Scenario: Moderators and members don't see the business wallet
      Given I am a moderator of "Kaino Boat Repair"
      When I open the business's Wallet tab
      Then I see "Business wallet balances are visible to admins and treasurers only."

  Rule: Store items accept any mix of dollars, TRUgv, TRUtyu and TRUcys

    Scenario: Adding an item
      Given I am an admin of "Kaino Boat Repair"
      When I add the item "Hull cleaning" priced at $80 or 40,000 TRUgv, with 5 in stock and a photo
      Then "Hull cleaning" shows in the storefront with both prices and its stock

    Scenario: Items can have unlimited stock
      When I add an item without a stock number
      Then it never runs out

    Scenario: Editing and deleting items
      When I change an item's price and then delete it
      Then the storefront reflects each change

  Rule: TRUcoin purchases are held in escrow until the buyer accepts delivery

    Background:
      Given "Kaino Boat Repair" sells "Hull cleaning" for 40,000 TRUgv with 5 in stock
      And I have 100,000 TRUgv

    Scenario: Buying with TRUgv
      When I buy 1 "Hull cleaning" with TRUgv
      Then 40,000 TRUgv leaves my wallet into Storefront Escrow, not the business
      And I see "🛒 Paid 40000 TRUgv — held in escrow until you accept delivery"
      And the stock drops to 4

    Scenario: Accepting delivery releases the money to the business
      Given I bought "Hull cleaning" and it's in escrow
      When I accept delivery
      Then the 40,000 TRUgv moves from escrow to the business wallet
      And I see "✅ Delivery accepted — funds released to seller!"

    Scenario: Disputing an order freezes the money
      Given I bought "Hull cleaning" and it's in escrow
      When I dispute the order with a reason
      Then the money stays in escrow
      And I see "⚠ Dispute filed — Kingdom Connect Admin will review"

    Scenario Outline: An admin resolves a dispute
      Given an order is disputed
      When a Kingdom Connect admin chooses to <resolution>
      Then I see "<message>"
      And the escrowed money goes to <who>

      Examples:
        | resolution        | message            | who       |
        | release to seller | Released to seller | the seller|
        | refund the buyer  | Refunded to buyer  | the buyer |

    Scenario: Escrow releases itself after 7 days without an answer
      Given I bought an item and never accepted or disputed it
      When 7 days pass
      Then the money is released to the seller

    Scenario: Buying more than is in stock
      When I try to buy 6 "Hull cleaning"
      Then I see "Not enough stock"

    Scenario: Paying in a currency the item doesn't take
      When I try to pay for "Hull cleaning" with TRUcys
      Then I see "This item isn't priced in that currency"

    Scenario: A business can't buy from its own storefront
      Given I'm paying from the "Kaino Boat Repair" wallet
      When I try to buy from its storefront
      Then I see "You're spending from this business's own wallet — switch wallets to buy"

  Rule: Dollar purchases are paid outside the app, then confirmed by both sides

    Scenario: A dollar order from placement to delivery
      Given "Hull cleaning" is also priced at $80
      When I buy 1 with USD
      Then I see "Order placed — pay Kaino Boat Repair $80.00 USD externally, then mark as paid."
      When I mark the order as paid
      Then I see "Marked as paid — waiting on seller to confirm receipt"
      When the seller confirms the payment arrived
      Then I see "Payment confirmed — awaiting buyer's delivery confirmation"
      When I accept delivery
      Then the order is complete
