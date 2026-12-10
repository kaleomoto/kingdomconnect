// What the sign-in, account and joining pages say after a Google or Apple sign-in. Pages get a code in
// the address, never words, so nobody can put their own message on our page with a crafted link.
const NAMES = { google: 'Google', apple: 'Apple' };
const FAILED = "That sign-in didn't work. Please try again.";

/** @returns {{ text: string, tone: 'ok' | 'error' | 'info' } | null} */
export function signInNotice(params) {
	const code = params.get('notice');
	const name = NAMES[params.get('provider')] || 'Google or Apple';
	if (params.get('connected') && NAMES[params.get('connected')]) return { tone: 'ok', text: `✓ ${NAMES[params.get('connected')]} is connected. You can sign in with it now.` };
	if (!code) return null;
	switch (code) {
		case 'cancelled': return { tone: 'info', text: 'Sign-in was cancelled.' };
		case 'email_in_use': {
			const email = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}$/.test(params.get('email') || '') ? params.get('email') : 'that email';
			return { tone: 'error', text: `An account already uses ${email}. Sign in with your password, then connect ${name} on your Account page.` };
		}
		case 'identity_taken': return { tone: 'error', text: `That ${name} account is already connected to another member.` };
		case 'already_has_provider': return { tone: 'error', text: `Your account is already connected to a different ${name} account.` };
		case 'no_email': return { tone: 'error', text: `${name} didn't share an email address, which Kingdom Connect needs to make an account.` };
		case 'email_unverified': return { tone: 'error', text: 'Google says that email address isn\'t verified yet.' };
		case 'expired': return { tone: 'error', text: 'That sign-in has expired. Please start again.' };
		default: return { tone: 'error', text: FAILED };
	}
}
