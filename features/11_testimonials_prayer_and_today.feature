@community @testimonials @prayer
Feature: Testimonials, prayer requests and the Today row
  As a member
  I want to vouch for people and pages, ask for prayer and see what's happening today
  So that trust grows and nobody prays alone

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Members leave testimonials on profiles, churches and businesses

    Scenario: Writing a favorable testimonial
      When I write a testimonial on Marcus's profile and mark it favorable
      Then it appears in his Testimonials with a favorable mark

    Scenario: Writing an unfavorable testimonial
      When I write a testimonial on a business page and mark it unfavorable
      Then it appears with an unfavorable mark

    Scenario: Replying to a testimonial
      Given Rachel wrote a testimonial on Marcus's profile
      When I reply "So true!"
      Then my reply appears under hers

    Scenario: Deleting my own testimonial
      Given I wrote a testimonial
      When I delete it
      Then it disappears

    Scenario: A testimonial can't contain a filtered word
      When I write a testimonial with a filtered word
      Then I can't post it

  Rule: Pinning testimonials depends on the owner's Kingdom Pro plan

    Scenario Outline: How many testimonials can be pinned
      Given I am on the <plan> plan
      Then I can pin up to <pins> testimonials on my profile

      Examples:
        | plan              | pins |
        | Kingdom Free      | 0    |
        | Kingdom Pro       | 1    |
        | Kingdom Pro+      | 3    |

    Scenario: Free members are invited to upgrade
      Given I am on the Kingdom Free plan
      Then I see "Subscribe to Kingdom Pro to pin testimonials"

    Scenario: Pinning a testimonial
      Given I am on the Kingdom Pro plan with no pins
      When I pin Rachel's testimonial
      Then I see "Testimonial pinned!"
      And it shows first

    Scenario: A church's pins follow its admin's own plan
      Given I am an admin of "Grace Community Church" on the Kingdom Pro+ plan
      Then I can pin up to 3 testimonials on the church page

  Rule: Prayer requests last 24 hours

    Scenario: Sharing a prayer request
      When I share the prayer request "Please pray for my mom's surgery"
      Then I see "🙏 Shared for 24 hours"
      And it appears in the Today row

    Scenario: A prayer request can be shared anonymously
      When I share a prayer request anonymously
      Then others see it without my name

    Scenario: Prayer requests are 5 to 280 characters
      When I write a prayer request of 3 characters
      Then I can't share it
      When I write one of 300 characters
      Then I can't share it

    Scenario: Praying for someone
      Given Rachel shared a prayer request
      When I tap that I prayed
      Then I see "🙏 Prayed — Rachel will see you prayed"

    Scenario: Removing my prayer request
      Given I shared a prayer request
      When I remove it
      Then I see "Prayer request removed"

    Scenario: Prayer requests disappear after 24 hours
      Given Rachel shared a prayer request 25 hours ago
      Then it is no longer in the Today row

  Rule: The Today row shows what's happening now, in order

    Scenario: What the Today row holds, first to last
      Given a church is streaming live
      And one of my churches has a service later today
      And I shared a prayer request
      And there is an event today
      And Rachel shared a prayer request
      Then the Today row shows them in this order:
        | live churches              |
        | my services later today    |
        | my prayer requests         |
        | today's events             |
        | other people's prayers     |

    Scenario: A live church has a red LIVE ring
      Given "Grace Community Church" is live
      Then its bubble in the Today row has a red LIVE ring

    Scenario: Moving through the Today viewer
      Given I opened the Today viewer
      When I tap the right side of the screen or press →
      Then the next item shows
      When I tap the left side or press ←
      Then the previous item shows
