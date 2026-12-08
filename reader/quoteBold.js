/**
 * The words of the main text each comment explains, in bold like its dibbur hamaschil (owner, 2026-12-06:
 * "make all the words that are quotes in the commentary of the main bold like the dibbur hamatchil";
 * 2026-12-07: "I only wanted on THIS Gemara. That u can see what words he is explaining. For example
 * sometimes rashi is explaining a whole line word for word, sometimes he is explaining only 2 words"; "my
 * main point is not quotes, just perush"). A port of Sofer's quote_bold.py
 * (C:\Users\morde\Sofer\src\sofer\quote_bold.py, through commit f59230e2 - its words compared by
 * extras/wordmatch.js, Sofer's wordmatch.py; its tests are in __tests__/quoteBold.test.js).
 *
 * A comment is followed through its own text (follow): it starts where its opening words are - in its own
 * passage, after the comment before it - and goes forward through the text, each next word or words of it
 * that it picks up bold, its explanation between them plain; it may go over its opening words again word by
 * word ("תהו ובהו. תהו לשון ... על בהו"), start again at a second explanation (ד"א ...), and go back (on
 * Tanach a couple of pesukim) to explain the text again - never far on, and never words of the text
 * elsewhere (another line of the amud, a pasuk it only cites). Nikud, full / short spelling, final letters,
 * a prefix letter and abbreviations are not differences. Left alone: words already marked (in <b> or any
 * other tag), so the dibbur hamaschil boldDibbur made bold first; references and the words quoting another
 * pasuk; an editor's "[*...]". One <b> per stretch of text between tags.
 *
 * Done when the comment is shown, from the text the reader has now: nothing is stored in the books,
 * so a library update (a word fixed in the text or the comment) gives the right result next time.
 * The main text comes from registerSections (the reader's loaded passages); results are cached per
 * base text, and a new base text (new data) starts a new cache.
 */

export const MIN_RUN = 2;          // words in a row (Sofer 377d1656: was 3)
export const MIN_REAL = 2;         // of them, words that are not COMMON (runs)
export const MIN_REAL_TANACH = 1;
export const BACK_TANACH = 2;      // pesukim a comment on Tanach may go back to and explain again
// one word alone that the Tanach has at most RARE_MAX times (rare: tanachFrequentWords.json, Sofer's
// src/sofer/data/tanach_frequent_words.json as it is)
export const RARE_MAX = 40;
const RARE_MIN_LETTERS = 3;

import * as stored from './storedQuoteBold';
import { MARKS, NIKUD, WORD, ALT, unfinal, PREFIX, ABBR, ABBR_PREFIX, NAME, key, sameKey, alike, spell, tokens } from '../extras/wordmatch';

// (the words compared as every part of the app compares them, and Sofer: extras/wordmatch.js)
export { ABBR, NAME, alike, spell };
const WORD_CHAR = new RegExp(`[א-ת${MARKS}"'׳״]`);
const ETC = ['וגו', 'וכו', 'וגומר', 'וכולי', "וכו'", "וגו'"];
// little words found in any text: a run of only these (and one other) is no quote (Sofer's COMMON)
export const COMMON = [
  'את', 'אתה', 'של', 'על', 'אל', 'כי', 'לא', 'אשר', 'הוא', 'היא', 'הם', 'הן', 'כל', 'מן', 'עם', 'זה', 'זו',
  'זאת', 'אם', 'גם', 'או', 'אבל', 'אין', 'יש', 'כן', 'לו', 'לה', 'לי', 'לך', 'לכם', 'להם', 'בו', 'בה', 'בהם',
  'אותו', 'אותה', 'אותם', 'אמר', 'ויאמר', 'אמרו', 'רבי', 'רב', 'ר', 'מה', 'מי', 'איך', 'היה', 'היו', 'יהיה',
  'ה', 'יי', 'אלהים', 'עד', 'אחר', 'אחרי', 'לפני', 'בין', 'תחת', 'עוד', 'כך', 'כמו', 'דבר', 'וזה', 'והוא',
  'ולא', 'וכל', 'ואת', 'ועל', 'שלא', 'שהוא', 'דאמר', 'קאמר', 'תנן', 'תניא', 'דתניא', 'תנא', 'איתמר',
  'דכתיב', 'כתיב', 'וכתיב', 'שנאמר', 'אומר', 'ואומר', 'שמא', 'תני', 'קתני', 'דתני', 'הכא', 'התם', 'נמי',
  'אף', 'פי', 'אפילו', 'אלא', 'אינו', 'אינה', 'שם', 'כאן', 'הרי', 'דהיינו', 'היינו', 'וכן', 'ואם', 'כגון',
  'לפי', 'מפני', 'משום', 'כדי', 'כמה', 'שאין', 'שיש', 'והיה', 'ויהי', 'לכן', 'כאשר', 'אמנם', 'בני',
  'למה', 'הא', 'הנה', 'הוה', 'אמינא', 'האי', 'קא', 'היכא', 'מהיכא', 'הכי', 'מאי', 'ליה', 'להו', 'ביה', 'ואת', 'אותן', 'היה', 'שהיה',
  // (a reference's words - "בפסחים דף", "פרק ב" - are no quote)
  'דף', 'פרק', 'סימן', 'סעיף', 'הלכה', 'עמוד', 'משנה', 'פסוק',
];

/** A word as the Tanach's word counts know it: no nikud or marks, no final letters (spelling kept). */
export const formOf = w => unfinal(w.replace(NIKUD, '').replace(/["'׳״]/g, ''));

/** A word as compared (extras/wordmatch.js key) */
export const keyOf = key;

/** The letter a word ends with when that is a ו or י ("" when not, null when it cannot be told - an
 *  abbreviation, a ktiv and its kri, the Name): the key leaves ו / י out, so רבו would be רבי (Sofer's
 *  _K.tail, round 10 of the bold quotes, 2026-12-07) */
export const tailOf = (w, k = keyOf(w)) => {
  const bare = w.replace(NIKUD, '');
  if (w.includes(ALT) || k.startsWith(ABBR) || k === NAME || /['"׳״]/.test(bare)) { return null; }
  const letters = bare.replace(/[^א-ת]/g, '');
  const last = letters.slice(-1);
  return last === 'ו' || last === 'י' ? last : '';
};
/** Two words of one key that end in a different ו / י (רבו, רבי) - one without the ending is still the same
 *  word (a commentator drops it: דגני, "הדגן") */
const tailsDiffer = (x, y) => !!x && !!y && x !== y;

const COMMON_KEYS = new Set(COMMON.map(keyOf));
const ETC_KEYS = new Set(ETC.map(keyOf));
const common = k => {
  if (k.startsWith(ABBR)) { return k.length <= 3; }
  return COMMON_KEYS.has(k) || (k.length > 2 && PREFIX.includes(k[0]) && COMMON_KEYS.has(k.slice(1))
    && (k[0] !== 'ש' || (k.slice(1) !== 'מנ' && k.slice(1) !== 'מה')));
};

// the words opening another explanation of the same words (written forms, gershayim as ")
const ANOTHER = ['ד"א', 'וד"א', 'דבר אחר', 'ודבר אחר', 'פ"א', 'ופ"א', 'פירוש אחר', 'ופירוש אחר', "פי' אחר", "ופי' אחר",
  'ל"א', 'לשון אחר', 'ולשון אחר', 'א"נ', 'וא"נ', 'אי נמי', 'י"מ', 'וי"מ', 'יש מפרשים', 'ויש מפרשים',
  'וי"ל', 'ויש לפרש', 'עוד יש לפרש', 'ועוד יש לפרש', 'ועוד י"ל', 'פירוש שני', 'טעם אחר',
  'אפשר עוד', 'ועוד אפשר', 'ויש אומרים', 'וי"א', "ולפי' הראשון", 'ולפי הראשון', 'ולפירוש הראשון',
  "ולפי' השני", 'ולפירוש השני', 'או יהיה פירושו', "או יהיה פי'", 'או יהיה'].map(m => m.split(' '));
const ANOTHER_FIRST = new Set(ANOTHER.map(m => m[0]));

const COMMON_FORMS = new Set(COMMON.map(formOf));
// the commentator's own joining words a quote never ends with ("השאור ולא", "פנינה היה", "לחנה למה")
const NAME_STARTS = new Set(['רבי', 'רבן', 'בן', 'רב', 'ר', 'בר'].map(formOf));
const TRAILING_SOFT = new Set(['את', 'לו', 'על', 'היא', 'כאן', 'אין'].map(formOf));
const TRAILING = new Set(['ולא', 'גם', 'וגם', 'ואת', 'ועל', 'וכל', 'ואם', 'וכן', 'והוא', 'וזה', 'היה', 'שהיה', 'למה',
  'הא', 'והא', 'שלא', 'דהא', 'אבל', 'אלא', 'כי', 'וכי', 'כאן', 'על', 'אין', 'היא', 'לו', 'את'].map(formOf));

let _frequent = null;
let _skeletons = null;
const frequent = () => {
  if (!_frequent) { _frequent = new Set(require('./tanachFrequentWords.json').words); }
  return _frequent;
};
/** A form without the ו and י inside it (its ending kept: תורתו is not תורת) */
const bareOf = f => (f.length < 3 ? f : f[0] + f.slice(1, -1).replace(/[וי]/g, '') + f[f.length - 1]);
const frequentSkeletons = () => {
  if (!_skeletons) { _skeletons = new Set([...frequent()].map(bareOf)); }
  return _skeletons;
};

/** One word that may be a quote alone: in the Tanach at most RARE_MAX times (with and without a prefix
 *  letter, and in full spelling too: נותן is נתן, למלוך is למלך), at least RARE_MIN_LETTERS letters, not a
 *  common word. (Sofer keeps it; its bold quotes no longer ask it since 5e3a2453.) */
export const rare = w => {
  const f = formOf(w);
  const k = keyOf(w);
  if (f.length < RARE_MIN_LETTERS || common(k) || ETC_KEYS.has(k)) { return false; }
  const many = frequent();
  if (many.has(f) || (f.length > 3 && PREFIX.includes(f[0]) && many.has(f.slice(1)))) { return false; }
  const sk = bareOf(f);
  const skeletons = frequentSkeletons();
  return !skeletons.has(sk) && !(sk.length > 2 && PREFIX.includes(sk[0]) && skeletons.has(sk.slice(1)));
};

/** A word as one word alone must match: full / short spelling inside it aside, its ending kept */
export const strictOf = w => bareOf(formOf(w));

/** {start, end, m} of every match of `rx` (a global regex) in text, from `from`, the text cut at `to` */
const matches = (rx, text, from = 0, to = text.length) => {
  const t = text.slice(0, to);
  const out = [];
  rx.lastIndex = from;
  let m;
  while ((m = rx.exec(t))) {
    out.push({ start: m.index, end: m.index + m[0].length, m });
    if (!m[0].length) { rx.lastIndex++; }
  }
  return out;
};
const searchFrom = (rx, text, from, to = text.length) => {
  const got = matches(rx, text, from, to);
  return got.length ? got[0] : null;
};
const wordEnds = t => matches(/\S+/g, t).map(x => x.end);
const wordStarts = t => matches(/\S+/g, t).map(x => x.start);
const splitWords = t => t.split(/\s+/).filter(Boolean);
const lstripLen = (t, chars) => { let i = 0; while (i < t.length && chars.includes(t[i])) { i++; } return i; };

// a reference in parentheses - "(שמות י׳:א׳)", "(להלן ט ג)", "(ש"ב ה יז)"
const REF = /\(([^()]{1,40})\)/g;
const STOP = /[:.,;?!()[\]]|וגו|וכו/g;
// the words that open a quote of another pasuk before its reference: "כמו ... (בראשית לז יא)"
const INTRO = /(?:^|\s)(?:כמו|כמה שנאמר|שנאמר|שנא'|דכתיב|כדכתיב|וכתיב|כתיב|שכתוב|ככתוב|פסוק|וכן|ואומר)\s/g;
// a reference to this text itself - "(פסוק י)", "(לעיל ...)": its quote is of the text, bold as any
const OWN_REF = /^\(\s*(?:פסוק|פסוקים|לעיל|להלן|לקמן)(?![א-תa-zA-Z0-9_])/;

// a comparison with another pasuk, with no reference beside it: "כמו האפרתי אתה", "כמ"ש ועתה ירום ראשי",
// "ודומה לו", "וכמוהו" - the words after it, up to a stop (at most eight), are that pasuk's; a grammarian's
// "מגזרת", "וזה כמו", "וכן" too - Radak, Ibn Ezra, Metzudas Tzion
const COMPARE = /(?<!\S)(?:כמו שנאמר|כמו שאמר|כמו שכתוב|כמו|וכמו|כמ["״][\u200e\u200f]?ש|כמש["״][\u200e\u200f]?נ|כדכתיב|דכתיב|שנאמר|שנא['׳]|ככתוב|ודומה לו|ודומה לה|ודומה להם|וכמוהו|וכמוה|וכמוהם|כענין|כעניין)(?=\s)/g;
const COMPARE_GRAMMARIAN = /(?<!\S)(?:וזה כמו|וזהו כמו|מגזרת|מענין|מעניין|וכן)(?=\s)/g;
export const GRAMMARIANS = ['רד"ק', 'רד״ק', 'אבן עזרא', 'ראב"ע', 'ראב״ע', 'מצודת ציון', 'רלב"ג', 'רלב״ג', 'מנחת שי',
  'Radak', 'Ibn Ezra', 'Metzudat Zion', 'Ralbag', 'Minchat Shai'];
/** A grammarian's book, by its title or a ref in it ("Radak on I Samuel 1:1:1") */
export const isGrammarian = name => typeof name === 'string'
  && GRAMMARIANS.some(g => name === g || name.startsWith(`${g} `) || name.startsWith(`${g},`));

/** Where the quote of another pasuk that a reference follows begins - after a word that opens it (כמו,
 *  שנאמר, דכתיב ...) at most `most` words back, with no stop between; null when there is none. bare: with
 *  no word opening it, the last few words before the reference (after a comparison in them, what follows it) */
const quoteBefore = (text, end, most = 8, bare = false) => {
  const tail = /\s*(?:וגו|וכו)['׳]?\s*$/.exec(text.slice(0, end));
  if (tail) { end = tail.index; }                  // ("נביא מקרבך וגו' (דברים יח טו)": its quote is before וגו')
  // (a quote in quotation marks right before it - "כמו: "האשה שהלכה" (יבמות קיד:)")
  const quoted = /["״“]([^"״“”]{1,80})["״”]\s*$/.exec(text.slice(0, end));
  if (quoted && quoted[1].trim().includes(' ')) { return quoted.index; }
  const stops = matches(STOP, text, 0, end).map(x => x.end);
  let start = stops.length ? stops[stops.length - 1] : 0;
  let ws = wordStarts(text.slice(start, end));
  if (ws.length > most) { start += ws[ws.length - most]; }
  const intro = matches(INTRO, text, Math.max(0, start - 1), end).map(x => x.end);
  if (intro.length || !bare) { return intro.length ? intro[intro.length - 1] : null; }
  const compare = matches(COMPARE, text, start, end).map(x => x.end);
  if (compare.length) { return compare[compare.length - 1]; }
  ws = wordStarts(text.slice(start, end));
  return ws.length ? start + ws[ws.length - Math.min(ws.length, 5)] : null;
};

const TANACH_BOOKS = new Set(['בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים', 'יהושע', 'שופטים', 'שמואל', 'ש"א', 'ש"ב', 'שמ"א',
  'שמ"ב', 'מלכים', 'מ"א', 'מ"ב', 'ישעיה', 'ישעיהו', 'ירמיה', 'ירמיהו', 'יחזקאל', 'הושע', 'יואל',
  'עמוס', 'עובדיה', 'יונה', 'מיכה', 'נחום', 'חבקוק', 'צפניה', 'חגי', 'זכריה', 'מלאכי', 'תהלים', 'תהילים',
  'משלי', 'איוב', 'שיר השירים', 'שה"ש', 'רות', 'איכה', 'קהלת', 'אסתר', 'דניאל', 'עזרא', 'נחמיה',
  'דברי הימים', 'דה"א', 'דה"ב', 'ד"ה', 'תהלות', "ישעי'", "ירמי'", "בראשי'"].map(b => b.replace(/["']/g, '')));

const GEM = {};
'אבגדהוזחטיכלמנסעפצקרשת'.split('').forEach((c, i) => { GEM[c] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400][i]; });
/** A number in letters - a daf "קיד:", "נה." - its letters' values never rising (טו, טז aside) */
const aNumber = w => {
  w = unfinal(w.replace(/["'׳״:.,]/g, ''));
  if (w.length < 1 || w.length > 4 || [...w].some(c => !(c in GEM))) { return false; }
  const vals = [...w].map(c => GEM[c]);
  return vals.every((a, i) => i === 0 || vals[i - 1] >= a) || w.slice(-2) === 'טו' || w.slice(-2) === 'טז';
};

/** "other": a reference to a pasuk of another place - a book of Tanach, "שם", or "לעיל / להלן" with a
 *  chapter and a verse, or numbers alone; "own": this text's ("(פסוק י)", "(לעיל ג)"); null: no pasuk's */
const pasukRef = inner => {
  const first = inner[0].replace(/["'׳״]/g, '');
  const rest = inner.slice(1).filter(w => w.replace(/["'׳״:\-–]/g, '').length <= 4);
  if (first === 'פסוק' || first === 'פסוקים') { return 'own'; }
  if (['לעיל', 'להלן', 'לקמן'].includes(first)) { return rest.length >= 2 ? 'other' : 'own'; }
  if (first === 'שם' || TANACH_BOOKS.has(first) || (inner.length > 1 && TANACH_BOOKS.has(`${first} ${inner[1]}`))) { return 'other'; }
  // (a book named before it - "וכן בדברי הימים (ב ג א) לבנות את בית ה'": its numbers alone, two or three)
  if (inner.length >= 2 && inner.length <= 3 && inner.every(aNumber)) { return 'other'; }
  return null;
};

/** From `from` up to the next stop, at most eight words: [end, the words' ends] */
const upToStop = (text, from) => {
  const stop = searchFrom(STOP, text, from);
  let end = stop ? stop.start : text.length;
  const ends = wordEnds(text.slice(from, end));
  if (ends.length > 8) { end = from + ends[7]; }
  return [end, ends];
};

const comparedSpans = (text, grammarian) => {
  const out = [];
  for (const rx of grammarian ? [COMPARE, COMPARE_GRAMMARIAN] : [COMPARE]) {
    for (const x of matches(rx, text)) { out.push([x.end, upToStop(text, x.end)[0]]); }
  }
  return out;
};

/** A reference in parentheses: to a pasuk, a daf, a perek, a siman - or chapter-and-verse numbers */
const isReference = inner => {
  if (inner.length < 1 || inner.length > 6) { return false; }
  const first = inner[0].replace(/["'׳״]/g, '');
  return pasukRef(inner) !== null || ['דף', 'פ', 'פרק', 'סי', 'סימן', 'הל', 'הלכה', 'סעיף', 'משנה'].includes(first)
    || inner.filter(w => /^(?:[א-ת]{1,2}["'׳״][א-ת]?|[א-ת]{1,2})$/.test(w)).length >= Math.max(1, inner.length - 1)
    // (chapter and verse written "א׳:א׳" - "(רש"י על בראשית א׳:א׳)")
    || inner.some(w => /^[א-ת]{1,3}["'׳״]*:[א-ת]{1,3}["'׳״]*$/.test(w))
    // (a book and its daf / page - "(יבמות קיד:)", "(ב"מ ד' נה.)")
    || (inner.length >= 2 && inner.length <= 4 && /[:.]$/.test(inner[inner.length - 1]) && aNumber(inner[inner.length - 1]));
};

const NEW_EXPLANATION = /(?<!\S)(?:ו?ד["״]א|ו?דבר אחר|ו?פירוש אחר|ו?פ["״]א|ו?לשון אחר|ו?י["״]מ|ויש מפרשים)(?=\s)/g;
const TARGUM = /(?<!\S)(?:ות|וי|ת|י)["״](?:י|ת)(?=\s)/g;
const TARGUM_WORD = /(?<!\S)(?:כ|ו|וכ)?(?:תרגומו|תרגום|תירגם|תרגם|מתרגמינן|ומתרגמינן)(?=\s)/g;

/** The stretches of a text on Tanach that quote another pasuk, never this one: Targum Yonasan's Aramaic, a
 *  Targum quoted; after a reference to another pasuk, up to a stop, a new explanation or ten words; and
 *  before it */
const otherVerseSpans = text => {
  const out = [];
  // (Targum Yonasan's Aramaic - "ות"י וצליאת חנה" - up to the next stop, at most eight words; its first
  //  word is often the pasuk's word it translates - that one is free)
  for (const x of matches(TARGUM, text)) {
    const [end, ends] = upToStop(text, x.end);
    if (ends.length) { out.push([x.end + ends[0], end]); }
  }
  // ("כתרגומו", "ל"א כתרגום ושלח ה' ית פתגמי": the Targum's Aramaic, up to a stop, at most eight words)
  for (const x of matches(TARGUM_WORD, text)) { out.push([x.end, upToStop(text, x.end)[0]]); }
  for (const x of matches(REF, text)) {
    const inner = splitWords(x.m[1]);
    if (inner.length < 1 || inner.length > 6 || pasukRef(inner) !== 'other') { continue; }
    // (the quote after it - "(בראשית לז יא): שמר את הדבר": a stop right after the reference is no end)
    const after = x.end + lstripLen(text.slice(x.end), ' :,');
    const stop = searchFrom(STOP, text, after);
    let end = stop ? stop.start : text.length;
    // (a new explanation after it is the commentator's again: "(לעיל יא ז) דבר אחר ארדה נא")
    const nxt = searchFrom(NEW_EXPLANATION, text, after, end);
    if (nxt) { end = nxt.start; }
    // (an unpunctuated comment has no stop: the other pasuk's words are at most ten)
    const ends = wordEnds(text.slice(after, end));
    if (ends.length > 10) { end = after + ends[9]; }
    out.push([x.end, end]);
    // (and the words before it, from the last stop: "ותגיד לבני ישראל (שמות יט ג)")
    const before = quoteBefore(text, x.start, 8, true);
    if (before !== null) { out.push([before, x.start]); }
  }
  return out;
};

// a phrase in quotation marks - "״...״", "\"...\"", "“...”" - its marks at its words' edges
const QUOTED = /(?:(?<=[\s:(])|^)[״"“]([^״"“”]{3,160}?)[״"”](?=[\s,.:;)]|$)/g;
// a parsha named by the commentator - "בפ' האזינו", "בפרשת נח": its name is no word of the text
const PARSHA_NAME = /(?<!\S)(?:ב?פ['׳]|ב?פרשת|ב?פרשה)\s+(\S+)/g;
const parshaNames = text => {
  const out = [];
  for (const x of matches(PARSHA_NAME, text)) {
    const s = x.start + x.m[0].length - x.m[1].length;
    out.push([s, x.end]);
  }
  return out;
};
const OPENED = /(?:^|\s)(?:כדכתיב|דכתיב|וכתיב|כתיב|שנאמר|שנא['׳]|ככתוב|שכתוב|כמו שנאמר|כמה דאת אמר)\s*$/;

/** The words a commentary on the Gemara or a mishnah quotes from elsewhere: after a reference to another
 *  place, up to a stop, at most eight words, and the pasuk before a pasuk's reference; a parsha's name */
const elsewhereSpans = text => {
  const out = parshaNames(text);
  for (const x of matches(REF, text)) {
    const inner = splitWords(x.m[1]);
    if (!isReference(inner)) { continue; }
    const gemara = inner.some(w => ['דף', 'פרק', 'פ', 'סי', 'סימן', 'הלכה', 'משנה'].includes(w.replace(/["'׳״]/g, '')));
    // (after "דכתיב", "שנאמר" the reference may come first and the pasuk after it - "דכתיב (שם ט) זית שמן")
    const opened = OPENED.test(text.slice(0, x.start));
    const before = quoteBefore(text, x.start);
    if (pasukRef(inner) === 'other' && !gemara && !opened) {
      if (before !== null) { out.push([before, x.start]); }
      continue;
    }
    if (before !== null) { out.push([before, x.start]); }
    const after = x.end + lstripLen(text.slice(x.end), ' :,');
    const stop = searchFrom(STOP, text, after);
    let end = stop ? stop.start : text.length;
    const ends = wordEnds(text.slice(after, end));
    if (ends.length > 8) { end = after + ends[7]; }
    out.push([x.end, end]);
  }
  return out;
};

const plainText = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\u05BE/g, ' ');
/** The compared words of a passage's text (its HTML): tags taken out, a maqaf a space, a ktiv and its kri
 *  one word (wordmatch tokens) - the array carries each word's tail (`.tails`, tailOf) */
export const plainWords = html => {
  const raw = tokens(String(html || ''));
  const out = raw.map(keyOf);
  out.tails = raw.map((w, i) => tailOf(w, out[i]));
  return out;
};
/** The compared words of passages (plainWords of each, in order, their tails kept) */
export const textWords = htmls => {
  const out = [];
  const tails = [];
  for (const h of htmls) { const w = plainWords(h); out.push(...w); tails.push(...w.tails); }
  out.tails = tails;
  return out;
};
/** The words of a passage as one word alone must match them (strictOf) */
export const strictWords = html => (plainText(html).match(WORD) || []).map(strictOf);

/** Counts of each word (strictWords): a Map */
export const countOf = list => {
  const out = new Map();
  for (const w of list) { out.set(w, (out.get(w) || 0) + 1); }
  return out;
};

/* ---- the text a comment is compared with, indexed (Sofer's Base) ---- */

const PAIR_SEP = '\u0001';
/** Every key wordmatch's eq takes for x (a final א / ה aside) */
const eqForms = x => (x.length >= 3 && 'אה'.includes(x[x.length - 1]) ? [x, `${x.slice(0, -1)}א`, `${x.slice(0, -1)}ה`] : [x]);
/** Every key that can be the same word as key a by sameKey - a superset; what is found is still asked of
 *  sameKey itself */
const variants = a => {
  const own = eqForms(a);
  const out = new Set(own);
  for (const y of own) { for (const p of PREFIX) { out.add(p + y); } }
  if (a.length > 2 && PREFIX.includes(a[0])) { eqForms(a.slice(1)).forEach(y => out.add(y)); }
  if (a.length >= 2) {
    const rest = eqForms(a.slice(1));
    if ('וי'.includes(a[0])) { for (const y of rest) { for (const p of PREFIX) { out.add(p + y); } } }
    if (PREFIX.includes(a[0])) { for (const y of rest) { for (const c of 'וי') { out.add(c + y); } } }
  }
  return out;
};
/** The letters the first word an abbreviation stands for can give: its first letter, or the one after its
 *  own prefix letters (דא"ר, ושהקב"ה: at most two) */
const abbrStarts = letters => {
  if (!letters) { return []; }
  const out = new Set([letters[0]]);
  if (letters.length >= 3 && ABBR_PREFIX.includes(letters[0])) {
    out.add(letters[1]);
    if (letters.length >= 4 && ABBR_PREFIX.includes(letters[1])) { out.add(letters[2]); }
  }
  return [...out];
};
/** The letters a word can give an abbreviation as its first word: its first, or the second after a prefix */
const wordStartsOf = r => (r.length > 2 && ABBR_PREFIX.includes(r[0]) && r[1] !== r[0] ? [r[0], r[1]] : [r[0]]);
const asRead = w => (w.includes(ALT) ? w.split(ALT).pop() : w);

export class Base {
  /** words: the text's keys (plainWords / textWords: their `.tails` kept) */
  constructor(words) {
    this.words = words;
    this.tails = words.tails || [];
    this.parts = new Map();    // a key (each spelling of a ktiv and its kri) -> where it is
    this.abbr = new Map();     // an abbreviation's letters -> where it is
    words.forEach((b, j) => {
      for (const x of (b.includes(ALT) ? new Set(b.split(ALT)) : [b])) {
        if (!this.parts.has(x)) { this.parts.set(x, []); }
        this.parts.get(x).push(j);
      }
      if (b.startsWith(ABBR)) {
        const l = b.slice(1);
        if (!this.abbr.has(l)) { this.abbr.set(l, []); }
        this.abbr.get(l).push(j);
      }
    });
    this.byLetter = new Map();
    for (const letters of this.abbr.keys()) {
      for (const ch of abbrStarts(letters)) {
        if (!this.byLetter.has(ch)) { this.byLetter.set(ch, []); }
        this.byLetter.get(ch).push(letters);
      }
    }
    this._same = new Map();
    this._spelled = new Map();
    this._pairs = null;
    this._starts = null;
  }

  /** Where the text has the word a (a key), by sameKey, in order */
  same(a) {
    let got = this._same.get(a);
    if (!got) {
      const found = new Set();
      for (const x of (a.includes(ALT) ? a.split(ALT) : [a])) {
        for (const v of variants(x)) { (this.parts.get(v) || []).forEach(j => found.add(j)); }
      }
      got = [...found].filter(j => sameKey(a, this.words[j])).sort((x, y) => x - y);
      this._same.set(a, got);
    }
    return got;
  }

  /** Map(where -> how many of the text's words) an abbreviation's letters stand for */
  spelled(letters) {
    let got = this._spelled.get(letters);
    if (!got) {
      if (!this._starts) {
        this._starts = new Map();
        this.words.forEach((b, j) => {
          const r = asRead(b);
          if (b && r && b[0] !== ABBR && b[0] !== '#') {
            for (const ch of wordStartsOf(r)) {
              if (!this._starts.has(ch)) { this._starts.set(ch, []); }
              this._starts.get(ch).push(j);
            }
          }
        });
      }
      const where = new Set();
      for (const ch of abbrStarts(letters)) { (this._starts.get(ch) || []).forEach(j => where.add(j)); }
      got = new Map();
      for (const j of [...where].sort((x, y) => x - y)) {
        const c = spell(letters, this.words, j);
        if (c) { got.set(j, c); }
      }
      this._spelled.set(letters, got);
    }
    return got;
  }

  /** The text's abbreviations (their letters) that may stand for words starting at the word w */
  abbrAt(w) {
    if (!this.abbr.size || !w || w[0] === ABBR || w[0] === '#') { return []; }
    const r = asRead(w);
    if (!r) { return []; }
    const starts = wordStartsOf(r);
    const one = this.byLetter.get(starts[0]) || [];
    const two = starts.length > 1 ? this.byLetter.get(starts[1]) || [] : [];
    return one.length && two.length ? [...new Set([...one, ...two])] : (one.length ? one : two);
  }

  /** How many times the text has each two words in a row (keys joined by PAIR_SEP) */
  pairs() {
    if (!this._pairs) {
      this._pairs = new Map();
      for (let j = 0; j + 1 < this.words.length; j++) {
        const k = this.words[j] + PAIR_SEP + this.words[j + 1];
        this._pairs.set(k, (this._pairs.get(k) || 0) + 1);
      }
    }
    return this._pairs;
  }
}

/**
 * The quotes: [first, last+1) word ranges of `words` found as a run of `base`, longest first from each
 * place, not overlapping (Sofer's runs: kept, no longer used by boldQuotes since 5e3a2453).
 */
export const runs = (words, base, { alone = null, blocked = new Set(), minReal = MIN_REAL, join = null,
  spelled = new Set(), breaks = new Set(), little = null } = {}) => {
  const n = words.length;
  const m = base.length;
  if (!n || !m) { return []; }
  const W = m + 2;
  const table = new Int32Array((n + 2) * W);
  const stepI = new Int32Array((n + 2) * W);
  const stepJ = new Int32Array((n + 2) * W);
  const at = (i, j) => table[i * W + j];
  for (let i = n - 1; i >= 0; i--) {
    if (blocked.has(i) || ETC_KEYS.has(words[i])) { continue; }
    const row = i * W;
    const below = (breaks.has(i) ? n + 1 : i + 1) * W;
    const wa = words[i].startsWith(ABBR) ? words[i].slice(1) : null;
    for (let j = m - 1; j >= 0; j--) {
      let best = 0;
      let di = 0;
      let dj = 0;
      if (sameKey(words[i], base[j])) { best = table[below + j + 1] + 1; di = 1; dj = 1; }
      if (wa) {
        const c = spell(wa, base, j);
        if (c && table[below + Math.min(j + c, m)] + 1 > best) { best = table[below + Math.min(j + c, m)] + 1; di = 1; dj = c; }
      }
      if (base[j].startsWith(ABBR)) {
        const c = spell(base[j].slice(1), words, i, blocked);
        let ok = c > 0;
        for (let k = i; ok && k < i + c; k++) {
          if (ETC_KEYS.has(words[k]) || (breaks.has(k) && k < i + c - 1)) { ok = false; }
        }
        if (ok) {
          const after = breaks.has(i + c - 1) ? 0 : at(i + c, j + 1);
          if (after + c > best) { best = after + c; di = c; dj = 1; }
        }
      }
      if (di) { table[row + j] = best; stepI[row + j] = di; stepJ[row + j] = dj; }
    }
  }
  const walk = (i, j) => {
    let left = table[i * W + j];
    while (left > 0 && stepI[i * W + j]) {
      const di = stepI[i * W + j];
      left -= di;
      const dj = stepJ[i * W + j];
      if (di > 1 || dj > 1) { for (let k = i; k < i + di; k++) { spelled.add(k); } }
      i += di;
      j += dj;
    }
    return [i, j];
  };
  const found = [];
  let i = 0;
  while (i < n) {
    let length = 0;
    let first = 0;
    for (let j = 0; j < m; j++) { if (at(i, j) > length) { length = at(i, j); first = j; } }
    if (length >= MIN_RUN) {
      let [endI, endJ] = walk(i, first);
      while (join && endI < n) {
        let went = false;
        for (const [di, dj] of [[0, 1], [1, 1]]) {
          const ci = endI + di;
          const cj = endJ + dj;
          if (ci < n && cj < m && at(ci, cj) >= MIN_RUN && join(endI - 1, ci)
              && (di === 0 || (endJ < m && alike(words[endI], base[endJ])))) {
            [endI, endJ] = walk(ci, cj);
            went = true;
            break;
          }
        }
        if (!went) { break; }
      }
      let real = 0;
      for (let k = i; k < endI; k++) { if (!(little ? little(k) : common(words[k]))) { real++; } }
      if (real >= minReal) {
        found.push([i, endI]);
        i = endI;
        continue;
      }
    }
    if (length >= 1 && alone && alone(i)) { found.push([i, i + 1]); }
    i++;
  }
  return found;
};

/* ---- the comment's words ---- */

const JOINERS = new Set(['\u200c', '\u200d', '\u2060', '\ufeff', '\u00ad']);
for (let c = 0xFB1D; c < 0xFB50; c++) { JOINERS.add(String.fromCharCode(c)); }
const DIR_MARKS = '\u200e\u200f';

/** Whether the text next to piece i across its tags (before: step -1, after: +1) is a letter */
const letterBeside = (pieces, i, step) => {
  for (let j = i + step; j >= 0 && j < pieces.length; j += step) {
    const p = pieces[j];
    if (p.startsWith('<')) {
      if (/^<\s*\/?\s*(br|p|div)\b/i.test(p)) { return false; }   // (a line break: a word ends there)
      continue;
    }
    if (!p) { continue; }
    return WORD_CHAR.test(step < 0 ? p[p.length - 1] : p[0]);
  }
  return false;
};

/** [piece, start, end, key, already bold, tail] of each word outside every tag but <b> / <strong>: words in
 *  a note, small print, a verse number ... are left out; pieces: the HTML split at its tags */
const allWords = pieces => {
  const out = [];
  const stack = [];
  pieces.forEach((p, i) => {
    if (p.startsWith('<')) {
      const name = /^<\/?\s*([a-zA-Z0-9-]+)/.exec(p);
      const tag = name ? name[1].toLowerCase() : '';
      if (tag && !['br', 'img', 'wbr', 'hr'].includes(tag) && !p.endsWith('/>')) {
        if (p.startsWith('</')) {
          const at = stack.lastIndexOf(tag);
          if (at >= 0) { stack.splice(at, 1); }
        } else {
          stack.push(tag);
        }
      }
      return;
    }
    if (stack.some(t => t !== 'b' && t !== 'strong')) { return; }
    WORD.lastIndex = 0;
    let m;
    while ((m = WORD.exec(p))) {
      const s = m.index;
      const e = s + m[0].length;
      // (a word cut by a tag, or by an invisible joiner inside it - "יה" of יהודה: never a word of its own;
      //  a direction mark inside an abbreviation - "ב״‎ה": the letter after it is no word of its own)
      const cut = (s === 0 && letterBeside(pieces, i, -1)) || (e === p.length && letterBeside(pieces, i, 1))
        || (s > 0 && JOINERS.has(p[s - 1])) || (e < p.length && JOINERS.has(p[e]))
        || (s > 1 && DIR_MARKS.includes(p[s - 1]) && '"״\'׳'.includes(p[s - 2]));
      const k = cut ? '#cut' : keyOf(m[0]);
      out.push([i, s, e, k, stack.length > 0, cut ? null : tailOf(m[0], k)]);
    }
  });
  return out;
};

/* ---- following a comment through its text (Sofer's follow) ---- */

export const LOOK_ONE = 4;       // a word alone: at most this many words of the text past where the comment has got to
export const LOOK_RUN = 12;      // two words or more in a row: further
const RESTART = 2.5;             // going back (or far on) within one explanation
const RESTART_NEW = 0.8;         // starting (without the opening words found) or after a second explanation opens
const LONE_GAP = 8;              // a word alone: at most this many words of the comment after the last word made bold
const LONE_GAP_REDO = 12;        // (going through its opening words again, word by word)

/** The same word, or one with a prefix letter the other has not (איש, האיש) - not two prefixes swapped */
const asWritten = (a, b) => {
  a = asRead(a); b = asRead(b);
  return a === b || (!!a && PREFIX.includes(a[0]) && a.slice(1) === b) || (!!b && PREFIX.includes(b[0]) && b.slice(1) === a);
};

/**
 * The words a comment explains, as it goes through its own text: [first, last+1) ranges of keys found in
 * ix (a Base) in order. own: [lo, hi) of its own passage in ix; lead: how many of its first words are its
 * dibbur hamaschil; group: the whole passage it is in; after: where the comment before it on the same
 * passage started; where: given an array, the place its opening words were found is pushed (or null).
 */
export const follow = (keys, ix, own, { blocked = new Set(), little = null, pshat = null, weak = new Set(),
  breaks = new Set(), names = null, lead = 0, ownEnd = null, farOnes = false, group = null, after = null,
  where = null, tails = [] } = {}) => {
  const n = keys.length;
  const [ownLo, ownHi] = own;
  const [gLo, gHi] = group || own;
  const ownHiNext = ownEnd === null ? ix.words.length : ownEnd;
  const cands = k => {
    const got = new Map();
    if (blocked.has(k) || ETC_KEYS.has(keys[k]) || keys[k] === '#cut') { return got; }
    // (a little word of two letters or less only as it is; and a little word of the text only by itself)
    const short = keys[k].length <= 2 && (little ? little(k) : common(keys[k]));
    for (const j of ix.same(keys[k])) {
      if ((!short || ix.words[j] === keys[k]) && (ix.words[j] === keys[k] || !common(ix.words[j]))) { got.set(j, [1, 1]); }
    }
    if (keys[k].startsWith(ABBR)) {                 // (the comment's abbreviation: the words it stands for)
      for (const [j, c] of ix.spelled(keys[k].slice(1))) { if (!got.has(j)) { got.set(j, [1, c]); } }
    }
    for (const letters of ix.abbrAt(keys[k])) {      // (the text's abbreviation: the comment's words written out)
      const c = spell(letters, keys, k, blocked);
      if (!c) { continue; }
      let ok = true;
      for (let x = k; x < k + c; x++) { if (ETC_KEYS.has(keys[x]) || (breaks.has(x) && x < k + c - 1)) { ok = false; } }
      if (ok) { for (const j of ix.abbr.get(letters)) { if (!got.has(j)) { got.set(j, [c, 1]); } } }
    }
    return got;
  };
  const at = keys.map((_, k) => cands(k));
  const isl = keys.map((_, k) => (little ? little(k) : common(keys[k])));
  // (the comment's words counted for LONE_GAP: a reference and the other pasuk it quotes left out)
  const said = [0];
  for (let k = 0; k < n; k++) { said.push(said[k] + (blocked.has(k) ? 0 : 1)); }
  const countIsl = (a, b) => { let c = 0; for (let x = a; x < b; x++) { if (isl[x]) { c++; } } return c; };
  const run = (k, j, limit = null) => {
    let kk = k;
    let jj = j;
    const lim = limit === null ? n : Math.min(n, limit);
    while (kk < lim && at[kk].has(jj) && (kk === k || !breaks.has(kk - 1))) {
      const [dk, dj] = at[kk].get(jj);
      kk += dk;
      jj += dj;
    }
    return [Math.min(kk, n), jj];
  };
  const nodes = [];            // [k, b, j, e, previous node]
  const val = [];
  const pending = new Map();   // b -> the nodes ending there, not yet usable
  let bestEnd = new Map();     // where in the text a chain ends -> [value, node], this explanation's
  let top = [0.0, null];       // the best chain so far
  const redo = [];             // [the opening words' place in the text, its end, value, node]
  let cur = {};
  const ps0 = pshat ? pshat[0] : 0;
  const psOf = k => (pshat ? pshat[k] : 0);
  // (the opening words: only in the comment's own passage or the next - never an earlier one - and, where
  //  they are there whole, only there)
  let leadAt = new Set();
  if (lead && n) {
    let places = new Map();
    for (const j of at[0].keys()) { if (ownLo <= j && j < ownHiNext) { places.set(j, run(0, j)); } }
    const mine = new Map([...places].filter(([j]) => j < ownHi));
    if (mine.size) { places = mine; }              // (its own piece first)
    const whole = new Set([...places].filter(([, [b]]) => b >= Math.min(lead, n)).map(([j]) => j));
    leadAt = whole.size ? whole : new Set(places.keys());
    // (the comments on one passage come in its order: the first place after the comment before's)
    if (after !== null && after !== undefined && leadAt.size) {
      const later = [...leadAt].filter(j => j >= after).sort((x, y) => x - y);
      leadAt = new Set([later.length ? later[0] : Math.min(...leadAt)]);
    }
  }
  // (its opening words found, it never starts again far on)
  const far = leadAt.size ? Math.max(...leadAt) + lead + LOOK_RUN : null;
  for (let k = 0; k < n; k++) {
    if (leadAt.size && k > 0 && k < lead) { continue; }   // (its opening words found: they are where it starts)
    const ps = psOf(k);
    if (ps !== cur) { cur = ps; bestEnd = new Map(); }
    const ready = pending.get(k);
    if (ready) {
      pending.delete(k);
      for (const idx of ready) {
        const v = val[idx];
        const e = nodes[idx][3];
        if (psOf(nodes[idx][0]) === cur) {
          if (v > (bestEnd.has(e) ? bestEnd.get(e)[0] : -1e9)) { bestEnd.set(e, [v, idx]); }
          // (after its opening words a comment may go through them again, word by word - those words only)
          if (nodes[idx][0] === 0 && lead) { redo.push([nodes[idx][2], e, v, idx]); }
        }
        if (v > top[0]) { top = [v, idx]; }
      }
    }
    for (const j of at[k].keys()) {
      let [b, e] = run(k, j);
      const dibbur = !!lead && k === 0;
      // (its opening words going on into the text's next words - only with a word that is not a little one)
      if (dibbur && b > lead && countIsl(lead, b) === b - lead) { [b, e] = run(k, j, lead); }
      const length = b - k;
      if (dibbur && !leadAt.has(j)) { continue; }
      if (!dibbur && length < 3) {
        let w = false;
        for (let x = k; x < b; x++) { if (weak.has(x)) { w = true; } }
        if (w) { continue; }
      }
      // (an abbreviation alone - the comment's "ומ"ש" - is never a word of the text by itself)
      const step = at[k].get(j);
      if (length === 1 && !dibbur && (step[0] !== 1 || step[1] !== 1)) { continue; }
      const nIsl = countIsl(k, b);
      // (one word of the text with little words beside it - "לו רבו" - is that word as written, its ending too)
      if (!dibbur && length >= 2 && length - nIsl === 1) {
        let kk = k;
        let jj = j;
        while (kk < b && isl[kk]) { const [dk, dj] = at[kk].get(jj); kk += dk; jj += dj; }
        if (kk < b && tailsDiffer(tails[kk], ix.tails[jj])) { continue; }
      }
      let w = 0;
      for (let x = k; x < b; x++) { w += isl[x] ? 0.3 : 1.0; }
      const inside = ownLo <= j && j < ownHi;
      const opts = [];
      if (dibbur) {
        opts.push([inside ? 0.0 : -0.5, null]);
      } else if (length >= 2 && length > nIsl && !(length === 2 && names && names(k, b)) && (far === null || j <= far)) {
        // (a new explanation starts over cheaply; within one, going back or far on is dear)
        const fresh = ps !== (pshat && top[1] !== null ? pshat[nodes[top[1]][0]] : ps);
        const again = top[1] === null || fresh ? RESTART_NEW : RESTART;
        opts.push([top[0] - again - (inside ? 0 : 0.5), top[1]]);
      }
      // (little words alone - "לו ולא" - only three or more, or the very next words)
      const onlyLittle = !dibbur && length === nIsl && length < 3;
      let look = length >= 2 ? LOOK_RUN : LOOK_ONE;
      // (on Tanach a word of its own pasuk, not a little word: anywhere later in it)
      if (farOnes && !isl[k] && gLo <= j && j < gHi) { look = Math.max(look, j - gLo); }
      const ends = [];
      if (look < bestEnd.size) {
        for (let e0 = j - look; e0 <= j; e0++) { ends.push([e0, bestEnd.get(e0)]); }
      } else {
        for (const [e0, got] of bestEnd) { if (j - look <= e0 && e0 <= j) { ends.push([e0, got]); } }
      }
      // (a word alone: as it is written, a prefix letter aside - שמים is not המים - its ending as the text's,
      //  never a little word, nor one with a כ the text has not)
      const lone = length === 1 && !dibbur;
      if (lone && (isl[k] || common(ix.words[j]) || !asWritten(keys[k], ix.words[j])
          || tailsDiffer(tails[k], ix.tails[j]) || (keys[k][0] === 'כ' && keys[k].slice(1) === ix.words[j]))) { continue; }
      for (const [e0, got] of ends) {
        // (and soon after the last word made bold: a word said long after is its own speech)
        if (got && lone && got[1] !== null && said[k] - said[nodes[got[1]][1]] > LONE_GAP) { continue; }
        if (got && (!onlyLittle || e0 === j)) { opts.push([got[0] - Math.min(0.05 * (j - e0), 0.5), got[1]]); }
      }
      for (const [start, end, v0, idx0] of redo) {
        if (!onlyLittle && start <= j && j < end && ps === ps0
            && (length > 1 || said[k] - said[nodes[idx0][1]] <= LONE_GAP_REDO)) {
          opts.push([v0 - 0.05 * (j - start), idx0]);
        }
      }
      if (!opts.length) { continue; }
      let best = opts[0];
      for (const o of opts) { if (o[0] > best[0]) { best = o; } }
      const idx = nodes.length;
      nodes.push([k, b, j, e, best[1]]);
      val.push(best[0] + w);
      if (!pending.has(b)) { pending.set(b, []); }
      pending.get(b).push(idx);
    }
  }
  for (const idxs of pending.values()) {
    for (const idx of idxs) { if (val[idx] > top[0]) { top = [val[idx], idx]; } }
  }
  if (where) { where.push(leadAt.size === 1 ? [...leadAt][0] : null); }
  const out = [];
  let idx = top[1];
  while (idx !== null) {
    const [k, b, , , prev] = nodes[idx];
    out.push([k, b]);
    idx = prev;
  }
  return out.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
};

const inSpans = (spans, x) => (spans || []).some(([a, b]) => a <= x && x < b);

/**
 * `html` with the words of the text it explains (follow) in <b>: {html, made: words made bold}.
 * baseWords: the text's words (plainWords / textWords: its own passage and those around it), or a Base of
 * them; own: [lo, hi) of the comment's own passage in it (all of it when not given); group: the whole
 * passage it is in; after: where the comment before it on the same passage started (where: filled with
 * this one's). tanach: never the words quoting another pasuk; a word of its own pasuk anywhere in it.
 * grammarian: Radak, Ibn Ezra, Metzudas Tzion ... - their "מגזרת", "וזה כמו", "וכן" compare too.
 */
export const boldQuotes = (html, baseWords, { tanach = false, own = null, grammarian = false, group = null,
  after = null, where = null } = {}) => {
  if (typeof html !== 'string' || !html || !baseWords || !(baseWords instanceof Base ? baseWords.words.length : baseWords.length)) {
    return {html, made: 0};
  }
  const ix = baseWords instanceof Base ? baseWords : new Base(baseWords);
  own = own || [0, ix.words.length];
  const pieces = html.split(/(<[^>]+>)/);
  const ws = allWords(pieces);
  const skip = 0;   // (the app's comments reach here with their dibbur hamaschil bold already: boldDibbur)
  const keys = ws.map(w => w[3]);
  const tails = ws.map(w => w[5]);
  const segs = [...new Set(ws.map(w => w[0]))];
  const raw = k => pieces[ws[k][0]].slice(ws[k][1], ws[k][2]);
  const blocked = new Set();
  const blockBy = spans => ws.forEach((w, k) => { if (inSpans(spans.get(w[0]), w[1])) { blocked.add(k); } });
  if (tanach) {
    const spans = new Map(segs.map(seg => [seg, otherVerseSpans(pieces[seg])]));
    // (a reference set apart by a tag - "<small>(שמות יט ג)</small>": the words before it, and after it)
    const texts = [];
    pieces.forEach((p, i) => { if (!p.startsWith('<')) { texts.push(i); } });
    texts.forEach((i, n) => {
      if (!otherVerseSpans(pieces[i].trim()).length || !/^\s*\([^()]*\)\s*$/.test(pieces[i])) { return; }
      if (n && spans.has(texts[n - 1])) {
        const prev = pieces[texts[n - 1]];
        const before = OWN_REF.test(pieces[i].trim()) ? null : quoteBefore(prev, prev.length);
        if (before !== null) { spans.get(texts[n - 1]).push([before, prev.length]); }
      }
      if (n + 1 < texts.length && spans.has(texts[n + 1])) {
        const nxt = pieces[texts[n + 1]];
        const lead0 = lstripLen(nxt, ' :,');
        const stop = searchFrom(STOP, nxt, lead0);
        spans.get(texts[n + 1]).push([0, stop ? stop.start : nxt.length]);
      }
    });
    blockBy(spans);
  }
  // (an editor's note "[*...]" and a reference's own words "(ישעיה לא ה)" are never bold)
  blockBy(new Map(segs.map(seg => [seg, matches(/\[\*[^\]]*\]/g, pieces[seg]).map(x => [x.start, x.end])
    .concat(matches(REF, pieces[seg]).filter(x => isReference(splitWords(x.m[1]))).map(x => [x.start, x.end]))])));
  // (a phrase in quotation marks most of whose words are not the text's is a quote of another place)
  for (const seg of segs) {
    for (const x of matches(QUOTED, pieces[seg])) {
      const s1 = x.start + x.m[0].indexOf(x.m[1], 1);
      const e1 = s1 + x.m[1].length;
      const inside = [];
      ws.forEach((w, k) => { if (w[0] === seg && s1 <= w[1] && w[1] < e1) { inside.push(k); } });
      const real = inside.filter(k => !common(keys[k]) && keys[k] !== '#cut');
      if (inside.length >= 2 && real.length && real.filter(k => ix.same(keys[k]).length).length * 2 < real.length) {
        inside.forEach(k => blocked.add(k));
      }
    }
  }
  // (after "כמו", "דכתיב", a grammarian's "וכן" ...: another place compared - not bold under three words)
  const compared = new Map(segs.map(seg => [seg, comparedSpans(pieces[seg], grammarian)]));
  const weak = new Set();
  ws.forEach((w, k) => { if (inSpans(compared.get(w[0]), w[1])) { weak.add(k); } });
  // (a grammarian's "וכן" is also "and likewise": only a comparison when the word after it is not the text's)
  if (grammarian) {
    for (let k = 0; k < ws.length - 1; k++) {
      if (raw(k) === 'וכן' && ix.same(ws[k + 1][3]).length) {
        let x = k + 1;
        while (x < ws.length && weak.has(x)) { weak.delete(x); x++; }
      }
    }
  }
  if (!tanach) {
    blockBy(new Map(segs.map(seg => [seg, elsewhereSpans(pieces[seg])])));
  } else {
    blockBy(new Map(segs.map(seg => [seg, parshaNames(pieces[seg])])));
  }
  const breaks = new Set();
  for (let k = 0; k < ws.length - 1; k++) {
    const [s1, , e1] = ws[k];
    const [s2, b2] = ws[k + 1];
    if (s1 !== s2) { continue; }
    const txt = pieces[s1];
    if (/[:.;?!()[\]]/.test(txt.slice(e1, b2)) || '"״'.includes(txt[e1 - 1]) || '"״'.includes(txt[b2])) { breaks.add(k); }
  }
  // a little word as written, a prefix letter (ו ה ב ל ש) aside - not as compared: שמו is not שם
  const little = k => {
    if (keys[k] === NAME) { return false; }
    const f = formOf(raw(k));
    return COMMON_FORMS.has(f) || (f.length > 2 && 'והבלש'.includes(f[0]) && COMMON_FORMS.has(f.slice(1))
      && (f[0] !== 'ש' || !['מן', 'מה', 'מנ'].includes(f.slice(1))));
  };
  const pairs = ix.pairs();
  // two words the text says again and again (a term), or a name (רבי מאיר, בן זומא)
  const names = (a, b) => (pairs.get(keys.slice(a, b).join(PAIR_SEP)) || 0) >= 3
    || NAME_STARTS.has(formOf(raw(a)).replace(/^[וכדלשה]/, ''));
  // (a second explanation - "ד"א", "פירוש אחר", "ויש מפרשים" - goes through the words again, bold again)
  const written = ws.map((w, k) => raw(k).replace(NIKUD, '').replace(/״/g, '"').replace(/׳/g, "'"));
  const pshat = [];
  let nPshat = 0;
  for (let k = 0; k < ws.length; k++) {
    if (ANOTHER_FIRST.has(written[k]) && ANOTHER.some(m => m.every((x, d) => written[k + d] === x))) { nPshat++; }
    pshat.push(nPshat);
  }
  // a word right by a bracket - a reference's edge - is never bold
  const aside = k => {
    const [seg, s, e] = ws[k];
    const p = pieces[seg];
    return ['(', '['].includes(p.slice(Math.max(0, s - 1), s)) || [')', ']'].includes(p.slice(e, e + 1));
  };
  // (its opening words: those bold already at its start)
  let lead = ws.findIndex(w => !w[4]);
  if (lead < 0) { lead = ws.length; }
  lead = lead || skip;
  const found = [];
  const said = new Set();
  for (let [a, b] of follow(keys, ix, own, { blocked, little, pshat, weak, breaks, names, lead, farOnes: tanach,
    group, after, where, tails })) {
    // (a stretch never ends with a joining word of the commentator's; את / לו ... only after more than two)
    while (b - a >= 2 && a >= lead) {
      const last = formOf(raw(b - 1));
      if (TRAILING.has(last) || (TRAILING_SOFT.has(last) && b - a > 2)) { b--; } else { break; }
    }
    // (the same words bold once in one explanation; the opening words themselves are no first time)
    if (b - a >= 2 || a >= lead) {
      const s = pshat[a] + PAIR_SEP + keys.slice(a, b).join(PAIR_SEP);
      if (said.has(s)) { continue; }
      said.add(s);
    }
    // (two stretches one after the other in the comment, no stop between: one)
    const last = found[found.length - 1];
    if (last && last[1] === a && !breaks.has(a - 1) && ws[a - 1][0] === ws[a][0]
        && !pieces[ws[a][0]].slice(ws[a - 1][2], ws[a][1]).includes(',')) {
      last[1] = b;
    } else {
      found.push([a, b]);
    }
  }
  const marks = new Map();   // piece -> [[start, end]] to bold
  let made = 0;
  for (const [a, b] of found) {
    // (only words not bold already; one <b> for each stretch of them in one piece of text)
    let k = a;
    while (k < b) {
      if (ws[k][4] || k < skip || aside(k)) { k++; continue; }
      const seg = ws[k][0];
      let e = k;
      while (e + 1 < b && ws[e + 1][0] === seg && !ws[e + 1][4] && !aside(e + 1)) { e++; }
      const txt = pieces[seg];
      let st = ws[k][1];
      let en = ws[e][2];
      while (st < en && '"״\'׳'.includes(txt[st])) { st++; }   // (quotation marks outside the bold)
      while (en > st && '"״'.includes(txt[en - 1])) { en--; }
      if (st < en) {
        if (!marks.has(seg)) { marks.set(seg, []); }
        marks.get(seg).push([st, en]);
        made += e - k + 1;
      }
      k = e + 1;
    }
  }
  if (!marks.size) { return {html, made: 0}; }
  for (const [seg, spans] of marks) {
    const p = pieces[seg];
    let out = '';
    let pos = 0;
    for (const [s, e] of spans.sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
      out += `${p.slice(pos, s)}<b>${p.slice(s, e)}</b>`;
      pos = e;
    }
    pieces[seg] = out + p.slice(pos);
  }
  return {html: pieces.join(''), made};
};

/* ---- the main text the reader has now ---- */

const _sections = new Map();   // section ref -> {data: [segments], prev: section ref | null, tanach}
const _baseCache = new Map();  // anchor ref -> {used: [[section ref, its entry]], base}
let _results = new WeakMap();  // base -> Map(html -> {html, place})
const _places = new Map();     // a comment's ref -> where its opening words were found (the next comment starts after)

/**
 * The reader's loaded passages: sectionArray[i] ("Genesis 1", "Berakhot 2a") and data[i] (its segments,
 * each {he, segmentNumber}); tanach: the book is Tanach (its categories start with "Tanakh"). Called
 * whenever the reader renders; cheap (keeps references).
 */
export const registerSections = (sectionArray, data, { tanach = false } = {}) => {
  if (!Array.isArray(sectionArray) || !Array.isArray(data)) { return; }
  sectionArray.forEach((ref, i) => {
    const segs = Array.isArray(data[i]) ? data[i] : null;
    if (typeof ref !== 'string' || !segs) { return; }
    const old = _sections.get(ref);
    const prev = i > 0 && typeof sectionArray[i - 1] === 'string' ? sectionArray[i - 1] : (old ? old.prev : null);
    if (!old || old.data !== segs || old.prev !== prev || old.tanach !== !!tanach) {
      _sections.set(ref, { data: segs, prev, tanach: !!tanach });
    }
  });
};

const segIndex = (segs, number) => {
  const byNumber = segs.findIndex(s => s && Number(s.segmentNumber) === number);
  return byNumber >= 0 ? byNumber : number - 1;
};
const nextSection = sec => {
  for (const [ref, entry] of _sections) { if (entry.prev === sec) { return [ref, entry]; } }
  return null;
};

/**
 * The text a comment on `anchorRef` is followed through (Sofer's apply): its own passage and the next -
 * on Tanach also the BACK_TANACH pesukim before it (from the chapter before too); never the rest of the
 * amud (owner, 2026-12-07). {words (textWords), ix (a Base of them), own: [lo, hi) of its own passage,
 * tanach}; null when it is not loaded.
 */
export const baseFor = anchorRef => {
  if (typeof anchorRef !== 'string') { return null; }
  const first = anchorRef.split('-')[0].trim();
  // (made again when any passage it was made from is new: a library update, the chapter before loaded)
  const cached = _baseCache.get(first);
  if (cached && cached.used.every(([sec, entry]) => _sections.get(sec) === entry)
      && cached.nextSec === (nextSection(cached.sec) || [null])[0]) { return cached.base; }
  const colon = first.lastIndexOf(':');
  if (colon < 0) { return null; }
  const sec = first.slice(0, colon);
  const number = parseInt(first.slice(colon + 1), 10);
  const entry = _sections.get(sec);
  if (!entry || !Number.isFinite(number)) { return null; }
  const he = s => (s && typeof s.he === 'string' ? s.he : '');
  const used = [[sec, entry]];
  const i = segIndex(entry.data, number);
  if (i < 0 || i >= entry.data.length) { return null; }
  const back = entry.tanach ? BACK_TANACH : 0;
  const prevEntry = entry.prev ? _sections.get(entry.prev) : null;
  if (i - back < 0 && prevEntry) { used.push([entry.prev, prevEntry]); }
  const before = (i - back < 0 && prevEntry ? prevEntry.data.slice(i - back) : []).concat(entry.data.slice(Math.max(0, i - back), i)).map(he);
  const nxt = nextSection(sec);
  let after = entry.data.slice(i + 1, i + 2).map(he);
  if (!after.length && nxt) { used.push(nxt); after = nxt[1].data.slice(0, 1).map(he); }
  const beforeWords = textWords(before);
  const ownWords = textWords([he(entry.data[i])]);
  const words = textWords([...before, he(entry.data[i]), ...after]);
  const base = {
    words,
    // (the passages themselves: a stored entry's guard - reader/storedQuoteBold.js)
    htmls: [...before, he(entry.data[i]), ...after],
    ix: new Base(words),
    own: [beforeWords.length, beforeWords.length + ownWords.length],
    tanach: entry.tanach,
  };
  _baseCache.set(first, { used, base, sec, nextSec: nxt ? nxt[0] : null });
  if (_baseCache.size > 400) { _baseCache.delete(_baseCache.keys().next().value); }
  return base;
};

/* ---- a supercommentary (Siftei Chakhamim on Rashi): what it explains of its commentary ---- */
// (Sofer's apply_notes: the commentary's comments on the note's own passage, then the next; no Tanach
//  rules. Loaded when first needed; the panel is drawn again when they come.)

const _noteBases = new Map();   // parent title|anchor -> {words, ix, own} | null while loading
const _baseListeners = new Set();
let _sources = null;

/** How the catalogue and the texts are read: {indexOf(title), titleForRef(ref), loadComments(ref) ->
 *  Promise of [html]} - the app's own unless a test gives others */
export const setNoteSources = sources => { _sources = sources; _noteBases.clear(); _parents.clear(); };
const sources = () => {
  if (!_sources) {
    const Sefaria = require('../sefaria').default;
    const { loadText } = require('../offlineOnline');
    _sources = {
      indexOf: t => Sefaria.index(t),
      titleForRef: r => Sefaria.textTitleForRef(r),
      loadComments: ref => loadText(ref, false, null, true, true).then(({ result }) => {
        const he = result && result.he;
        return (Array.isArray(he) ? he.flat(Infinity) : [he]).filter(s => typeof s === 'string');
      }),
    };
  }
  return _sources;
};

/** Drawn again when a supercommentary's commentary has come: fn() */
export const subscribeQuoteBases = fn => { _baseListeners.add(fn); return () => _baseListeners.delete(fn); };

const baseTitles = entry => ((entry && entry.base_text_titles) || []).map(b => (typeof b === 'string' ? b : b && b.en)).filter(Boolean);

/** The commentary on `anchorTitle` that the book `noteTitle` is written on (Siftei Chakhamim: Rashi on
 *  Genesis); null for a book on the text itself */
const _parents = new Map();
export const parentCommentary = (noteTitle, anchorTitle) => {
  const pk = `${noteTitle}|${anchorTitle}`;
  if (_parents.has(pk)) { return _parents.get(pk); }
  const { indexOf } = sources();
  const bases = baseTitles(indexOf(noteTitle));
  const parent = !anchorTitle || bases.includes(anchorTitle) ? null
    : bases.find(b => b.endsWith(` on ${anchorTitle}`) || baseTitles(indexOf(b)).includes(anchorTitle)) || null;
  // (kept only once the catalogue knows the book: it may not be loaded at the first look)
  if (indexOf(noteTitle)) { _parents.set(pk, parent); }
  return parent;
};

/** A note's base: {words, ix, own} of its commentary's comments on `anchorRef` and the passage after it;
 *  null while they load; undefined when `noteRef` is not on a commentary of the text */
export const noteBaseFor = (noteRef, anchorRef) => {
  if (typeof noteRef !== 'string' || typeof anchorRef !== 'string') { return undefined; }
  const first = anchorRef.split('-')[0].trim();
  const colon = first.lastIndexOf(':');
  if (colon < 0) { return undefined; }
  const { titleForRef, loadComments } = sources();
  const anchorTitle = titleForRef(first);
  const parent = anchorTitle && first.startsWith(anchorTitle) ? parentCommentary(titleForRef(noteRef), anchorTitle) : null;
  if (!parent) { return undefined; }
  const nk = `${parent}|${first}`;
  if (_noteBases.has(nk)) { return _noteBases.get(nk); }
  _noteBases.set(nk, null);
  if (_noteBases.size > 400) { _noteBases.delete(_noteBases.keys().next().value); }
  const n = parseInt(first.slice(colon + 1), 10);
  const refs = [first, `${first.slice(0, colon)}:${n + 1}`].map(r => parent + r.slice(anchorTitle.length));
  Promise.all(refs.map(r => Promise.resolve().then(() => loadComments(r)).catch(() => [])))
    .then(([mine, nxt]) => {
      const strs = l => (l || []).filter(h => typeof h === 'string');
      const ownWords = textWords(strs(mine));
      const words = textWords([...strs(mine), ...strs(nxt)]);
      _noteBases.set(nk, { words, htmls: [...strs(mine), ...strs(nxt)], ix: new Base(words), own: [0, ownWords.length] });
      _baseListeners.forEach(fn => fn());
    });
  return null;
};

/** The comment before `sourceRef` on the same passage ("Rashi on Genesis 1:1:2" -> ...:1), or null */
const previousComment = sourceRef => {
  const m = typeof sourceRef === 'string' ? /^(.*:)(\d+)$/.exec(sourceRef) : null;
  return m && Number(m[2]) > 1 ? `${m[1]}${Number(m[2]) - 1}` : null;
};

/** Sofer's own result for this comment on this text (reader/storedQuoteBold.js): `html` with its stretches
 *  bold, or null when there is none that fits (then it is worked out here). rawHtml: the comment as the
 *  book has it (before the app's changes), which the stored guard was made from. */
let _stored = new WeakMap();   // base -> Map(sourceRef|raw|html -> html | null)
const storedBold = (html, rawHtml, base, sourceRef) => {
  if (!sourceRef || typeof rawHtml !== 'string' || !base || !base.htmls) { return null; }
  let cache = _stored.get(base);
  if (!cache) { cache = new Map(); _stored.set(base, cache); }
  const ck = `${stored.storedGeneration()}\u0001${sourceRef}\u0001${rawHtml}\u0001${html}`;
  if (cache.has(ck)) { return cache.get(ck); }
  let title = null;
  try { title = sources().titleForRef(sourceRef); } catch (e) { title = null; }
  const value = stored.storedValue(title, sourceRef);
  if (value === undefined) { return null; }   // (its file is being read: drawn again when it is)
  const stretches = value ? stored.stretchesFor(value, stored.guardOf(rawHtml, base.htmls)) : null;
  const got = stretches ? stored.applyStretches(html, stretches) : null;
  if (cache.size > 500) { cache.delete(cache.keys().next().value); }
  cache.set(ck, got);
  return got;
};
// (a commentary's stored bold read from the phone: the comments shown are drawn again)
stored.subscribeStoredQuoteBold(() => _baseListeners.forEach(fn => fn()));

/** A comment on `anchorRef` with the words it explains in bold (cached for that text); as it is when not
 *  loaded. sourceRef: the comment's own ref - a supercommentary's note is compared with its commentary,
 *  and the comments on one passage start each after the one before (when that one has been shown).
 *  rawHtml: the comment as the book has it, for Sofer's stored result (used first when it fits). */
export const withQuotesBold = (html, anchorRef, sourceRef = null, rawHtml = null) => {
  const note = sourceRef ? noteBaseFor(sourceRef, anchorRef) : undefined;
  if (note !== undefined) {
    if (!note || !note.words.length || typeof html !== 'string') { return html; }
    const kept = storedBold(html, rawHtml, note, sourceRef);
    if (kept !== null) { return kept; }
    let cache = _results.get(note);
    if (!cache) { cache = new Map(); _results.set(note, cache); }
    if (!cache.has(html)) {
      if (cache.size > 500) { cache.delete(cache.keys().next().value); }
      cache.set(html, { html: boldQuotes(html, note.ix, { own: note.own }).html });
    }
    return cache.get(html).html;
  }
  const base = baseFor(anchorRef);
  if (!base || typeof html !== 'string') { return html; }
  const kept = storedBold(html, rawHtml, base, sourceRef);
  if (kept !== null) { return kept; }
  let cache = _results.get(base);
  if (!cache) { cache = new Map(); _results.set(base, cache); }
  // (Radak, Ibn Ezra, Metzudas Tzion ...: their comparisons too - Sofer's is_grammarian, by the book)
  const grammarian = isGrammarian(sourceRef);
  const prev = previousComment(sourceRef);
  const after = prev && _places.has(prev) ? _places.get(prev) : null;
  const ck = `${grammarian ? 'g' : ''}|${after === null ? '' : after}|${html}`;
  let got = cache.get(ck);
  if (!got) {
    const where = [];
    got = { html: boldQuotes(html, base.ix, { tanach: base.tanach, own: base.own, grammarian, after, where }).html,
      place: where.length ? where[0] : null };
    if (cache.size > 500) { cache.delete(cache.keys().next().value); }
    cache.set(ck, got);
  }
  if (sourceRef) {
    _places.set(sourceRef, got.place);
    if (_places.size > 2000) { _places.delete(_places.keys().next().value); }
  }
  return got.html;
};

export const _resetQuoteBoldForTests = () => {
  _sections.clear(); _baseCache.clear(); _results = new WeakMap(); _noteBases.clear(); _parents.clear();
  _places.clear(); _sources = null; _stored = new WeakMap(); stored.clearStoredQuoteBold();
};
