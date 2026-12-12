// The Terms of Service, Privacy Policy and Community Guidelines (file 27): what every page shares.
// Raise LEGAL_VERSION whenever any of the three changes; each account records the version it agreed to.
export const LEGAL_VERSION = '2026-12-12';
/** "December 12, 2026" */
export const LEGAL_DATE = new Date(`${LEGAL_VERSION}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
/** Open decision in file 27 (13 or 18). Members under 18 need a parent's or guardian's permission to buy anything. */
export const MIN_AGE = 13;
export const LEGAL_PAGES = [
	{ href: '/terms', title: 'Terms of Service' },
	{ href: '/privacy', title: 'Privacy Policy' },
	{ href: '/guidelines', title: 'Community Guidelines' }
];
/** Who runs Kingdom Connect: the operating company and the holding company building it */
export const COMPANY = 'Kingdom Connect Inc.';
export const PARENT_COMPANY = "AO's Fronteir Inc.";
/** Where members write to us (the front page shows the same address) */
export const CONTACT_EMAIL = 'info@kingdomconnectapp.io';
