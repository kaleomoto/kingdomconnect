@safety @app-store
Feature: Word filter and blocking
  As Kingdom Connect
  I want members' own words checked for profanity and slurs, and members able to block anyone
  So that the community stays clean and safe, as Apple's guideline 1.2 requires

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Members' own words are checked before anything is posted or sent

    Scenario Outline: Everywhere the filter applies
      When I put a filtered word in <place>
      Then a note under the field asks me to reword it
      And it can't be posted, sent or saved

      Examples:
        | place                                    |
        | a post, or an event or project title     |
        | a comment or a reply                     |
        | a Connect message                        |
        | a prayer request                         |
        | a testimonial or a reply to one          |
        | my name, bio, job title or website       |
        | a group chat name                        |
        | a share note                             |
        | a church, business, store item or listing|

    Scenario: The note masks the word and explains why
      When I type "what the fuck" in a comment
      Then I see "🚫 Please reword “f**k” — Kingdom Connect doesn't allow profanity or slurs."

    Scenario: The note names at most three words
      When I type four different filtered words in a post
      Then the note masks and lists the first three

    Scenario: Forms without a note are still protected
      When a filtered word reaches any action that saves a member's words
      Then nothing is saved
      And I see a message asking me to reword it

    Scenario Outline: Disguised words are still caught
      When I type "<text>"
      Then it is caught as a filtered word

      Examples:
        | text        |
        | FUCKING     |
        | fuuuuck     |
        | sh1t        |
        | $hit        |
        | b!tch!      |
        | a$$hole     |
        | motherfucker|
        | kill   yourself |

    Scenario Outline: Words the Bible uses and innocent words are left alone
      When I type "<text>"
      Then nothing is flagged

      Examples:
        | text                              |
        | hell is real                      |
        | Balaam's ass spoke                |
        | the great whore of Revelation     |
        | I love this class                 |
        | spicy food tonight                |
        | cocktail party                    |
        | Scunthorpe United                 |
        | magna cum laude                   |
        | a chink in my armor               |
        | shiitake mushrooms                |
        | John 3:16                         |
        | $25 at 2:30pm                     |

    Scenario Outline: Usernames are also checked inside run-together words
      When I choose the username "<username>"
      Then it is <result>

      Examples:
        | username      | result      |
        | jesusfuckyou  | not allowed |
        | bitchslap     | not allowed |
        | matsushita    | allowed     |
        | spicyjoe      | allowed     |
        | dickens       | allowed     |

    Scenario: Reports and support messages are never filtered
      When I write a report or a support message that quotes abusive words
      Then it can still be sent

  Rule: Blocking is one-directional and only about what I see

    Scenario: Blocking a person
      When I block Marcus from his profile
      Then I see "Blocked Marcus T."
      And his posts disappear from all my feeds, search and matches
      And he can't be added to my group chats or chatgroups

    Scenario: Blocking doesn't change what the blocked person can do
      Given I blocked Marcus
      Then Marcus can still use Kingdom Connect as before

    Scenario: Churches and businesses can be blocked too
      When I block "City Light Church"
      Then its posts no longer appear in my feeds

    Scenario: Tags of blocked accounts stay plain text
      Given I blocked Marcus
      When I read text that tags "@marcust.tru"
      Then the tag isn't a link

    Scenario: Seeing and undoing my blocks
      Given I blocked Marcus and "City Light Church"
      When I open "🚫 Blocked accounts" from my profile's menu
      Then I see both, labeled "Person" and "Church"
      When I unblock Marcus
      Then I see "Unblocked Marcus T."
