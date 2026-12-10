@community @feed
Feature: Home feed, posts and loves
  As a member
  I want to share offers, needs, testimonies, events and projects and see my community's posts
  So that needs get met and people can bless each other with TRUgv

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"
    And I have 1,000 TRUgv in my wallet

  Rule: There are five kinds of post

    Scenario Outline: Creating a post
      When I create a "<type>" post saying "<text>"
      Then it appears at the top of my profile's Posts
      And it is shown in the feed with a "<pill>" label

      Examples:
        | type      | text                                     | pill      |
        | offer     | Offering car rides to Sunday service     | Offer     |
        | need      | Need help moving a couch on Saturday     | Need      |
        | testimony | God provided a job through this church   | Testimony |
        | event     | Youth night this Friday                  | Event     |
        | project   | Raising funds for a new church van       | Project   |

    Scenario: A post can carry a photo under 4 MB
      When I attach a 3 MB photo to a new post
      Then the photo is shown on the post

    Scenario: Photos of 4 MB or more are refused
      When I attach a 6 MB photo to a new post
      Then I'm told the image must be under 4 MB

    Scenario: A post can be boosted when it's created
      When I create a post with a boost budget of 200 TRUgv at 4 TRUgv per view
      Then 200 TRUgv leaves my wallet into the post's ad budget

    Scenario: A boost budget can't be more than I have
      When I create a post with a boost budget of 5,000 TRUgv
      Then I see "⚠ Exceeds balance"
      And the post can't be submitted

    Scenario: A post can't be submitted with a filtered word in it
      When I write a post containing "bullshit"
      Then I see a note asking me to reword it
      And the post can't be submitted

  Rule: Members delete only their own posts

    Scenario: Deleting my own post asks first
      Given I created a post
      When I delete it and confirm
      Then it disappears from the feed and my profile
      And I see "Post deleted."

  Rule: The feed has tabs, sorts and filters

    Scenario Outline: Feed tabs show different slices of the community
      When I open the "<tab>" tab
      Then I see <what>

      Examples:
        | tab            | what                                                              |
        | For you        | posts from everyone, ranked                                       |
        | Supporting     | posts from accounts I support                                     |
        | Supporters     | posts from people who support me                                  |
        | My church      | posts from people and pages in my churches                        |
        | Nearby         | posts from people in my city                                      |
        | Needs & offers | open needs and offers that match what I offer or need             |

    Scenario: Nearby widens to my state when my city is quiet
      Given nobody in Honolulu has posted
      And people elsewhere in Hawaii have
      When I open the "Nearby" tab
      Then I see "Nothing from Honolulu yet — showing HI."
      And posts from the rest of the state

    Scenario: Needs & offers explains why a post matches me
      Given I offer "car rides"
      And DeShawn posted a need mentioning car rides
      When I open the "Needs & offers" tab
      Then DeShawn's post says "You could help · you offer car rides"

    Scenario: "For you" ranks by Top, and other tabs default to Latest
      When I open the "For you" tab
      Then it is sorted by "✨ Top"
      When I open the "Supporters" tab
      Then it is sorted by "🕒 Latest"

    Scenario: Latest is purely newest first
      When I sort "For you" by "🕒 Latest"
      Then I see "Newest first — loves and boosts don't change the order."

    Scenario Outline: Filtering by kind of post
      When I filter the feed by "<filter>"
      Then I only see <what>

      Examples:
        | filter       | what                    |
        | 📅 Events    | event posts             |
        | 🚀 Projects  | project posts           |
        | Offers       | offer posts             |
        | Needs        | need posts              |
        | Testimonies  | testimony posts         |
        | 🙌 Fulfilled | needs marked fulfilled  |

    Scenario: The Needs & offers tab only offers the matching filters
      When I open the "Needs & offers" tab
      Then the only filters are "All", "Offers" and "Needs"

    Scenario: Posts from accounts I blocked never show
      Given I blocked Marcus
      Then none of Marcus's posts appear in any feed tab

  Rule: A love sends TRUgv straight to the author as a gift

    Scenario: Loving someone's post
      When I send a love of 25 TRUgv to Marcus's post
      Then 25 TRUgv moves from my wallet to Marcus's wallet
      And I become one of Marcus's supporters
      And my wallet history says "💛 Loved Marcus T.'s post"

    Scenario: Loving a church's post pays the church wallet
      When I send a love of 10 TRUgv to a post by "Grace Community Church"
      Then 10 TRUgv goes into the church's wallet

    Scenario: I can't love my own post
      When I try to love my own post
      Then nothing is sent

    Scenario: I can't love more than I have
      When I try to send a love of 5,000 TRUgv
      Then I see "⚠ Not enough TRUgv in your wallet"
      And nothing is sent

  Rule: Loves rank posts by people, not by money

    Scenario: Each person counts once per post, however much they send
      Given an established member sent a love of 10,000 TRUgv to post A
      And 5 different established members each sent a love of 1 TRUgv to post B
      Then post B earns more love points for ranking than post A

    Scenario: New, unverified or inactive accounts count for little
      Given post A's loves come from accounts created today
      And post B's loves come from established, ID-verified members
      Then post B's loves count for more in ranking

    Scenario: Loves from one tight circle count less than loves from many
      Given post A's 6 loves all come from members of one church
      And post B's 6 loves come from members of 6 different churches
      Then post B earns more love points for ranking than post A

  Rule: Views count people, not looks

    Scenario: A view counts once per person
      When I scroll past Marcus's post three times
      Then his post's view count goes up by 1

    Scenario: The poster's own looks never count
      When I look at my own post
      Then its view count doesn't change

  Rule: Needs can be marked fulfilled

    Scenario: The poster marks a need fulfilled
      Given I posted a need
      When I tick "Need fulfilled"
      Then I see "🙌 Need fulfilled! Praise God."
      And everyone sees the need as fulfilled

    Scenario: Church and business admins can mark their page's needs
      Given I am an admin of "Grace Community Church"
      And the church posted a need
      When I tick "Need fulfilled" on it
      Then the need shows as fulfilled

    Scenario: Nobody else can mark a need fulfilled
      Given Marcus posted a need
      Then I can't mark it fulfilled

  @prototype-simulation
  Rule: In the prototype, a fitting member answers new posts

    Scenario: A member who fits the post comments a few seconds later
      When I post a need for "home repair"
      Then about 6 seconds later a member who offers home repair comments on it
