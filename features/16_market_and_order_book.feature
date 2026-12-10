@money @market @trading
Feature: The peer Market — sell orders, buy orders and live prices
  As a member in a state where trading is open
  I want to sell and buy TRUgv, TRUtyu and TRUcys with other members
  So that tokens have a fair, visible price set by real trades

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And my ID is verified in a state where trading is open

  Rule: A token's price is its last trade

    Scenario: Before any trade, a token sits at its opening price
      Given TRUtyu has never traded
      Then its price is its opening price

    Scenario: A filled order re-prices the token that was sold
      When someone sells TRUtyu for $0.02 each
      Then TRUtyu's price becomes $0.02

    Scenario: Trades paid in another token are priced through that token
      When someone sells 100 TRUtyu for 50 TRUgv while TRUgv is worth $0.002
      Then TRUtyu's price becomes $0.001

    Scenario: Scrubbing the price chart
      When I press and drag along a token's price chart
      Then a line follows my finger and shows the price of the nearest trade

  Rule: Sell orders hold the seller's tokens in escrow

    Scenario: Listing tokens for sale
      Given I have 1,000 TRUtyu
      When I list 500 TRUtyu for sale at $0.02 each
      Then 500 TRUtyu leave my wallet into escrow
      And my listing shows in the order book

    Scenario: Listing more than I have
      Given I have 100 TRUcys
      When I try to list 200 TRUcys
      Then I see "Insufficient TRUcys"

    Scenario: Cancelling a listing returns the tokens
      Given I listed 500 TRUtyu for sale
      When I cancel the listing
      Then I see "Listing cancelled"
      And the 500 TRUtyu return to my wallet

    Scenario: A new sell order fills against waiting buy orders first
      Given someone is waiting to buy 200 TRUtyu at $0.02
      When I list 500 TRUtyu at $0.02
      Then 200 sell to them straight away
      And 300 remain listed

  Rule: Buying a listing priced in tokens swaps instantly

    Scenario: Swapping tokens
      Given Marcus lists 1,000 TRUtyu priced at 500 TRUgv in total
      When I buy his listing
      Then I see "✓ Swapped 500 TRUgv → 1000 TRUtyu!"
      And 1,000 TRUtyu arrive in my wallet

    Scenario: A listing worth less than one whole unit can't settle
      Given a listing is worth less than 1 whole unit of what it's priced in
      When I try to buy it
      Then I see "This listing can't settle — it's worth less than 1 whole unit"

  Rule: Listings priced in dollars are paid outside the app

    Scenario: Buying a dollar listing
      Given Marcus lists 1,000 TRUtyu for $20
      When I pay him outside the app and mark the payment sent
      Then I see "Payment marked — awaiting seller confirmation"
      When Marcus confirms the payment arrived
      Then the 1,000 TRUtyu are released to me

  Rule: Buy orders hold the buyer's payment in escrow

    Scenario: Placing a buy order
      Given I have 10,000 TRUgv
      When I place an order to buy 2,000 TRUtyu at 2 TRUgv each
      Then 4,000 TRUgv are held in escrow until it fills or I cancel

    Scenario: A buy order fills against waiting sell orders first
      Given a sell order for 1,000 TRUtyu at 2 TRUgv each is waiting
      When I place an order to buy 2,000 TRUtyu at 2 TRUgv each
      Then the waiting sell order fills whole
      And my order stays open for the other 1,000

    Scenario: Selling into someone's buy order, in part
      Given Rachel wants to buy 2,000 TRUtyu at 2 TRUgv each
      When I sell her 500 TRUtyu
      Then I see "✓ Sold 500 TRUtyu → 1000 TRUgv"
      And her order stays open for the other 1,500

    Scenario: Cancelling my buy order
      Given I have an open buy order
      When I cancel it
      Then I see "Buy order cancelled"
      And the escrowed payment comes back

    Scenario: A buy order that adds up to almost nothing
      When I place a buy order whose total is less than one unit
      Then I see "Order total is too small"

  Rule: TRUcys can't be split, so trades paid in TRUcys settle in whole TRUcys

    Scenario: The seller sells up to the next whole TRUcys
      Given a buy order pays 0.4 TRUcys per TRUtyu
      And I have plenty of TRUtyu
      When I sell 6 TRUtyu into it, worth 2.4 TRUcys
      Then I sell 8 TRUtyu instead and receive exactly 3 TRUcys

    Scenario: When the seller can't cover the extra, it rounds down
      Given a buy order pays 0.4 TRUcys per TRUtyu
      And I have only 6 TRUtyu
      When I sell 6 TRUtyu into it
      Then I sell 5 TRUtyu for exactly 2 TRUcys and keep the rest

    Scenario: Too little to reach one TRUcys
      Given a buy order pays 0.4 TRUcys per TRUtyu
      And I have only 2 TRUtyu
      When I try to sell 2 TRUtyu into it
      Then I see "TRUcys can't be split — sell at least 3 TRUtyu to get 1 TRUcys"

    Scenario: A buy order paid in TRUcys rounds up to the next whole TRUcys
      Given TRUtyu is offered at 0.4 TRUcys each
      When I place an order to buy 19 TRUtyu paid in TRUcys, worth 7.6 TRUcys
      Then I pay 8 TRUcys and my order is for 20 TRUtyu

  Rule: Trading is closed in credits mode

    Scenario Outline: Members who can't trade are stopped at every market action
      Given <situation>
      When I try to list, buy or place a buy order
      Then I see "<message>"

      Examples:
        | situation                                  | message                                              |
        | I haven't verified my ID                   | 🔒 Trading isn't available until you verify your ID  |
        | my verified ID is from Texas               | 🔒 Trading isn't available in Texas                  |
