// What a timer earns (Gherkin files 19 and 32), shared by the server and the page. A job's weight is the
// TRUtyu its timer earns per minute; earnings count one TRUtyu at a time, from the milliseconds timed.
import { PERSONAL_TIMERS, JOB_CATEGORIES, OTHER_WEIGHTS } from './job-weights-data.js';
export { PERSONAL_TIMERS, JOB_CATEGORIES, OTHER_WEIGHTS };

export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 100;
export const DEFAULT_WEIGHT = 1;
/** A session stops by itself at 10 hours */
export const MAX_SESSION_MS = 10 * 3_600_000;
export const VERSE = 'Whatever you do, work at it with all your heart, as working for the Lord.';
export const ONE_TIMER = '⚠ Pause your active timer before starting a new one';

/** The name weights are kept under: lower case, and "exercise" shares "exercising"'s weight */
export function weightKey(name) {
	const k = String(name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
	return k === 'exercise' ? 'exercising' : k;
}

/** Every named weight before admin changes; a name listed twice keeps its first weight */
export const DEFAULT_WEIGHTS = (() => {
	const m = new Map();
	const add = (name, w) => { if (!m.has(name)) m.set(name, w); };
	for (const p of PERSONAL_TIMERS) add(p.name, p.weight);
	for (const c of JOB_CATEGORIES) for (const j of c.jobs) add(j.name, j.weight);
	for (const o of OTHER_WEIGHTS) add(o.name, o.weight);
	return m;
})();

/** @param {Map<string, number>} [overrides] admin changes, by weight key */
const current = (name, overrides) => overrides?.get(name) ?? DEFAULT_WEIGHTS.get(name);

/** A category's average weight, rounded to a whole number (custom offers under it earn this) */
export function categoryAverage(categoryId, overrides = new Map()) {
	const c = JOB_CATEGORIES.find((x) => x.id === categoryId);
	if (!c || !c.jobs.length) return null;
	return Math.round(c.jobs.reduce((a, j) => a + current(j.name, overrides), 0) / c.jobs.length);
}

/**
 * The weight a timer named `name` earns: its own weight if it has one; else the first listed job whose name
 * it contains; else its category's average (for a custom offer); else 1.
 * @param {string} name @param {{ overrides?: Map<string, number>, category?: string | null }} [o]
 */
export function weightFor(name, { overrides = new Map(), category = null } = {}) {
	const k = weightKey(name);
	if (DEFAULT_WEIGHTS.has(k)) return current(k, overrides);
	for (const c of JOB_CATEGORIES) for (const j of c.jobs) if (k.includes(j.name)) return current(j.name, overrides);
	return (category && categoryAverage(category, overrides)) || DEFAULT_WEIGHT;
}

/** A weight an admin typed: a whole number from 1 to 100, or null */
export function parseWeight(v) {
	const s = String(v ?? '').trim();
	if (!/^\d+$/.test(s)) return null;
	const n = Number(s);
	return n >= MIN_WEIGHT && n <= MAX_WEIGHT ? n : null;
}

/** How often one TRUtyu lands at a weight: 20 → "3s", 25 → "2.4s" */
export const earnEvery = (weight) => (weight > 0 ? `${(60 / weight).toFixed(2).replace(/\.?0+$/, '')}s` : '—');

/** Whole TRUtyu earned for some milliseconds at a weight, never past 10 hours */
export const earnedFor = (ms, weight) => Math.floor((Math.min(Math.max(0, ms), MAX_SESSION_MS) * weight) / 60_000);

/** Time typed to remove: "4:30" is 4 hours 30 minutes, "15" is 15 minutes. Returns minutes, 0 if unclear */
export function parseRemove(text) {
	const s = String(text ?? '').trim();
	let m = s.match(/^(\d{1,2}):([0-5]\d)$/);
	if (m) return Number(m[1]) * 60 + Number(m[2]);
	m = s.match(/^\d{1,4}$/);
	return m ? Number(s) : 0;
}

/** A timer's time as H:MM:SS */
export function clockText(ms) {
	const t = Math.floor(Math.max(0, ms) / 1000);
	const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
	return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
/** "1 hour 30 minutes", "2 hours", "45 minutes" */
export function durationText(ms) {
	const min = Math.floor(Math.max(0, ms) / 60_000);
	const h = Math.floor(min / 60), m = min % 60;
	const hs = h ? `${h} hour${h === 1 ? '' : 's'}` : '', ms_ = m || !h ? `${m} minute${m === 1 ? '' : 's'}` : '';
	return [hs, ms_].filter(Boolean).join(' ');
}
