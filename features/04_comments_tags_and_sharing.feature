@community @comments
Feature: Comments, @tags and sharing posts
  As a member
  I want to talk under posts, tag people and pass posts along
  So that the right people see what's needed and can respond

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And I have 500 TRUgv in my wallet

  Rule: Members comment and reply under posts

    Scenario: Writing a comment
      When I comment "Praying for you!" on Marcus's post
      Then my comment appears under the post with my name and picture

    Scenario: Replying to a comment
      Given Rachel commented on Marcus's post
      When I reply "Me too" to Rachel's comment
      Then my reply appears under Rachel's comment

    Scenario: Deleting my own comment
      Given I commented on a post
      When I delete my comment
      Then it disappears from the post

    Scenario: The Post button stays off while a comment has a filtered word
      When I type a comment containing "fuuuck"
      Then I see a note asking me to reword it
      And the comment's "Post" button is disabled
      And pressing Enter doesn't post it

  Rule: Comments can be sent TRUgv, like loves

    Scenario: Sending TRUgv to the writer of a comment
      Given Rachel commented on a post
      When I send 5 TRUgv to Rachel's comment
      Then 5 TRUgv moves from my wallet to Rachel's
      And I become one of Rachel's supporters
      And I see "💛 Sent 5 TRUgv to Rachel!"

    Scenario: Sending TRUgv to a reply
      Given DeShawn replied to a comment
      When I send 3 TRUgv to DeShawn's reply
      Then 3 TRUgv moves from my wallet to DeShawn's

    Scenario: I can't send TRUgv to my own comment
      Given I wrote a comment
      When I try to send TRUgv to it
      Then I see "Can't send TRUgv to your own comment"

  Rule: Admins can comment as their church or business

    Scenario: Commenting as a church
      Given I am an admin of "Grace Community Church"
      And I chose "Grace Community Church" in the header's paying and commenting picker
      When I comment on a post
      Then the comment shows as written by "Grace Community Church"
      And Kingdom Connect still records that I wrote it

    Scenario: TRUgv sent to a church's comment goes to the church
      Given "Grace Community Church" commented on a post
      When I send 10 TRUgv to that comment
      Then 10 TRUgv goes into the church's wallet

  Rule: Anyone with a .tru name can be tagged

    Scenario: Typing @ suggests accounts
      When I type "@mar" in a comment
      Then I see suggestions that include Marcus T. "@marcust.tru"

    Scenario: People I support and talk with come first
      Given I support Rachel and have a chat with her
      And I don't know Rachael K.
      When I type "@rach"
      Then Rachel is suggested before Rachael K.

    Scenario: An exact username match always leads
      When I type "@marcust"
      Then "@marcust.tru" is the first suggestion

    Scenario Outline: Picking a suggestion with the keyboard
      Given suggestions are showing
      When I press "<key>"
      Then <result>

      Examples:
        | key    | result                                 |
        | ↓      | the next suggestion is highlighted     |
        | Enter  | the highlighted account is tagged      |
        | Tab    | the highlighted account is tagged      |
        | Esc    | the suggestions close                  |

    Scenario: Tags work in posts, comments, replies and Connect messages
      When I tag "@marcust.tru" in a post, a comment, a reply and a message
      Then each tag links to Marcus's profile

    Scenario: A tag without ".tru" still links
      When I write "thanks @marcust"
      Then "@marcust" links to Marcus's profile

    Scenario: Email addresses are not tags
      When I write "email me at kaleo@example.com"
      Then nothing in it becomes a tag

    Scenario: A tag always points at the current owner of the username
      Given a post tagged "@gracecomm.tru"
      When that username moves to a different account
      Then the tag links to the new owner

    Scenario: Unknown, deleted or blocked accounts stay plain text
      Given I blocked Marcus
      When I read a comment that tags "@marcust.tru"
      Then "@marcust.tru" is shown as plain text, not a link

    Scenario: Being tagged sends a notification
      When Rachel tags me in a comment
      Then I get a "tagged you" notification that opens the post

  Rule: Posts can be shared inside Kingdom Connect or anywhere else

    Scenario: Sharing to people I'm connected with or support
      When I share Marcus's post with Rachel and DeShawn with the note "Can anyone help?"
      Then the post arrives as a card in my Connect chat with each of them
      And the note arrives with it

    Scenario: Sharing into a group chat
      Given I'm in the group chat "Youth leaders"
      When I share a post to "Youth leaders"
      Then the post card arrives once, in the group chat

    Scenario: Sharing to a chatgroup
      Given I made a chatgroup called "Prayer team" with 4 people
      When I share a post to "Prayer team"
      Then each person gets it in their own chat with me

    Scenario: Copying a link for anywhere else
      When I copy the link to Marcus's post
      Then the link looks like "<app address>#p.<postId>.kaleotest"

    Scenario Outline: Sharing to other apps
      When I choose "<app>" in the share sheet
      Then that app opens with the post's link ready to send

      Examples:
        | app      |
        | Messages |
        | WhatsApp |
        | Email    |
        | Facebook |
        | X        |
        | Telegram |

    Scenario: A signed-in person opening a shared link goes straight to the post
      Given I am signed in
      When I open a shared post link
      Then the post opens inside the app

    Scenario: A share note can't contain a filtered word
      When I add a share note with a filtered word
      Then the share button is disabled
