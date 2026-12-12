// Job weights: TRUtyu earned per minute (Gherkin files 19 and 32). Generated from file 32's tables, which
// copy the prototype's weights of December 8, 2026; edit here from now on. Admins override any of them
// (job_weight_overrides), and timers already running keep the weight they started with.

/** Personal timers anyone can run, and their weights */
export const PERSONAL_TIMERS = [
	{
		"name": "prayer",
		"weight": 20
	},
	{
		"name": "worship",
		"weight": 15
	},
	{
		"name": "exercising",
		"weight": 15
	},
	{
		"name": "volunteering",
		"weight": 10
	},
	{
		"name": "studying",
		"weight": 7
	},
	{
		"name": "commute",
		"weight": 5
	}
];

/** Every listed job, by category, in the order of the weights table */
export const JOB_CATEGORIES = [
	{
		"id": "housing",
		"label": "Housing",
		"jobs": [
			{
				"name": "room to rent",
				"weight": 5
			},
			{
				"name": "temporary shelter",
				"weight": 10
			},
			{
				"name": "home repair",
				"weight": 20
			},
			{
				"name": "moving help",
				"weight": 10
			},
			{
				"name": "storage space",
				"weight": 1
			},
			{
				"name": "mortgage counseling",
				"weight": 24
			},
			{
				"name": "home cleaning",
				"weight": 24
			},
			{
				"name": "lawn care",
				"weight": 23
			},
			{
				"name": "handyman repairs",
				"weight": 23
			}
		]
	},
	{
		"id": "food",
		"label": "Food",
		"jobs": [
			{
				"name": "meal prep",
				"weight": 20
			},
			{
				"name": "fresh produce",
				"weight": 20
			},
			{
				"name": "baked goods",
				"weight": 20
			},
			{
				"name": "grocery runs",
				"weight": 20
			},
			{
				"name": "catering",
				"weight": 23
			},
			{
				"name": "nutrition coaching",
				"weight": 20
			},
			{
				"name": "food preservation",
				"weight": 20
			},
			{
				"name": "cooking lessons",
				"weight": 25
			},
			{
				"name": "garden produce",
				"weight": 20
			}
		]
	},
	{
		"id": "funding",
		"label": "Funding",
		"jobs": [
			{
				"name": "small business mentoring",
				"weight": 20
			},
			{
				"name": "grant writing",
				"weight": 25
			},
			{
				"name": "budgeting coaching",
				"weight": 20
			},
			{
				"name": "fundraising help",
				"weight": 20
			},
			{
				"name": "accounting",
				"weight": 25
			},
			{
				"name": "tax prep",
				"weight": 25
			},
			{
				"name": "crowdfunding strategy",
				"weight": 20
			},
			{
				"name": "financial planning",
				"weight": 25
			}
		]
	},
	{
		"id": "transport",
		"label": "Transportation",
		"jobs": [
			{
				"name": "rides to appointments",
				"weight": 25
			},
			{
				"name": "airport pickup",
				"weight": 20
			},
			{
				"name": "vehicle repair",
				"weight": 25
			},
			{
				"name": "car maintenance",
				"weight": 20
			},
			{
				"name": "moving transport",
				"weight": 20
			},
			{
				"name": "bike repair",
				"weight": 20
			},
			{
				"name": "car rides",
				"weight": 25
			}
		]
	},
	{
		"id": "fitness",
		"label": "Fitness",
		"jobs": [
			{
				"name": "personal training",
				"weight": 20
			},
			{
				"name": "running coaching",
				"weight": 20
			},
			{
				"name": "sports coaching",
				"weight": 20
			},
			{
				"name": "hiking together",
				"weight": 15
			},
			{
				"name": "swimming lessons",
				"weight": 20
			},
			{
				"name": "fitness accountability",
				"weight": 20
			},
			{
				"name": "dance lessons",
				"weight": 20
			}
		]
	},
	{
		"id": "education",
		"label": "Education",
		"jobs": [
			{
				"name": "tutoring",
				"weight": 20
			},
			{
				"name": "college prep",
				"weight": 20
			},
			{
				"name": "literacy coaching",
				"weight": 20
			},
			{
				"name": "ESL lessons",
				"weight": 20
			},
			{
				"name": "language lessons",
				"weight": 20
			},
			{
				"name": "homeschool co-op",
				"weight": 20
			},
			{
				"name": "special needs support",
				"weight": 20
			},
			{
				"name": "SAT prep",
				"weight": 20
			},
			{
				"name": "math tutoring",
				"weight": 20
			},
			{
				"name": "reading tutoring",
				"weight": 20
			}
		]
	},
	{
		"id": "schooling",
		"label": "Schooling",
		"jobs": [
			{
				"name": "classroom teaching",
				"weight": 35
			},
			{
				"name": "substitute teaching",
				"weight": 35
			},
			{
				"name": "classroom assisting",
				"weight": 35
			},
			{
				"name": "preschool teaching",
				"weight": 35
			},
			{
				"name": "special education teaching",
				"weight": 35
			},
			{
				"name": "reading intervention",
				"weight": 35
			},
			{
				"name": "school counseling",
				"weight": 35
			},
			{
				"name": "school nursing",
				"weight": 35
			},
			{
				"name": "school psychology",
				"weight": 35
			},
			{
				"name": "school social work",
				"weight": 35
			},
			{
				"name": "speech-language pathology",
				"weight": 35
			},
			{
				"name": "running the school library",
				"weight": 35
			},
			{
				"name": "leading a school",
				"weight": 35
			},
			{
				"name": "assisting the principal",
				"weight": 35
			},
			{
				"name": "school administration",
				"weight": 35
			},
			{
				"name": "running the school office",
				"weight": 35
			},
			{
				"name": "keeping student records",
				"weight": 35
			},
			{
				"name": "coordinating admissions",
				"weight": 35
			},
			{
				"name": "curriculum development",
				"weight": 35
			},
			{
				"name": "instructional coaching",
				"weight": 35
			},
			{
				"name": "school bus driving",
				"weight": 35
			},
			{
				"name": "crosswalk guarding",
				"weight": 35
			},
			{
				"name": "school custodial work",
				"weight": 35
			},
			{
				"name": "cafeteria serving",
				"weight": 35
			},
			{
				"name": "lunch and recess supervising",
				"weight": 35
			},
			{
				"name": "running after-school programs",
				"weight": 35
			},
			{
				"name": "directing athletics",
				"weight": 35
			},
			{
				"name": "directing the school band",
				"weight": 35
			},
			{
				"name": "school IT support",
				"weight": 35
			},
			{
				"name": "test proctoring",
				"weight": 35
			},
			{
				"name": "chaperoning field trips",
				"weight": 35
			},
			{
				"name": "school chaplaincy",
				"weight": 35
			}
		]
	},
	{
		"id": "art",
		"label": "Art & Design",
		"jobs": [
			{
				"name": "graphic design",
				"weight": 25
			},
			{
				"name": "illustration",
				"weight": 25
			},
			{
				"name": "logo design",
				"weight": 25
			},
			{
				"name": "painting",
				"weight": 25
			},
			{
				"name": "mural art",
				"weight": 25
			},
			{
				"name": "photography",
				"weight": 25
			},
			{
				"name": "video editing",
				"weight": 27
			},
			{
				"name": "3D modeling",
				"weight": 27
			},
			{
				"name": "web design",
				"weight": 27
			},
			{
				"name": "UI/UX design",
				"weight": 27
			}
		]
	},
	{
		"id": "music",
		"label": "Music",
		"jobs": [
			{
				"name": "guitar lessons",
				"weight": 25
			},
			{
				"name": "piano lessons",
				"weight": 25
			},
			{
				"name": "drum lessons",
				"weight": 25
			},
			{
				"name": "vocal coaching",
				"weight": 25
			},
			{
				"name": "songwriting",
				"weight": 25
			},
			{
				"name": "music theory",
				"weight": 25
			},
			{
				"name": "music production",
				"weight": 25
			},
			{
				"name": "audio mixing",
				"weight": 25
			},
			{
				"name": "bass lessons",
				"weight": 25
			},
			{
				"name": "violin lessons",
				"weight": 25
			},
			{
				"name": "piano playing",
				"weight": 25
			},
			{
				"name": "singing",
				"weight": 25
			},
			{
				"name": "guitar playing",
				"weight": 25
			},
			{
				"name": "bass playing",
				"weight": 25
			},
			{
				"name": "drum playing",
				"weight": 25
			},
			{
				"name": "flute playing",
				"weight": 25
			},
			{
				"name": "clarinet playing",
				"weight": 25
			},
			{
				"name": "violin playing",
				"weight": 25
			},
			{
				"name": "banjo playing",
				"weight": 25
			},
			{
				"name": "viola playing",
				"weight": 25
			},
			{
				"name": "trumpet playing",
				"weight": 25
			},
			{
				"name": "tuba playing",
				"weight": 25
			},
			{
				"name": "french horn playing",
				"weight": 25
			},
			{
				"name": "trombone playing",
				"weight": 25
			},
			{
				"name": "cello playing",
				"weight": 25
			},
			{
				"name": "saxophone playing",
				"weight": 25
			},
			{
				"name": "harp playing",
				"weight": 25
			},
			{
				"name": "ukulele playing",
				"weight": 25
			},
			{
				"name": "mandolin playing",
				"weight": 25
			},
			{
				"name": "accordion playing",
				"weight": 25
			},
			{
				"name": "organ playing",
				"weight": 25
			},
			{
				"name": "music management",
				"weight": 30
			},
			{
				"name": "live sound production",
				"weight": 25
			},
			{
				"name": "music performance",
				"weight": 25
			}
		]
	},
	{
		"id": "media",
		"label": "Media & Production",
		"jobs": [
			{
				"name": "podcast editing",
				"weight": 25
			},
			{
				"name": "video production",
				"weight": 27
			},
			{
				"name": "YouTube strategy",
				"weight": 25
			},
			{
				"name": "livestream setup",
				"weight": 27
			},
			{
				"name": "content writing",
				"weight": 27
			},
			{
				"name": "social media",
				"weight": 27
			},
			{
				"name": "copywriting",
				"weight": 27
			},
			{
				"name": "blogging",
				"weight": 27
			},
			{
				"name": "scriptwriting",
				"weight": 27
			}
		]
	},
	{
		"id": "trades",
		"label": "Trades & Home",
		"jobs": [
			{
				"name": "electrical",
				"weight": 30
			},
			{
				"name": "plumbing",
				"weight": 30
			},
			{
				"name": "carpentry",
				"weight": 30
			},
			{
				"name": "HVAC",
				"weight": 30
			},
			{
				"name": "landscaping",
				"weight": 30
			},
			{
				"name": "roofing",
				"weight": 30
			},
			{
				"name": "painting",
				"weight": 25
			},
			{
				"name": "welding",
				"weight": 35
			},
			{
				"name": "masonry",
				"weight": 35
			},
			{
				"name": "tile work",
				"weight": 30
			},
			{
				"name": "flooring",
				"weight": 35
			},
			{
				"name": "construction",
				"weight": 35
			}
		]
	},
	{
		"id": "tech",
		"label": "Tech",
		"jobs": [
			{
				"name": "web development",
				"weight": 35
			},
			{
				"name": "app development",
				"weight": 35
			},
			{
				"name": "IT support",
				"weight": 35
			},
			{
				"name": "cybersecurity",
				"weight": 35
			},
			{
				"name": "data entry",
				"weight": 35
			},
			{
				"name": "spreadsheets",
				"weight": 35
			},
			{
				"name": "AI tools",
				"weight": 35
			},
			{
				"name": "coding",
				"weight": 35
			},
			{
				"name": "software development",
				"weight": 35
			},
			{
				"name": "database help",
				"weight": 35
			},
			{
				"name": "networking",
				"weight": 40
			},
			{
				"name": "data analysis",
				"weight": 40
			},
			{
				"name": "machine learning",
				"weight": 40
			},
			{
				"name": "cloud and DevOps setup",
				"weight": 40
			},
			{
				"name": "game development",
				"weight": 40
			},
			{
				"name": "QA testing",
				"weight": 35
			},
			{
				"name": "technical writing",
				"weight": 35
			}
		]
	},
	{
		"id": "spiritual",
		"label": "Spiritual",
		"jobs": [
			{
				"name": "prayer",
				"weight": 20
			},
			{
				"name": "prophecy",
				"weight": 40
			},
			{
				"name": "pastoral counseling",
				"weight": 40
			},
			{
				"name": "Bible study",
				"weight": 40
			},
			{
				"name": "discipleship",
				"weight": 40
			},
			{
				"name": "deliverance prayer",
				"weight": 40
			},
			{
				"name": "spiritual direction",
				"weight": 40
			},
			{
				"name": "worship leading",
				"weight": 40
			},
			{
				"name": "evangelism",
				"weight": 40
			},
			{
				"name": "inner healing",
				"weight": 40
			}
		]
	},
	{
		"id": "care",
		"label": "Care & Support",
		"jobs": [
			{
				"name": "childcare",
				"weight": 35
			},
			{
				"name": "elder care",
				"weight": 35
			},
			{
				"name": "pet sitting",
				"weight": 35
			},
			{
				"name": "disability support",
				"weight": 35
			},
			{
				"name": "hospital visits",
				"weight": 35
			},
			{
				"name": "grief support",
				"weight": 35
			},
			{
				"name": "mentorship",
				"weight": 40
			},
			{
				"name": "babysitting",
				"weight": 35
			},
			{
				"name": "respite care",
				"weight": 35
			},
			{
				"name": "errand running",
				"weight": 35
			}
		]
	},
	{
		"id": "legal",
		"label": "Legal & Civic",
		"jobs": [
			{
				"name": "legal advice",
				"weight": 50
			},
			{
				"name": "immigration assistance",
				"weight": 50
			},
			{
				"name": "tenant rights",
				"weight": 50
			},
			{
				"name": "business formation",
				"weight": 50
			},
			{
				"name": "notary services",
				"weight": 50
			},
			{
				"name": "voting registration",
				"weight": 50
			},
			{
				"name": "advocacy",
				"weight": 50
			},
			{
				"name": "mediation",
				"weight": 50
			}
		]
	},
	{
		"id": "wellness",
		"label": "Wellness",
		"jobs": [
			{
				"name": "massage therapy",
				"weight": 30
			},
			{
				"name": "acupuncture",
				"weight": 50
			},
			{
				"name": "nutrition counseling",
				"weight": 30
			},
			{
				"name": "mental health peer support",
				"weight": 30
			},
			{
				"name": "sobriety accountability",
				"weight": 40
			},
			{
				"name": "postpartum support",
				"weight": 40
			},
			{
				"name": "life coaching",
				"weight": 50
			},
			{
				"name": "counseling referrals",
				"weight": 10
			}
		]
	},
	{
		"id": "business",
		"label": "Business",
		"jobs": [
			{
				"name": "marketing",
				"weight": 50
			},
			{
				"name": "business coaching",
				"weight": 50
			},
			{
				"name": "bookkeeping",
				"weight": 50
			},
			{
				"name": "brand strategy",
				"weight": 50
			},
			{
				"name": "sales training",
				"weight": 50
			},
			{
				"name": "SEO",
				"weight": 50
			},
			{
				"name": "email marketing",
				"weight": 50
			},
			{
				"name": "consulting",
				"weight": 50
			},
			{
				"name": "business planning",
				"weight": 50
			},
			{
				"name": "product photography",
				"weight": 50
			}
		]
	},
	{
		"id": "sewing",
		"label": "Sewing & Crafts",
		"jobs": [
			{
				"name": "sewing",
				"weight": 30
			},
			{
				"name": "tailoring",
				"weight": 35
			},
			{
				"name": "alterations",
				"weight": 35
			},
			{
				"name": "knitting",
				"weight": 35
			},
			{
				"name": "crocheting",
				"weight": 35
			},
			{
				"name": "quilting",
				"weight": 35
			},
			{
				"name": "leatherwork",
				"weight": 35
			},
			{
				"name": "upcycling clothing",
				"weight": 35
			}
		]
	},
	{
		"id": "language",
		"label": "Language",
		"jobs": [
			{
				"name": "Spanish lessons",
				"weight": 40
			},
			{
				"name": "Japanese lessons",
				"weight": 40
			},
			{
				"name": "French lessons",
				"weight": 40
			},
			{
				"name": "Mandarin lessons",
				"weight": 40
			},
			{
				"name": "ASL",
				"weight": 40
			},
			{
				"name": "translation",
				"weight": 40
			},
			{
				"name": "interpretation",
				"weight": 40
			},
			{
				"name": "English tutoring",
				"weight": 40
			}
		]
	},
	{
		"id": "animals",
		"label": "Animals & Pets",
		"jobs": [
			{
				"name": "dog walking",
				"weight": 20
			},
			{
				"name": "pet grooming",
				"weight": 30
			},
			{
				"name": "animal training",
				"weight": 35
			},
			{
				"name": "horse care",
				"weight": 30
			},
			{
				"name": "farm animal care",
				"weight": 30
			},
			{
				"name": "aquarium care",
				"weight": 30
			}
		]
	},
	{
		"id": "events",
		"label": "Events & Hosting",
		"jobs": [
			{
				"name": "event planning",
				"weight": 35
			},
			{
				"name": "event setup",
				"weight": 33
			},
			{
				"name": "decorating",
				"weight": 35
			},
			{
				"name": "photography at events",
				"weight": 35
			},
			{
				"name": "sound system",
				"weight": 40
			},
			{
				"name": "MC/hosting",
				"weight": 35
			},
			{
				"name": "cooking for events",
				"weight": 35
			},
			{
				"name": "childcare at events",
				"weight": 35
			}
		]
	},
	{
		"id": "medical",
		"label": "Medical",
		"jobs": [
			{
				"name": "dental",
				"weight": 50
			},
			{
				"name": "dental assisting",
				"weight": 50
			},
			{
				"name": "surgery",
				"weight": 50
			},
			{
				"name": "nursing",
				"weight": 50
			},
			{
				"name": "general practice",
				"weight": 50
			},
			{
				"name": "family medicine",
				"weight": 50
			},
			{
				"name": "pediatrics",
				"weight": 50
			},
			{
				"name": "cardiology",
				"weight": 50
			},
			{
				"name": "dermatology",
				"weight": 50
			},
			{
				"name": "neurology",
				"weight": 50
			},
			{
				"name": "psychiatry",
				"weight": 50
			},
			{
				"name": "orthopedic surgery",
				"weight": 50
			},
			{
				"name": "gynecology",
				"weight": 50
			},
			{
				"name": "obstetrics",
				"weight": 50
			},
			{
				"name": "oncology",
				"weight": 50
			},
			{
				"name": "radiology",
				"weight": 50
			},
			{
				"name": "anesthesiology",
				"weight": 50
			},
			{
				"name": "emergency medicine",
				"weight": 50
			},
			{
				"name": "ophthalmology",
				"weight": 50
			},
			{
				"name": "ENT care",
				"weight": 50
			},
			{
				"name": "urology",
				"weight": 50
			},
			{
				"name": "endocrinology",
				"weight": 50
			},
			{
				"name": "gastroenterology",
				"weight": 50
			},
			{
				"name": "pulmonology",
				"weight": 50
			},
			{
				"name": "rheumatology",
				"weight": 50
			},
			{
				"name": "nephrology",
				"weight": 50
			},
			{
				"name": "hematology",
				"weight": 50
			},
			{
				"name": "infectious disease",
				"weight": 50
			},
			{
				"name": "allergy care",
				"weight": 50
			},
			{
				"name": "immunology",
				"weight": 50
			},
			{
				"name": "sports medicine",
				"weight": 50
			},
			{
				"name": "physical medicine",
				"weight": 50
			},
			{
				"name": "pathology",
				"weight": 50
			},
			{
				"name": "geriatric medicine",
				"weight": 50
			},
			{
				"name": "internal medicine",
				"weight": 50
			},
			{
				"name": "hospital medicine",
				"weight": 50
			},
			{
				"name": "newborn intensive care",
				"weight": 50
			},
			{
				"name": "vascular surgery",
				"weight": 50
			},
			{
				"name": "plastic surgery",
				"weight": 50
			},
			{
				"name": "trauma surgery",
				"weight": 50
			},
			{
				"name": "pain management",
				"weight": 50
			},
			{
				"name": "palliative care",
				"weight": 50
			},
			{
				"name": "medical assisting",
				"weight": 50
			},
			{
				"name": "phlebotomy",
				"weight": 50
			},
			{
				"name": "physical therapy",
				"weight": 50
			},
			{
				"name": "occupational therapy",
				"weight": 50
			},
			{
				"name": "speech therapy",
				"weight": 50
			},
			{
				"name": "chiropractic",
				"weight": 50
			},
			{
				"name": "optometry",
				"weight": 50
			}
		]
	},
	{
		"id": "parenting",
		"label": "Parenting & Family",
		"jobs": [
			{
				"name": "birth doula",
				"weight": 35
			},
			{
				"name": "lactation support",
				"weight": 35
			},
			{
				"name": "potty training coaching",
				"weight": 20
			},
			{
				"name": "co-parenting support",
				"weight": 30
			},
			{
				"name": "foster care guidance",
				"weight": 35
			},
			{
				"name": "adoption guidance",
				"weight": 35
			},
			{
				"name": "family game night hosting",
				"weight": 15
			},
			{
				"name": "newborn care",
				"weight": 30
			},
			{
				"name": "sibling prep coaching",
				"weight": 20
			}
		]
	},
	{
		"id": "career",
		"label": "Career & Job Search",
		"jobs": [
			{
				"name": "resume review",
				"weight": 30
			},
			{
				"name": "interview coaching",
				"weight": 30
			},
			{
				"name": "LinkedIn profile help",
				"weight": 25
			},
			{
				"name": "job referrals",
				"weight": 20
			},
			{
				"name": "career change guidance",
				"weight": 30
			},
			{
				"name": "apprenticeship connections",
				"weight": 25
			},
			{
				"name": "cover letter writing",
				"weight": 25
			},
			{
				"name": "salary negotiation coaching",
				"weight": 35
			}
		]
	},
	{
		"id": "govbenefits",
		"label": "Government & Benefits",
		"jobs": [
			{
				"name": "SNAP application help",
				"weight": 40
			},
			{
				"name": "WIC application help",
				"weight": 40
			},
			{
				"name": "Medicaid enrollment help",
				"weight": 40
			},
			{
				"name": "disability benefits navigation",
				"weight": 45
			},
			{
				"name": "veteran's benefits help",
				"weight": 45
			},
			{
				"name": "ID/passport help",
				"weight": 30
			},
			{
				"name": "unemployment filing help",
				"weight": 35
			},
			{
				"name": "social security navigation",
				"weight": 45
			}
		]
	},
	{
		"id": "garden",
		"label": "Gardening & Homesteading",
		"jobs": [
			{
				"name": "beekeeping",
				"weight": 25
			},
			{
				"name": "composting",
				"weight": 15
			},
			{
				"name": "canning and preserving",
				"weight": 20
			},
			{
				"name": "seed starting",
				"weight": 15
			},
			{
				"name": "chicken keeping",
				"weight": 20
			},
			{
				"name": "orchard care",
				"weight": 25
			},
			{
				"name": "homesteading mentorship",
				"weight": 25
			},
			{
				"name": "soil testing",
				"weight": 20
			}
		]
	},
	{
		"id": "performing",
		"label": "Performing Arts",
		"jobs": [
			{
				"name": "acting coaching",
				"weight": 25
			},
			{
				"name": "improv coaching",
				"weight": 25
			},
			{
				"name": "stage combat",
				"weight": 25
			},
			{
				"name": "theater lighting",
				"weight": 25
			},
			{
				"name": "theater tech",
				"weight": 25
			},
			{
				"name": "dance choreography",
				"weight": 25
			},
			{
				"name": "public speaking coaching",
				"weight": 30
			},
			{
				"name": "voice acting",
				"weight": 25
			}
		]
	},
	{
		"id": "moving",
		"label": "Moving & Logistics",
		"jobs": [
			{
				"name": "packing services",
				"weight": 20
			},
			{
				"name": "storage organizing",
				"weight": 20
			},
			{
				"name": "downsizing help",
				"weight": 25
			},
			{
				"name": "estate cleanout",
				"weight": 25
			},
			{
				"name": "furniture assembly",
				"weight": 20
			},
			{
				"name": "junk removal",
				"weight": 20
			},
			{
				"name": "moving truck driving",
				"weight": 25
			}
		]
	},
	{
		"id": "eldercare",
		"label": "Elder Care Specialty",
		"jobs": [
			{
				"name": "memory care guidance",
				"weight": 40
			},
			{
				"name": "hospice support",
				"weight": 40
			},
			{
				"name": "medication management",
				"weight": 40
			},
			{
				"name": "home safety assessment",
				"weight": 30
			},
			{
				"name": "fall prevention",
				"weight": 30
			},
			{
				"name": "senior transportation",
				"weight": 25
			},
			{
				"name": "dementia caregiving support",
				"weight": 40
			}
		]
	},
	{
		"id": "digital",
		"label": "Digital Literacy",
		"jobs": [
			{
				"name": "smartphone help for seniors",
				"weight": 20
			},
			{
				"name": "online banking safety",
				"weight": 25
			},
			{
				"name": "scam awareness training",
				"weight": 25
			},
			{
				"name": "video calling setup",
				"weight": 15
			},
			{
				"name": "email setup help",
				"weight": 15
			},
			{
				"name": "social media safety",
				"weight": 20
			},
			{
				"name": "password management help",
				"weight": 15
			}
		]
	},
	{
		"id": "youth",
		"label": "Youth & Sports Coaching",
		"jobs": [
			{
				"name": "Little League coaching",
				"weight": 20
			},
			{
				"name": "referee training",
				"weight": 20
			},
			{
				"name": "youth group leadership",
				"weight": 25
			},
			{
				"name": "VBS volunteering",
				"weight": 20
			},
			{
				"name": "after-school tutoring",
				"weight": 25
			},
			{
				"name": "summer camp counseling",
				"weight": 20
			},
			{
				"name": "youth mentorship",
				"weight": 30
			}
		]
	},
	{
		"id": "personal",
		"label": "Personal Care",
		"jobs": [
			{
				"name": "haircuts",
				"weight": 20
			},
			{
				"name": "makeup for events",
				"weight": 20
			},
			{
				"name": "wardrobe styling",
				"weight": 20
			},
			{
				"name": "home organizing",
				"weight": 20
			},
			{
				"name": "closet decluttering",
				"weight": 15
			},
			{
				"name": "personal shopping",
				"weight": 15
			}
		]
	},
	{
		"id": "sustain",
		"label": "Sustainability",
		"jobs": [
			{
				"name": "solar panel guidance",
				"weight": 30
			},
			{
				"name": "energy audits",
				"weight": 30
			},
			{
				"name": "recycling and upcycling",
				"weight": 15
			},
			{
				"name": "water conservation coaching",
				"weight": 20
			},
			{
				"name": "rainwater harvesting",
				"weight": 25
			},
			{
				"name": "zero-waste coaching",
				"weight": 20
			}
		]
	},
	{
		"id": "cinema",
		"label": "Cinema",
		"jobs": [
			{
				"name": "camera work",
				"weight": 40
			},
			{
				"name": "cinematography",
				"weight": 40
			},
			{
				"name": "story boarding",
				"weight": 40
			},
			{
				"name": "acting",
				"weight": 40
			},
			{
				"name": "directing",
				"weight": 40
			},
			{
				"name": "editing",
				"weight": 40
			},
			{
				"name": "screenplay writing",
				"weight": 40
			},
			{
				"name": "producing",
				"weight": 40
			},
			{
				"name": "computer animation",
				"weight": 40
			},
			{
				"name": "hand drawn animation",
				"weight": 40
			},
			{
				"name": "puppetry building",
				"weight": 40
			},
			{
				"name": "puppetry acting",
				"weight": 40
			},
			{
				"name": "costume design",
				"weight": 40
			},
			{
				"name": "set design",
				"weight": 40
			},
			{
				"name": "miniatures design",
				"weight": 40
			},
			{
				"name": "set construction",
				"weight": 40
			},
			{
				"name": "film legalities",
				"weight": 50
			},
			{
				"name": "casting",
				"weight": 40
			},
			{
				"name": "makeup design",
				"weight": 40
			},
			{
				"name": "music video directing",
				"weight": 40
			},
			{
				"name": "sound design",
				"weight": 40
			},
			{
				"name": "sound mixing",
				"weight": 40
			},
			{
				"name": "foley recording",
				"weight": 40
			},
			{
				"name": "color grading",
				"weight": 40
			},
			{
				"name": "visual effects",
				"weight": 40
			},
			{
				"name": "stunt coordination",
				"weight": 40
			},
			{
				"name": "location scouting",
				"weight": 40
			},
			{
				"name": "film scoring",
				"weight": 40
			},
			{
				"name": "set lighting",
				"weight": 40
			},
			{
				"name": "props design",
				"weight": 40
			},
			{
				"name": "script supervising",
				"weight": 40
			},
			{
				"name": "line producing",
				"weight": 40
			}
		]
	},
	{
		"id": "restaurant",
		"label": "Restaurant",
		"jobs": [
			{
				"name": "line cooking",
				"weight": 40
			},
			{
				"name": "sauce making",
				"weight": 40
			},
			{
				"name": "baking",
				"weight": 40
			},
			{
				"name": "restaurant management",
				"weight": 50
			},
			{
				"name": "cashiering",
				"weight": 40
			},
			{
				"name": "waiting tables",
				"weight": 40
			},
			{
				"name": "leading the kitchen",
				"weight": 40
			},
			{
				"name": "supervising the kitchen line",
				"weight": 40
			},
			{
				"name": "prep cooking",
				"weight": 40
			},
			{
				"name": "grilling",
				"weight": 40
			},
			{
				"name": "frying",
				"weight": 40
			},
			{
				"name": "pastry making",
				"weight": 40
			},
			{
				"name": "dishwashing",
				"weight": 40
			},
			{
				"name": "greeting and seating guests",
				"weight": 40
			},
			{
				"name": "bussing tables",
				"weight": 40
			},
			{
				"name": "bartending",
				"weight": 40
			},
			{
				"name": "espresso making",
				"weight": 40
			},
			{
				"name": "running food",
				"weight": 40
			},
			{
				"name": "serving tables",
				"weight": 40
			},
			{
				"name": "delivery driving",
				"weight": 40
			},
			{
				"name": "restaurant catering",
				"weight": 40
			},
			{
				"name": "menu planning",
				"weight": 40
			},
			{
				"name": "food safety inspection",
				"weight": 40
			},
			{
				"name": "inventory management",
				"weight": 40
			},
			{
				"name": "restaurant cleaning",
				"weight": 40
			},
			{
				"name": "pizza making",
				"weight": 40
			}
		]
	},
	{
		"id": "engineering",
		"label": "Engineering",
		"jobs": [
			{
				"name": "civil engineering",
				"weight": 50
			},
			{
				"name": "structural engineering",
				"weight": 50
			},
			{
				"name": "mechanical engineering",
				"weight": 50
			},
			{
				"name": "electrical engineering",
				"weight": 50
			},
			{
				"name": "chemical engineering",
				"weight": 50
			},
			{
				"name": "environmental engineering",
				"weight": 50
			},
			{
				"name": "geotechnical engineering",
				"weight": 50
			},
			{
				"name": "aerospace engineering",
				"weight": 50
			},
			{
				"name": "biomedical engineering",
				"weight": 50
			},
			{
				"name": "industrial engineering",
				"weight": 45
			},
			{
				"name": "water systems engineering",
				"weight": 45
			},
			{
				"name": "transportation engineering",
				"weight": 45
			},
			{
				"name": "CAD drafting",
				"weight": 40
			},
			{
				"name": "land surveying",
				"weight": 40
			},
			{
				"name": "circuit design",
				"weight": 40
			},
			{
				"name": "robotics programming",
				"weight": 40
			},
			{
				"name": "product prototyping",
				"weight": 40
			},
			{
				"name": "PLC programming",
				"weight": 40
			},
			{
				"name": "3D printing",
				"weight": 35
			},
			{
				"name": "inspecting engineering work",
				"weight": 35
			}
		]
	},
	{
		"id": "architecture",
		"label": "Architecture & Building",
		"jobs": [
			{
				"name": "architectural design",
				"weight": 50
			},
			{
				"name": "drawing home plans",
				"weight": 40
			},
			{
				"name": "inspecting buildings",
				"weight": 40
			},
			{
				"name": "managing construction",
				"weight": 40
			},
			{
				"name": "cost estimating",
				"weight": 40
			},
			{
				"name": "building permit help",
				"weight": 35
			},
			{
				"name": "wheelchair ramp building",
				"weight": 35
			},
			{
				"name": "accessibility remodeling",
				"weight": 35
			},
			{
				"name": "interior design",
				"weight": 35
			}
		]
	},
	{
		"id": "repair",
		"label": "Repair & Mechanics",
		"jobs": [
			{
				"name": "small engine repair",
				"weight": 30
			},
			{
				"name": "diesel engine repair",
				"weight": 35
			},
			{
				"name": "auto body repair",
				"weight": 35
			},
			{
				"name": "motorcycle repair",
				"weight": 30
			},
			{
				"name": "boat and marine repair",
				"weight": 35
			},
			{
				"name": "appliance repair",
				"weight": 30
			},
			{
				"name": "phone and electronics repair",
				"weight": 30
			},
			{
				"name": "tire changing",
				"weight": 20
			}
		]
	},
	{
		"id": "ministry",
		"label": "Church & Ministry",
		"jobs": [
			{
				"name": "church administration",
				"weight": 25
			},
			{
				"name": "Sunday school teaching",
				"weight": 25
			},
			{
				"name": "nursery volunteering",
				"weight": 25
			},
			{
				"name": "small group hosting",
				"weight": 25
			},
			{
				"name": "choir directing",
				"weight": 25
			},
			{
				"name": "running church sound and AV",
				"weight": 25
			},
			{
				"name": "serving on the church security team",
				"weight": 25
			},
			{
				"name": "maintaining church facilities",
				"weight": 25
			},
			{
				"name": "mission trip planning",
				"weight": 25
			},
			{
				"name": "coordinating benevolence",
				"weight": 25
			},
			{
				"name": "ushering",
				"weight": 15
			},
			{
				"name": "greeting at church",
				"weight": 15
			}
		]
	},
	{
		"id": "safety",
		"label": "Safety & Emergency",
		"jobs": [
			{
				"name": "CPR and first aid training",
				"weight": 35
			},
			{
				"name": "disaster relief work",
				"weight": 40
			},
			{
				"name": "emergency preparedness planning",
				"weight": 35
			},
			{
				"name": "search and rescue",
				"weight": 40
			},
			{
				"name": "checking fire safety",
				"weight": 30
			},
			{
				"name": "security patrolling",
				"weight": 30
			}
		]
	},
	{
		"id": "property",
		"label": "Real Estate & Property",
		"jobs": [
			{
				"name": "managing rental property",
				"weight": 35
			},
			{
				"name": "inspecting homes for buyers",
				"weight": 40
			},
			{
				"name": "real estate guidance",
				"weight": 35
			},
			{
				"name": "insurance guidance",
				"weight": 35
			},
			{
				"name": "tenant screening",
				"weight": 30
			},
			{
				"name": "pest control",
				"weight": 30
			},
			{
				"name": "tree trimming",
				"weight": 30
			}
		]
	},
	{
		"id": "manufacturing",
		"label": "Manufacturing & Warehouse",
		"jobs": [
			{
				"name": "machining",
				"weight": 40
			},
			{
				"name": "CNC machining",
				"weight": 40
			},
			{
				"name": "metal fabricating",
				"weight": 40
			},
			{
				"name": "forklift operating",
				"weight": 30
			},
			{
				"name": "assembling products",
				"weight": 30
			},
			{
				"name": "quality control checking",
				"weight": 35
			},
			{
				"name": "warehouse packing",
				"weight": 30
			}
		]
	}
];

/** A few names outside the category lists that keep their own weights */
export const OTHER_WEIGHTS = [
	{
		"name": "ui ux design",
		"weight": 27
	},
	{
		"name": "instrument lessons",
		"weight": 25
	},
	{
		"name": "divorce attorney",
		"weight": 50
	},
	{
		"name": "counseling",
		"weight": 50
	},
	{
		"name": "talk therapy",
		"weight": 50
	},
	{
		"name": "mc hosting",
		"weight": 35
	}
];
