@community @navigation @search
Feature: Getting around — the bottom bar, hubs, search and places
  As a member
  I want everything one or two taps away and search that knows where I am
  So that I can find people, churches, businesses and posts near me

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And my profile says I live in Honolulu, HI, US

  Rule: One bottom bar with five places

    Scenario: The bottom bar
      Then the bottom bar has "Home", "Discover", "Post", "Connect" and "Me"

    Scenario: Discover holds finding things
      When I open Discover
      Then I can open search, "⛪ Churches", "🏢 Businesses", "📅 Calendar" and "🤝 Match"

    Scenario: Me holds my own things
      When I open Me
      Then I can open my profile, "💰 Wallet", "⏱️ ProjectPool", "📈 Market", "⛓ Chain" and "Help & Support"

    Scenario: Admins also see Admin in Me
      Given I am a Kingdom Connect admin
      When I open Me
      Then I also see "🛡 Admin" with how many items are waiting for review

    Scenario: Notifications open from the bell
      When I tap 🔔 in the header
      Then "🔔 Activity" opens

    Scenario: Tapping the section I'm in jumps back to its main page
      Given I'm on a church page opened from Discover
      When I tap "Discover" in the bottom bar
      Then I'm back on the main Discover page

    Scenario: Every page opens at the top
      Given I scrolled far down the feed
      When I open Marcus's profile
      Then his profile opens at the top
      And going back returns me to where I was in the feed

  Rule: One search across people, churches, businesses and posts, nearest first

    Scenario: Searching everything
      When I search "repair"
      Then I see matching people, churches, businesses, items and posts

    Scenario Outline: Results are ranked by how close they are
      Given matches exist <where>
      Then they rank <rank>

      Examples:
        | where                          | rank    |
        | in Honolulu, HI                | first   |
        | elsewhere in Hawaii            | second  |
        | elsewhere in the United States | third   |
        | in other countries or unknown  | last    |

    Scenario: Without a search term, search shows what's near me
      When I open search without typing
      Then I see a "Near You" section

    Scenario: Members without a location are asked to add one
      Given my profile has no city or state
      When I open search
      Then I see "Set your city and state in your profile to see what's nearby."

    Scenario: No results
      When I search "zzzzqqq"
      Then I see "No matches" and "Try a different search term."

    Scenario: Blocked accounts never appear in search
      Given I blocked Marcus
      When I search "Marcus"
      Then Marcus isn't in the results

  Rule: Places can be searched by city, state, ZIP, postal code or country

    Scenario Outline: Typing a place finds it on the built-in map
      When I search for churches near "<place>"
      Then results are sorted by distance from <point>

      Examples:
        | place        | point                    |
        | Honolulu     | Honolulu, HI             |
        | Billings, MT | Billings, MT             |
        | 96813        | Honolulu, HI (ZIP code)  |
        | M5V 2T6      | Toronto, ON              |
        | Kenya        | Kenya's main city        |

    Scenario: Cities that aren't listed fall back and show approximate distances
      When I search near a small town that isn't on the built-in map
      Then distances are measured from its state's center
      And they are shown as approximate with "≈"

    Scenario: A state or country search lists what's inside it
      When I search churches for "Montana"
      Then I see the churches located in Montana

  Rule: Wallet addresses can be searched in any form

    Scenario Outline: Prefixed and bare addresses find the same wallet
      When I search the Chain for "<address>"
      Then I find the same member

      Examples:
        | address                 |
        | k7q2m9x4p1z8w3n5r       |
        | TRUg-k7q2m9x4p1z8w3n5r  |
        | TRUt-k7q2m9x4p1z8w3n5r  |
        | TRUc-k7q2m9x4p1z8w3n5r  |
