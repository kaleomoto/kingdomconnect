@money @proof-of-act @integrity
Feature: Time integrity — checking claims and reviewing time or money fraud
  As Kingdom Connect
  I want every Proof of Act claim checked against plain, readable rules, and members able to report fraud
  So that TRUt is only minted for real time and people are treated fairly

  Each check gives a reason a person can read — never a hidden score:
    high   → the TRUtyu is held for an admin even if the witness approves
    medium → the TRUtyu releases on approval, but an admin gets a case to look at
             (two or more medium flags hold it instead)
    low    → shown to the witness and admins as something to double-check

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Every claim is checked when it's sent to a witness

    Scenario Outline: The checks
      Given <situation>
      When I send the claim to a witness
      Then it is flagged <severity> with "<reason>"

      Examples:
        | situation                                                         | severity | reason                                                         |
        | I claimed 18 hours within 24 hours                                | high     | of work claimed within 24 hours — more than the 16h limit      |
        | the claim overlaps another claim of mine by more than a minute    | high     | the same time claimed twice                                    |
        | I've claimed 64 hours in the last 7 days                          | medium   | claimed in the last 7 days                                     |
        | the timer ran 9 hours without a single pause                      | medium   | straight without a single pause                                |
        | I claimed a ×40 job with no occupation on my profile              | medium   | with no occupation on their profile                            |
        | I claimed a ×40 job and my profile says "Carpenter"               | medium   | but their profile says “Carpenter”                             |
        | Marcus witnessed 4 of my last 5 claims                            | low      | witnessed 4 of their last 5 claims                             |
        | Marcus and I witnessed each other's claims within 30 days         | medium   | witness each other's claims                                    |

    Scenario: Tiny overlaps from clock drift are ignored
      Given my new claim overlaps my last one by 30 seconds
      Then it isn't flagged as the same time claimed twice

    Scenario: A matching job title backs up a high-weight claim
      Given my profile says I'm a "Doctor"
      When I claim a ×40 cardiology job
      Then it isn't flagged for a job mismatch

    Scenario: Two medium flags hold the claim
      Given my claim has two medium flags
      When my witness approves it
      Then the TRUtyu is held for an admin

    Scenario: A held claim tells the member why
      Given my claim has a high flag
      When my witness approves it
      Then I see "🚩 Witness approved — TRUtyu held for admin review"
      And Kingdom Connect tells me in Connect what the checks found

    Scenario: A medium flag still pays, and opens a case
      Given my claim has one medium flag
      When my witness approves it
      Then the TRUtyu is minted to me
      And an admin gets a case to look at

  Rule: Members can report time or money fraud

    Scenario Outline: Reporting someone from their profile
      When I choose "🚩 Report time or money fraud" on Marcus's profile
      And I pick "<reason>" and add details
      Then I see "🚩 Report sent to the review team. Thank you for looking out for the community."

      Examples:
        | reason                                  |
        | ⏱ Logged time they didn't work          |
        | 🎭 Claimed a job they don't really do   |
        | 🤝 Fake or friendly witnessing          |
        | 💸 Took payment and didn't deliver      |
        | ⚠️ Other money concern                  |

    Scenario: One open report per person
      Given I already have an open report about Marcus
      When I report him again
      Then I see "You already have an open report about them — the team will review it"

  Rule: Admins review cases and decide

    Background:
      Given I am a Kingdom Connect admin
      And there is a case about Marcus

    Scenario: Each case shows recent hours
      When I open the case
      Then I see the flags with their reasons and the hours Marcus claimed recently

    Scenario: Releasing held TRUtyu
      Given Marcus's claim is held
      When I release it
      Then the TRUtyu is minted to Marcus

    Scenario: Reversing a claim
      Given Marcus's claim minted 2,400 TRUtyu and he has spent 900 of it
      When I reverse the claim
      Then the 1,500 he still has is burned
      And the 900 he spent becomes a debt taken out of his future claims

    Scenario: Pausing someone's time tracking during a review
      When I pause Marcus's time tracking
      Then Marcus sees "⏸ Time tracking is paused on your account while a review is open" if he starts a timer
      And it stays paused until an admin resumes it

    Scenario Outline: Banning someone for confirmed fraud
      When I ban Marcus from time tracking for <months> months
      Then he can't start timers or send claims until the ban ends
      And the ban ends by itself after <months> months

      Examples:
        | months |
        | 1      |
        | 6      |

    Scenario: A banned member is told until when
      Given Marcus is banned until Mar 1, 2027
      When he starts a timer
      Then he sees "🚫 You're banned from time tracking until Mar 1, 2027"

    Scenario: The member can explain
      Given I opened a case about Marcus
      When Marcus adds an explanation
      Then he sees "📨 Your explanation was sent to the reviewer"
      And I see it on the case

  # The prototype stamps timer start and stop with the phone's clock. In production the server must
  # stamp them, or someone could set their clock back and claim the same hours twice.
  @prototype-differs
  Rule: Timer times come from the server

    Scenario: Changing the phone's clock can't create hours
      Given I set my phone's clock back 3 hours
      When I run and claim a timer
      Then the claim uses the server's times
