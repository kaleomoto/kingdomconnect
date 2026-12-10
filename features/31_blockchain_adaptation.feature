@planned @money @blockchain
Feature: TRUcoin on BNB Smart Chain (not in the prototype yet)
  As Kingdom Connect
  I want TRUc to be an open token on BNB Smart Chain, with the app's ledger kept in step with it
  So that anyone can hold and trade TRUc, while everyday giving stays fast and free inside the app

  Day-to-day balances live in the app's ledger (file 30), which is fast and costs nothing per
  transaction. BNB Smart Chain carries two things: the ledger's fingerprints (file 21) and TRUc
  itself, as an open BEP-20 token anyone can hold. TRUg and TRUt stay inside the app for now.
  Members pay the BNB network fee on their withdrawals, out of the TRUc they withdraw.
  Open decisions: whether TRUt also becomes an open token, and the size of a withdrawal that needs
  an admin's review.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: TRUc is an open token with a fixed cap

    Scenario: The TRUc contract
      Then TRUc is a BEP-20 token on BNB Smart Chain
      And its maximum supply is 21,000,000 TRUc, enforced by the contract
      And it uses 12 decimal places, so one on-chain unit is one TRUcys

    Scenario: Anyone can hold and send TRUc
      Then any BNB Smart Chain wallet can hold, send and trade TRUc
      And there's no list of approved wallets

    Scenario: Nobody can issue TRUc past the cap
      When an issue would take the total past 21,000,000 TRUc
      Then the contract refuses it

    Scenario: Issuing new TRUc needs more than one steward
      Then the contract's issuing permission belongs to a multi-signature wallet
      And more than one steward must approve each issue

    Scenario: The contract is proven before it holds real value
      Then the contract runs on BNB Smart Chain's testnet first
      And an independent firm audits it before it goes on BNB Smart Chain

  Rule: Private keys never leave the key vault

    Scenario: The server signs without seeing keys
      When the server sends TRUc or posts a fingerprint
      Then the signature is made inside the key management service
      And the private key is never in the app, the code or the server's settings

    # The prototype connects the Jubilee Supply by typing its private key and password into the app (file 15)
    Scenario: Connecting the Jubilee Supply to an account
      When an admin connects the Jubilee Supply to a steward's account on the server
      Then that steward can send from the Jubilee Supply
      And no private key or password is typed into the app

    Scenario: Accounts the Jubilee Supply isn't connected to can't send from it
      Given the Jubilee Supply isn't connected to my account
      Then I can't send anything from it
      And it isn't offered among my wallets

    Scenario: Moving TRUc out of the Jubilee Supply on-chain needs more than one steward
      When TRUc leaves the Jubilee Supply's wallet on BNB Smart Chain
      Then more than one steward approves it in the multi-signature wallet
      And the Jubilee Supply stays unlocked, with its 7,000,000 TRUc available

  Rule: Withdrawing TRUc to an outside wallet

    Scenario: Only verified members in an open state can withdraw
      Given I'm in credits mode
      Then I can't withdraw TRUc
      And I'm told how to verify my ID

    Scenario: Withdrawing
      Given my ID is verified and trading is open in my state
      And I have 5 TRUc
      When I start a withdrawal of 2 TRUc to my BNB Smart Chain address
      Then I see the network fee in TRUc and how much TRUc will arrive, before I confirm
      When I confirm the withdrawal
      Then 2 TRUc leave my TRUc wallet
      And the ledger puts the network fee into the Jubilee Supply and the rest into the Bridge wallet
      And the server sends the rest to my address
      And the withdrawal shows "Pending", then "Sent" with a link to the BNB transaction

    Scenario: The address is checked first
      When I enter an address that isn't a valid BNB Smart Chain address
      Then I can't confirm the withdrawal

    Scenario: Withdrawals are whole TRUcys
      When I try to withdraw part of a TRUcys
      Then the server refuses it

    Scenario: A send that fails comes back, fee and all
      Given my withdrawal couldn't be sent on BNB Smart Chain
      Then a new ledger transaction returns all of the TRUc to my TRUc wallet, including the network fee
      And I'm told the withdrawal failed

    Scenario: Large withdrawals wait for review
      When I withdraw more than the review limit
      Then the withdrawal waits until an admin approves it

  Rule: Members pay the network fee out of the TRUc they withdraw
    Kingdom Connect's own BNB wallet pays the network fee on BNB Smart Chain. The member pays it
    back in TRUc, taken from the amount they withdraw, and that TRUc goes to the Jubilee Supply.
    The fee is the network's current cost of the transfer in BNB, turned into TRUc at the current
    BNB and TRUc prices, and rounded up to a whole TRUcys.

    Scenario: Working out the fee
      Given sending TRUc on BNB Smart Chain costs 0.00002 BNB right now
      And BNB is worth $600 and TRUc is worth $0.50
      When I start a withdrawal of 2 TRUc
      Then the network fee is 0.024 TRUc
      And 1.976 TRUc will arrive

    Scenario: The fee I'm shown is the fee I pay
      Given I was shown a network fee less than 2 minutes ago
      When the network gets busier before I confirm
      Then I pay the fee I was shown

    Scenario: A fee quote lasts 2 minutes
      Given I was shown a network fee more than 2 minutes ago
      When I confirm the withdrawal
      Then nothing is withdrawn yet
      And I'm shown the current fee and asked to confirm again

    Scenario: A quote is used once
      Given I confirmed a withdrawal
      When the same confirmation reaches the server again
      Then only one withdrawal is made

    Scenario: A withdrawal must cover its fee
      When I try to withdraw less TRUc than the network fee
      Then I'm told the amount doesn't cover the network fee

    Scenario: The BNB price comes from the chain
      Then the BNB price comes from a price feed on BNB Smart Chain
      And a BNB price more than an hour old isn't used

    Scenario: An admin sets the TRUc price until the market opens
      Given the market in file 16 hasn't opened
      When an admin sets the TRUc price to $0.50
      Then withdrawal fees use $0.50 per TRUc
      And the change is written to the audit log
      And members who aren't admins can't change it

    Scenario: The market sets the TRUc price once it opens
      Given the market in file 16 is open
      Then withdrawal fees use the price of the market's last TRUc trade

    Scenario: No withdrawals without a TRUc price
      Given no TRUc price has been set
      When I try to start a withdrawal
      Then I'm told withdrawals can't start until the TRUc price is set

  Rule: Depositing TRUc from an outside wallet

    Scenario: Each member has their own deposit address
      Given my ID is verified and trading is open in my state
      Then my TRUc wallet shows my own BNB Smart Chain deposit address

    Scenario: A deposit is credited after it's final
      When someone sends 3 TRUc to my deposit address
      Then a blockchain data provider tells the server about it
      And once the transfer is final on BNB Smart Chain, the ledger moves 3 TRUc from the Bridge wallet to my TRUc wallet
      And my history shows the deposit with a link to the BNB transaction

    Scenario: A deposit is credited only once
      When the provider reports the same deposit twice
      Then I'm credited once

    Scenario: A missed notice is caught
      Given the provider's notice about my deposit never arrived
      When the server rescans recent BNB blocks
      Then the deposit is found and credited

    Scenario: Other tokens sent to a deposit address
      When someone sends a different token to my deposit address
      Then it isn't credited automatically
      And Help & Support can look into it

  Rule: Outside wallets can be watched without handing over keys

    Scenario: Watching an outside wallet
      When I add an outside wallet by its public address
      Then I can see its TRUc balance in the app
      And it stays separate from my Kingdom Connect wallets

    Scenario: Proving an outside wallet is mine
      When I link an outside wallet as mine
      Then I sign a message in that wallet's own app to prove it

    Scenario: Kingdom Connect never asks for an outside wallet's secrets
      Then the app never asks for an outside wallet's private key or recovery phrase

  Rule: The chain and the ledger always agree
    Every TRUc in the ledger is backed by a TRUc on BNB Smart Chain. When the ledger issues TRUc, the
    same amount is issued on the chain into Kingdom Connect's custody: the bridge wallet and members'
    deposit addresses. A withdrawal moves TRUc out of custody to an outside wallet, and the ledger
    moves the same amount into the Bridge wallet; a deposit does the opposite. So the Bridge wallet
    counts the TRUc that have left custody, minus those that came back.

    Scenario: The ledger and the chain agree on TRUc
      Then the TRUc issued in the ledger equals TRUc's total supply on BNB Smart Chain
      And the TRUc in custody on BNB Smart Chain equals the total supply minus the Bridge wallet's balance
      And the nightly check in file 30 confirms both

    Scenario: A mismatch stops withdrawals
      When the nightly check finds the ledger and the chain disagree
      Then withdrawals pause
      And admins are alerted

    Scenario: Fingerprints are posted by the server
      Then the server's anchor job posts the ledger's fingerprint to BNB Smart Chain as file 21 describes
      And Kingdom Connect's own BNB wallet pays the network fee
