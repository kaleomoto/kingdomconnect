@community @profiles
Feature: Profiles, Supporters and Supporting
  As a member
  I want a profile that shows who I am and who stands with me
  So that people in my community know me and can help or be helped

  Kingdom Connect always says "Supporters" and "Supporting", never "followers" or "following".

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: A profile shows a person at a glance

    Scenario: Someone else's profile
      When I open Marcus's profile
      Then I see his photo, his Posts, Supporters and Supporting counts
      And his name, "@marcust.tru", his church and place, and his bio
      And the buttons "Connect" and "Send money"
      And the sections Posts, Offers, Needs and Testimonials

    Scenario: My own profile
      When I open my own profile
      Then I see the buttons "Edit profile" and "New post"
      And a summary of my wallet

    Scenario Outline: Visitors can act on someone's offers and needs
      Given Marcus lists "<item>" as one of his <list>
      When I open his <list> section
      Then the "<item>" row offers the action "<action>"

      Examples:
        | list   | item         | action     |
        | needs  | home repair  | I can help |
        | offers | car rides    | Request    |

  Rule: Members edit their own profile

    Scenario: Saving profile changes
      When I open "Edit profile"
      And I change my name, username, bio, job title, website, churches, city, state, country and time zone
      And I tap "Save Profile"
      Then my profile shows the new details

    Scenario: A member can list up to 10 churches
      When I add churches in Edit profile
      Then I can fill at most 10 church slots

    Scenario: Saving is blocked while any field has a filtered word
      When I put a filtered word in my bio
      Then I see a note asking me to reword it
      And "Save Profile" is disabled

    Scenario: A new username must still be available
      When I change my username to one another account uses
      Then "Save Profile" is disabled

    Scenario: A profile photo is cropped to a centered square
      When I upload a rectangular photo
      Then it is cropped to a centered square
      And it appears on my profile, my posts and my churches' member lists

    Scenario: My time zone comes from my profile, not my device
      Given my time zone setting is "auto"
      When my profile says I live in Honolulu, HI
      Then other people see my message times in Hawaii time
      And travelling with my phone doesn't change what they see

  Rule: Sending a love makes you a supporter

    Scenario: Loving a post adds me to the author's Supporters
      When I send a love to one of Marcus's posts
      Then I appear in Marcus's Supporters list
      And Marcus appears in my Supporting list

    Scenario: The same works for churches and businesses
      When I send a love to a post by "Grace Community Church"
      Then I appear in the church's Supporters list

    Scenario: Only the supporter can stop supporting
      Given I support Marcus
      When I stop supporting Marcus
      Then I no longer appear in his Supporters list
      But Marcus has no way to remove me himself

    Scenario: Supporting is always worked out from Supporters
      Given I appear in the Supporters of 3 accounts
      Then my Supporting list shows exactly those 3 accounts

  Rule: Members can feature up to 100 accounts in numbered slots

    Scenario: Pinning an account into a slot moves the others down
      Given I have pinned accounts in slots 1 to 4 of my Supporting list
      When I pin Rachel into slot 3
      Then Rachel is in slot 3
      And the accounts that were in slots 3 and 4 move to slots 4 and 5

    Scenario: The same pinning works for my Supporters list
      When I pin one of my supporters into slot 1
      Then they show first in my featured Supporters

    Scenario: A pin disappears when I stop supporting that account
      Given I pinned Marcus in my Supporting list
      When I stop supporting Marcus
      Then Marcus drops out of my pins

    Scenario: No more than 100 accounts can be pinned
      Given I have pinned 100 accounts
      Then I can't pin another one

  Rule: A profile's more-options menu

    Scenario: On someone else's profile
      When I open the "More options" menu on Marcus's profile
      Then I can block him
      And I can choose "🚩 Report time or money fraud"

    Scenario: On my own profile
      When I open the "More options" menu on my own profile
      Then I see "🚫 Blocked accounts" with how many I've blocked
