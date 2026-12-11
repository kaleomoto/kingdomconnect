// Married couples (Gherkin file 08): names and words shared by the server and the pages

export const MARRIAGE_COLOR = '#C2185B'; // deep pink: couple Connect buttons and marriage controls
export const ROLES = ['husband', 'wife'];

export const firstName = (name) => String(name || 'Member').trim().split(/\s+/)[0];
/** Everything after the first name: "Marcus T." → "T." */
export const surname = (name) => String(name || '').trim().split(/\s+/).slice(1).join(' ');

/** The couple chat's name, husband first: "Marcus & Rachel" */
export const coupleChatName = (husband, wife) => `${firstName(husband?.name)} & ${firstName(wife?.name)}`;
/** How a post from the marriage is signed, with the husband's surname: "Marcus & Rachel T." */
export function couplePostName(husband, wife) {
	const s = surname(husband?.name);
	return `${coupleChatName(husband, wife)}${s ? ` ${s}` : ''}`;
}

export const MARRIAGE_TEXT = {
	sent: (name) => `💍 Request sent to ${firstName(name)}`,
	confirmed: (name) => `💍 ${firstName(name)} confirmed. You're linked as married`,
	unlinked: 'Marriage link removed from both profiles',
	cancelled: 'Marriage request cancelled',
	declined: 'Marriage request declined',
	coupleOn: '💍 Your Connect buttons now message you both',
	coupleOff: 'Connect messages each of you on your own again',
	blocked: "You've blocked this person — unblock them first",
	taken: (name) => `${name} is already linked to a spouse`
};
