// The Sabbath, Friday sundown to Saturday sundown, worked out for where a member lives (file 18).
// Sundown comes from the sun's position (the almanac method the prototype uses), in UTC, so it reads the
// same on the server and in the browser.

const RAD = Math.PI / 180;
const mod = (a, n) => ((a % n) + n) % n;

/**
 * Sundown on a calendar day at a place, as a UTC time in ms. `month` counts from 0.
 * Where the sun doesn't set that day (near the poles), 6 pm sun time stands in.
 */
export function sunsetUtc(year, month, day, lat, lon) {
	const m1 = month + 1;
	const n = Math.floor((275 * m1) / 9) - Math.floor((m1 + 9) / 12) * (1 + Math.floor((year - 4 * Math.floor(year / 4) + 2) / 3)) + day - 30;
	const lngHour = lon / 15;
	const t = n + (18 - lngHour) / 24;
	const M = 0.9856 * t - 3.289;
	const L = mod(M + 1.916 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 282.634, 360);
	let RA = mod(Math.atan(0.91764 * Math.tan(L * RAD)) / RAD, 360);
	RA = (RA + (Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90)) / 15;
	const sinDec = 0.39782 * Math.sin(L * RAD);
	const cosDec = Math.cos(Math.asin(sinDec));
	const cosH = (Math.cos(90.833 * RAD) - sinDec * Math.sin(lat * RAD)) / (cosDec * Math.cos(lat * RAD));
	const localNoon = Date.UTC(year, month, day, 12) - lngHour * 3_600_000;
	if (cosH > 1 || cosH < -1) return localNoon + 6 * 3_600_000;
	const H = Math.acos(cosH) / RAD / 15;
	const UT = mod(H + RA - 0.06571 * t - 6.622 - lngHour, 24);
	let at = Date.UTC(year, month, day) + UT * 3_600_000;
	// The sundown that falls after that day's noon, on that day
	while (at < localNoon) at += 86_400_000;
	while (at >= localNoon + 86_400_000) at -= 86_400_000;
	return Math.round(at);
}

/**
 * This week's Sabbath at a place: { active, start, end } (UTC ms). Days are counted in sun time there.
 * Once Saturday's sundown has passed, it's next week's.
 * @param {number} now
 * @param {{lat: number, lng: number}} point
 */
export function sabbathWindow(now, point) {
	const lat = point?.lat ?? 30, lon = point?.lng ?? 0;
	const local = new Date(now + (lon / 15) * 3_600_000);
	const dow = local.getUTCDay();
	const toFriday = dow === 6 ? -1 : (5 - dow + 7) % 7;
	const week = (offset) => {
		const f = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + toFriday + offset));
		const s = new Date(f.getTime() + 86_400_000);
		return {
			start: sunsetUtc(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate(), lat, lon),
			end: sunsetUtc(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate(), lat, lon)
		};
	};
	let w = week(0);
	if (now >= w.end) w = week(7);
	return { active: now >= w.start && now < w.end, start: w.start, end: w.end };
}

export const SABBATH_BOOST = '🕯️ Happy Sabbath — boosts resume at sundown';
