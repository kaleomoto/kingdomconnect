// Places on the built-in map (file 12): turning what someone types — a city, "City, ST", a ZIP code,
// a Canadian postal code, a state or a country — into a point, and measuring distances from it.
// Ported from the prototype's place lookup; the data lives in geo-data.js.
import { COUNTRIES, REGIONS_BY_COUNTRY, countryName, regionName } from './places.js';
import {
	CITIES, CITY_ALIASES, COUNTRY_ALIASES, COUNTRY_CENTERS, POSTAL_CITIES, POSTAL_PROVINCES,
	REGION_CENTERS, ZIP3_CITIES, ZIP3_STATES, ZIP5_CITIES
} from './geo-data.js';

/** Lower case, no accents or dots, "Saint" as "St", single spaces */
export const normalize = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
	.replace(/\./g, '').replace(/^saint /, 'st ').replace(/\s+/g, ' ').trim();

const CITY_LIST = CITIES.trim().split(/[;\n]/).filter(Boolean).map((line) => {
	const [name, region, country, lat, lng] = line.split('|');
	return { name, key: normalize(name), region, country, lat: +lat, lng: +lng };
});

const regionLabel = (country, region) => regionName(country, region);

/** "Billings, MT", "Toronto, ON, Canada", "Nairobi, Kenya" */
export function placeLabel(city, region, country) {
	const r = region ? (['US', 'CA', 'AU'].includes(country) ? region : regionLabel(country, region)) : null;
	return [city, r && normalize(r) !== normalize(city) ? r : null, country && country !== 'US' ? countryName(country) : null].filter(Boolean).join(', ');
}

/** A city on the map, by name and optionally its region and country */
export function findCity(name, region = null, country = null) {
	let key = normalize(name);
	key = CITY_ALIASES[key] || key;
	return CITY_LIST.find((c) => c.key === key && (!country || c.country === country)
		&& (!region || !c.region || c.region === region || normalize(regionLabel(c.country, c.region)) === normalize(region))) ?? null;
}

/** States or regions whose code or name matches, in any country (the US first) or one country */
function regionsNamed(text, country = null) {
	const key = normalize(text);
	if (!key) return [];
	const found = [];
	const order = ['US', ...Object.keys(REGIONS_BY_COUNTRY).filter((c) => c !== 'US')];
	for (const c of country ? [country] : order) {
		for (const [code, name] of REGIONS_BY_COUNTRY[c] || []) if (normalize(code) === key || normalize(name) === key) found.push({ country: c, code, name });
	}
	return found;
}

/** A country code from its name ("Kenya"), a common alias ("USA") or, if allowed, its code ("KE") */
export function countryNamed(text, { allowCode = true } = {}) {
	const key = normalize(text);
	if (!key) return null;
	if (COUNTRY_ALIASES[key]) return COUNTRY_ALIASES[key];
	const byName = COUNTRIES.find(([code, name]) => code !== 'OTHER' && normalize(name) === key);
	if (byName) return byName[0];
	if (allowCode) return COUNTRIES.find(([code]) => code !== 'OTHER' && code.toLowerCase() === key)?.[0] ?? null;
	return null;
}

const cityPoint = (c, extra = {}) => ({ lat: c.lat, lng: c.lng, city: c.name, region: c.region || null, country: c.country, kind: 'city', label: placeLabel(c.name, c.region, c.country), approx: false, ...extra });
function regionPoint(country, region, extra = {}) {
	const p = REGION_CENTERS[`${country}:${region}`] || COUNTRY_CENTERS[country];
	return p ? { lat: p[0], lng: p[1], city: null, region, country, kind: 'region', label: placeLabel(null, regionLabel(country, region), country), approx: true, ...extra } : null;
}
function countryPoint(country) {
	const p = COUNTRY_CENTERS[country];
	return p ? { lat: p[0], lng: p[1], city: null, region: null, country, kind: 'country', label: countryName(country), approx: true } : null;
}

/**
 * What someone typed, as a point on the map: { lat, lng, kind, label, approx, city, region, country }, or null.
 * kind is 'city', 'zip', 'region' (a state's centre) or 'country' (its main city). approx is true when the point
 * is a state's or country's centre standing in for somewhere more exact.
 */
export function resolvePlace(text) {
	const q = String(text || '').trim();
	if (!q) return null;
	// A US ZIP code: a listed town, else the city for its first three digits, else its state's centre
	let m = q.match(/^(\d{5})(?:-\d{4})?$/);
	if (m) {
		const zip = m[1];
		const listed = ZIP5_CITIES[zip] || ZIP3_CITIES[zip.slice(0, 3)];
		if (listed) {
			const [name, st] = listed.split('|');
			const c = findCity(name, st, 'US');
			if (c) return cityPoint(c, { kind: 'zip', zip, label: `${zip} · ${placeLabel(c.name, st, 'US')}` });
		}
		const three = +zip.slice(0, 3);
		if (three >= 6 && three <= 9) return { ...countryPoint('PR'), kind: 'zip', zip, label: `${zip} · Puerto Rico` };
		const st = ZIP3_STATES.find(([lo, hi]) => three >= lo && three <= hi)?.[2];
		return st ? regionPoint('US', st, { kind: 'zip', zip, label: `${zip} · ${regionLabel('US', st)}` }) : null;
	}
	// A Canadian postal code: its first letter names the province, and for a few the city
	m = q.toUpperCase().match(/^([ABCEGHJ-NPRSTVXY])\d[A-Z](?:\s?\d[A-Z]\d)?$/);
	if (m) {
		const code = q.toUpperCase();
		const province = POSTAL_PROVINCES[m[1]];
		const city = POSTAL_CITIES[m[1]] && findCity(POSTAL_CITIES[m[1]], province, 'CA');
		if (city) return cityPoint(city, { kind: 'zip', zip: code, label: `${code} · ${placeLabel(city.name, province, 'CA')}` });
		return province ? regionPoint('CA', province, { kind: 'zip', zip: code, label: `${code} · ${regionLabel('CA', province)}` }) : null;
	}
	const parts = q.split(',').map((p) => p.trim()).filter(Boolean);
	if (parts.length === 1) {
		const [one] = parts;
		const city = findCity(one);
		if (city) return cityPoint(city);
		const region = regionsNamed(one).find((r) => normalize(r.name) === normalize(one));
		if (region) return regionPoint(region.country, region.code);
		const country = countryNamed(one, { allowCode: false });
		if (country) return countryPoint(country);
		const byCode = regionsNamed(one)[0];
		if (byCode) return regionPoint(byCode.country, byCode.code);
		const countryCode = countryNamed(one);
		return countryCode ? countryPoint(countryCode) : null;
	}
	// "City, ST", "City, Country" or "City, ST, Country"
	const name = parts[0];
	let country = parts.length >= 3 ? countryNamed(parts[parts.length - 1]) : countryNamed(parts[1], { allowCode: false });
	const regionText = parts.length >= 3 ? parts[1] : country ? null : parts[1];
	const regions = regionText ? regionsNamed(regionText, country) : [];
	for (const r of regions) {
		const c = findCity(name, r.code, r.country);
		if (c) return cityPoint(c);
	}
	if (parts.length === 2 && !country) {
		const c2 = countryNamed(parts[1]);
		if (c2) {
			const c = findCity(name, null, c2);
			if (c) return cityPoint(c);
			if (!regions.length) country = c2;
		}
	}
	if (country && !regions.length) {
		const c = findCity(name, null, country);
		if (c) return cityPoint(c);
	}
	if (!regions.length && !country) return null;
	// A town that isn't on the map: its state's centre, or its country's main city, shown as approximate
	const town = name.replace(/\b\w/g, (ch) => ch.toUpperCase());
	if (regions.length) return regionPoint(regions[0].country, regions[0].code, { kind: 'city', city: town, label: placeLabel(town, regions[0].code, regions[0].country) });
	const cp = countryPoint(country);
	return cp ? { ...cp, kind: 'city', city: town, label: placeLabel(town, null, country) } : null;
}

/** Where a member or page is on the map, from its city, region and country: { lat, lng, approx } or null */
export function pointOf({ city, region, country }) {
	const c = city && findCity(city, region, country || null);
	if (c) return { lat: c.lat, lng: c.lng, approx: false };
	const r = country && region && REGION_CENTERS[`${country}:${region}`];
	if (r) return { lat: r[0], lng: r[1], approx: true };
	const k = COUNTRY_CENTERS[country];
	return k ? { lat: k[0], lng: k[1], approx: true } : null;
}

/** Great-circle distance in kilometres */
export function distanceKm(a, b) {
	const rad = (d) => (d * Math.PI) / 180;
	const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** How far a member or page is from a resolved place: { km, approx, here } or null when it can't be placed */
export function distanceFrom(origin, place) {
	if (!origin || !place) return null;
	if (origin.city && place.city && normalize(origin.city) === normalize(place.city) && (!origin.country || place.country === origin.country)
		&& (!origin.region || !place.region || place.region === origin.region)) return { km: 0, approx: false, here: true };
	const p = pointOf(place);
	return p ? { km: distanceKm(origin, p), approx: !!(p.approx || origin.approx), here: false } : null;
}

const MILES = new Set(['US', 'GB', 'PR', 'LR', 'MM']);
export const unitFor = (country) => (MILES.has(country || 'US') ? 'mi' : 'km');

/** "< 1 mi", "4.2 mi", "2,410 km", with "≈ " in front when either end is approximate */
export function formatDistance(d, unit = 'mi') {
	if (!d) return '';
	if (d.here) return 'Here';
	const n = unit === 'mi' ? d.km / 1.609344 : d.km;
	const s = n < 1 ? '< 1' : n < 10 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n).toLocaleString('en-US');
	return `${d.approx ? '≈ ' : ''}${s} ${unit}`;
}

/** Whether a state or country search contains this member or page */
export function contains(place, { region, country }) {
	if (place?.kind === 'region') return country === place.country && region === place.region;
	if (place?.kind === 'country') return country === place.country;
	return false;
}

/** How near something is to the viewer: 0 same city, 1 same state, 2 same country, 3 anywhere else or unknown */
export function nearnessTier(viewer, place) {
	if (!viewer?.country) return 3;
	const sameCountry = place.country && place.country === viewer.country;
	const sameRegion = sameCountry && viewer.region && place.region === viewer.region;
	if (sameRegion && viewer.city && place.city && normalize(viewer.city) === normalize(place.city)) return 0;
	if (sameRegion) return 1;
	if (sameCountry) return 2;
	return 3;
}

/** Where a member or page is on the map, from its saved city, region and country (or null) */
export function pointFor({ city = null, region = null, country = null } = {}) {
	const c = city ? findCity(city, region, country || null) : null;
	if (c) return cityPoint(c);
	if (country && region) return regionPoint(country, region);
	if (!country && region) return regionPoint('US', region);
	return country ? countryPoint(country) : null;
}
