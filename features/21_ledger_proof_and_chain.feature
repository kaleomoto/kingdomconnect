@money @ledger @blockchain
Feature: The Chain and the tamper-evident ledger
  As a member
  I want every transfer recorded on a ledger nobody can quietly change
  So that I can trust balances and check the history myself

  TRUcoin balances stay as in-app credits, but every ledger entry stores the SHA-256 hash of the
  entry before it, and the newest hash — the ledger's "fingerprint" — is posted to BNB Smart Chain,
  where nobody, including Kingdom Connect, can change it.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Every transfer between wallets is recorded on the Chain

    Scenario Outline: Kinds of transaction
      When <action>
      Then the Chain records a "<type>" transaction with both wallets and the amount

      Examples:
        | action                                  | type             |
        | I send 50 TRUgv to Marcus               | Transfer         |
        | I love a post with 10 TRUgv             | Love             |
        | I back a project                        | Project Funding  |
        | I donate to a church                    | Donation         |
        | I exchange TRUtyu for TRUcys            | Jubilee Exchange |
        | the Jubilee Supply pays me for an ad    | Ad Reward        |
        | new TRUgv is minted to me               | Mint             |

    Scenario: Exploring a wallet's transactions
      Given trading is open for me
      When I search the Chain for Marcus's wallet address
      Then I see every transaction to and from his wallet, newest first

    Scenario: The Chain is closed in credits mode
      Given I am in credits mode
      When I open the Chain
      Then I see the credits mode notice instead of transactions

  Rule: The ledger's fingerprint is posted to BNB Smart Chain

    Scenario: When a fingerprint is posted
      Given 10 new entries have been added since the last fingerprint, or 5 minutes have passed
      Then the newest hash is posted to BNB Smart Chain

    Scenario: Each entry's hash covers the whole history before it
      Given entries 1 to 100 are on the ledger
      Then entry 100's hash depends on every entry before it

    Scenario: Names and display times aren't part of the hash
      Then only the entry's own data is hashed, not display names or formatted times
      And the same format is used by the trucoin-ledger-anchor scripts, so the app and BNB agree byte for byte

  Rule: Anyone can check the ledger

    Scenario: A clean ledger checks out
      When I tap "Verify ledger" on the "Ledger proof" card in my wallet
      Then every entry's hash matches and the chain is unbroken
      And the fingerprints on BNB Smart Chain agree

    Scenario: A changed entry is caught
      Given entry #42's amount was changed after it was recorded
      When I verify the ledger
      Then I see "⚠ Entry #42 was changed after it was recorded — its contents no longer match its hash."

    Scenario: A removed or reordered entry is caught
      Given an entry before #57 was removed
      When I verify the ledger
      Then I see "⚠ The chain breaks at entry #57 — an entry before it was removed, replaced or reordered."

    Scenario: The ledger proof works in credits mode too
      Given I am in credits mode
      Then I can still verify the ledger, because it proves the ledger, not a price

  Rule: Admins can post a fingerprint and demonstrate tampering

    Background:
      Given I am a Kingdom Connect admin

    Scenario: Posting a fingerprint on demand
      When I tap "Post fingerprint now" in "Admin → Ledger proof"
      Then the newest hash is posted and listed with the earlier fingerprints

    Scenario: The tamper demo
      When I tap "Tamper with an entry (demo)"
      And anyone verifies the ledger
      Then the change is caught
      When I tap "Undo tamper"
      Then the ledger checks out again

  # In the prototype, the BNB post is simulated (there's no server); the hashing and checking are real.
  @prototype-simulation
  Rule: In production, fingerprints are posted by the anchor job

    Scenario: The server's anchor job posts fingerprints
      Given the trucoin-ledger-anchor job is running on the server
      Then it posts the ledger's newest hash to the TRUcoinLedgerAnchor contract on BNB Smart Chain
