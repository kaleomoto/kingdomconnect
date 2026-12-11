// TRUcoin units, shared by the server and the screens.
// Every amount is a whole number (BigInt) of the token's smallest unit:
//   TRUg → TRUgv    1 TRUgac = 1,000,000 TRUgv   1 TRUg = 1,000,000,000,000 TRUgv
//   TRUt → TRUtys   1 TRUtyu = 1,000,000 TRUtys  1 TRUt = 1,000,000 TRUtyu
//   TRUc → TRUcys   1 TRUc   = 1,000,000,000,000 TRUcys
// Amounts travel between server and screens as strings, never as floating-point numbers.

export const TOKENS = /** @type {const} */ (['TRUG', 'TRUT', 'TRUC']);

export const TRUGV_PER_TRUGAC = 1_000_000n;
export const TRUGV_PER_TRUG = 1_000_000_000_000n;
export const TRUTYS_PER_TRUTYU = 1_000_000n;
export const TRUTYU_PER_TRUT = 1_000_000n;
export const TRUCYS_PER_TRUC = 1_000_000_000_000n;
export const TRUGV_PER_USD = 500n; // $1 = 500 TRUgv

/** Supply caps, in each token's smallest unit */
export const CAPS = {
	TRUG: 21_000_000_000_000n * TRUGV_PER_TRUG, // 21 trillion TRUg
	TRUT: 21_000_000_000_000_000n * TRUTYU_PER_TRUT * TRUTYS_PER_TRUTYU, // 21 quadrillion TRUt
	TRUC: 21_000_000n * TRUCYS_PER_TRUC // 21 million TRUc
};

/** The Jubilee Supply starts with 7,000,000 TRUc and stays unlocked */
export const JUBILEE_GENESIS_TRUC = 7_000_000n * TRUCYS_PER_TRUC;

/** Daily grants by plan, in TRUgv */
export const DAILY_GRANT_TRUGV = { free: 10n, basic: 170n, pro: 425n };

/** How each token is entered on screen: TRUgv and TRUcys are whole; TRUtyu allows 6 decimals (TRUtys) */
export const ENTRY_UNIT = {
	TRUG: { label: 'TRUgv', decimals: 0, base: 'TRUgv' },
	TRUT: { label: 'TRUtyu', decimals: 6, base: 'TRUtys' },
	TRUC: { label: 'TRUcys', decimals: 0, base: 'TRUcys' }
};

export const TOKEN_NAME = { TRUG: 'TRUg', TRUT: 'TRUt', TRUC: 'TRUc' };

/**
 * Read an amount typed on screen into the token's smallest unit.
 * Returns null if it isn't a positive amount the token allows (for example part of a TRUcys).
 * @param {string} token
 * @param {string|number} text
 */
export function parseEntry(token, text) {
	const unit = ENTRY_UNIT[/** @type {'TRUG'|'TRUT'|'TRUC'} */ (token)];
	if (!unit) return null;
	const s = String(text ?? '').trim().replace(/,/g, '');
	if (!/^\d+(\.\d+)?$/.test(s)) return null;
	const [whole, frac = ''] = s.split('.');
	if (frac.length > unit.decimals) return null;
	const v = BigInt(whole) * 10n ** BigInt(unit.decimals) + BigInt((frac || '').padEnd(unit.decimals, '0') || '0');
	return v > 0n ? v : null;
}

/** @param {bigint} n */
export const groupDigits = (n) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/**
 * Show an amount (smallest units) the way people enter it: "1,234 TRUgv", "2.5 TRUtyu", "40 TRUcys".
 * @param {string} token
 * @param {bigint|string} amount
 */
export function formatEntry(token, amount) {
	const a = BigInt(amount);
	const unit = ENTRY_UNIT[/** @type {'TRUG'|'TRUT'|'TRUC'} */ (token)];
	const neg = a < 0n, v = neg ? -a : a;
	let text;
	if (unit.decimals === 0) text = groupDigits(v);
	else {
		const p = 10n ** BigInt(unit.decimals);
		const frac = (v % p).toString().padStart(unit.decimals, '0').replace(/0+$/, '');
		text = groupDigits(v / p) + (frac ? '.' + frac : '');
	}
	return `${neg ? '−' : ''}${text} ${unit.label}`;
}

/** Larger-unit view for balances: TRUgac, TRUt, TRUc (up to 6 decimals) */
export function formatLarge(token, amount) {
	const a = BigInt(amount);
	const per = token === 'TRUG' ? TRUGV_PER_TRUGAC : token === 'TRUT' ? TRUTYU_PER_TRUT * TRUTYS_PER_TRUTYU : TRUCYS_PER_TRUC;
	const name = token === 'TRUG' ? 'TRUgac' : token === 'TRUT' ? 'TRUt' : 'TRUc';
	const whole = a / per, frac = a % per;
	const shown = (frac * 1_000_000n) / per; // 6 decimals
	const f = shown.toString().padStart(6, '0').replace(/0+$/, '');
	return `${groupDigits(whole)}${f ? '.' + f : ''} ${name}`;
}

/** An exact TRUc amount from TRUcys, with as many of the 12 decimals as it needs: 24000000000n → "0.024 TRUc" */
export function formatTruc(trucys) {
	const a = BigInt(trucys), neg = a < 0n, v = neg ? -a : a;
	const frac = (v % TRUCYS_PER_TRUC).toString().padStart(12, '0').replace(/0+$/, '');
	return `${neg ? '−' : ''}${groupDigits(v / TRUCYS_PER_TRUC)}${frac ? '.' + frac : ''} TRUc`;
}

/** .tru names: lowercase letters, digits and _ ; 3–20 characters */
export const slugifyHandle = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
export const handleIsWellFormed = (h) => /^[a-z0-9_]{3,20}$/.test(h);

// ── Names, colors and the currency key (file 13) ──

export const TRUCYS_PER_TRUCYU = 1_000_000n;

/** Every unit's proper capitals, by its lower-case key: "trucys" is always "TRUcys", never "TRUCYS" */
export const UNIT_NAMES = {
	trug: 'TRUg', trugac: 'TRUgac', trugv: 'TRUgv',
	trut: 'TRUt', trutyu: 'TRUtyu', trutys: 'TRUtys',
	truc: 'TRUc', trucyu: 'TRUcyu', trucys: 'TRUcys',
	usd: 'USD'
};
/** A unit's name from any spelling of its key ("trucys", "TRUCYS", "TRUcys") */
export const unitName = (key) => UNIT_NAMES[String(key || '').toLowerCase()] ?? String(key || '');

/** Each coin's color, as in the prototype: TRUg magenta, TRUt cyan, TRUc yellow */
export const COIN_COLORS = {
	TRUG: { name: 'magenta', color: '#d946a8', light: '#f472d0' },
	TRUT: { name: 'cyan', color: '#00bcd4', light: '#00e5ff' },
	TRUC: { name: 'yellow', color: '#f9a825', light: '#ffee58' }
};

/** The wallet's currency key: every unit, what its name stands for, and what it's worth */
export const CURRENCY_KEY = [
	{ sym: 'TRUgac', full: 'TRUgiftable-ad-credits', value: '0.000001 TRUg', note: '1,000,000 TRUgv · costs $2,000', token: 'TRUG' },
	{ sym: 'TRUgv', full: 'TRUgiftable-views', value: '0.000000000001 TRUg', note: '$1 buys 500 TRUgv', token: 'TRUG' },
	{ sym: 'TRUtyu', full: 'TRUtyeshu', value: '0.000001 TRUt', note: '1,000,000 TRUtys', token: 'TRUT' },
	{ sym: 'TRUtys', full: 'TRUtyesh', value: '0.000000000001 TRUt', note: 'the smallest piece of TRUt', token: 'TRUT' },
	{ sym: 'TRUcys', full: 'TRUcyesh', value: '0.000000000001 TRUc', note: 'sent only in whole numbers', token: 'TRUC' },
	{ sym: 'TRUcyu', full: 'TRUcyeshu', value: '0.000001 TRUc', note: '1,000,000 TRUcys', token: 'TRUC' }
];

/** A wallet address as an app outside Kingdom Connect needs it: TRUg-, TRUt- or TRUc- in front */
export const ADDRESS_PREFIX = { TRUG: 'TRUg', TRUT: 'TRUt', TRUC: 'TRUc' };
export const addressFor = (token, address) => `${ADDRESS_PREFIX[token]}-${address}`;

// ── The wallet cards' figures, as in the prototype (file 13) ──

const fixed = (v, per, places) => {
	const neg = v < 0n, a = neg ? -v : v;
	return `${neg ? '−' : ''}${a / per}.${(a % per).toString().padStart(places, '0')}`;
};
/** A coin's balance with all 12 decimals: 10 TRUgv → "0.000000000010" (TRUg); TRUt and TRUc likewise */
export const formatCoin = (amount) => fixed(BigInt(amount), 1_000_000_000_000n, 12);
/** TRUgac from TRUgv, trimmed: 10 TRUgv → "0.00001" */
export function formatTrugac(trugv) {
	const s = fixed(BigInt(trugv), TRUGV_PER_TRUGAC, 6).replace(/0+$/, '').replace(/\.$/, '');
	return s;
}
/** TRUtyu from TRUtys with all 6 decimals: 1,500,000 TRUtys → "1.500000" */
export const formatTrutyu = (trutys) => fixed(BigInt(trutys), TRUTYS_PER_TRUTYU, 6);

/** Ad earnings limits (file 18 pays them; the wallet shows today's progress) */
export const AD_EARN_DAILY_TRUGV = 10_000n;
export const AD_EARN_HOURLY_ADS = 60;

// ── Buying TRUgac and memberships (file 14) ──
/** $1 buys 500 TRUgv, so one cent buys 5 */
export const TRUGV_PER_CENT = TRUGV_PER_USD / 100n;
/** In credits mode (ID not verified, or trading not open in the member's state) TRUgac purchases stop at this many dollars a day */
export const CREDITS_MODE_DAILY_USD = 2000;
/** The Buy TRUgac window's quick amounts, in dollars */
export const QUICK_USD = [1, 5, 25, 100, 500, 2500, 5000];
/** A paid plan's period, in days; changing plans mid-period settles the days left */
export const PLAN_PERIOD_DAYS = 30;

/** The three plans. 'basic' is Kingdom Pro and 'pro' is Kingdom Pro+ (the names the database keeps). */
export const PLANS = {
	free: { id: 'free', label: 'Kingdom Free', price: 'Free', usdCents: 0, badge: '', pins: 0, perks: ['All community features', 'Post offers & needs', 'Join churches'] },
	basic: { id: 'basic', label: 'Kingdom Pro', price: '$10/month', usdCents: 1000, badge: '⭐', pins: 1, perks: ['⭐ badge', '1 pinned testimonial', 'Priority in feed'] },
	pro: { id: 'pro', label: 'Kingdom Pro+', price: '$25/month', usdCents: 2500, badge: '⭐⭐', pins: 3, perks: ['⭐⭐ badge', '3 pinned testimonials', 'Priority in feed', 'Church spotlight'] }
};
/** The automatic-renewal terms shown next to every buy button and repeated in the confirmation */
export const renewalTerms = (/** @type {{price: string}} */ p) =>
	`${p.price}, billed monthly. Renews automatically each month at this price until you cancel. Cancel anytime under Me → Kingdom Membership; you keep access until the end of the month you paid for.`;
/** "$2,000", "$12.50" */
export const formatUsd = (/** @type {number} */ usd) => `$${usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
