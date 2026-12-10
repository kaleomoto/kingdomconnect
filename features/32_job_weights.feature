@money @projectpool @proof-of-act
Feature: Job weight multipliers
  As a member who offers my time
  I want to know how much each kind of work earns
  So that I can see what my timer will pay before I start

  A job's weight is the number of TRUtyu its timer earns per minute (file 19 explains timers,
  witnesses and claims). These are the weights in the prototype on December 8, 2026: 497 jobs
  in 42 categories, plus the personal timers. Weights run from 1 to 50 today; admins can change
  any of them to a whole number from 1 to 100, and timers already running keep the old weight.

  Background:
    Given I am signed in as "Kaleo Test" with username "kaleotest"

  Rule: Personal timers have their own weights

    Scenario Outline: Personal timer weights
      Then the personal timer "<activity>" earns <weight> TRUtyu per minute

      Examples:
        | activity     | weight |
        | prayer       | 20     |
        | worship      | 15     |
        | exercising   | 15     |
        | volunteering | 10     |
        | studying     | 7      |
        | commute      | 5      |

    Scenario: "Exercise" and "exercising" always share a weight
      Given an admin changes "exercising" to 18 TRUtyu per minute
      Then "exercise" earns 18 TRUtyu per minute too

  Rule: Every listed job has its own weight

    Scenario Outline: Housing jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                 | weight |
        | room to rent        | 5      |
        | temporary shelter   | 10     |
        | home repair         | 20     |
        | moving help         | 10     |
        | storage space       | 1      |
        | mortgage counseling | 24     |
        | home cleaning       | 24     |
        | lawn care           | 23     |
        | handyman repairs    | 23     |

    Scenario Outline: Food jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                | weight |
        | meal prep          | 20     |
        | fresh produce      | 20     |
        | baked goods        | 20     |
        | grocery runs       | 20     |
        | catering           | 23     |
        | nutrition coaching | 20     |
        | food preservation  | 20     |
        | cooking lessons    | 25     |
        | garden produce     | 20     |

    Scenario Outline: Funding jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                      | weight |
        | small business mentoring | 20     |
        | grant writing            | 25     |
        | budgeting coaching       | 20     |
        | fundraising help         | 20     |
        | accounting               | 25     |
        | tax prep                 | 25     |
        | crowdfunding strategy    | 20     |
        | financial planning       | 25     |

    Scenario Outline: Transportation jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                   | weight |
        | rides to appointments | 25     |
        | airport pickup        | 20     |
        | vehicle repair        | 25     |
        | car maintenance       | 20     |
        | moving transport      | 20     |
        | bike repair           | 20     |
        | car rides             | 25     |

    Scenario Outline: Fitness jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                    | weight |
        | personal training      | 20     |
        | running coaching       | 20     |
        | sports coaching        | 20     |
        | hiking together        | 15     |
        | swimming lessons       | 20     |
        | fitness accountability | 20     |
        | dance lessons          | 20     |

    Scenario Outline: Education jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                   | weight |
        | tutoring              | 20     |
        | college prep          | 20     |
        | literacy coaching     | 20     |
        | ESL lessons           | 20     |
        | language lessons      | 20     |
        | homeschool co-op      | 20     |
        | special needs support | 20     |
        | SAT prep              | 20     |
        | math tutoring         | 20     |
        | reading tutoring      | 20     |

    Scenario Outline: Schooling jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                           | weight |
        | classroom teaching            | 35     |
        | substitute teaching           | 35     |
        | classroom assisting           | 35     |
        | preschool teaching            | 35     |
        | special education teaching    | 35     |
        | reading intervention          | 35     |
        | school counseling             | 35     |
        | school nursing                | 35     |
        | school psychology             | 35     |
        | school social work            | 35     |
        | speech-language pathology     | 35     |
        | running the school library    | 35     |
        | leading a school              | 35     |
        | assisting the principal       | 35     |
        | school administration         | 35     |
        | running the school office     | 35     |
        | keeping student records       | 35     |
        | coordinating admissions       | 35     |
        | curriculum development        | 35     |
        | instructional coaching        | 35     |
        | school bus driving            | 35     |
        | crosswalk guarding            | 35     |
        | school custodial work         | 35     |
        | cafeteria serving             | 35     |
        | lunch and recess supervising  | 35     |
        | running after-school programs | 35     |
        | directing athletics           | 35     |
        | directing the school band     | 35     |
        | school IT support             | 35     |
        | test proctoring               | 35     |
        | chaperoning field trips       | 35     |
        | school chaplaincy             | 35     |

    Scenario Outline: Art & Design jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job            | weight |
        | graphic design | 25     |
        | illustration   | 25     |
        | logo design    | 25     |
        | painting       | 25     |
        | mural art      | 25     |
        | photography    | 25     |
        | video editing  | 27     |
        | 3D modeling    | 27     |
        | web design     | 27     |
        | UI/UX design   | 27     |

    Scenario Outline: Music jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                   | weight |
        | guitar lessons        | 25     |
        | piano lessons         | 25     |
        | drum lessons          | 25     |
        | vocal coaching        | 25     |
        | songwriting           | 25     |
        | music theory          | 25     |
        | music production      | 25     |
        | audio mixing          | 25     |
        | bass lessons          | 25     |
        | violin lessons        | 25     |
        | piano playing         | 25     |
        | singing               | 25     |
        | guitar playing        | 25     |
        | bass playing          | 25     |
        | drum playing          | 25     |
        | flute playing         | 25     |
        | clarinet playing      | 25     |
        | violin playing        | 25     |
        | banjo playing         | 25     |
        | viola playing         | 25     |
        | trumpet playing       | 25     |
        | tuba playing          | 25     |
        | french horn playing   | 25     |
        | trombone playing      | 25     |
        | cello playing         | 25     |
        | saxophone playing     | 25     |
        | harp playing          | 25     |
        | ukulele playing       | 25     |
        | mandolin playing      | 25     |
        | accordion playing     | 25     |
        | organ playing         | 25     |
        | music management      | 30     |
        | live sound production | 25     |
        | music performance     | 25     |

    Scenario Outline: Media & Production jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job              | weight |
        | podcast editing  | 25     |
        | video production | 27     |
        | YouTube strategy | 25     |
        | livestream setup | 27     |
        | content writing  | 27     |
        | social media     | 27     |
        | copywriting      | 27     |
        | blogging         | 27     |
        | scriptwriting    | 27     |

    Scenario Outline: Trades & Home jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job          | weight |
        | electrical   | 30     |
        | plumbing     | 30     |
        | carpentry    | 30     |
        | HVAC         | 30     |
        | landscaping  | 30     |
        | roofing      | 30     |
        | painting     | 25     |
        | welding      | 35     |
        | masonry      | 35     |
        | tile work    | 30     |
        | flooring     | 35     |
        | construction | 35     |

    Scenario Outline: Tech jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                    | weight |
        | web development        | 35     |
        | app development        | 35     |
        | IT support             | 35     |
        | cybersecurity          | 35     |
        | data entry             | 35     |
        | spreadsheets           | 35     |
        | AI tools               | 35     |
        | coding                 | 35     |
        | software development   | 35     |
        | database help          | 35     |
        | networking             | 40     |
        | data analysis          | 40     |
        | machine learning       | 40     |
        | cloud and DevOps setup | 40     |
        | game development       | 40     |
        | QA testing             | 35     |
        | technical writing      | 35     |

    Scenario Outline: Spiritual jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                 | weight |
        | prayer              | 20     |
        | prophecy            | 40     |
        | pastoral counseling | 40     |
        | Bible study         | 40     |
        | discipleship        | 40     |
        | deliverance prayer  | 40     |
        | spiritual direction | 40     |
        | worship leading     | 40     |
        | evangelism          | 40     |
        | inner healing       | 40     |

    Scenario Outline: Care & Support jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                | weight |
        | childcare          | 35     |
        | elder care         | 35     |
        | pet sitting        | 35     |
        | disability support | 35     |
        | hospital visits    | 35     |
        | grief support      | 35     |
        | mentorship         | 40     |
        | babysitting        | 35     |
        | respite care       | 35     |
        | errand running     | 35     |

    Scenario Outline: Legal & Civic jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                    | weight |
        | legal advice           | 50     |
        | immigration assistance | 50     |
        | tenant rights          | 50     |
        | business formation     | 50     |
        | notary services        | 50     |
        | voting registration    | 50     |
        | advocacy               | 50     |
        | mediation              | 50     |

    Scenario Outline: Wellness jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                        | weight |
        | massage therapy            | 30     |
        | acupuncture                | 50     |
        | nutrition counseling       | 30     |
        | mental health peer support | 30     |
        | sobriety accountability    | 40     |
        | postpartum support         | 40     |
        | life coaching              | 50     |
        | counseling referrals       | 10     |

    Scenario Outline: Business jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                 | weight |
        | marketing           | 50     |
        | business coaching   | 50     |
        | bookkeeping         | 50     |
        | brand strategy      | 50     |
        | sales training      | 50     |
        | SEO                 | 50     |
        | email marketing     | 50     |
        | consulting          | 50     |
        | business planning   | 50     |
        | product photography | 50     |

    Scenario Outline: Sewing & Crafts jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                | weight |
        | sewing             | 30     |
        | tailoring          | 35     |
        | alterations        | 35     |
        | knitting           | 35     |
        | crocheting         | 35     |
        | quilting           | 35     |
        | leatherwork        | 35     |
        | upcycling clothing | 35     |

    Scenario Outline: Language jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job              | weight |
        | Spanish lessons  | 40     |
        | Japanese lessons | 40     |
        | French lessons   | 40     |
        | Mandarin lessons | 40     |
        | ASL              | 40     |
        | translation      | 40     |
        | interpretation   | 40     |
        | English tutoring | 40     |

    Scenario Outline: Animals & Pets jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job              | weight |
        | dog walking      | 20     |
        | pet grooming     | 30     |
        | animal training  | 35     |
        | horse care       | 30     |
        | farm animal care | 30     |
        | aquarium care    | 30     |

    Scenario Outline: Events & Hosting jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                   | weight |
        | event planning        | 35     |
        | event setup           | 33     |
        | decorating            | 35     |
        | photography at events | 35     |
        | sound system          | 40     |
        | MC/hosting            | 35     |
        | cooking for events    | 35     |
        | childcare at events   | 35     |

    Scenario Outline: Medical jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                    | weight |
        | dental                 | 50     |
        | dental assisting       | 50     |
        | surgery                | 50     |
        | nursing                | 50     |
        | general practice       | 50     |
        | family medicine        | 50     |
        | pediatrics             | 50     |
        | cardiology             | 50     |
        | dermatology            | 50     |
        | neurology              | 50     |
        | psychiatry             | 50     |
        | orthopedic surgery     | 50     |
        | gynecology             | 50     |
        | obstetrics             | 50     |
        | oncology               | 50     |
        | radiology              | 50     |
        | anesthesiology         | 50     |
        | emergency medicine     | 50     |
        | ophthalmology          | 50     |
        | ENT care               | 50     |
        | urology                | 50     |
        | endocrinology          | 50     |
        | gastroenterology       | 50     |
        | pulmonology            | 50     |
        | rheumatology           | 50     |
        | nephrology             | 50     |
        | hematology             | 50     |
        | infectious disease     | 50     |
        | allergy care           | 50     |
        | immunology             | 50     |
        | sports medicine        | 50     |
        | physical medicine      | 50     |
        | pathology              | 50     |
        | geriatric medicine     | 50     |
        | internal medicine      | 50     |
        | hospital medicine      | 50     |
        | newborn intensive care | 50     |
        | vascular surgery       | 50     |
        | plastic surgery        | 50     |
        | trauma surgery         | 50     |
        | pain management        | 50     |
        | palliative care        | 50     |
        | medical assisting      | 50     |
        | phlebotomy             | 50     |
        | physical therapy       | 50     |
        | occupational therapy   | 50     |
        | speech therapy         | 50     |
        | chiropractic           | 50     |
        | optometry              | 50     |

    Scenario Outline: Parenting & Family jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                       | weight |
        | birth doula               | 35     |
        | lactation support         | 35     |
        | potty training coaching   | 20     |
        | co-parenting support      | 30     |
        | foster care guidance      | 35     |
        | adoption guidance         | 35     |
        | family game night hosting | 15     |
        | newborn care              | 30     |
        | sibling prep coaching     | 20     |

    Scenario Outline: Career & Job Search jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                         | weight |
        | resume review               | 30     |
        | interview coaching          | 30     |
        | LinkedIn profile help       | 25     |
        | job referrals               | 20     |
        | career change guidance      | 30     |
        | apprenticeship connections  | 25     |
        | cover letter writing        | 25     |
        | salary negotiation coaching | 35     |

    Scenario Outline: Government & Benefits jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                            | weight |
        | SNAP application help          | 40     |
        | WIC application help           | 40     |
        | Medicaid enrollment help       | 40     |
        | disability benefits navigation | 45     |
        | veteran's benefits help        | 45     |
        | ID/passport help               | 30     |
        | unemployment filing help       | 35     |
        | social security navigation     | 45     |

    Scenario Outline: Gardening & Homesteading jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                     | weight |
        | beekeeping              | 25     |
        | composting              | 15     |
        | canning and preserving  | 20     |
        | seed starting           | 15     |
        | chicken keeping         | 20     |
        | orchard care            | 25     |
        | homesteading mentorship | 25     |
        | soil testing            | 20     |

    Scenario Outline: Performing Arts jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                      | weight |
        | acting coaching          | 25     |
        | improv coaching          | 25     |
        | stage combat             | 25     |
        | theater lighting         | 25     |
        | theater tech             | 25     |
        | dance choreography       | 25     |
        | public speaking coaching | 30     |
        | voice acting             | 25     |

    Scenario Outline: Moving & Logistics jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                  | weight |
        | packing services     | 20     |
        | storage organizing   | 20     |
        | downsizing help      | 25     |
        | estate cleanout      | 25     |
        | furniture assembly   | 20     |
        | junk removal         | 20     |
        | moving truck driving | 25     |

    Scenario Outline: Elder Care Specialty jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                         | weight |
        | memory care guidance        | 40     |
        | hospice support             | 40     |
        | medication management       | 40     |
        | home safety assessment      | 30     |
        | fall prevention             | 30     |
        | senior transportation       | 25     |
        | dementia caregiving support | 40     |

    Scenario Outline: Digital Literacy jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                         | weight |
        | smartphone help for seniors | 20     |
        | online banking safety       | 25     |
        | scam awareness training     | 25     |
        | video calling setup         | 15     |
        | email setup help            | 15     |
        | social media safety         | 20     |
        | password management help    | 15     |

    Scenario Outline: Youth & Sports Coaching jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                    | weight |
        | Little League coaching | 20     |
        | referee training       | 20     |
        | youth group leadership | 25     |
        | VBS volunteering       | 20     |
        | after-school tutoring  | 25     |
        | summer camp counseling | 20     |
        | youth mentorship       | 30     |

    Scenario Outline: Personal Care jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                 | weight |
        | haircuts            | 20     |
        | makeup for events   | 20     |
        | wardrobe styling    | 20     |
        | home organizing     | 20     |
        | closet decluttering | 15     |
        | personal shopping   | 15     |

    Scenario Outline: Sustainability jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                         | weight |
        | solar panel guidance        | 30     |
        | energy audits               | 30     |
        | recycling and upcycling     | 15     |
        | water conservation coaching | 20     |
        | rainwater harvesting        | 25     |
        | zero-waste coaching         | 20     |

    Scenario Outline: Cinema jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                   | weight |
        | camera work           | 40     |
        | cinematography        | 40     |
        | story boarding        | 40     |
        | acting                | 40     |
        | directing             | 40     |
        | editing               | 40     |
        | screenplay writing    | 40     |
        | producing             | 40     |
        | computer animation    | 40     |
        | hand drawn animation  | 40     |
        | puppetry building     | 40     |
        | puppetry acting       | 40     |
        | costume design        | 40     |
        | set design            | 40     |
        | miniatures design     | 40     |
        | set construction      | 40     |
        | film legalities       | 50     |
        | casting               | 40     |
        | makeup design         | 40     |
        | music video directing | 40     |
        | sound design          | 40     |
        | sound mixing          | 40     |
        | foley recording       | 40     |
        | color grading         | 40     |
        | visual effects        | 40     |
        | stunt coordination    | 40     |
        | location scouting     | 40     |
        | film scoring          | 40     |
        | set lighting          | 40     |
        | props design          | 40     |
        | script supervising    | 40     |
        | line producing        | 40     |

    Scenario Outline: Restaurant jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                          | weight |
        | line cooking                 | 40     |
        | sauce making                 | 40     |
        | baking                       | 40     |
        | restaurant management        | 50     |
        | cashiering                   | 40     |
        | waiting tables               | 40     |
        | leading the kitchen          | 40     |
        | supervising the kitchen line | 40     |
        | prep cooking                 | 40     |
        | grilling                     | 40     |
        | frying                       | 40     |
        | pastry making                | 40     |
        | dishwashing                  | 40     |
        | greeting and seating guests  | 40     |
        | bussing tables               | 40     |
        | bartending                   | 40     |
        | espresso making              | 40     |
        | running food                 | 40     |
        | serving tables               | 40     |
        | delivery driving             | 40     |
        | restaurant catering          | 40     |
        | menu planning                | 40     |
        | food safety inspection       | 40     |
        | inventory management         | 40     |
        | restaurant cleaning          | 40     |
        | pizza making                 | 40     |

    Scenario Outline: Engineering jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                         | weight |
        | civil engineering           | 50     |
        | structural engineering      | 50     |
        | mechanical engineering      | 50     |
        | electrical engineering      | 50     |
        | chemical engineering        | 50     |
        | environmental engineering   | 50     |
        | geotechnical engineering    | 50     |
        | aerospace engineering       | 50     |
        | biomedical engineering      | 50     |
        | industrial engineering      | 45     |
        | water systems engineering   | 45     |
        | transportation engineering  | 45     |
        | CAD drafting                | 40     |
        | land surveying              | 40     |
        | circuit design              | 40     |
        | robotics programming        | 40     |
        | product prototyping         | 40     |
        | PLC programming             | 40     |
        | 3D printing                 | 35     |
        | inspecting engineering work | 35     |

    Scenario Outline: Architecture & Building jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                      | weight |
        | architectural design     | 50     |
        | drawing home plans       | 40     |
        | inspecting buildings     | 40     |
        | managing construction    | 40     |
        | cost estimating          | 40     |
        | building permit help     | 35     |
        | wheelchair ramp building | 35     |
        | accessibility remodeling | 35     |
        | interior design          | 35     |

    Scenario Outline: Repair & Mechanics jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                          | weight |
        | small engine repair          | 30     |
        | diesel engine repair         | 35     |
        | auto body repair             | 35     |
        | motorcycle repair            | 30     |
        | boat and marine repair       | 35     |
        | appliance repair             | 30     |
        | phone and electronics repair | 30     |
        | tire changing                | 20     |

    Scenario Outline: Church & Ministry jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                                 | weight |
        | church administration               | 25     |
        | Sunday school teaching              | 25     |
        | nursery volunteering                | 25     |
        | small group hosting                 | 25     |
        | choir directing                     | 25     |
        | running church sound and AV         | 25     |
        | serving on the church security team | 25     |
        | maintaining church facilities       | 25     |
        | mission trip planning               | 25     |
        | coordinating benevolence            | 25     |
        | ushering                            | 15     |
        | greeting at church                  | 15     |

    Scenario Outline: Safety & Emergency jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                             | weight |
        | CPR and first aid training      | 35     |
        | disaster relief work            | 40     |
        | emergency preparedness planning | 35     |
        | search and rescue               | 40     |
        | checking fire safety            | 30     |
        | security patrolling             | 30     |

    Scenario Outline: Real Estate & Property jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                         | weight |
        | managing rental property    | 35     |
        | inspecting homes for buyers | 40     |
        | real estate guidance        | 35     |
        | insurance guidance          | 35     |
        | tenant screening            | 30     |
        | pest control                | 30     |
        | tree trimming               | 30     |

    Scenario Outline: Manufacturing & Warehouse jobs
      Then "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                      | weight |
        | machining                | 40     |
        | CNC machining            | 40     |
        | metal fabricating        | 40     |
        | forklift operating       | 30     |
        | assembling products      | 30     |
        | quality control checking | 35     |
        | warehouse packing        | 30     |

  Rule: A few names that aren't in the category lists keep their own weights

    Scenario Outline: Other named weights
      Then an offer named "<job>" earns <weight> TRUtyu per minute

      Examples:
        | job                | weight |
        | ui ux design       | 27     |
        | instrument lessons | 25     |
        | divorce attorney   | 50     |
        | counseling         | 50     |
        | talk therapy       | 50     |
        | mc hosting         | 35     |

  Rule: Custom offers earn a matching job's weight, or their category's average

    Scenario: A custom offer that contains a listed job's name
      Given I added the custom offer "home repair for seniors"
      Then its timer earns "home repair"'s weight of 20 TRUtyu per minute

    Scenario: When a name matches more than one job
      Then the first match in the weights table is used

    Scenario Outline: Category averages for custom offers that match no listed job
      Given I added a custom offer under <category> whose name matches no listed job
      Then its timer earns <average> TRUtyu per minute, the category's average rounded to a whole number

      Examples:
        | category                  | average |
        | Housing                   | 16      |
        | Food                      | 21      |
        | Funding                   | 23      |
        | Transportation            | 22      |
        | Fitness                   | 19      |
        | Education                 | 20      |
        | Schooling                 | 35      |
        | Art & Design              | 26      |
        | Music                     | 25      |
        | Media & Production        | 27      |
        | Trades & Home             | 31      |
        | Tech                      | 36      |
        | Spiritual                 | 38      |
        | Care & Support            | 36      |
        | Legal & Civic             | 50      |
        | Wellness                  | 35      |
        | Business                  | 50      |
        | Sewing & Crafts           | 34      |
        | Language                  | 40      |
        | Animals & Pets            | 29      |
        | Events & Hosting          | 35      |
        | Medical                   | 50      |
        | Parenting & Family        | 28      |
        | Career & Job Search       | 28      |
        | Government & Benefits     | 40      |
        | Gardening & Homesteading  | 21      |
        | Performing Arts           | 26      |
        | Moving & Logistics        | 22      |
        | Elder Care Specialty      | 35      |
        | Digital Literacy          | 19      |
        | Youth & Sports Coaching   | 23      |
        | Personal Care             | 18      |
        | Sustainability            | 23      |
        | Cinema                    | 40      |
        | Restaurant                | 40      |
        | Engineering               | 45      |
        | Architecture & Building   | 39      |
        | Repair & Mechanics        | 31      |
        | Church & Ministry         | 23      |
        | Safety & Emergency        | 35      |
        | Real Estate & Property    | 34      |
        | Manufacturing & Warehouse | 35      |

    Scenario: Averages follow admin changes
      Given an admin changes a job's weight
      Then that job's category average is worked out again

    Scenario: Anything else earns the default weight
      Given an offer matches no listed job and has no category
      Then its timer earns 1 TRUtyu per minute
