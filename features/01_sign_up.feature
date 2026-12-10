@community @onboarding
Feature: Joining Kingdom Connect
  As someone new to Kingdom Connect
  I want to pick a name and a .tru username and set up my profile
  So that my church community can find me, message me and send me TRUcoin

  The front page introduces four ideas: "Connect with your Church", "Proof of Act",
  "Pool Projects Together" and "Give & Receive Freely".

  Background:
    Given I am on the Kingdom Connect front page
    And I am not signed in

  Rule: A username is made from the name until the person changes it

    Scenario: The username follows the name as it is typed
      When I type "Kaleo Test" as my name
      Then my username is suggested as "kaleotest"
      And I see "People can send you TRUcoin using @kaleotest.tru"

    Scenario: A username I typed myself stops following the name
      Given I typed "kaleo_hi" as my username
      When I change my name to "Kaleo T"
      Then my username stays "kaleo_hi"

    Scenario Outline: Usernames are cleaned to lowercase letters, numbers and underscores, 20 characters at most
      When I type "<typed>" as my username
      Then my username becomes "<cleaned>"

      Examples:
        | typed                      | cleaned              |
        | Kaleo.Test                 | kaleotest            |
        | KALEO_808                  | kaleo_808            |
        | grace & truth ministries!  | gracetruthministries |
        | abcdefghijklmnopqrstuvwxyz | abcdefghijklmnopqrst |

  Rule: A username must be free across people, churches and businesses

    Scenario: An available username is confirmed
      When I type "kaleotest" as my username
      Then I see "✓ @kaleotest.tru is available"

    Scenario Outline: A username already used by any account is taken
      Given a <account> already uses the username "<username>"
      When I type "<username>" as my username
      Then I see "✗ @<username>.tru is already taken"
      And I can't join

      Examples:
        | account  | username   |
        | member   | marcust    |
        | church   | gracecomm  |
        | business | kainoboats |

    Scenario: A username containing a filtered word is never available
      When I type "fuckthisguy" as my username
      Then I see "That username isn't allowed — please pick another."
      And I can't join

  Rule: Joining needs a clean name and a valid username

    Scenario Outline: The join button only works when everything checks out
      When I type "<name>" as my name
      And I type "<username>" as my username
      Then the "Join the Community →" button is <state>

      Examples:
        | name       | username  | state    |
        | Kaleo Test | kaleotest | enabled  |
        |            | kaleotest | disabled |
        | Kaleo Test | ka        | disabled |
        | Sh1t Head  | kaleotest | disabled |

    Scenario: A name with a filtered word shows a note under the field
      When I type "Sh1t Head" as my name
      Then I see a note asking me to reword "s**t"

  Rule: Setting up a profile is optional

    Background:
      Given I joined as "Kaleo Test" with username "kaleotest"

    Scenario: Finishing setup saves my details and opens Match
      When I enter my bio, job title, website and location
      And I choose up to 10 churches to join
      And I tap "Enter Community"
      Then I become a member of each church I chose
      And I land on the Match page

    Scenario: Skipping setup still lets me in
      When I tap "Skip for now"
      Then I land on the Match page

    Scenario: A bio is capped at 150 characters, and an emoji counts as one
      When I type a 200-character bio
      Then only the first 150 characters are kept

    Scenario: Setup can't be finished while the bio, job or website has a filtered word
      When I type a bio containing "bullshit"
      Then I see a note asking me to reword it
      And "Enter Community" is disabled

    Scenario: Skipping drops a bio, job or website that has a filtered word
      Given my bio contains a filtered word
      When I tap "Skip for now"
      Then my bio is saved empty

    Scenario: I can create a church page while setting up
      When I can't find my church and create "Kaimuki Fellowship" with its city and state
      Then the church page is created with me as its admin
      And I am a member of it

  Rule: A shared post stays hidden until the visitor joins

    Scenario: Opening a shared link while signed out shows a sign-up page
      Given someone shared a post with the link "#p.<postId>.marcust"
      When I open that link while signed out
      Then I see that Marcus shared a post with me
      And the post itself is hidden
      And I can choose "Sign up" or "Log in"

    Scenario: Joining from a shared link opens the shared post
      Given I opened a shared post link while signed out
      When I join
      Then the shared post opens inside the app

    Scenario: Older shared links still work
      When I open a link in the older form "#/p/<postId>?from=marcust"
      Then it is treated the same as the newer "#p.<postId>.marcust" form

  Rule: The front page shows how to reach Kingdom Connect

    Scenario: The support email is shown on the front page
      Then I see "Questions? Write to info@kingdomconnectapp.io"
