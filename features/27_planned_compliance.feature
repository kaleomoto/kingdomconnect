@planned @compliance @app-store
Feature: Planned compliance work (not in the prototype yet)
  As Kingdom Connect
  I want the legal basics in place before launch
  So that the app meets children's privacy, privacy, copyright and app store rules

  These scenarios come from the compliance audit plan. They describe work that hasn't been built yet,
  and every legal text involved must be written or reviewed by a lawyer.
  Open decision: the minimum age (13 or 18) is written below as "the minimum age".

  Rule: Age is checked before any other personal data

    Scenario: The first sign-up step asks for a date of birth
      When I start signing up
      Then I'm asked for my date of birth before my name or username
      And nothing on the screen hints at the age cutoff

    Scenario: Someone under the minimum age is turned away
      When I enter a date of birth under the minimum age
      Then I see a neutral message that I can't use Kingdom Connect
      And none of my data is stored

    Scenario: Trying again with a different age doesn't work
      Given I was turned away for my age
      When I reload and enter an older date of birth
      Then I'm still turned away for the rest of the session

    Scenario: The Terms of Service state the age requirement
      When I open the Terms of Service
      Then they say members must be at least the minimum age

  Rule: Legal pages are easy to find

    Scenario Outline: Links to the legal pages
      When I look under the front page's Join button or in Help & Support
      Then I can open the "<page>" page

      Examples:
        | page             |
        | Terms of Service |
        | Privacy Policy   |
        | DMCA             |

    Scenario Outline: Legal pages open from a link
      When someone opens the app with "#<anchor>"
      Then the "<page>" page opens

      Examples:
        | anchor  | page             |
        | terms   | Terms of Service |
        | privacy | Privacy Policy   |
        | dmca    | DMCA             |

  Rule: Uploads are covered for copyright

    Scenario Outline: Confirming rights at every upload
      When I upload <image>
      Then I must confirm "I own the rights to this image or have permission to use it" before it's used

      Examples:
        | image                  |
        | a profile photo        |
        | a church logo          |
        | a business logo        |
        | a post photo           |
        | a store item photo     |

    Scenario: Any uploaded image can be reported
      When I report a profile photo, logo or store item photo
      Then the report goes to the admin queue with a "Remove image" button

    Scenario: Repeat infringers are tracked
      Given an admin removed content of Marcus's after a "Copyright violation" report
      Then Marcus has 1 copyright strike that admins can see

    Scenario: The DMCA page explains takedowns
      When I open the DMCA page
      Then I see the designated agent's details, how to send a takedown notice and a counter-notice, and the repeat-infringer policy

  Rule: The app makes no third-party requests when it loads

    Scenario: Fonts are part of the app
      When the app loads
      Then no font is requested from Google's servers
      And the Plus Jakarta Sans font comes from the app itself
