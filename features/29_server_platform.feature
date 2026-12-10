@planned @server
Feature: The server behind Kingdom Connect (not in the prototype yet)
  As Kingdom Connect
  I want one server that holds the truth and checks every rule
  So that people's data and money are saved, shared across devices and safe from a tampered app

  The prototype keeps everything in the phone's memory. The real app keeps it on a server:
  the website and the iPhone and Android apps all show the same data, and the server decides
  what is allowed. Planned setup (see the README's server specification): Vercel for the website,
  the API and timed jobs; Supabase for the database, sign-in, live updates and file storage.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: The server decides; the app only shows

    Scenario: Every change goes through the server
      When I send, love, post, comment, buy, give or join a group
      Then the app asks the server
      And the server checks the rule and saves the change
      And the app shows the change only after the server confirms it

    Scenario: The server refuses what the rules don't allow
      Given I have 50 TRUgv
      When a request to send 100 TRUgv reaches the server, even from a modified app
      Then the server refuses it
      And no balance changes

    Scenario: The app can't write to the database directly
      When anything tries to write to the money tables without going through the server's rules
      Then the database refuses it

    Scenario: When the server can't be reached
      Given my phone is offline
      When I try to send TRUgv
      Then the app tells me it couldn't reach Kingdom Connect
      And it doesn't show the send as done

  Rule: Accounts are real and work on every device

    Scenario: Signing up creates an account
      When I sign up with my email and a password
      Then I have an account I can sign in to on any device
      And my .tru name is reserved in the shared name table for people, churches, businesses and groups

    Scenario: Signing in on a second device
      Given I signed up on my phone
      When I sign in on the website
      Then I see the same profile, posts, wallets and messages

    @app-store
    Scenario: Offering a privacy-focused sign-in on iPhone
      Given the iPhone app offers signing in with another company's account
      Then it also offers Sign in with Apple

  # Fixes the prototype's admin password in the app (README, difference 2)
  Rule: Admin, moderator and treasurer powers come from roles on the server

    Scenario: Admin access is checked by the server
      Given my account has no admin role
      When I open the admin panel
      Then the server refuses every admin action
      And no admin password exists in the app

    Scenario: Granting a role
      When an admin gives Marcus T. the moderator role
      Then the server allows Marcus to act on reports
      And the change is written to the audit log

  Rule: Every time comes from the server's clock

    Scenario Outline: Server time is the only time
      When <thing> is recorded
      Then its time comes from the server
      And changing my phone's clock changes nothing

      Examples:
        | thing                      |
        | a ledger transaction       |
        | a ProjectPool timer start  |
        | a Proof of Act claim       |
        | an order's escrow deadline |
        | an ad view                 |

  Rule: Privacy is enforced by the database itself

    Scenario Outline: Who can read what
      Then <data> can be read only by <who>

      Examples:
        | data                              | who                                              |
        | posts in a private group          | the group's members                              |
        | a Connect conversation            | the people in it                                 |
        | a church's wallet history         | the church's admins and treasurers               |
        | a business's wallet history       | the business's admins and treasurers             |
        | a group's join requests           | the group's admin                                |
        | a member's ID check result        | that member and Kingdom Connect's compliance staff |

    Scenario: Blocking hides content on the server, not just on screen
      Given I blocked Marcus T.
      Then the server doesn't send me his posts, comments or messages

  Rule: Live updates and notifications

    Scenario: Messages arrive live
      Given Priya S. and I are in a conversation
      When she sends a message
      Then it appears on my screen without refreshing

    Scenario: A dropped connection catches up
      Given my connection dropped for a few minutes
      When it comes back
      Then the app reconnects on its own
      And any messages I missed load in order

    Scenario Outline: Push notifications when the app is closed
      Given the app is closed and I allowed notifications
      When <event>
      Then my phone shows a notification

      Examples:
        | event                                   |
        | someone sends me a message              |
        | someone invites me to a group           |
        | an admin approves my request to join    |
        | a buyer disputes an order of mine       |
        | someone sends me TRUcoin                |

  Rule: Timed jobs run on the server, whether or not anyone's phone is open

    Scenario Outline: Scheduled jobs
      Then the server runs "<job>" <when>

      Examples:
        | job                                                    | when                                    |
        | pay each member's daily grant for their plan           | every day                               |
        | release escrow on orders nobody answered               | 7 days after the order                  |
        | pause and resume ads for the Sabbath                   | at sundown where each member lives      |
        | post the ledger's fingerprint to BNB Smart Chain       | after 10 new entries or 5 minutes       |
        | check that the ledger balances                         | every night                             |
        | check that the ledger and BNB Smart Chain agree        | every night                             |
        | rescan recent BNB blocks for deposits that were missed | every few minutes                       |

  Rule: Photos live in file storage

    Scenario: Uploading a photo
      When I upload a profile photo, a logo, a post image or a listing photo
      Then it's stored on the server and shows on every device
      And it's deleted with the account or post it belongs to

  # Everything tagged @prototype-simulation in the other files happens for real, or not at all
  Rule: Nothing is simulated in the live app

    Scenario: No pretend members
      Then nobody replies, approves, accepts or joins on a timer
      And every reply, approval and join comes from a real person

  Rule: The server protects itself and keeps records

    Scenario: Too many requests are slowed down
      When one account sends far more requests than a person could
      Then the server slows that account down
      And admins can see it

    Scenario: Admin actions are logged
      When an admin removes a post, resolves a dispute, opens a state or changes a role
      Then the audit log records who did it, what changed and when
      And nobody can edit the audit log

    Scenario: Daily backups
      Then the database is backed up every day and each backup is kept at least 7 days
      And a restore is practiced before launch

    Scenario: Secrets stay on the server
      Then private keys, service keys and passwords are never in the app's code or downloads
      And private keys are only ever used inside the key management service

    Scenario: Deleting an account deletes it everywhere
      When I delete my account
      Then the server deletes my profile, posts, messages, photos and sign-in
      And ledger entries keep only an anonymous wallet number so the books still balance

  Rule: Test and live are kept apart

    Scenario Outline: Two environments
      Then the <environment> environment uses <database> and <chain>

      Examples:
        | environment | database                       | chain                     |
        | test        | Supabase's Free plan            | BNB Smart Chain's testnet |
        | live        | Supabase's Pro plan, with backups | BNB Smart Chain           |

    Scenario: Nothing real-money goes live without these
      Then real money waits until the server has had a security review
      And the TRUc contract has been audited by an independent firm
      And Kingdom Connect's lawyer has signed off on money transmission
