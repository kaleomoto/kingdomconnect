@money @ads
Feature: Boosts, paid views, targeted campaigns and the Sabbath
  As a member, church or business
  I want to pay TRUgv to put a post in front of more people
  So that needs, events and offers reach the community — while viewers share in what ads pay

  Every ad charge goes into the Jubilee Supply. The Jubilee Supply pays ID-verified viewers 50% of it, rounded up.
  Advertisers never pay viewers directly, so they can't see who was paid.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And I have 10,000 TRUgv

  Rule: A boost is a budget plus a bid per view

    Scenario: Boosting a post
      When I boost my post with a budget of 400 TRUgv at 4 TRUgv per view
      Then 400 TRUgv leaves my wallet into the post's ad budget
      And my history shows "👁 Boosted post · 4 per view"

    Scenario Outline: Bids run from 1 to 10,000 TRUgv per view
      When I set a bid of <entered> TRUgv per view
      Then the bid used is <used>

      Examples:
        | entered | used   |
        | 0       | 1      |
        | 4       | 4      |
        | 25000   | 10,000 |

    Scenario: The budget must cover at least one view
      When I boost with a budget of 3 TRUgv at 4 TRUgv per view
      Then I see "⚠ The budget has to cover at least one view at your bid"

    Scenario: What a bid costs advertisers per 1,000 views
      Then each TRUgv bid per view costs $2 per 1,000 views

    Scenario Outline: Where a new boost runs among a post's boosts
      Given the post already has boosts at <existing> TRUgv per view
      When I add a boost at <bid> TRUgv per view
      Then I see "<placement>"

      Examples:
        | existing | bid | placement                         |
        | 4        | 10  | · runs first (highest bid)        |
        | 10       | 4   | · runs after the 10/view boost    |
        | 4        | 4   | · added to the 4/view boost       |

    Scenario: Views spend the highest bid first
      Given a post has a 10/view boost and a 4/view boost
      When people view it
      Then the 10/view boost is spent first
      And the 4/view boost takes over when it runs out

    Scenario: Cancelling refunds what's left to whoever paid
      Given my 400 TRUgv boost has 160 TRUgv left
      When I cancel it
      Then 160 TRUgv returns to my wallet

    Scenario: Cancelling one bid leaves the others running
      Given a post has a 10/view boost and a 4/view boost
      When I cancel just the 10/view boost
      Then the 4/view boost keeps running

    Scenario: Higher bids rank higher, with diminishing returns, scaled by loves
      Given two posts have the same bid
      And one is loved by many people and the other by none
      Then the loved post gets up to 3 times the placement weight of the unloved one

  Rule: A paid view needs real attention

    Scenario: A view is paid after 2 seconds of at least half the ad on screen
      When at least half of a boosted post stays on my screen for 2 seconds in a row with the app in front
      Then the view is charged to the advertiser

    Scenario: Scrolling past resets the clock
      When half the ad is on screen for 1.5 seconds and I scroll away
      Then nothing is charged

    Scenario: A tall post counts once half the screen is filled
      Given a post taller than my screen
      When it fills half my screen for 2 seconds
      Then the view is paid

    Scenario: Each person is charged for once per ad
      When I see the same boosted post three times
      Then the advertiser is charged once

    Scenario: Nobody is paid for their own ads
      When I see my own boosted post, or a boost paid by a church I run
      Then nothing is charged and I earn nothing

    Scenario: At most 60 paid views an hour
      Given I've had 60 paid views in the last hour
      When I see another boosted post
      Then nobody is charged for it

  Rule: Verified viewers earn 50% of each charge from the Jubilee Supply, rounded up

    Scenario Outline: What a verified viewer earns per view
      Given my ID is verified
      When I view an ad bid at <bid> TRUgv per view
      Then the advertiser's <bid> TRUgv goes to the Jubilee Supply
      And the Jubilee Supply pays me <earned> earned TRUgv

      Examples:
        | bid    | earned |
        | 1      | 1      |
        | 3      | 2      |
        | 4      | 2      |
        | 10     | 5      |
        | 10,000 | 5,000  |

    Scenario: The boost window shows what viewers earn
      When I boost my post at 3 TRUgv per view
      Then I see that the Jubilee Supply pays verified viewers 2 TRUgv each "(50%, rounded up)"

    Scenario: Unverified viewers earn nothing
      Given I haven't verified my ID
      When an ad view of mine is charged
      Then the charge still goes to the Jubilee Supply
      And I earn nothing

    Scenario: Earnings stop at 10,000 TRUgv a day
      Given I've earned 10,000 TRUgv from ads today
      When I view another ad
      Then I earn nothing more today

    Scenario: Advertisers never learn who was paid
      When my view of Marcus's boost pays me
      Then Marcus's records show the charge to the Jubilee Supply, not my name
      And my own history notes it was Marcus's ad and which post

    Scenario: Earned TRUgv waits until I deposit it
      Given ads paid me 300 TRUgv
      Then I can't love or send with it until I deposit it into my TRUg wallet

  Rule: Ads are spread out in the feed

    Scenario: At least 4 regular posts between two ads
      When I scroll the feed
      Then there are always at least 4 regular posts between two ads

    Scenario: Ads that don't fit show at the end and don't pay
      Given there are more ads than regular posts to space them out
      Then the extra ads show at the end as ordinary posts
      And views of them aren't charged

  Rule: Suspicious ad viewing pauses earnings for review

    Scenario: A pattern that looks like farming pauses earnings
      Given an account views ads every few seconds with no other activity
      When the checks run after a paid view
      Then that account's ad earnings are paused
      And advertisers aren't charged for its views
      And an admin gets a case to review under "Ad checks"

    Scenario: An admin clears a paused account
      Given an account's ad earnings are paused for review
      When an admin chooses "Looks fine — resume earnings"
      Then the account's ad earnings resume

    Scenario: An admin confirms misuse
      Given an account's ad earnings are paused for review
      When an admin confirms misuse
      Then everything it earned from ads returns to the Jubilee Supply
      And its ad earnings stay off until a set date

  Rule: Campaigns target people by city and by what they offer or need

    Scenario: Building a campaign
      When I start a campaign for my post
      And I pick "Honolulu" and "Hilo" from the cities members live in, with their member counts
      And I pick the need "rides to appointments"
      Then I see the audience: members in those cities who list that need
      When I launch it with a budget of 300 TRUgv
      Then 300 TRUgv leaves my wallet into the campaign

    Scenario: Each person in the audience is reached at most once
      Given my campaign's audience is 40 people
      Then no one in it is charged for more than once

    Scenario: A campaign completes when everyone is reached
      Given my campaign reached everyone in its audience with TRUgv left over
      Then the campaign completes
      And the unspent TRUgv returns to whoever paid

    Scenario: Cancelling a campaign
      When I cancel an active campaign
      Then what's left of its budget comes back

    Scenario: A campaign that includes me pays before a boost
      Given a post has both a campaign that targets me and a boost
      When I view it
      Then the campaign pays for my view, once per campaign

  Rule: No ads from Friday sundown to Saturday sundown

    Scenario: During the Sabbath, ads pause
      Given it is the Sabbath where I live
      Then boosted posts get no extra placement in anyone's feed
      And no TRUgv is spent on views
      And campaigns pause

    Scenario: New boosts wait until sundown
      Given it is the Sabbath where I live
      When I try to boost a post
      Then I see "🕯️ Happy Sabbath — boosts resume at sundown"

    Scenario Outline: Sundown is worked out for the member's location
      Given my profile says I live in <place>
      Then the Sabbath starts at Friday's sundown in <place> and ends at Saturday's sundown

      Examples:
        | place          |
        | Honolulu, HI   |
        | Billings, MT   |
        | Lagos, Nigeria |

  @prototype-simulation
  Rule: In the prototype, members see boosted and targeted posts on a timer

    Scenario: Boosted posts reach one more member every 3.5 seconds
      Given I boosted a post
      Then every 3.5 seconds it may reach one more member who hasn't seen it
      And that view is counted and paid like any other

    Scenario: Campaigns reach one more person every 3 seconds
      Given I launched a campaign
      Then every 3 seconds it reaches one more person in its audience
