@community @match
Feature: MatchConnect — matching what people offer with what others need
  As a member
  I want to list what I offer and what I need
  So that Kingdom Connect shows me the people, churches and businesses I can help or who can help me

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And I live in Honolulu, HI, US

  Rule: Offers and needs come from a shared list of categories

    Scenario: Picking offers and needs
      When I open "WHAT YOU OFFER" and choose "home repair" and "car rides"
      And I open "WHAT YOU NEED" and choose "tax prep"
      And I tap "Done ✓"
      Then my profile lists those offers and needs

    Scenario: Searching the list
      When I search offers for "repair"
      Then I see every listed item containing "repair", grouped by category

    Scenario: Adding a custom item under a category
      When I can't find "ukulele lessons" and add it as a custom offer under Music
      Then "ukulele lessons" is one of my offers

    Scenario Outline: Some practices can't be offered or requested at all
      When I search for "<item>"
      Then "<item>" isn't offered as a choice
      And I can't add it as a custom item

      Examples:
        | item         |
        | yoga         |
        | astrology    |
        | tarot        |
        | palm reading |
        | medium       |
        | séance       |
        | witchcraft   |
        | occult       |

  Rule: A match is scored from how closely offers meet needs

    Scenario Outline: Scoring one offer against one need
      Given someone offers "<offer>"
      And I need "<need>"
      Then that pair scores <points>

      Examples:
        | offer             | need              | points | why                         |
        | tax prep          | tax prep          | 3      | the same item               |
        | accounting        | tax prep          | 1      | the same category (Funding) |
        | car rides         | tax prep          | 0      | unrelated                   |
        | my custom thing   | my custom thing   | 2      | the same custom item        |

    Scenario: A person's score adds up both directions
      Given Marcus offers "tax prep", which I need
      And Marcus needs "home repair", which I offer
      Then Marcus's match score is 6

    Scenario: Best matches come first
      When I open MatchConnect
      Then each group lists people from the highest match score down

  Rule: Matches are grouped by how close people are

    Scenario Outline: Choosing which groups I can be matched in
      When I turn on "<setting>"
      Then I see a "<group>" group of matches

      Examples:
        | setting                                         | group                    |
        | Allow connections within your church            | one group per church     |
        | Allow connections within your city              | City: Honolulu           |
        | Allow connections across your state/province    | my state                 |
        | Allow connections across your country           | my country               |
        | Allow connections across Kingdom Connect        | App Wide                 |

    Scenario: Turning a group off hides me from it too
      Given Marcus lives in Honolulu, HI, US and offers "tax prep", which I need
      When I turn off "Allow connections within your city"
      Then I see "Matching turned off for this group" for City: Honolulu
      And I'm not in Marcus's City: Honolulu group

    Scenario: A city match needs the same city, state and country
      Given a member lives in "Springfield, IL, US"
      And another lives in "Springfield, MO, US"
      Then they are not in each other's city group

    Scenario: App Wide shows the top 20 people with any match
      When I open the "App Wide" group
      Then I see at most 20 matches, all with a score above 0

    Scenario: Churches and businesses join matching once they list offers or needs
      Given "Kaimuki Fellowship" lists the need "home repair"
      Then it appears in my location groups with a "CHURCH" tag

    Scenario: Church groups list people only
      When I open my church's group
      Then only people are listed there, no churches or businesses

    Scenario: Pages I help run are always shown at the top
      Given I am an admin of "Grace Community Church"
      When I open MatchConnect
      Then "Grace Community Church" is shown in its own group at the top, tagged "YOURS"

    Scenario: Blocked accounts are left out
      Given I blocked Marcus
      Then Marcus never appears in my matches

  Rule: A match leads to a conversation

    Scenario: Connecting with a match
      When I tap "CONNECT" on Marcus's match card
      Then my Connect chat with Marcus opens

    Scenario: Connecting with a married couple who share their Connect
      Given Marcus and Rachel are married and turned on couple Connect
      Then Marcus's match card offers "Connect with Marcus and Rachel"
