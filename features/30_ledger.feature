@planned @money @ledger
Feature: The money ledger (not in the prototype yet)
  As Kingdom Connect
  I want every TRUcoin movement kept in a double-entry ledger on the server
  So that balances are always right, can't be spent twice, and can be audited and proven

  Every wallet is an account in the ledger. Money only moves in transactions that take an amount
  out of some wallets and put the same amount into others, so every transaction adds up to zero.
  Nothing in the ledger is ever edited or deleted. File 21 describes the hash chain and the
  fingerprints posted to BNB Smart Chain; this file describes the bookkeeping underneath.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Every wallet is an account in the ledger, one per token

    Scenario Outline: Who has which wallets
      Then <owner> has <wallets>

      Examples:
        | owner             | wallets                                                    |
        | each member       | a TRUg, a TRUt and a TRUc wallet, plus an Earned TRUgv wallet |
        | each church       | a TRUg, a TRUt and a TRUc wallet                           |
        | each business     | a TRUg, a TRUt and a TRUc wallet                           |
        | each group        | a TRUg, a TRUt and a TRUc wallet                           |
        | Kingdom Connect   | the system wallets below                                   |

    Scenario Outline: System wallets
      Then the ledger has the "<wallet>" system wallet, which <purpose>

      Examples:
        | wallet             | purpose                                                              |
        | Jubilee Supply     | starts with 7,000,000 TRUc, collects ad charges and withdrawal network fees, and pays viewer rewards |
        | Storefront Escrow  | holds token payments until the buyer accepts delivery                |
        | Ad Budget Escrow   | holds the unspent part of each boost's budget                        |
        | Mint               | is where newly issued tokens come from, up to each token's cap       |
        | Bridge             | counts the TRUc that have left for outside wallets on BNB Smart Chain, minus those that came back |

  Rule: Money only moves in balanced transactions

    Scenario Outline: What each action writes to the ledger
      When <action>
      Then the ledger takes <amount> out of <from>
      And puts <amount> into <to>

      Examples:
        | action                                        | amount        | from                   | to                       |
        | I love Priya's post with 5 TRUgv              | 5 TRUgv       | my TRUg wallet         | Priya's TRUg wallet      |
        | I buy banana bread for 3,000 TRUgv            | 3,000 TRUgv   | my TRUg wallet         | Storefront Escrow        |
        | I accept delivery of the banana bread         | 3,000 TRUgv   | Storefront Escrow      | Rachel's TRUg wallet     |
        | I boost a post with a 1,000 TRUgv budget      | 1,000 TRUgv   | my TRUg wallet         | Ad Budget Escrow         |
        | someone views my boosted post at a 3 TRUgv bid | 3 TRUgv      | Ad Budget Escrow       | Jubilee Supply           |
        | a verified viewer is rewarded for that view   | 2 TRUgv       | Jubilee Supply         | the viewer's Earned TRUgv wallet |
        | I give 500 TRUgv to a group                   | 500 TRUgv     | my TRUg wallet         | the group's TRUg wallet  |
        | I back a project with 1,000 TRUtyu            | 1,000 TRUtyu  | my TRUt wallet         | the project owner's TRUt wallet |

    Scenario: An exchange balances each token separately
      When I exchange 500 TRUtyu for TRUcys
      Then 500 TRUtyu move from my TRUt wallet to the Jubilee Supply
      And 500 TRUcys move from the Jubilee Supply to my TRUc wallet
      And the TRUt entries add up to zero and the TRUc entries add up to zero

    Scenario: A transaction that doesn't add up is refused
      When the server tries to write a transaction whose entries don't add up to zero
      Then the database refuses the whole transaction

    Scenario: Cancelling a boost returns what's left
      Given my boost has 400 TRUgv of its budget unspent
      When I cancel the boost
      Then 400 TRUgv move from Ad Budget Escrow back to my TRUg wallet

  Rule: Amounts are whole numbers of each token's smallest unit

    Scenario Outline: The unit each token is counted in
      Then <token> amounts are stored as whole numbers of <unit>
      And <example>

      Examples:
        | token | unit   | example                                   |
        | TRUg  | TRUgv  | 1 TRUgac is stored as 1,000,000 TRUgv     |
        | TRUt  | TRUtys | 1 TRUtyu is stored as 1,000,000 TRUtys    |
        | TRUc  | TRUcys | 1 TRUc is stored as 1,000,000,000,000 TRUcys |

    Scenario: Amounts are too large for ordinary 64-bit numbers
      Given the TRUc cap of 21,000,000 TRUc is 21,000,000,000,000,000,000 TRUcys
      And the largest ordinary 64-bit whole number is 9,223,372,036,854,775,807
      Then the database stores amounts as exact whole decimals with no fractions
      And the server and the app pass amounts as text, never as floating-point numbers

    Scenario: TRUcys can't be split
      When a request asks to move 2.5 TRUcys
      Then the server refuses it

  Rule: The ledger only grows

    Scenario: Entries can't be changed or deleted
      When anyone, including an admin, tries to change or delete a ledger entry
      Then the database refuses

    Scenario: Corrections are new transactions
      Given an admin resolves a disputed order in the buyer's favor
      Then a new transaction moves the money from Storefront Escrow back to the buyer
      And it's linked to the order and the original transaction

  Rule: All money moves through one server function

    Scenario: The money function does everything at once or nothing
      When I send 100 TRUgv to Marcus T.
      Then one server function checks that I may spend from my wallet
      And checks that I have at least 100 TRUgv
      And locks both wallets while it writes
      And writes the entries and the new balances together
      And if any step fails, nothing is written

    Scenario: Two sends at the same moment can't overspend
      Given I have 100 TRUgv
      When two requests to send 80 TRUgv reach the server at the same moment
      Then one succeeds and the other is refused
      And I have 20 TRUgv

    Scenario: A repeated request pays once
      Given my send of 100 TRUgv reached the server
      When the app sends the same request again because the network hiccuped
      Then the server recognizes the request's key and doesn't pay again

    Scenario: Member, church, business and group balances never go below zero
      Then the server refuses any transaction that would leave one of those wallets below zero

    Scenario Outline: Who can move a wallet's money
      Then money leaves <wallet> only when <who> asks

      Examples:
        | wallet                    | who                                                       |
        | my wallets                | I                                                         |
        | a church's wallets        | one of the church's admins or treasurers                  |
        | a business's wallets      | one of the business's admins or treasurers                |
        | a group's wallets         | the group's admin                                         |
        | the Jubilee Supply        | an account the Jubilee Supply is connected to             |
        | Storefront Escrow         | the order rules: delivery accepted, a dispute resolved, or 7 days passing |
        | Ad Budget Escrow          | the boost rules: a paid view or a cancelled boost         |
        | Mint                      | the issuing rules, never a person directly                |

  Rule: The ledger proves itself

    Scenario: Each transaction's hash covers everything before it
      Then each transaction stores its own hash and the hash of the transaction before it
      And the hash format is the same one file 21 describes

    Scenario Outline: Nightly checks
      Then every night the server checks that <check>
      And if the check fails, admins are alerted and TRUc withdrawals pause until it's fixed

      Examples:
        | check                                                           |
        | each token's entries add up to zero                             |
        | each balance equals the sum of its wallet's entries             |
        | no token has been issued past its cap                           |
        | Storefront Escrow equals the token orders still open            |
        | Ad Budget Escrow equals the boosts' unspent budgets             |
        | the TRUc issued in the ledger equals TRUc's total supply on BNB Smart Chain |
        | the TRUc in custody on BNB Smart Chain equals the total supply minus the Bridge wallet |
        | the hash chain checks out from the first transaction to the last |

  Rule: Dollars are recorded, but they aren't tokens

    Scenario: Card payments are kept in their own table
      When I buy TRUgac with a card
      Then the payment is recorded in cents in the payments table
      And the TRUgv reach my wallet only after the payment processor confirms the payment

    Scenario: A dollar pledge counts toward a project without creating tokens
      When I pledge $10 to a USD project
      Then the pledge is recorded in cents in the payments table
      And it counts as 5,000 TRUgv toward the project's goal
      And no TRUgv is created or moved
