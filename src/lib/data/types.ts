export type Tone = { bg: string; fg: string };

export type Author = {
	name: string;
	initials: string;
	tone: Tone;
	church?: string;
	verifiedChurch?: boolean;
};

type PostBase = {
	id: string;
	author: Author;
	ago: string;
	text?: string;
	loves: number;
	comments: number;
	boosted?: boolean;
	/** TRUg given to this post, shown in the money color */
	trugGiven?: number;
};

export type EventPost = PostBase & {
	kind: 'event';
	event: {
		when: string;
		title: string;
		place: string;
		going: Author[];
		goingCount: number;
		spotsLeft: number;
	};
};

export type NeedPost = PostBase & { kind: 'need'; tags: string[] };
export type OfferPost = PostBase & { kind: 'offer'; tags: string[] };

export type ProjectPost = PostBase & {
	kind: 'project';
	title: string;
	raised: number;
	goal: number;
};

export type Post = EventPost | NeedPost | OfferPost | ProjectPost;

export type TodayItem =
	| { kind: 'pray'; person: Author }
	| { kind: 'event'; day: string; date: number; time: string }
	| { kind: 'person'; person: Author; fresh: boolean };

export type FeedTab = 'for-you' | 'supporting' | 'my-church' | 'nearby';
