@money @jubilee @wallets
Feature: The Jubilee Supply, the TRUtyu-to-TRUcys exchange and separate wallets
  As a member
  I want to turn TRUt I've earned into TRUc and keep savings in separate, password-protected wallets
  So that my time becomes lasting value and I control where my coins sit

  The Jubilee Supply is Kingdom Connect's genesis wallet. It starts with 7,000,000 TRUc
  (pre-minted and unlocked), receives the TRUtyu people exchange, collects every ad charge,
  and pays viewers their share of ad charges.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: TRUtyu exchanges for TRUcys one for one through the Jubilee Supply

    Scenario: Exchanging TRUtyu for TRUcys
      Given I have 600 TRUtyu
      When I send 500 TRUtyu to the Jubilee Supply in the exchange
      Then I have 100 TRUtyu and 500 more TRUcys
      And the Jubilee Supply holds 500 more TRUtyu
      And my history shows "🏦 Sent to Jubilee Supply" and "🪙 Received TRUcys"
      And the exchange is recorded on the chain

    Scenario: Exchanging always uses my personal wallet
      Given I'm paying from a church wallet in the header
      When I exchange TRUtyu for TRUcys
      Then the TRUtyu comes from my personal wallet and the TRUcys goes back to it

    Scenario: The exchange shows the TRUc supply
      When I open the exchange
      Then I see "TRUc SUPPLY — 21M CAP" with how much has been minted

    Scenario: Exchanging more than I have
      Given I have 100 TRUtyu
      When I enter 200 TRUtyu
      Then I see "⚠ Insufficient TRUtyu balance"

    Scenario: Exchanging past the TRUc cap mints only what's left
      Given only 300 TRUcys remain under the 21 million TRUc cap
      When I exchange 500 TRUtyu
      Then only 300 TRUcys are minted and only 300 TRUtyu are taken
      And I see "⚠ Supply cap hit — only 300 TRUcys minted (cap reached)"

    Scenario: No exchange once the cap is reached
      Given the 21 million TRUc cap has been reached
      When I try to exchange TRUtyu
      Then I see "⚠ TRUcys supply cap reached — no more can be minted"

  Rule: Members can make separate cold wallets protected by a private key and password

    Scenario: Exporting a new wallet
      When I choose "Export Wallet" and set a password of at least 6 characters
      Then I get a private key to copy
      And I see "Wallet exported!"
      And the new wallet starts with a zero balance

    Scenario Outline: Password rules for a new wallet
      When I set the password "<password>" and confirm it with "<confirm>"
      Then I see "<message>"

      Examples:
        | password | confirm  | message                                |
        | abc      | abc      | Password must be at least 6 characters |
        | secret12 | secret13 | Passwords don't match                  |

    Scenario: The password is never stored as typed
      When I export a wallet with a password
      Then only a hash of the password is kept

    Scenario: Connecting a wallet with its key and password
      Given I exported a wallet earlier
      When I connect it with its private key and password
      Then I see "Wallet Connected!"
      And I can view and use its TRUg, TRUt and TRUc balances without merging them into my own

    Scenario Outline: Wrong details when connecting
      When I try to connect a wallet with <problem>
      Then I see "<message>"

      Examples:
        | problem                 | message                                                    |
        | a key that doesn't exist| Private key not found. Make sure you exported this wallet first. |
        | the wrong password      | Incorrect password.                                        |

    Scenario: Private keys are case-sensitive
      When I enter a correct private key with the wrong capitalization
      Then the wallet isn't found

    Scenario: Funding a connected wallet from my main wallet
      Given I connected a wallet
      When I fund it with 1,000 TRUgv from my main wallet
      Then the connected wallet holds 1,000 more TRUgv

    Scenario: Sending from a connected wallet
      Given my connected wallet holds 1,000 TRUgv
      When I send 200 TRUgv from it to Marcus
      Then Marcus receives 200 TRUgv from that wallet's address

    Scenario: Sending everything back to my main wallet
      When I send all of a connected wallet's balances to my main wallet
      Then its TRUgv, TRUt and TRUc all move into my main wallet

    Scenario: A wallet's private key never appears on the chain
      When a connected wallet sends or receives
      Then the chain shows a short address made from the wallet, never its private key

  Rule: Only connected wallets can be used, and the Jubilee Supply is no exception

    Scenario: Unconnected wallets aren't listed
      Given the Jubilee Supply exists but I haven't connected it
      When I open my wallets or a Send window's "SEND FROM" choices
      Then I only see "My Wallet" and wallets I've connected
      And the Jubilee Supply isn't offered

    Scenario: Sending from the Jubilee Supply needs it to be connected first
      Given I haven't connected the Jubilee Supply
      Then I can't send anything from it

    Scenario: Connecting the Jubilee Supply
      When I connect a wallet with the Jubilee Supply's private key and password
      Then "Jubilee Supply" appears among my connected wallets
      And I can send from it

    Scenario: The storefront escrow wallet can never be connected
      Then the "Storefront Escrow" wallet can't be connected or exported by anyone
