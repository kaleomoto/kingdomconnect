// Sample content from the redesign. Replaced by Supabase queries later.
import type { Author, Post, TodayItem, Tone } from './types';

const tone = (bg: string, fg: string): Tone => ({ bg, fg });

export const people = {
	grace: { name: 'Grace O.', initials: 'GO', tone: tone('#E0F2FE', '#075985') },
	deshawn: {
		name: 'DeShawn W.',
		initials: 'DW',
		tone: tone('#FEF3C7', '#92400E'),
		church: 'The River Church'
	},
	marcus: { name: 'Marcus T.', initials: 'MT', tone: tone('#FEF3C7', '#92400E') },
	ana: { name: 'Ana R.', initials: 'AR', tone: tone('#EDE9FE', '#5B21B6') },
	newLife: {
		name: 'New Life Fellowship',
		initials: 'NL',
		tone: tone('#E0F2F1', '#0F766E'),
		verifiedChurch: true
	},
	jamesLinda: {
		name: 'James & Linda',
		initials: 'J&L',
		tone: tone('#DCFCE7', '#166534'),
		church: 'Cornerstone Baptist'
	}
} satisfies Record<string, Author>;

export const today: TodayItem[] = [
	{ kind: 'pray', person: people.ana },
	{ kind: 'event', day: 'SUN', date: 22, time: '7:00 PM' },
	{ kind: 'person', person: people.grace, fresh: true },
	{ kind: 'person', person: { ...people.deshawn, tone: tone('#FFE4E6', '#9F1239') }, fresh: true },
	{ kind: 'person', person: people.marcus, fresh: false }
];

export const feed: Post[] = [
	{
		id: 'p1',
		kind: 'event',
		author: people.newLife,
		ago: '2h',
		boosted: true,
		text: 'Open Bible study on the Book of Acts — how the early church shared everything they had. Coffee and dessert provided. Bring a friend!',
		event: {
			when: 'SUN, NOV 22 · 7:00 PM',
			title: 'Evening Bible Study: Acts',
			place: 'Fellowship Hall · 222 Renewal Blvd',
			going: [people.grace, { ...people.deshawn, tone: tone('#FFE4E6', '#9F1239') }, people.marcus],
			goingCount: 12,
			spotsLeft: 48
		},
		loves: 12,
		comments: 3,
		trugGiven: 240
	},
	{
		id: 'p2',
		kind: 'need',
		author: people.deshawn,
		ago: '5h',
		text: 'Anyone know a good plumber in the area? Trying to help a widow on my street whose pipes burst.',
		tags: ['Plumbing', 'Chicago, IL'],
		loves: 4,
		comments: 1
	},
	{
		id: 'p3',
		kind: 'project',
		author: people.jamesLinda,
		ago: '1d',
		title: 'Neighborhood Garden Expansion',
		text: 'Help us expand the community garden to feed 3x more families.',
		raised: 1250,
		goal: 5000,
		loves: 31,
		comments: 6
	}
];
