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

    Scenario: The password has to be typed twice, the same both times
      Given I filled in the form to join
      When I type a different password in "Confirm password"
      Then I see "Passwords don’t match."
      And I can't join
      When I type the same password in "Confirm password"
      Then the "Join the Community →" button is enabled
      And joining signs me in

    Scenario: The server turns away passwords that don't match
      When someone sends the join form with two different passwords
      Then no account is made
      And they see "Passwords don’t match. Type the same password in both boxes."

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

  Rule: People can join and sign in with Google or Apple
    Kingdom Connect never sees a Google or Apple password. Google or Apple confirms who the person
    is, and Kingdom Connect checks that the confirmation really came from them, for this app, before
    trusting it. An account found by email is never taken over: it has to connect Google or Apple
    itself, after signing in.

    Scenario: Joining with Google
      When I choose "Continue with Google" and Google confirms I'm "Leilani Kahale" at "leilani@gmail.com"
      Then I'm asked to choose my name and .tru username, with "Leilani Kahale" and "leilanikahale" suggested
      When I finish joining
      Then I'm signed in as @leilanikahale.tru
      And my account has no password, so I sign in with Google

    Scenario: Joining with Apple, with my email hidden
      When I choose "Continue with Apple" and Apple confirms I'm "Leilani Kahale" with a private relay email
      Then I'm asked to choose my name and .tru username, with "Leilani Kahale" and "leilanikahale" suggested
      When I finish joining
      Then I'm signed in as @leilanikahale.tru
      And my account uses Apple's private relay email

    Scenario: Signing in again
      Given I joined with Google as "leilani@gmail.com"
      When I choose "Continue with Google" and Google confirms it's me again
      Then I'm signed in to the same account, without being asked for a username

    Scenario: Apple shares my name only the first time
      Given I joined with Apple
      When I choose "Continue with Apple" again and Apple sends no name
      Then I'm signed in to the same account, without being asked for a username

    Scenario: An email that already has an account isn't taken over
      Given a member joined with a password using "leilani@gmail.com"
      When I choose "Continue with Google" and Google confirms I'm "Leilani Kahale" at "leilani@gmail.com"
      Then I'm not signed in
      And I see "An account already uses leilani@gmail.com. Sign in with your password, then connect Google on your Account page."

    Scenario: Connecting Google to my account
      Given I joined with a password using "leilani@gmail.com"
      When I connect Google on my Account page and Google confirms I'm "Leilani Kahale" at "leilani@gmail.com"
      Then my Account page shows Google as connected
      And I can sign in with Google or with my password

    Scenario: A Google account connected to another member can't be connected again
      Given another member connected Google as "leilani@gmail.com"
      And I joined with a password using "kaleo@example.com"
      When I connect Google on my Account page and Google confirms it's that same Google account
      Then I see "That Google account is already connected to another member."

    Scenario: A reply that doesn't match the sign-in we started is refused
      When a Google sign-in reply arrives with a state that doesn't match the one we sent
      Then I'm not signed in
      And I see "That sign-in didn't work. Please try again."

    Scenario Outline: An identity token that isn't from Google for this app is refused
      When Google's reply carries an identity token <problem>
      Then I'm not signed in
      And I see "That sign-in didn't work. Please try again."

      Examples:
        | problem                     |
        | signed by someone else      |
        | issued for another app      |
        | that has expired            |
        | for a different sign-in     |

    Scenario: Cancelling at Google
      When I choose "Continue with Google" and then cancel at Google
      Then I'm back on the sign-in page and not signed in

  Rule: The front page shows how to reach Kingdom Connect

    Scenario: The support email is shown on the front page
      Then I see "Questions? Write to info@kingdomconnectapp.io"
