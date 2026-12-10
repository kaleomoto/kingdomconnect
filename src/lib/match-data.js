// Offer and need categories, copied from the prototype (kingdom-connect.jsx, OFFER_CATEGORIES).
// Members can add their own items under a category; those are stored in the database (match_items).
// Generated once from the prototype; edit here from now on.
export const MATCH_CATEGORIES = [
	{
		id: "housing",
		label: "🏠 Housing",
		color: "#7c3aed",
		items: [
			"room to rent",
			"temporary shelter",
			"home repair",
			"moving help",
			"storage space",
			"mortgage counseling",
			"home cleaning",
			"lawn care",
			"handyman repairs"
		]
	},
	{
		id: "food",
		label: "🍽️ Food",
		color: "#d97706",
		items: [
			"meal prep",
			"fresh produce",
			"baked goods",
			"grocery runs",
			"catering",
			"nutrition coaching",
			"food preservation",
			"cooking lessons",
			"garden produce"
		]
	},
	{
		id: "funding",
		label: "💰 Funding",
		color: "#059669",
		items: [
			"small business mentoring",
			"grant writing",
			"budgeting coaching",
			"fundraising help",
			"accounting",
			"tax prep",
			"crowdfunding strategy",
			"financial planning"
		]
	},
	{
		id: "transport",
		label: "🚗 Transportation",
		color: "#0369a1",
		items: [
			"rides to appointments",
			"airport pickup",
			"vehicle repair",
			"car maintenance",
			"moving transport",
			"bike repair",
			"car rides"
		]
	},
	{
		id: "fitness",
		label: "🏋️ Fitness",
		color: "#dc2626",
		items: [
			"personal training",
			"running coaching",
			"sports coaching",
			"hiking together",
			"swimming lessons",
			"fitness accountability",
			"dance lessons"
		]
	},
	{
		id: "education",
		label: "📚 Education",
		color: "#7c3aed",
		items: [
			"tutoring",
			"college prep",
			"literacy coaching",
			"ESL lessons",
			"language lessons",
			"homeschool co-op",
			"special needs support",
			"SAT prep",
			"math tutoring",
			"reading tutoring"
		]
	},
	{
		id: "schooling",
		label: "🏫 Schooling",
		color: "#0e7490",
		items: [
			"classroom teaching",
			"substitute teaching",
			"classroom assisting",
			"preschool teaching",
			"special education teaching",
			"reading intervention",
			"school counseling",
			"school nursing",
			"school psychology",
			"school social work",
			"speech-language pathology",
			"running the school library",
			"leading a school",
			"assisting the principal",
			"school administration",
			"running the school office",
			"keeping student records",
			"coordinating admissions",
			"curriculum development",
			"instructional coaching",
			"school bus driving",
			"crosswalk guarding",
			"school custodial work",
			"cafeteria serving",
			"lunch and recess supervising",
			"running after-school programs",
			"directing athletics",
			"directing the school band",
			"school IT support",
			"test proctoring",
			"chaperoning field trips",
			"school chaplaincy"
		]
	},
	{
		id: "art",
		label: "🎨 Art & Design",
		color: "#db2777",
		items: [
			"graphic design",
			"illustration",
			"logo design",
			"painting",
			"mural art",
			"photography",
			"video editing",
			"3D modeling",
			"web design",
			"UI/UX design"
		]
	},
	{
		id: "music",
		label: "🎵 Music",
		color: "#7c3aed",
		items: [
			"guitar lessons",
			"piano lessons",
			"drum lessons",
			"vocal coaching",
			"songwriting",
			"music theory",
			"music production",
			"audio mixing",
			"bass lessons",
			"violin lessons",
			"piano playing",
			"singing",
			"guitar playing",
			"bass playing",
			"drum playing",
			"flute playing",
			"clarinet playing",
			"violin playing",
			"banjo playing",
			"viola playing",
			"trumpet playing",
			"tuba playing",
			"french horn playing",
			"trombone playing",
			"cello playing",
			"saxophone playing",
			"harp playing",
			"ukulele playing",
			"mandolin playing",
			"accordion playing",
			"organ playing",
			"music management",
			"live sound production",
			"music performance"
		]
	},
	{
		id: "media",
		label: "🎙️ Media & Production",
		color: "#0369a1",
		items: [
			"podcast editing",
			"video production",
			"YouTube strategy",
			"livestream setup",
			"content writing",
			"social media",
			"copywriting",
			"blogging",
			"scriptwriting"
		]
	},
	{
		id: "trades",
		label: "⚙️ Trades & Home",
		color: "#92400e",
		items: [
			"electrical",
			"plumbing",
			"carpentry",
			"HVAC",
			"landscaping",
			"roofing",
			"painting",
			"welding",
			"masonry",
			"tile work",
			"flooring",
			"construction"
		]
	},
	{
		id: "tech",
		label: "💻 Tech",
		color: "#1d4ed8",
		items: [
			"web development",
			"app development",
			"IT support",
			"cybersecurity",
			"data entry",
			"spreadsheets",
			"AI tools",
			"coding",
			"software development",
			"database help",
			"networking",
			"data analysis",
			"machine learning",
			"cloud and DevOps setup",
			"game development",
			"QA testing",
			"technical writing"
		]
	},
	{
		id: "spiritual",
		label: "🙏 Spiritual",
		color: "#d946ef",
		items: [
			"prayer",
			"prophecy",
			"pastoral counseling",
			"Bible study",
			"discipleship",
			"deliverance prayer",
			"spiritual direction",
			"worship leading",
			"evangelism",
			"inner healing"
		]
	},
	{
		id: "care",
		label: "💛 Care & Support",
		color: "#e84393",
		items: [
			"childcare",
			"elder care",
			"pet sitting",
			"disability support",
			"hospital visits",
			"grief support",
			"mentorship",
			"babysitting",
			"respite care",
			"errand running"
		]
	},
	{
		id: "legal",
		label: "⚖️ Legal & Civic",
		color: "#374151",
		items: [
			"legal advice",
			"immigration assistance",
			"tenant rights",
			"business formation",
			"notary services",
			"voting registration",
			"advocacy",
			"mediation"
		]
	},
	{
		id: "wellness",
		label: "🌱 Wellness",
		color: "#059669",
		items: [
			"massage therapy",
			"acupuncture",
			"nutrition counseling",
			"mental health peer support",
			"sobriety accountability",
			"postpartum support",
			"life coaching",
			"counseling referrals"
		]
	},
	{
		id: "business",
		label: "🧰 Business",
		color: "#1d4ed8",
		items: [
			"marketing",
			"business coaching",
			"bookkeeping",
			"brand strategy",
			"sales training",
			"SEO",
			"email marketing",
			"consulting",
			"business planning",
			"product photography"
		]
	},
	{
		id: "sewing",
		label: "🧵 Sewing & Crafts",
		color: "#9d174d",
		items: [
			"sewing",
			"tailoring",
			"alterations",
			"knitting",
			"crocheting",
			"quilting",
			"leatherwork",
			"upcycling clothing"
		]
	},
	{
		id: "language",
		label: "🌍 Language",
		color: "#0369a1",
		items: [
			"Spanish lessons",
			"Japanese lessons",
			"French lessons",
			"Mandarin lessons",
			"ASL",
			"translation",
			"interpretation",
			"English tutoring"
		]
	},
	{
		id: "animals",
		label: "🐾 Animals & Pets",
		color: "#92400e",
		items: [
			"dog walking",
			"pet grooming",
			"animal training",
			"horse care",
			"farm animal care",
			"aquarium care"
		]
	},
	{
		id: "events",
		label: "🎉 Events & Hosting",
		color: "#d97706",
		items: [
			"event planning",
			"event setup",
			"decorating",
			"photography at events",
			"sound system",
			"MC/hosting",
			"cooking for events",
			"childcare at events"
		]
	},
	{
		id: "medical",
		label: "🏥 Medical",
		color: "#dc2626",
		items: [
			"dental",
			"dental assisting",
			"surgery",
			"nursing",
			"general practice",
			"family medicine",
			"pediatrics",
			"cardiology",
			"dermatology",
			"neurology",
			"psychiatry",
			"orthopedic surgery",
			"gynecology",
			"obstetrics",
			"oncology",
			"radiology",
			"anesthesiology",
			"emergency medicine",
			"ophthalmology",
			"ENT care",
			"urology",
			"endocrinology",
			"gastroenterology",
			"pulmonology",
			"rheumatology",
			"nephrology",
			"hematology",
			"infectious disease",
			"allergy care",
			"immunology",
			"sports medicine",
			"physical medicine",
			"pathology",
			"geriatric medicine",
			"internal medicine",
			"hospital medicine",
			"newborn intensive care",
			"vascular surgery",
			"plastic surgery",
			"trauma surgery",
			"pain management",
			"palliative care",
			"medical assisting",
			"phlebotomy",
			"physical therapy",
			"occupational therapy",
			"speech therapy",
			"chiropractic",
			"optometry"
		]
	},
	{
		id: "parenting",
		label: "👶 Parenting & Family",
		color: "#ec4899",
		items: [
			"birth doula",
			"lactation support",
			"potty training coaching",
			"co-parenting support",
			"foster care guidance",
			"adoption guidance",
			"family game night hosting",
			"newborn care",
			"sibling prep coaching"
		]
	},
	{
		id: "career",
		label: "🎓 Career & Job Search",
		color: "#0891b2",
		items: [
			"resume review",
			"interview coaching",
			"LinkedIn profile help",
			"job referrals",
			"career change guidance",
			"apprenticeship connections",
			"cover letter writing",
			"salary negotiation coaching"
		]
	},
	{
		id: "govbenefits",
		label: "🏛️ Government & Benefits",
		color: "#475569",
		items: [
			"SNAP application help",
			"WIC application help",
			"Medicaid enrollment help",
			"disability benefits navigation",
			"veteran's benefits help",
			"ID/passport help",
			"unemployment filing help",
			"social security navigation"
		]
	},
	{
		id: "garden",
		label: "🌾 Gardening & Homesteading",
		color: "#65a30d",
		items: [
			"beekeeping",
			"composting",
			"canning and preserving",
			"seed starting",
			"chicken keeping",
			"orchard care",
			"homesteading mentorship",
			"soil testing"
		]
	},
	{
		id: "performing",
		label: "🎭 Performing Arts",
		color: "#a21caf",
		items: [
			"acting coaching",
			"improv coaching",
			"stage combat",
			"theater lighting",
			"theater tech",
			"dance choreography",
			"public speaking coaching",
			"voice acting"
		]
	},
	{
		id: "moving",
		label: "🚚 Moving & Logistics",
		color: "#0d9488",
		items: [
			"packing services",
			"storage organizing",
			"downsizing help",
			"estate cleanout",
			"furniture assembly",
			"junk removal",
			"moving truck driving"
		]
	},
	{
		id: "eldercare",
		label: "🩺 Elder Care Specialty",
		color: "#b45309",
		items: [
			"memory care guidance",
			"hospice support",
			"medication management",
			"home safety assessment",
			"fall prevention",
			"senior transportation",
			"dementia caregiving support"
		]
	},
	{
		id: "digital",
		label: "📱 Digital Literacy",
		color: "#2563eb",
		items: [
			"smartphone help for seniors",
			"online banking safety",
			"scam awareness training",
			"video calling setup",
			"email setup help",
			"social media safety",
			"password management help"
		]
	},
	{
		id: "youth",
		label: "🏈 Youth & Sports Coaching",
		color: "#ca8a04",
		items: [
			"Little League coaching",
			"referee training",
			"youth group leadership",
			"VBS volunteering",
			"after-school tutoring",
			"summer camp counseling",
			"youth mentorship"
		]
	},
	{
		id: "personal",
		label: "🧴 Personal Care",
		color: "#db2777",
		items: [
			"haircuts",
			"makeup for events",
			"wardrobe styling",
			"home organizing",
			"closet decluttering",
			"personal shopping"
		]
	},
	{
		id: "sustain",
		label: "♻️ Sustainability",
		color: "#16a34a",
		items: [
			"solar panel guidance",
			"energy audits",
			"recycling and upcycling",
			"water conservation coaching",
			"rainwater harvesting",
			"zero-waste coaching"
		]
	},
	{
		id: "cinema",
		label: "🎬 Cinema",
		color: "#b91c1c",
		items: [
			"camera work",
			"cinematography",
			"story boarding",
			"acting",
			"directing",
			"editing",
			"screenplay writing",
			"producing",
			"computer animation",
			"hand drawn animation",
			"puppetry building",
			"puppetry acting",
			"costume design",
			"set design",
			"miniatures design",
			"set construction",
			"film legalities",
			"casting",
			"makeup design",
			"music video directing",
			"sound design",
			"sound mixing",
			"foley recording",
			"color grading",
			"visual effects",
			"stunt coordination",
			"location scouting",
			"film scoring",
			"set lighting",
			"props design",
			"script supervising",
			"line producing"
		]
	},
	{
		id: "restaurant",
		label: "🍴 Restaurant",
		color: "#c2410c",
		items: [
			"line cooking",
			"sauce making",
			"baking",
			"restaurant management",
			"cashiering",
			"waiting tables",
			"leading the kitchen",
			"supervising the kitchen line",
			"prep cooking",
			"grilling",
			"frying",
			"pastry making",
			"dishwashing",
			"greeting and seating guests",
			"bussing tables",
			"bartending",
			"espresso making",
			"running food",
			"serving tables",
			"delivery driving",
			"restaurant catering",
			"menu planning",
			"food safety inspection",
			"inventory management",
			"restaurant cleaning",
			"pizza making"
		]
	},
	{
		id: "engineering",
		label: "🛠️ Engineering",
		color: "#2563eb",
		items: [
			"civil engineering",
			"structural engineering",
			"mechanical engineering",
			"electrical engineering",
			"chemical engineering",
			"environmental engineering",
			"geotechnical engineering",
			"aerospace engineering",
			"biomedical engineering",
			"industrial engineering",
			"water systems engineering",
			"transportation engineering",
			"CAD drafting",
			"land surveying",
			"circuit design",
			"robotics programming",
			"product prototyping",
			"PLC programming",
			"3D printing",
			"inspecting engineering work"
		]
	},
	{
		id: "architecture",
		label: "🏗️ Architecture & Building",
		color: "#a16207",
		items: [
			"architectural design",
			"drawing home plans",
			"inspecting buildings",
			"managing construction",
			"cost estimating",
			"building permit help",
			"wheelchair ramp building",
			"accessibility remodeling",
			"interior design"
		]
	},
	{
		id: "repair",
		label: "🔧 Repair & Mechanics",
		color: "#475569",
		items: [
			"small engine repair",
			"diesel engine repair",
			"auto body repair",
			"motorcycle repair",
			"boat and marine repair",
			"appliance repair",
			"phone and electronics repair",
			"tire changing"
		]
	},
	{
		id: "ministry",
		label: "⛪ Church & Ministry",
		color: "#6d28d9",
		items: [
			"church administration",
			"Sunday school teaching",
			"nursery volunteering",
			"small group hosting",
			"choir directing",
			"running church sound and AV",
			"serving on the church security team",
			"maintaining church facilities",
			"mission trip planning",
			"coordinating benevolence",
			"ushering",
			"greeting at church"
		]
	},
	{
		id: "safety",
		label: "🚨 Safety & Emergency",
		color: "#dc2626",
		items: [
			"CPR and first aid training",
			"disaster relief work",
			"emergency preparedness planning",
			"search and rescue",
			"checking fire safety",
			"security patrolling"
		]
	},
	{
		id: "property",
		label: "🏡 Real Estate & Property",
		color: "#0f766e",
		items: [
			"managing rental property",
			"inspecting homes for buyers",
			"real estate guidance",
			"insurance guidance",
			"tenant screening",
			"pest control",
			"tree trimming"
		]
	},
	{
		id: "manufacturing",
		label: "🏭 Manufacturing & Warehouse",
		color: "#57534e",
		items: [
			"machining",
			"CNC machining",
			"metal fabricating",
			"forklift operating",
			"assembling products",
			"quality control checking",
			"warehouse packing"
		]
	}
];
