@safety @moderation @app-store
Feature: Reporting posts, comments and messages, and moderating them
  As a member
  I want to report anything harmful
  So that Kingdom Connect admins and moderators can review it quickly and remove it

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Members report posts, comments, replies and messages

    Scenario Outline: Report reasons
      When I report something
      Then I can choose "<reason>"

      Examples:
        | reason                              |
        | Spam or advertising                 |
        | Harassment or bullying              |
        | False or misleading information     |
        | Inappropriate or offensive content  |
        | Hate speech or discrimination       |
        | Violence or threats                 |
        | Scam or fraud                       |
        | Copyright violation                 |
        | Self-harm or dangerous content      |
        | Other                               |

    Scenario: Reporting a post
      When I report Marcus's post for "Spam or advertising" with optional details
      And I tap "Submit Report"
      Then the report goes to the review queue

    Scenario: Reporting a comment
      Given Rachel commented on a post
      When I tap "report" on her comment
      Then I see "Report Comment" with her comment quoted
      When I choose "Harassment or bullying" and tap "Submit Report"
      Then I see "Thank you — our team will review this comment."

    Scenario: Reporting a reply
      When I tap "report" on a reply
      Then I see "Report Reply" with the reply quoted

    Scenario: Reporting a message
      Given Marcus sent me a message
      When I tap "Report" under his message
      Then I see "Report Message" with his message quoted
      And I'm told "Kingdom Connect moderators will see this message and who sent it. They don't see the rest of your chat."

    Scenario: My own comments and messages have no report link
      Then my own comments, replies and messages show no report link

    Scenario: A report can quote abusive words
      When I add details that quote what was said to me
      Then the report isn't blocked by the word filter

  Rule: Admins and moderators work the report queue

    Background:
      Given I am a Kingdom Connect admin

    Scenario: The queue shows what was reported
      Given there are pending reports on a post, a comment and a message
      When I open "🛡 Admin"
      Then each report shows its kind, who reported it and when, the reason, the details and a preview

    Scenario Outline: Removing what was reported
      Given there is a pending report on a <kind>
      When I tap "Remove <button>"
      Then the <kind> is removed
      And I see "<message>"

      Examples:
        | kind    | button  | message                     |
        | post    | Post    | 🛡 Reported post removed    |
        | comment | Comment | 🛡 Reported comment removed |
        | reply   | Reply   | 🛡 Reported reply removed   |
        | message | Message | 🛡 Reported message removed |

    Scenario: A removed comment takes its replies with it
      Given a reported comment has 3 replies
      When I remove the comment
      Then its replies are removed too

    Scenario: A removed message leaves a note in the chat
      When I remove a reported message
      Then everyone in that chat sees "🛡 A message was removed by Kingdom Connect moderators" where it was

    Scenario: Every report about the same thing closes together
      Given 3 people reported the same comment
      When I remove the comment
      Then all 3 reports are marked removed

    Scenario: Reports on a post and on its comments are separate
      Given a post and one of its comments are both reported
      When I remove the comment
      Then the report on the post stays pending

    Scenario: Dismissing a report
      When I dismiss a report
      Then it moves to "Reviewed" as dismissed and nothing is removed

    Scenario: Reviewed reports show who decided
      Given I removed a reported post
      When I open "Reviewed"
      Then the report shows "Removed by Kaleo Test (admin)"

    Scenario: A report can only be handled once
      Given a report was already handled
      When someone tries to handle it again
      Then they see "That report was already handled"

  Rule: Admins appoint moderators who only work the report queue

    Scenario: Appointing a moderator
      Given I am a Kingdom Connect admin
      When I appoint Rachel as a moderator
      Then I see "🛡 Rachel T. is now a Kingdom Connect moderator"
      And Rachel is told "🛡 You're now a Kingdom Connect moderator. Open Me → Admin to review reported posts, comments and messages."

    Scenario: What a moderator sees
      Given I am a Kingdom Connect moderator
      When I open "🛡 Admin"
      Then I see only the report queue and its history
      And I can remove reported posts, comments and messages or dismiss reports, and nothing else

    Scenario: Moderators can only remove things someone reported
      Given I am a Kingdom Connect moderator
      Then I have no way to remove a post nobody reported

    Scenario: A moderator's removals are counted and labeled
      Given I am a Kingdom Connect moderator
      When I remove a reported post
      Then the report shows "Removed by Kaleo Test (moderator)"
      And my count of removals goes up by 1

    Scenario: Removing a moderator
      Given Rachel is a moderator
      When I remove her as a moderator
      Then Rachel is told "🛡 You're no longer a Kingdom Connect moderator."
      And she no longer sees "🛡 Admin"
