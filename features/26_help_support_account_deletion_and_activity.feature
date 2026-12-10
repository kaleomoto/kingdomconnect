@safety @app-store @support
Feature: Help & Support, deleting an account, and Activity notifications
  As a member
  I want to reach the Kingdom Connect team, delete my account if I choose, and see what happened to me
  So that I'm never stuck, I stay in control of my data, and I don't miss anything

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Members can contact Kingdom Connect from the app

    Scenario: Opening Help & Support
      When I tap "Help & Support" in Me
      Then I see the address "info@kingdomconnectapp.io" with a "Copy" button
      And a form to send the team a message
      And a reminder to call 911 in the US if someone is in immediate danger

    Scenario: Copying the support address
      When I tap "Copy" next to the support address
      Then the address is copied and the button reads "Copied ✓"

    Scenario Outline: Sending the team a message
      When I pick "<topic>" and write "My TRUgv didn't arrive after I bought it."
      And I tap "Send message"
      Then I see "✅ Sent. The Kingdom Connect team will reply right here in the app — you'll see it under 🔔 and in Connect."

      Examples:
        | topic                   |
        | Account & sign-in       |
        | Safety concern          |
        | Wallet & TRUcoin        |
        | Churches & businesses   |
        | Something isn't working |
        | Other                   |

    Scenario: A topic and at least 5 characters are needed
      Given I haven't picked a topic
      Then the button reads "Pick what it's about" and doesn't send

    Scenario: The team replies in the app
      Given I sent a support message about "Wallet & TRUcoin"
      When an admin replies "It's there now."
      Then I get a notice from Kingdom Connect support in Connect and under 🔔
      And the admin sees the message marked answered

    Scenario: Admins close handled messages
      Given I am a Kingdom Connect admin
      When I tap "Mark handled" on a support message
      Then it shows as closed

  Rule: Members can delete their account from inside the app

    Scenario Outline: Where to find it
      When I open <place>
      Then I can tap "Delete account…"

      Examples:
        | place                 |
        | Help & Support        |
        | the bottom of Edit profile |

    Scenario: The delete screen says exactly what goes
      When I open "Delete account"
      Then I see that it permanently deletes my profile, @kaleotest.tru and picture, my posts, comments, replies, prayer requests and testimonials, my messages and chats, my Supporters and Supporting lists and loves, and my ProjectPool timers and Proof of Act history

    Scenario: A married member is told the marriage link goes too
      Given I'm linked as married
      When I open "Delete account"
      Then the list includes my marriage link

    Scenario: Money still in the wallet is called out
      Given I have 300 TRUgv and 50 TRUcys
      When I open "Delete account"
      Then I see "💰 Your wallet still holds 300 TRUgv · 50 TRUcys." with advice to send them to someone first

    Scenario: Pages that would lose their only admin are called out
      Given I am an admin of "Kaimuki Fellowship"
      When I open "Delete account"
      Then I'm told to add another admin first so it isn't left without one

    Scenario Outline: Typing my username confirms
      When I type "<typed>" in "Type your username to confirm"
      Then "Delete my account" is <state>

      Examples:
        | typed          | state    |
        | kaleo          | disabled |
        | kaleotest      | enabled  |
        | @kaleotest.tru | enabled  |
        | KALEOTEST      | enabled  |

    Scenario: Deleting the account
      When I confirm with my username and tap "Delete my account"
      Then I'm signed out and back on the front page
      And I see "✓ Your account was deleted. Your profile, posts, comments, messages and wallet have been removed."
      And my username is free for someone else

    # The prototype starts the app over. The real server must delete all of the member's data and sign them out
    # on every device, keeping only records the law requires (money transfers), as the privacy policy will say.
    @prototype-differs
    Scenario: The server deletes everything except records the law requires
      When I delete my account
      Then the server deletes my profile, posts, comments, replies, messages, prayer requests, testimonials, supports, loves, marriage link and timers
      And I'm signed out on every device
      And only legally required money records are kept

  Rule: Activity collects everything that happens to me

    Scenario Outline: Kinds of notification
      When <event>
      Then Activity shows "<text>" and tapping it opens <target>

      Examples:
        | event                                     | text                          | target            |
        | Marcus comments on my post                | commented on your post        | the post          |
        | Rachel replies to my comment              | replied to your comment       | the post          |
        | Rachel tags me                            | tagged you                    | where I was tagged|
        | my witness verifies my claim              | verified your Proof of Act    | my claim ledger   |
        | my church goes live                       | is live now                   | the church page   |
        | my spouse confirms our marriage link      | confirmed your marriage link  | my profile        |
        | my targeted campaign finishes             | Your targeted campaign finished | its results     |

    Scenario: Activity is grouped by when
      When I open "🔔 Activity"
      Then items are grouped under "Today", "This week" and "Earlier"

    Scenario: Filtering Activity
      When I filter Activity by a kind
      Then I only see that kind
      And an empty filter says "Nothing in this filter yet"

    Scenario: Notices from the review team also arrive in Activity
      When Kingdom Connect sends me a notice in Connect
      Then Activity shows it with a 🛡
