@community @events @projects
Feature: Events, the calendar and community projects
  As a member, church or business
  I want to post events people can RSVP to and projects people can back
  So that the community gathers and funds what it needs together

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And I have 1,000 TRUgv in my wallet

  Rule: Events have a date, times, a place and optional capacity

    Scenario: Posting an event
      When I create an event "Youth night" on 2026-12-11 from "6:00 PM" to "9:00 PM"
      And I set the venue "Cornerstone Baptist Hall" at "123 Elm Street"
      And I set a maximum of 40 attendees
      Then the event card shows "Fri, Dec 11, 2026", the times and the venue

    Scenario: An event needs a title, a date and a start time
      When I create an event without a date
      Then the event can't be posted

    Scenario: Older events with a typed date show exactly as typed
      Given an event was saved with the date "Second Sunday in May"
      Then its card shows "Second Sunday in May"

  Rule: Members RSVP once, until the event is full

    Scenario: RSVPing to an event
      When I tap "📅 RSVP" on Marcus's event
      Then I see "✅ You're going!"
      And the button reads "✅ Going!"
      And the RSVP count goes up by 1

    Scenario: RSVPing twice doesn't count twice
      Given I already RSVP'd to an event
      When I RSVP again
      Then the RSVP count doesn't change

    Scenario: A full event takes no more RSVPs
      Given an event has a capacity of 40 and 40 people going
      Then its RSVP button reads "🔒 Full"
      And I can't RSVP

    Scenario Outline: The event owner decides who sees the RSVP list
      Given I posted an event
      When I switch its RSVP list to <setting>
      Then I see "<toast>"

      Examples:
        | setting | toast                            |
        | public  | 🌐 RSVP list is now public       |
        | private | 🔒 RSVP list is now private      |

  Rule: The calendar shows upcoming events by day

    Scenario: Browsing the calendar
      When I open the calendar from Discover
      Then I see upcoming events grouped by day

    Scenario: A day with nothing on
      When I pick a day with no events
      Then I see "No events on this day."

  Rule: Projects raise money toward a goal set in one currency
    A goal can be set in TRUgv, TRUgac, TRUtyu, TRUcys or USD.
    Supporters can give any project TRUgv, TRUtyu or TRUcys from their wallet,
    and USD projects also take dollar pledges paid outside the app.
    TRUgv, TRUgac and dollars count toward each other at fixed rates:
    $1 = 500 TRUgv and 1 TRUgac = 1,000,000 TRUgv.
    TRUtyu and TRUcys have no fixed rate to TRUgv, so each counts toward a goal
    set in its own unit and otherwise shows on the project as "also given".

    Scenario: Posting a project
      When I create a project "Community Workshop Build" with a funding goal of 50,000 TRUgv
      Then the project card shows the goal, the amount raised and the number of backers

    Scenario Outline: Choosing the goal's currency
      When I create a project with a goal of 2,500 <currency>
      Then I see "<preview>"
      And the form says "<counts>"

      Examples:
        | currency | preview                | counts                                            |
        | TRUgv    | 🚀 Goal: 2,500 TRUgv   | TRUgv count toward this goal                      |
        | TRUgac   | 🚀 Goal: 2,500 TRUgac  | TRUgv count toward this goal (1 TRUgac = 1,000,000 TRUgv) |
        | TRUtyu   | 🚀 Goal: 2,500 TRUtyu  | TRUtyu count toward this goal                     |
        | TRUcys   | 🚀 Goal: 2,500 TRUcys  | TRUcys count toward this goal                     |
        | USD      | 🚀 Goal: $2,500        | Dollars and TRUgv count toward this goal ($1 = 500 TRUgv) |

    Scenario: Backing a project with TRUgv
      Given Marcus posted the project "Church van" with a goal of 50,000 TRUgv
      When I back "Church van" with 250 TRUgv
      Then 250 TRUgv moves from my wallet to Marcus
      And the project's raised amount goes up by 250 and its backers by 1
      And I see "🚀 Backed with 250 TRUgv!"
      And the backing is recorded on the chain as project funding

    Scenario Outline: Choosing what to give
      Given a project with a goal in <goal>
      When I open "Back This Project"
      Then I can give with <choices>

      Examples:
        | goal  | choices                      |
        | TRUgv | TRUgv, TRUtyu or TRUcys      |
        | USD   | USD $, TRUgv, TRUtyu or TRUcys |

    Scenario: Giving TRUtyu to a TRUgv project
      Given DeShawn posted the project "Community Workshop Build" with a goal of 50,000,000 TRUgv
      When I choose TRUtyu and enter 1,000
      Then I see "TRUtyu don't count toward a TRUgv goal"
      When I back the project
      Then 1,000 TRUtyu moves from my wallet to DeShawn
      And I see "🚀 Backed with 1,000 TRUtyu!"
      And the project card shows "Also given: 1,000 TRUtyu"
      And the project's raised amount doesn't change

    Scenario: TRUcys gifts are whole numbers
      When I choose TRUcys and type 2.7
      Then the amount becomes 2
      And the label reads "TRUcys AMOUNT (WHOLE TRUCYS)"

    Scenario: Giving TRUcys to a TRUcys project
      Given "Grace Community Church" posted the project "Church Roof Fund" with a goal of 50 TRUcys
      When I back it with 5 TRUcys
      Then the church's wallet receives 5 TRUcys
      And the church's wallet history shows "🚀 Project backing: Church Roof Fund" from me
      And the project shows 10.0%

    Scenario: Backing a church's project pays the church
      Given "Grace Community Church" posted the project "Roof repair"
      When I back "Roof repair" with 100 TRUgv
      Then the church's wallet receives 100 TRUgv

    Scenario: A church can't back its own project from its own wallet
      Given I'm spending from "Grace Community Church"'s wallet
      When I open "Back This Project" on a project the church posted
      Then I see "switch wallets in the header to back this project"
      And the Back button is off

    Scenario: A project is funded once it reaches its goal
      Given a project has raised 49,900 of its 50,000 TRUgv goal
      When I back it with 100 TRUgv
      Then the project shows as funded

    Scenario: Backing can't be more than I have
      When I enter 5,000 TRUgv to back a project and I have less
      Then I see "⚠ Insufficient TRUgv balance"
      And the Back button is off

    Scenario: Dollar pledges count at $1 = 500 TRUgv
      Given a project with a goal of $100
      When I pledge $10
      Then I see "Counts as 5,000 TRUgv toward the goal ($1 = 500 TRUgv)"
      When I tick "I will send $10 USD" and tap "I've Paid — $10 USD"
      Then I see "✅ Marked as paid — $10 USD pledged (counts as 5,000 TRUgv)!"
      And the project card shows $10 raised of $100 and 10.0%
      And my history notes the pledge as an external payment that counts as 5,000 TRUgv

    Scenario: TRUgv counts toward a USD goal
      Given a project has raised $10 of its $100 goal
      When I back it with 2,500 TRUgv
      Then I see "Counts as $5 toward the goal ($1 = 500 TRUgv)" before I back it
      And the project card shows $15 raised, 15.0% and "$85 USD still needed"

    Scenario: Sending TRUcoin to a project's owner
      When I use "Send TRUg", "Send TRUt" or "Send TRUc" on a project card
      Then the matching Send window opens with the project's owner filled in
