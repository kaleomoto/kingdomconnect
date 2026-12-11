// The feed's kinds of post, tabs, sorts, filters and limits (Gherkin file 03), shared by the page and the server

export const POST_TYPES = ['post', 'offer', 'need', 'testimony', 'event', 'project'];
/** The label pill each kind of post wears ('post' has none) */
export const TYPE_LABEL = { offer: 'Offer', need: 'Need', testimony: 'Testimony', event: 'Event', project: 'Project' };
export const TYPE_ICON = { offer: '✦', need: '◎', testimony: '🙏', event: '📅', project: '🚀' };

/** Photos on posts must be under 4 MB */
export const PHOTO_MAX = 4 * 1024 * 1024;
export const PHOTO_TOO_BIG = 'Image must be under 4 MB';

export const FEED_TABS = [
	{ id: 'foryou', label: 'For you' },
	{ id: 'supporting', label: 'Supporting' },
	{ id: 'supporters', label: 'Supporters' },
	{ id: 'church', label: 'My church' },
	{ id: 'nearby', label: 'Nearby' },
	{ id: 'needs', label: 'Needs & offers' }
];
export const SORTS = [
	{ id: 'top', label: '✨ Top' },
	{ id: 'latest', label: '🕒 Latest' }
];
/** "For you" ranks by Top; every other tab starts on Latest */
export const defaultSort = (tab) => (tab === 'foryou' ? 'top' : 'latest');
export const LATEST_NOTE = "Newest first — loves and boosts don't change the order.";

export const FILTERS = [
	{ id: 'all', label: 'All' },
	{ id: 'event', label: '📅 Events' },
	{ id: 'project', label: '🚀 Projects' },
	{ id: 'offer', label: 'Offers' },
	{ id: 'need', label: 'Needs' },
	{ id: 'testimony', label: 'Testimonies' },
	{ id: 'fulfilled', label: '🙌 Fulfilled' }
];
/** The Needs & offers tab only offers the filters that fit it */
export const filtersFor = (tab) => (tab === 'needs' ? FILTERS.filter((f) => ['all', 'offer', 'need'].includes(f.id)) : FILTERS);

export const FULFILLED_NOTE = '🙌 Need fulfilled! Praise God.';
export const POST_DELETED = 'Post deleted.';
