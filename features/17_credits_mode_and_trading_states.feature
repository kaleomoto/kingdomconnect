@money @compliance @credits-mode
Feature: Credits mode and trading by state
  As Kingdom Connect
  I want selling, the Market and the Chain open only to ID-verified members in states that allow it
  So that everyone else uses TRUcoin as closed-loop credits and we stay within money-transmission law

  Selling tokens for dollars, the peer Market, live prices and the Chain explorer are the "crypto"
  side of Kingdom Connect. Everyone else gets credits mode: buy TRUgac (up to $2,000 a day), love,
  boost, give, send to members and earn TRUt through Proof of Act — but nothing can be sold,
  cashed out or traded.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And trading is open in Montana and Hawaii

  Rule: Trading opens only for verified members in an open state

    Scenario Outline: Who can trade
      Given my ID check result is <kyc>
      Then trading is <access>

      Examples:
        | kyc                              | access |
        | not done                         | off    |
        | verified, United States, Hawaii  | on     |
        | verified, United States, Montana | on     |
        | verified, United States, Texas   | off    |
        | verified, Canada, Ontario        | off    |

    Scenario: Unverified members are told what they can do and how to open trading
      Given I haven't verified my ID
      Then I see "You can buy TRUgac (up to $2,000 a day), love, boost, give, send to members and earn TRUt. Selling for dollars, the Market and the Chain open once you verify your ID, in states that allow it (now Montana and Hawaii)."

    Scenario: A verified member in a closed state
      Given my verified ID is from Texas
      Then I see "Trading isn't open in Texas yet, so your tokens work as in-app credits: buy TRUgac (up to $2,000 a day), love, boost, give, send to members and earn TRUt. They can't be sold, cashed out or traded."

    Scenario: A verified member outside the United States
      Given my verified ID is from Canada
      Then I'm told trading isn't offered in Canada yet

    Scenario Outline: Credits mode replaces the Market and the Chain
      Given I am in credits mode because I <reason>
      When I open the <feature>
      Then I see "<message>"

      Examples:
        | reason                  | feature | message                                  |
        | haven't verified my ID  | Market  | Verify your ID to see the Market         |
        | live in Texas           | Chain   | The Chain isn't available in Texas yet   |

    Scenario: Credits mode keeps purchases under $2,000 a day
      Given I am in credits mode
      When I buy TRUgac
      Then I can buy at most $2,000 a day

    Scenario: Credits mode still proves the ledger
      Given I am in credits mode
      When I open my wallet
      Then I can still check the ledger proof

  Rule: The ID check reads the member's state from their ID

    Scenario: Verifying my ID
      When I tap "Verify ID"
      And I give my legal name as on my ID, my country and my state
      And I confirm "I'm 18 or older and this is the address on my ID"
      Then my ID is verified with that state
      And trading opens if that state is on the list

    Scenario: Moving states
      Given my ID was verified in Texas
      When I move to Hawaii and choose "Moved? Verify again"
      Then I can verify again with my new state

    Scenario: Kingdom Connect never stores the ID number
      When I verify my ID
      Then only the result is kept: verified, legal name, country, state, when and which provider
      And never the ID number

    # The prototype's form stands in for a licensed ID check like Stripe Identity or Persona. In production
    # the provider reads the state from the ID document itself; the member never types it.
    @prototype-simulation
    Scenario: In production the provider reads the state from the ID
      When I verify my ID with the real provider
      Then my state comes from the ID document, not from what I type

  Rule: Admins switch states on and off

    Scenario: Opening trading in a new state
      Given I am a Kingdom Connect admin
      When I switch on Texas under "Admin → Trading by state"
      Then verified members in Texas can trade

    Scenario: Closing every state
      Given I am a Kingdom Connect admin
      When I switch off every state
      Then I see "No states — everyone is in credits mode."

    Scenario: A closed state stops trading even on an old screen
      Given Texas was just switched off
      When a Texas member taps a Market button on a screen that was already open
      Then they see "🔒 Trading isn't available in Texas"
