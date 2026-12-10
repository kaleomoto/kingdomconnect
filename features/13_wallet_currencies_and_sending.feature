@money @wallet
Feature: The wallet, TRUcoin units and sending
  As a member
  I want one wallet for TRUg, TRUt and TRUc with clear units
  So that I can give, send and keep track of everything I hold

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: TRUcoin comes in three coins, each with its own units and supply cap

    Scenario Outline: Units of each coin
      Then 1 <coin> equals <amount> <unit>

      Examples:
        | coin   | amount              | unit   |
        | TRUgac | 1,000,000           | TRUgv  |
        | TRUg   | 1,000,000,000,000   | TRUgv  |
        | TRUt   | 1,000,000           | TRUtyu |
        | TRUtyu | 1,000,000           | TRUtys |
        | TRUc   | 1,000,000,000,000   | TRUcys |

    Scenario Outline: Supply caps
      Then no more than <cap> <coin> can ever exist

      Examples:
        | coin | cap                    |
        | TRUg | 21 trillion            |
        | TRUt | 21 quadrillion         |
        | TRUc | 21 million             |

    Scenario: The dollar rate for TRUgv
      Then $1 buys 500 TRUgv
      And 1 TRUgac costs $2,000

    Scenario: Each coin has its own color
      Then TRUg is shown in magenta, TRUt in cyan and TRUc in yellow

    Scenario: The wallet explains every unit
      When I open my wallet
      Then a currency key sheet explains TRUgac, TRUgv, TRUtyu, TRUtys, TRUcys and TRUcyu

    Scenario: Units are always written with their proper capitals
      Then the unit for the key "trucys" is shown as "TRUcys", never "TRUCYS"

  Rule: Every account has one wallet address

    Scenario: The address
      When I open my wallet
      Then I see one wallet address of 17 lowercase letters and numbers

    Scenario Outline: Coin-specific address forms for apps outside Kingdom Connect
      Given my wallet address is "k7q2m9x4p1z8w3n5r"
      Then my <coin> address for outside apps is "<form>"

      Examples:
        | coin | form                   |
        | TRUg | TRUg-k7q2m9x4p1z8w3n5r |
        | TRUt | TRUt-k7q2m9x4p1z8w3n5r |
        | TRUc | TRUc-k7q2m9x4p1z8w3n5r |

    Scenario: Inside Kingdom Connect the bare address takes any coin
      When someone sends me TRUg, TRUt or TRUc to "k7q2m9x4p1z8w3n5r"
      Then it arrives in my wallet

  Rule: Members send TRUgv, TRUt and TRUc to people, churches and businesses

    Scenario: Sending TRUgv
      Given I have 500 TRUgv
      When I send 100 TRUgv to Marcus
      Then I have 400 TRUgv and Marcus has 100 more
      And the transfer is recorded on the chain

    Scenario: Sending TRUt with up to 12 decimal places
      Given I have 2 TRUt
      When I send "0.123456789012" TRUt to Rachel
      Then exactly 0.123456789012 TRUt arrives, with no rounding

    Scenario: TRUcys are sent only in whole numbers
      When I try to send 2.5 TRUcys
      Then the amount isn't accepted
      And only whole TRUcys can be sent

    Scenario: Sending to a church or business
      When I send 50 TRUgv to "Grace Community Church"
      Then the church's wallet receives 50 TRUgv

    Scenario Outline: Sending more than I have
      Given I have 10 <unit>
      When I try to send 20 <unit>
      Then I see "<message>"

      Examples:
        | unit   | message                           |
        | TRUgv  | ⚠ Not enough TRUgv in your wallet |
        | TRUcys | ⚠ Not enough TRUcys in your wallet|

    Scenario: A wallet can't send to itself
      Given I'm paying from the "Grace Community Church" wallet
      When I try to send to "Grace Community Church"
      Then I see "That's the wallet you're sending from"

    Scenario: The people I deal with most come first in the recipient list
      Given I messaged Rachel today and sent DeShawn TRUgv yesterday
      When I open Send
      Then Rachel and DeShawn are at the top of the list
      And each person shows their name and "@username.tru"

    Scenario: Send buttons on profiles fill in the recipient
      When I choose "Send money" then TRUt on Marcus's profile
      Then the Send TRUt window opens with Marcus filled in

  Rule: Ad earnings are kept apart until deposited

    Scenario: Depositing earned TRUgv
      Given ads have paid me 300 earned TRUgv
      When I deposit my earned TRUgv
      Then 300 TRUgv moves into my TRUg wallet, where I can send it and love with it

  Rule: Members keep records of their money

    Scenario: A statement of my transactions
      When I print or download my statement
      Then it lists every transaction in my wallet history with dates and amounts
