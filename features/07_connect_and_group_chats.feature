@community @connect
Feature: Connect — messages, group chats and chatgroups
  As a member
  I want to message people one to one, in group chats, or a whole list of people at once
  So that I can coordinate help, prayer and community life

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Conversations start from a profile, a search or "New message"

    Scenario: Starting a chat from someone's profile
      When I tap "Connect" on Marcus's profile
      Then my chat with Marcus opens
      And an empty chat says "Say hi to Marcus!"

    Scenario: Finding someone by username
      When I search Connect for "marcust"
      Then I can message Marcus T. "@marcust.tru"

    Scenario: Churches and businesses can be messaged too
      When I message "Grace Community Church"
      Then the chat shows a "CHURCH" tag

    Scenario: Picking one person in "New message" opens a 1:1 chat
      When I choose one person in "New message"
      Then a chat with just that person opens

  Rule: Every message shows the sender's and the receiver's local time

    Scenario: Different time zones show both clocks, sender first
      Given I'm in Honolulu and Marcus is in Los Angeles
      When I send Marcus a message at 10:00 AM my time
      Then the message shows "10:00 AM > 12:00 PM"

    Scenario: The same time zone shows one time
      Given Rachel and I are both in Honolulu
      When I send Rachel a message at 10:00 AM
      Then the message shows "10:00 AM"

    Scenario: Someone whose profile has no location shows one time
      Given Aiko's profile doesn't say where she lives
      Then my messages to Aiko show only one time

  Rule: Reply rate shows how reliably someone answers

    Scenario Outline: The badge color follows the reply rate
      Given a member's reply rate is <rate>
      Then their reply-rate badge is <color>

      Examples:
        | rate | color  |
        | 85%  | green  |
        | 70%  | green  |
        | 55%  | yellow |
        | 39%  | red    |

    # As the prototype works it out (decided): answered ÷ (answered + waiting over 24 hours). The 2 still
    # inside their first 24 hours don't count yet, so 7 of 8.
    Scenario: How reply rate is worked out
      Given 10 people started conversations with Marcus
      And he answered 7 of them
      And 1 more has waited over 24 hours without an answer
      Then his reply rate is 88%

    Scenario: Nobody has messaged you yet
      Given nobody has started a conversation with me
      Then my reply rate is 100%

  Rule: Picking two or more people makes a group chat

    Scenario: Starting a group chat
      When I choose Aiko, DeShawn and Priya in "New message"
      And I name the group "Youth leaders"
      Then a group chat "Youth leaders" with the four of us opens
      And the chat notes "You started “Youth leaders” with Aiko, DeShawn and Priya"

    Scenario Outline: A group without a name is called after its people
      When I start a group chat with <people> and no name
      Then the group is called "<name>"

      Examples:
        | people                              | name                       |
        | Aiko, DeShawn and Priya             | Aiko, DeShawn & Priya      |
        | Aiko, DeShawn, Priya, Sam and Lena  | Aiko, DeShawn & 3 others   |

    Scenario: A group holds at most 50 people besides me
      When I start a group chat with 60 people
      Then only the first 50 are added

    Scenario: Group names are 40 characters at most
      When I type a 60-character group name
      Then only the first 40 characters are kept

    Scenario: A group name can't contain a filtered word
      When I name a group with a filtered word
      Then the group isn't created

    Scenario: A message in a group chat goes to everyone in it
      When I send "Meeting moved to 7" in "Youth leaders"
      Then everyone in the group sees it

    Scenario: Renaming a group
      When I rename "Youth leaders" to "Youth team" in "Group info"
      Then the group is called "Youth team"
      And the chat notes "You named the group “Youth team”"

  Rule: Anyone can leave a group chat

    Scenario: Leaving a group
      When I choose "Leave group" in "Youth leaders"
      Then I see "🚪 You left “Youth leaders”"
      And the chat notes "You left the group" and shows "YOU LEFT THIS GROUP"
      And I can still read what was said before, but can't send

    Scenario: Clearing an old group out of my chats
      Given I left "Youth leaders"
      When I remove it from my chats
      Then I see "🗑 Removed from your chats"
      And it no longer appears in my chat list

  Rule: Chats can be organized into Favorites and chatgroups

    Scenario: Adding a chat to Favorites
      When I choose "☆ Add to Favorites" from a chat's options
      Then the chat appears under "Favorites"

    Scenario: Favorites is the first chatgroup, longest chats first
      Given my chats with Aiko, DeShawn and Priya are in Favorites
      And DeShawn's chat has the most messages, then Priya's, then Aiko's
      When I open Connect
      Then "Favorites" is the first chatgroup, already open, marked "longest first"
      And it lists DeShawn, Priya and Aiko in that order
      And my other chatgroups are closed and marked "newest first"

    Scenario: Creating a chatgroup
      When I move my chats with Aiko and DeShawn into a new chatgroup "Prayer team"
      Then "Prayer team" appears under "CHATGROUPS" with both chats

    Scenario: Messaging a whole chatgroup
      When I use "Message everyone in Prayer team" to send "Pray at 8 tonight"
      Then Aiko and DeShawn each get it in their own chat with me

    Scenario: A group chat inside a chatgroup gets a chatgroup message once
      Given the chatgroup "Prayer team" contains the group chat "Youth leaders"
      When I message everyone in "Prayer team"
      Then "Youth leaders" gets the message once, in the group

    Scenario: Renaming and deleting chatgroups
      When I rename the chatgroup "Prayer team" to "Intercessors"
      Then it is called "Intercessors"
      When I delete the chatgroup
      Then its chats go back to "ALL CHATS"

  Rule: Notices from Kingdom Connect arrive in their own chat

    Scenario: A notice from the review team
      When Kingdom Connect sends me a notice
      Then it arrives in a chat from "Kingdom Connect Admin"

  Rule: Messages can't carry filtered words

    Scenario: The send button stays off
      When I type a message containing a filtered word
      Then I see a note asking me to reword it
      And "Send message" is disabled
      And pressing Enter doesn't send it

  @prototype-simulation
  Rule: In the prototype, other members answer automatically

    Scenario: A 1:1 chat gets a reply
      When I send Marcus a message
      Then Marcus replies a moment later

    Scenario: A group chat gets one or two replies
      When I send a message in a group chat
      Then one or two members answer a moment apart
