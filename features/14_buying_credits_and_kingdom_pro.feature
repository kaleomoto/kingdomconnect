@money @purchases
Feature: Buying TRUgac and Kingdom Pro memberships
  As a member
  I want to buy giftable ad credits and choose a membership
  So that I can love, boost and give more, and get a daily TRUgv grant

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: TRUgac can be bought in any dollar amount

    Scenario Outline: What a dollar amount buys
      When I buy $<usd> of TRUgac
      Then I receive <trugv> TRUgv, which is <trugac> TRUgac

      Examples:
        | usd   | trugv     | trugac |
        | 1     | 500       | 0.0005 |
        | 25    | 12,500    | 0.0125 |
        | 2,000 | 1,000,000 | 1      |
        | 5,000 | 2,500,000 | 2.5    |

    Scenario: Quick amounts
      When I open "Buy TRUgac"
      Then I can pick $1, $5, $25, $100, $500, $2,500 or $5,000

    Scenario: A finished purchase
      When I buy $25 of TRUgac
      Then I see "✅ Bought 0.0125 TRUgac"
      And my history shows "💵 Bought TRUgac"
      And the new TRUgv counts toward TRUg's total ever minted

    Scenario: Purchases stop at the TRUg supply cap
      Given only 1,000 TRUgv remain under the TRUg supply cap
      When I buy $5 of TRUgac
      Then only 1,000 TRUgv are minted to me

  Rule: In credits mode, purchases are capped at $2,000 a day

    Background:
      Given I am in credits mode

    Scenario: The cap is shown when buying
      When I open "Buy TRUgac"
      Then I see how much of my $2,000 daily limit is left
      And quick amounts above $2,000 aren't offered

    Scenario: Going over the daily limit
      Given I bought $1,500 of TRUgac today
      When I try to buy $600 more
      Then I see "⚠ Daily limit is $2,000 — $500 left today"
      And nothing is bought

  Rule: There are three membership plans

    Scenario Outline: The plans
      Then "<plan>" costs <price> and grants <daily> TRUgv a day

      Examples:
        | plan          | price     | daily |
        | Kingdom Free  | Free      | 10    |
        | Kingdom Pro   | $10/month | 170   |
        | Kingdom Pro+  | $25/month | 425   |

    Scenario Outline: What each paid plan adds
      Then "<plan>" includes <perks>

      Examples:
        | plan         | perks                                                           |
        | Kingdom Pro  | a ⭐ badge, 1 pinned testimonial and priority in the feed        |
        | Kingdom Pro+ | a ⭐⭐ badge, 3 pinned testimonials, priority in the feed and church spotlight |

  Rule: Every day earns its grant, even days the app wasn't opened

    Scenario: Catching up missed days
      Given I am on Kingdom Pro
      And I last opened the app 3 days ago
      When I open the app
      Then I receive 3 days of grants at 170 TRUgv a day

    Scenario: Days after a cancelled plan ends pay the free rate
      Given my Kingdom Pro was cancelled and its period ended 2 days ago
      When I open the app
      Then those 2 days pay 10 TRUgv each

    Scenario: Grants stop at the TRUg supply cap
      Given the TRUg supply cap is reached
      Then no more daily TRUgv is granted

  Rule: Changing plans mid-month keeps the value already paid for

    Scenario: Upgrading credits the difference for the days left
      Given I started Kingdom Pro 10 days ago
      When I upgrade to Kingdom Pro+
      Then I am credited (425 − 170) × 20 = 5,100 TRUgv for the remaining days

    Scenario: Switching down pays out the days left at the old rate
      Given I started Kingdom Pro+ 10 days ago
      When I switch to Kingdom Pro
      Then I am paid 425 × 20 = 8,500 TRUgv for the remaining days

  Rule: Members cancel online and keep access until the period ends

    Scenario: Cancelling
      Given I am on Kingdom Pro renewing on Dec 31
      When I tap "Cancel — keeps access until Dec 31"
      Then I see "Plan cancelled — active until Dec 31"
      And my plan shows "CANCELLING"

    Scenario: Reactivating before the period ends
      Given I cancelled Kingdom Pro
      When I tap "Reactivate Subscription"
      Then I see "Subscription reactivated!"

  # From the compliance plan (California automatic renewal law) — not in the prototype yet.
  @planned
  Rule: Renewal terms are shown and agreed to before buying

    Scenario: Renewal terms next to every buy button
      When I look at the "Subscribe — $10/month" button
      Then next to it I see the price, that it's billed monthly, that it renews automatically until I cancel, and where to cancel

    Scenario: Consent is required
      Given I haven't ticked the box agreeing to automatic renewal
      Then the subscribe, upgrade and switch buttons don't work

    Scenario: A confirmation repeats the terms
      When I subscribe
      Then I get a confirmation repeating the price, renewal terms and how to cancel
