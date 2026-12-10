// Ported unchanged from the prototype's word filter (files 01, 27 and the App Store notes in the Gherkin spec).
// ─── WORD FILTER ──────────────────────────────────────────────────────────────
// Apple's guideline 1.2 asks apps with posts and messages for "a method for filtering objectionable
// material from being posted". A member's own words are checked before anything is posted or sent:
// posts, comments, replies, messages, prayer requests, testimonials, profiles, usernames, group names
// and church, business, store and listing details. Matching is whole-word and sees through common
// disguises (sh1t, fuuuck, $ for s), but leaves alone words the Bible itself uses (hell, damn, ass,
// whore, bastard, piss) and innocent words that contain a bad one (class, spicy, cocktail, Scunthorpe).
// Each entry: [word, endings allowed after it] — "all" = common endings and compounds, "s" = plural only.
export const FILTERED_WORDS = [
  ["fuck","all"], ["motherfuck","all"], ["fuk","all"], ["fck","all"], ["phuck","all"], ["fuq","all"],
  ["shit","all"], ["bullshit","all"], ["horseshit","all"], ["dipshit","s"],
  ["bitch","all"], ["asshole","s"], ["dumbass","s"], ["jackass","s"], ["cunt","all"], ["dickhead","s"],
  ["cocksucker","s"], ["twat","s"], ["wanker","s"], ["slut","all"], ["douchebag","s"],
  ["jizz","all"], ["dildo","s"], ["blowjob","s"], ["handjob","s"], ["porn","all"], ["porno","s"],
  ["retard","all"], ["faggot","s"], ["fag","s"], ["nigger","s"], ["nigga","s"], ["kike","s"], ["spic","s"],
  ["wetback","s"], ["tranny","s"], ["trannies",""], ["gook","s"], ["beaner","s"], ["raghead","s"], ["towelhead","s"],
  ["kys",""], ["kill yourself",""], ["kill urself",""], ["kill yourselves",""],
];
// Usernames have no spaces, so these (and only these — long, never part of an innocent word) are
// also caught inside one: "jesusfuckyou" is blocked, "matsushita" and "spicyjoe" are not.
const FILTER_INSIDE = new Set(["fuck","motherfuck","bitch","cunt","nigger","nigga","faggot","asshole","cocksucker","dickhead"]);
const FILTER_ENDINGS = "(?:s|es|ed|er|ers|ing|in|y|ty|ties|head|heads|face|faces|hole|holes|bag|bags|wit|wits)?";
const filterLetters = (word) => word.split("").map(ch => ch===" " ? "[\\s_.-]+" : ch+"+").join("");   // "fuuuck" still matches
const FILTER_RE = new RegExp("(^|[^a-z])(" + FILTERED_WORDS.map(([w,end]) =>
  filterLetters(w) + (end==="all" ? FILTER_ENDINGS : end==="s" ? "(?:s|es)?" : "")).join("|") + ")(?=[^a-z]|$)", "g");
const FILTER_INSIDE_RE = new RegExp("(" + FILTERED_WORDS.filter(([w])=>FILTER_INSIDE.has(w)).map(([w])=>filterLetters(w)).join("|") + ")", "g");
const FILTER_LEET = {"0":"o","1":"i","3":"e","4":"a","5":"s","7":"t","@":"a","$":"s","!":"i","|":"i"};
// Lowercase, drop accents and invisible characters, and read digits/symbols as letters — but only
// inside a word that has letters, so "John 3:16" and "$25" are left as they are.
const FILTER_STRIP_RE = new RegExp("[\\u0300-\\u036f\\u200b-\\u200d\\u2060\\ufeff]", "g");   // accents and invisible characters
const filterNormalize = (text) => String(text||"").toLowerCase().normalize("NFKD")
  .replace(FILTER_STRIP_RE, "")
  .replace(/[a-z0-9@$!|]+/g, (chunk) => /[a-z]/.test(chunk) ? chunk.replace(/!+$/,"").replace(/[013457@$!|]/g, (c)=>FILTER_LEET[c]) : chunk);
// The filtered words found in one piece of text (inside:true also looks inside run-together words)
export function blockedWordsIn(text, {inside=false}={}) {
  const t = filterNormalize(text);
  if(!t.trim()) return [];
  const out = new Set();
  for(const m of t.matchAll(FILTER_RE)) out.add(m[2]);
  if(inside) for(const m of t.matchAll(FILTER_INSIDE_RE)) out.add(m[1]);
  return [...out];
}
// Every string in the values given — plain strings, arrays, or the string fields of an object
const filterStrings = (v, out=[]) => {
  if(typeof v==="string") out.push(v);
  else if(Array.isArray(v)) v.forEach(x=>filterStrings(x, out));
  else if(v && typeof v==="object") Object.values(v).forEach(x=>{ if(typeof x==="string" || Array.isArray(x)) filterStrings(x, out); });
  return out;
};
export const blockedWordsInAll = (...vals) => [...new Set(filterStrings(vals).flatMap(s=>blockedWordsIn(s)))];
export const textIsClean = (...vals) => blockedWordsInAll(...vals).length===0;
export const usernameIsClean = (u) => blockedWordsIn(u, {inside:true}).length===0;
export const maskWord = (w) => w.length<=2 ? w[0]+"*" : w[0] + "*".repeat(w.length-2) + w[w.length-1];
export const filterMessage = (hits) => `Please reword ${hits.slice(0,3).map(w=>`“${maskWord(w)}”`).join(", ")} — Kingdom Connect doesn't allow profanity or slurs.`;
