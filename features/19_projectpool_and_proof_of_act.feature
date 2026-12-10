@money @projectpool @proof-of-act
Feature: ProjectPool timers and Proof of Act
  As a member who serves, works or practices my faith
  I want to time what I do and have a witness confirm it
  So that I earn TRUt for real time given — proof of someone doing something

  Each job has a weight: the number of TRUtyu earned per minute. Earnings count one TRUtyu at a time.
  File 32 lists every job's weight.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And I offer "home repair", which earns 20 TRUtyu per minute

  Rule: Timers earn continuously, one TRUtyu at a time

    Scenario Outline: How often one TRUtyu lands
      Given a job earns <rate> TRUtyu per minute
      Then the timer shows "You earn 1 TRUtyu every <every>"

      Examples:
        | rate | every |
        | 1    | 60s   |
        | 20   | 3s    |
        | 25   | 2.4s  |
        | 50   | 1.2s  |
        | 100  | 0.6s  |

    Scenario: The counter goes up by exactly one each time
      When I run the "home repair" timer for 9 seconds
      Then the counter shows 3 TRUtyu, having counted 1, 2, 3

    Scenario: A part-earned TRUtyu carries over a pause
      When I run the timer for 2 seconds, pause, then run it 1 more second
      Then I have earned 1 TRUtyu

    Scenario: Only one timer runs at a time
      Given my "home repair" timer is running
      When I start another timer
      Then I see "⚠ Pause your active timer before starting a new one"

    Scenario: A session stops at 10 hours
      When a timer runs for 10 hours
      Then it stops by itself
      And earnings are capped at 10 hours' worth

    Scenario: Timers stay accurate when I leave the page
      Given my timer is running
      When I switch to another app for 5 minutes and come back
      Then the timer shows 5 more minutes, read from the clock

  Rule: Personal activities can be timed too

    Scenario Outline: Default personal timers and their weights
      Then the personal timer "<activity>" earns <rate> TRUtyu per minute

      Examples:
        | activity     | rate |
        | prayer       | 20   |
        | worship      | 15   |
        | exercising   | 15   |
        | volunteering | 10   |
        | studying     | 7    |
        | commute      | 5    |

    Scenario: Adding my own personal timer
      When I add a personal timer named "Choir practice"
      Then it appears among my timers

    Scenario: A custom offer earns its category's average weight
      Given I added the custom offer "ukulele lessons" under Music
      Then its timer earns Music's average weight, not ×1

  Rule: Members can trim their own time before claiming

    Scenario: Taking out a forgotten break
      Given I paused my timer at 2 hours
      When I remove "0:30" from it
      Then the timer shows 1 hour 30 minutes
      And my earnings are worked out again for 1 hour 30 minutes

    Scenario: Time can only be trimmed while paused
      Given my timer is running
      Then I can't remove time from it

    Scenario Outline: Ways to type the time to remove
      When I enter "<typed>" to remove
      Then <minutes> minutes are removed

      Examples:
        | typed | minutes |
        | 4:30  | 270     |
        | 15    | 15      |

  Rule: A witness confirms each claim before TRUtyu is minted

    Scenario: Claiming my time
      Given I timed 2 hours of "home repair" and earned 2,400 TRUtyu
      When I request a claim
      Then the timer stops
      And I see the verse "Whatever you do, work at it with all your heart, as working for the Lord."
      And then I choose a witness from the community

    Scenario: A witness approves a clean claim
      Given I sent my claim to Marcus as my witness
      When Marcus approves it
      Then 2,400 TRUtyu are minted to me
      And I'm told Marcus "verified your Proof of Act for home repair — +2400 TRUtyu"

    Scenario: Approval mints TRUtyu, not TRUcys
      When my claim is approved
      Then I receive TRUtyu
      And TRUcys only come from exchanging TRUtyu through the Jubilee Supply

    Scenario: A witness rejects a claim
      When my witness rejects my claim with a note
      Then no TRUtyu is minted
      And I see the note

    Scenario: A witness rejects and reports a claim
      When my witness says the work didn't happen
      Then the claim is rejected
      And a report goes to the review team

    Scenario: TRUtyu owed from a reversed claim comes out first
      Given I owe 500 TRUtyu from a reversed claim
      When a new claim for 2,400 TRUtyu is approved
      Then I receive 1,900 TRUtyu and my debt is cleared

  Rule: Admins set job weights

    Scenario: Changing a job's weight
      Given I am a Kingdom Connect admin
      When I change "home repair" from 20 to 25 TRUtyu per minute
      Then timers started after the change earn 25 per minute
      And timers already running keep 20
      And the change is kept in the weight change log

    Scenario Outline: Weights are whole numbers from 1 to 100
      Given I am a Kingdom Connect admin
      When I try to set a weight of <value>
      Then the change is <result>

      Examples:
        | value | result   |
        | 0     | refused  |
        | 1     | saved    |
        | 100   | saved    |
        | 101   | refused  |
        | 12.5  | refused  |
