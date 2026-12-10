@money @org-wallets
Feature: Paying and commenting as a church or business
  As an admin or treasurer of a church or business
  I want to choose which wallet pays from the header
  So that I can love, boost, give and comment on behalf of the page I serve

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And I am an admin of "Grace Community Church"

  Rule: The header's wallet picker chooses who pays

    Scenario: The choices
      When I open the wallet picker in the header
      Then I can choose my own wallet or "Grace Community Church"
      And only pages where I'm an admin or treasurer are offered

    Scenario Outline: What the chosen wallet pays for
      Given I chose "Grace Community Church" in the wallet picker
      When I <action>
      Then the TRUcoin comes out of the church's wallet
      And the message says it was paid via the church

      Examples:
        | action                     |
        | love a post                |
        | boost a post               |
        | launch a campaign          |
        | send TRUgv to Marcus       |
        | donate to another church   |
        | back a project             |
        | buy from a storefront      |

    Scenario Outline: Some things always use my personal wallet
      Given I chose "Grace Community Church" in the wallet picker
      When I <action>
      Then my personal wallet is used

      Examples:
        | action                                  |
        | trade on the Market                     |
        | exchange TRUtyu for TRUcys              |
        | earn TRUtyu from ProjectPool            |
        | send from the Wallet page               |

    Scenario: A page can't love its own post
      Given I chose "Grace Community Church" in the wallet picker
      When I try to love a post by "Grace Community Church"
      Then I see "That's Grace Community Church's own post — switch wallets to love it"

    Scenario: Losing my role switches me back to my own wallet
      Given I chose "Grace Community Church" in the wallet picker
      When I'm removed as an admin of the church
      Then the wallet picker goes back to my own wallet

    Scenario: The chosen account also comments
      Given I chose "Grace Community Church" in the wallet picker
      When I comment on a post
      Then the comment is posted as "Grace Community Church"
