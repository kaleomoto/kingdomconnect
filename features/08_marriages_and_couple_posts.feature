@community @marriage
Feature: Married couples — linked profiles, couple Connect and posts from the marriage
  As a married member
  I want to link my profile with my spouse's
  So that people can reach us together and we can post as a couple

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Both spouses must agree to be linked

    Scenario: Requesting a marriage link
      When I open my marriage settings and search for my spouse "Leilani K."
      And I choose "I'M THE" "Husband"
      And I tap "💍 Send request to Leilani"
      Then I see "💍 Request sent to Leilani"
      And my profile says "Waiting for them to confirm"

    Scenario: The other person confirms
      Given I sent Leilani a marriage request
      When Leilani confirms
      Then we are linked as married
      And I see "💍 Leilani confirmed. You're linked as married"

    Scenario: Receiving a request
      Given Leilani sent me a marriage request
      Then I see that she "Wants to link with you"
      And I can "Confirm" or "Decline"

    Scenario: Cancelling my own request
      Given I sent a marriage request
      When I tap "Cancel request"
      Then no link is made

    Scenario: Someone already linked can't be requested
      Given Marcus is already linked to Rachel
      When I try to send Marcus a marriage request
      Then I see "Marcus T. is already linked to a spouse"

    Scenario: Someone I blocked can't be requested
      Given I blocked Leilani
      When I try to send her a marriage request
      Then I see "You've blocked this person — unblock them first"

    Scenario: Unlinking a marriage
      Given Leilani and I are linked
      When I tap "Unlink marriage" and confirm
      Then our profiles are no longer linked

  Rule: A couple can have their Connect buttons message them both

    Background:
      Given Marcus and Rachel are linked as married, with Marcus as the husband

    Scenario: Turning on couple Connect turns the button deep pink
      When they turn on "Have the Connect button message our marriage"
      Then the "Connect" button on both of their profiles is deep pink

    Scenario: Couple Connect starts one group chat with both, husband first
      Given they turned on couple Connect
      When I tap "Connect" on Rachel's profile
      Then a group chat named "Marcus & Rachel" opens with both of them

    Scenario: Both profiles open the same couple chat
      Given I already have the "Marcus & Rachel" chat
      When I tap "Connect" on Marcus's profile
      Then the same "Marcus & Rachel" chat opens, not a new one

    Scenario: Without couple Connect, Connect opens a normal 1:1 chat
      Given they turned couple Connect off
      When I tap "Connect" on Rachel's profile
      Then my 1:1 chat with Rachel opens

    Scenario: Couple Connect never brings in a spouse I blocked
      Given they turned on couple Connect
      And I blocked Rachel
      When I tap "Connect" on Marcus's profile
      Then my 1:1 chat with Marcus opens

  Rule: A married member can post from the marriage

    Background:
      Given I am Marcus, linked as the husband to Rachel

    Scenario: A post from the marriage is signed as the couple
      When I create a post as our marriage
      Then the post is signed "Marcus & Rachel T."
      And it shows both our pictures overlapping, mine in front on the left
      And it appears on both of our profiles

    Scenario: The couple's name opens the husband's profile first
      Given Rachel posted from our marriage
      When someone taps the couple's name on that post
      Then my profile opens

    Scenario: Each picture opens that spouse's profile
      When someone taps Rachel's picture on a couple post
      Then Rachel's profile opens

    Scenario: Loves and money go to the spouse who posted
      Given Rachel posted from our marriage
      When someone sends a love of 20 TRUgv to that post
      Then the 20 TRUgv goes to Rachel's wallet
      And the sender becomes Rachel's supporter
