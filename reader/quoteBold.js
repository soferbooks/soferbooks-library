/**
 * The words a commentary quotes from the main text, in bold like its dibbur hamaschil (owner,
 * 2026-12-06: "make all the words that are quotes in the commentary of the main bold like the dibbur
 * hamatchil"; "I don't mind if a third of the comment is bold if that's what it really is"; Rashi
 * sometimes goes back to the last few pesukim; "in pesukim many times its just 1"; "things written out
 * and abbreviation don't confuse it"). A port of Sofer's quote_bold.py
 * (C:\Users\morde\Sofer\src\sofer\quote_bold.py, commit 52cf8406 - its words compared by extras/wordmatch.js, Sofer's wordmatch.py; its tests are in
 * __tests__/quoteBold.test.js).
 *
 * A comment is compared only with the text it belongs to: its own passage, the three before it and the
 * one after (the whole amud on the Gemara). A quote is at least MIN_RUN words in a row of that text, two
 * of them not COMMON little words (on Tanach one); on Tanach also one rare word alone (the Tanach has it
 * at most RARE_MAX times, its ending as the pasuk's), and never the words quoting another pasuk after its
 * reference in parentheses. Nikud, final letters, a ו / י inside a word and one prefix letter are not
 * differences; Hashem's Name however written is one word, ר' is רבי, and an abbreviation (א"ר, רשב"י)
 * matches the words it stands for, either way. A quote goes on past one word left out or written
 * otherwise when at least MIN_RUN more words follow, never past a stop or a quotation mark. Left alone:
 * words already marked (in <b> or any other tag), so the dibbur hamaschil boldDibbur made bold first;
 * וגו׳ / וכו׳; at a quote's edges, a word by a bracket or an abbreviation; quotation marks; a word cut by
 * a tag. One <b> per stretch of text between tags.
 *
 * Done when the comment is shown, from the text the reader has now: nothing is stored in the books,
 * so a library update (a word fixed in the text or the comment) gives the right result next time.
 * The main text comes from registerSections (the reader's loaded passages); results are cached per
 * base text, and a new base text (new data) starts a new cache.
 */

export const MIN_RUN = 2;          // words in a row (Sofer 377d1656: was 3)
export const MIN_REAL = 2;         // of them, words that are not COMMON
export const MIN_REAL_TANACH = 1;  // (on Tanach a pasuk's short words are quoted too: "לא עמד")
const BEFORE = 3;
const AFTER = 1;
// one word alone, on Tanach only: a word the Tanach has at most RARE_MAX times (without its prefix letter
// too) - תורתו, יהגה - never an everyday word (יום, אדם) an explanation uses anyway. The words it has more
// often: tanachFrequentWords.json, Sofer's src/sofer/data/tanach_frequent_words.json as it is (made by
// Sofer's scripts/make_tanach_word_counts.py)
export const RARE_MAX = 40;
const RARE_MIN_LETTERS = 3;

import { MARKS, NIKUD, WORD, unfinal, PREFIX, ABBR, NAME, ABBREVIATED as ABBR_INSIDE, key, sameKey, alike, spell, tokens } from '../extras/wordmatch';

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
  'ולא', 'וכל', 'ואת', 'ועל', 'שלא', 'שהוא', 'דאמר', 'קאמר', 'תנן', 'תניא', 'איתמר', 'הכא', 'התם', 'נמי',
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
const same = sameKey;

const COMMON_KEYS = new Set(COMMON.map(keyOf));
const ETC_KEYS = new Set(ETC.map(keyOf));
const common = k => {
  if (k.startsWith(ABBR)) { return k.length <= 3; }
  return COMMON_KEYS.has(k) || (k.length > 2 && PREFIX.includes(k[0]) && COMMON_KEYS.has(k.slice(1)));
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
const TRAILING = new Set(['ולא', 'ואת', 'ועל', 'וכל', 'ואם', 'וכן', 'והוא', 'וזה', 'היה', 'שהיה', 'למה',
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
 *  common word. */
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

/** A word as one word alone must match: full / short spelling inside it aside, its ending kept
 *  (משיחו is not המשיח). */
export const strictOf = w => bareOf(formOf(w));

/** b is s with one or two prefix letters */
const withPrefixes = (b, s) => {
  const extra = b.length - s.length;
  return extra > 0 && extra <= 2 && b.endsWith(s) && [...b.slice(0, extra)].every(c => PREFIX.includes(c));
};

/** Whether the text near has the word (base: a Set, or a Map of counts, of strictWords) */
const inBase = (w, base) => {
  const s = strictOf(w);
  // (the comment's word with a prefix the text's has not: only ה or ו - השרפים for שרפים; מחשבה is not
  //  חשבה, בצפור not צפור)
  if (base.has(s) || (s.length > 3 && 'הו'.includes(s[0]) && base.has(s.slice(1)))) { return true; }
  // (the text's word with one or two prefix letters: ובתורתו for תורתו)
  for (const b of base.keys()) { if (withPrefixes(b, s)) { return true; } }
  return false;
};

/** How many times the text near the comment has the word, with its prefixes (base: a Map of counts; a
 *  Set: once) */
const timesIn = (w, base) => {
  if (!(base instanceof Map)) { return 1; }
  const s = strictOf(w);
  let n = 0;
  for (const [b, c] of base) {
    if (b === s || withPrefixes(b, s) || (s.length > 3 && 'הו'.includes(s[0]) && b === s.slice(1))) { n += c; }
  }
  return n;
};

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

/** Where the quote of another pasuk that a reference follows begins - after a word that opens it (כמו,
 *  שנאמר, דכתיב ...) at most `most` words back, with no stop between; null when there is none */
const quoteBefore = (text, end, most = 8) => {
  const stops = matches(STOP, text, 0, end).map(x => x.end);
  let start = stops.length ? stops[stops.length - 1] : 0;
  const ws = wordStarts(text.slice(start, end));
  if (ws.length > most) { start += ws[ws.length - most]; }
  const intro = matches(INTRO, text, Math.max(0, start - 1), end).map(x => x.end);
  return intro.length ? intro[intro.length - 1] : null;
};

const TANACH_BOOKS = new Set(['בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים', 'יהושע', 'שופטים', 'שמואל', 'ש"א', 'ש"ב', 'שמ"א',
  'שמ"ב', 'מלכים', 'מ"א', 'מ"ב', 'ישעיה', 'ישעיהו', 'ירמיה', 'ירמיהו', 'יחזקאל', 'הושע', 'יואל',
  'עמוס', 'עובדיה', 'יונה', 'מיכה', 'נחום', 'חבקוק', 'צפניה', 'חגי', 'זכריה', 'מלאכי', 'תהלים', 'תהילים',
  'משלי', 'איוב', 'שיר השירים', 'שה"ש', 'רות', 'איכה', 'קהלת', 'אסתר', 'דניאל', 'עזרא', 'נחמיה',
  'דברי הימים', 'דה"א', 'דה"ב', 'ד"ה', 'תהלות', "ישעי'", "ירמי'", "בראשי'"].map(b => b.replace(/["']/g, '')));

/** "other": a reference to a pasuk of another place - a book of Tanach, "שם", or "לעיל / להלן" with a
 *  chapter and a verse; "own": this text's ("(פסוק י)", "(לעיל ג)"); null: no pasuk's (a midrash's, the
 *  Gemara's, a commentary's - "(ב"ר מח ו)", "(בבא בתרא טז א)") */
const pasukRef = inner => {
  const first = inner[0].replace(/["'׳״]/g, '');
  const rest = inner.slice(1).filter(w => w.replace(/["'׳״:\-–]/g, '').length <= 4);
  if (first === 'פסוק' || first === 'פסוקים') { return 'own'; }
  if (['לעיל', 'להלן', 'לקמן'].includes(first)) { return rest.length >= 2 ? 'other' : 'own'; }
  if (first === 'שם' || TANACH_BOOKS.has(first) || (inner.length > 1 && TANACH_BOOKS.has(`${first} ${inner[1]}`))) { return 'other'; }
  return null;
};

// a comparison with another pasuk, with no reference beside it: "כמו האפרתי אתה", "כמ"ש ועתה ירום ראשי",
// "ודומה לו", "וכמוהו" - the words after it, up to a stop (at most eight), are that pasuk's; a grammarian's
// "מגזרת", "וזה כמו" too - Radak, Ibn Ezra, Metzudas Tzion (Sofer 9f5a16b8: "fix for radak and other
// grammarians")
const COMPARE = /(?<!\S)(?:כמו שנאמר|כמו שאמר|כמו שכתוב|כמו|וכמו|כמ["״]ש|כמש["״]נ|כדכתיב|דכתיב|שנאמר|שנא['׳]|ככתוב|ודומה לו|ודומה לה|ודומה להם|וכמוהו|וכמוה|וכמוהם|כענין|כעניין)(?=\s)/g;
const COMPARE_GRAMMARIAN = /(?<!\S)(?:וזה כמו|וזהו כמו|מגזרת|מענין|מעניין)(?=\s)/g;
export const GRAMMARIANS = ['רד"ק', 'רד״ק', 'אבן עזרא', 'ראב"ע', 'ראב״ע', 'מצודת ציון', 'רלב"ג', 'רלב״ג', 'מנחת שי',
  'Radak', 'Ibn Ezra', 'Metzudat Zion', 'Ralbag', 'Minchat Shai'];
/** A grammarian's book, by its title or a ref in it ("Radak on I Samuel 1:1:1") */
export const isGrammarian = name => typeof name === 'string'
  && GRAMMARIANS.some(g => name === g || name.startsWith(`${g} `) || name.startsWith(`${g},`));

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
    || inner.filter(w => /^(?:[א-ת]{1,2}["'׳״][א-ת]?|[א-ת]{1,2})$/.test(w)).length >= Math.max(1, inner.length - 1);
};

const NEW_EXPLANATION = /(?<!\S)(?:ו?ד["״]א|ו?דבר אחר|ו?פירוש אחר|ו?פ["״]א|ו?לשון אחר|ו?י["״]מ|ויש מפרשים)(?=\s)/g;
const TARGUM = /(?<!\S)(?:ות|וי|ת|י)["״](?:י|ת)(?=\s)/g;

/** The stretches of a text that quote another pasuk, never this one: Targum Yonasan's Aramaic; after a
 *  reference to another pasuk, up to a stop, a new explanation or ten words; and before it, from a word
 *  that opens it (כמו, שנאמר ...) */
const otherVerseSpans = text => {
  const out = [];
  // (Targum Yonasan's Aramaic - "ות"י וצליאת חנה" - up to the next stop, at most eight words; its first
  //  word is often the pasuk's word it translates - that one is free)
  for (const x of matches(TARGUM, text)) {
    const [end, ends] = upToStop(text, x.end);
    if (ends.length) { out.push([x.end + ends[0], end]); }
  }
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
    const before = quoteBefore(text, x.start);
    if (before !== null) { out.push([before, x.start]); }
  }
  return out;
};

const plainText = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\u05BE/g, ' ');
/** The compared words of a passage's text (its HTML): tags taken out, a maqaf a space, a ktiv and its
 *  kri one word (wordmatch tokens). */
export const plainWords = html => tokens(String(html || '')).map(keyOf);
/** The words of a passage as one word alone must match them (strictOf) */
export const strictWords = html => (plainText(html).match(WORD) || []).map(strictOf);

/**
 * The quotes: [first, last+1) word ranges of `words` found as a run of `base`, longest first from each
 * place, not overlapping, each at least MIN_RUN words with minReal that are not COMMON - or one word
 * alone where alone(i) allows it (a rare word, on Tanach). blocked: word indexes never a quote.
 * join(a, b): whether words a and b (b - a at most 2) may be in one quote with one word missing or
 * changed between them. spelled: filled with the comment's words matched by an abbreviation (either
 * side's) - a quote's own words, never trimmed. breaks: words a quote never runs on past.
 */
export const runs = (words, base, { alone = null, blocked = new Set(), minReal = MIN_REAL, join = null,
  spelled = new Set(), breaks = new Set(), little = null } = {}) => {
  const n = words.length;
  const m = base.length;
  if (!n || !m) { return []; }
  // the run of base starting at each word and each base word (dynamic programming from the end), in
  // words of the comment; step: how far each side goes from there - one word each, or an abbreviation
  // on one side for the words it stands for on the other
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
      if (same(words[i], base[j])) { best = table[below + j + 1] + 1; di = 1; dj = 1; }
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
  // where the run from (i, j) ends; the comment's words matched by an abbreviation noted. (Only as far
  // as the run it counted: past a break the next word's own step is a new run - Sofer d4694a18's walk
  // went on there, past a stop or a quotation mark; told to its team.)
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
      // (one word left out or changed inside a quote - Rashi quoting loosely: the quote goes on when at
      //  least MIN_RUN more words follow; never across a stop)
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

// (tags whose words are text, not marked: a paragraph or a line break)
const UNMARKED_TAGS = new Set(['br', 'img', 'wbr', 'hr', 'p', 'div']);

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

/** [piece, start, end, key] of each word outside every tag pair; pieces: the HTML split at its tags */
const wordsOutsideTags = pieces => {
  const out = [];
  let depth = 0;
  pieces.forEach((p, i) => {
    if (p.startsWith('<')) {
      const name = (/^<\/?\s*([a-zA-Z0-9]+)/.exec(p) || [])[1];
      if (name && !UNMARKED_TAGS.has(name.toLowerCase()) && !p.endsWith('/>')) {
        depth += p.startsWith('</') ? -1 : 1;
      }
      depth = Math.max(depth, 0);
      return;
    }
    if (depth) { return; }
    WORD.lastIndex = 0;
    let m;
    while ((m = WORD.exec(p))) {
      const s = m.index;
      const e = s + m[0].length;
      // (a word cut by a tag - "ר<span>א</span>מים" - is part of a longer word: never a quote, never
      //  bolded in half; it breaks a run)
      const cut = (s === 0 && letterBeside(pieces, i, -1)) || (e === p.length && letterBeside(pieces, i, 1));
      out.push([i, s, e, cut ? '#cut' : keyOf(m[0])]);
    }
  });
  return out;
};

/** An abbreviation as written (ב"י, ר', וכו'): gershayim between letters, or a geresh at its end - not a
 *  quotation mark before or after a word ("וַיִּטַּע). */
const abbreviated = raw => {
  const bare = raw.replace(NIKUD, '');
  return ABBR_INSIDE.test(bare) || bare.endsWith("'") || bare.endsWith('\u05F3');
};

const QUOTE_MARK = c => c === '"' || c === '\u05F4';

/** Counts of each word (strictWords): a Map */
export const countOf = list => {
  const out = new Map();
  for (const w of list) { out.set(w, (out.get(w) || 0) + 1); }
  return out;
};

const PAIR_SEP = '\u0001';
const _pairs = new WeakMap();
/** How many times the text has each two words in a row (keys joined by PAIR_SEP) */
const pairsOf = base => {
  let got = _pairs.get(base);
  if (!got) {
    got = new Map();
    for (let j = 0; j + 1 < base.length; j++) {
      const k = base[j] + PAIR_SEP + base[j + 1];
      got.set(k, (got.get(k) || 0) + 1);
    }
    _pairs.set(base, got);
  }
  return got;
};

const inSpans = (spans, x) => spans.some(([a, b]) => a <= x && x < b);

/**
 * `html` with the words it quotes from `baseWords` (plainWords) in <b>: {html, made: words made bold}.
 * tanach: the text is Tanach - one rare word found in baseStrict (strictWords of the comment's own pasuk
 * and the one beside it each side: a Set, or a Map of counts) may be a quote, when the text near it
 * (baseWide, a Map of counts; else baseStrict) has it once; never a word quoting another pasuk before or
 * after its reference, or after a comparison (כמו, שנאמר ...) unless three words of the text or more.
 * grammarian: Radak, Ibn Ezra, Metzudas Tzion ... - their "מגזרת", "וזה כמו" compare too.
 */
export const boldQuotes = (html, baseWords, { tanach = false, baseStrict = new Set(), baseWide = null, grammarian = false } = {}) => {
  if (typeof html !== 'string' || !html || !baseWords || !baseWords.length) { return {html, made: 0}; }
  const pieces = html.split(/(<[^>]+>)/);
  const ws = wordsOutsideTags(pieces);
  const keys = ws.map(w => w[3]);
  const segs = [...new Set(ws.map(w => w[0]))];
  const raw = k => pieces[ws[k][0]].slice(ws[k][1], ws[k][2]);
  const blockBy = spans => ws.forEach((w, k) => { if (inSpans(spans.get(w[0]) || [], w[1])) { blocked.add(k); } });
  const blocked = new Set();
  const weak = new Set();
  let alone = null;
  if (tanach) {
    const spans = new Map(segs.map(seg => [seg, otherVerseSpans(pieces[seg])]));
    const comp = new Map(segs.map(seg => [seg, comparedSpans(pieces[seg], grammarian)]));
    ws.forEach((w, k) => { if (inSpans(comp.get(w[0]), w[1])) { weak.add(k); } });
    // (a reference set apart by a tag - "<small>(שמות יט ג)</small>": the words before it, and after it,
    //  in the text beside it)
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
        const lead = lstripLen(nxt, ' :,');
        const stop = searchFrom(STOP, nxt, lead);
        spans.get(texts[n + 1]).push([0, stop ? stop.start : nxt.length]);
      }
    });
    blockBy(spans);
    alone = k => {
      const w = raw(k);
      return rare(w) && inBase(w, baseStrict) && timesIn(w, baseWide || baseStrict) <= 1;
    };
  }
  // (an editor's note in the comment, "[*בית הלל מביאין ראיה מפסוק]": never a quote)
  blockBy(new Map(segs.map(seg => [seg, matches(/\[\*[^\]]*\]/g, pieces[seg]).map(x => [x.start, x.end])])));
  // (a reference's own words - "(ישעיה לא ה)", "(דף פ"ו ע"ב)" - are never bold)
  blockBy(new Map(segs.map(seg => [seg, matches(REF, pieces[seg]).filter(x => isReference(splitWords(x.m[1]))).map(x => [x.start, x.end])])));

  const spelled = new Set();
  // a word in a reference: right by a bracket, or an abbreviation (ב"י) - never a quote's edge
  const aside = k => {
    const [seg, s, e, key] = ws[k];
    const p = pieces[seg];
    if (key === NAME || spelled.has(k) || (key === 'רב' && "'׳".includes(p[e - 1]))) {
      return false;                              // (ה' is the Name, ר' is רבי: not abbreviations)
    }
    return ['(', '['].includes(p.slice(Math.max(0, s - 1), s)) || [')', ']'].includes(p.slice(e, e + 1))
      || abbreviated(p.slice(s, e));
  };
  // words a and b in one stretch of text with no stop between them, the word between not blocked
  const join = (a, b) => {
    if (ws[a][0] !== ws[b][0]) { return false; }
    for (let k = a + 1; k < b; k++) {
      if (blocked.has(k) || keys[k] === '#cut' || ETC_KEYS.has(keys[k])) { return false; }
    }
    for (let k = a; k < b; k++) { if (breaks.has(k)) { return false; } }    // (never across a quotation mark)
    return !/[:.,;?!()[\]]/.test(pieces[ws[a][0]].slice(ws[a][2], ws[b][1]));
  };
  // (words a quote never runs on past: a stop, or a quotation mark, after them)
  const breaks = new Set();
  for (let k = 0; k < ws.length - 1; k++) {
    const [s1, , e1] = ws[k];
    const [s2, b2] = ws[k + 1];
    if (s1 !== s2) { continue; }
    const txt = pieces[s1];
    if (/[:.;?!()[\]]/.test(txt.slice(e1, b2)) || QUOTE_MARK(txt[e1 - 1]) || QUOTE_MARK(txt[b2])) { breaks.add(k); }
  }
  // a little word as written, a prefix letter (ו ה ב ל ש) aside - never as compared: שמו is not שם, מלכים
  // not לכם, ממני not מן
  const commonW = k => {
    if (keys[k] === NAME || spelled.has(k)) { return false; }
    const f = formOf(raw(k));
    return COMMON_FORMS.has(f) || (f.length > 2 && 'והבלש'.includes(f[0]) && COMMON_FORMS.has(f.slice(1)));
  };
  // (two words the text says again and again - "קריאת שמע", "רבן גמליאל" - are its terms, no quote)
  const pairs = pairsOf(baseWords);
  // (a second explanation - "ד"א", "פירוש אחר", "ויש מפרשים" - quotes the words again, and they are bold
  //  again)
  const written = ws.map((w, k) => raw(k).replace(NIKUD, '').replace(/״/g, '"').replace(/׳/g, "'"));
  const pshat = [];
  let nPshat = 0;
  for (let k = 0; k < ws.length; k++) {
    if (ANOTHER_FIRST.has(written[k]) && ANOTHER.some(m => m.every((x, d) => written[k + d] === x))) { nPshat++; }
    pshat.push(nPshat);
  }
  const minReal = tanach ? MIN_REAL_TANACH : MIN_REAL;
  const quoted = new Set();
  const marks = new Map();   // piece -> [[start, end]] to bold
  let made = 0;
  const found = runs(keys, baseWords, { alone, blocked, minReal, join, spelled, breaks, little: commonW });
  for (let [a, b] of found) {
    const least = b - a === 1 ? 1 : MIN_RUN;
    while (a < b && aside(a)) { a++; }
    while (b > a && aside(b - 1)) { b--; }
    // (a quote never ends with a little word of the commentator's own - "רחמה, וכן", "השאור ולא"; את, לו
    //  ... only when two words are left: "משרת את ה'", "תעשה לו" are quotes)
    while (b - a > 1) {
      const last = formOf(raw(b - 1));
      if (!TRAILING.has(last) || !(b - a > 2 || !TRAILING_SOFT.has(last))) { break; }
      b--;
    }
    if (b - a < least) { continue; }
    if (b - a > 1) {
      let real = 0;
      for (let k = a; k < b; k++) { if (!commonW(k)) { real++; } }
      if (real < minReal) { continue; }
    }
    // (after "כמו", "כמ"ש", a grammarian's "מגזרת": another pasuk compared, unless three words or more of
    //  this text follow)
    let isWeak = false;
    for (let k = a; k < b; k++) { if (weak.has(k)) { isWeak = true; } }
    if (b - a < 3 && isWeak) { continue; }
    if (b - a === 2 && ((pairs.get(keys[a] + PAIR_SEP + keys[a + 1]) || 0) >= 3
        || NAME_STARTS.has(formOf(raw(a)).replace(/^[וכדלשה]/, '')))) { continue; }
    // (the same quote bolded once in a comment - a name or a word discussed again and again, "חנה",
    //  "עשה תשובה", is bold where it is first quoted)
    const said = pshat[a] + PAIR_SEP + keys.slice(a, b).join(PAIR_SEP);
    if (quoted.has(said)) { continue; }
    quoted.add(said);
    made += b - a;
    // one <b> per stretch of text the run crosses (never across a tag)
    let k = a;
    while (k < b) {
      const seg = ws[k][0];
      let e = k;
      while (e + 1 < b && ws[e + 1][0] === seg) { e++; }
      const txt = pieces[seg];
      let st = ws[k][1];
      let en = ws[e][2];
      while (st < en && (QUOTE_MARK(txt[st]) || "'׳".includes(txt[st]))) { st++; }   // (quotation marks outside the bold)
      while (en > st && QUOTE_MARK(txt[en - 1])) { en--; }
      if (!marks.has(seg)) { marks.set(seg, []); }
      marks.get(seg).push([st, en]);
      k = e + 1;
    }
  }
  if (!marks.size) { return {html, made: 0}; }
  for (const [seg, spans] of marks) {
    const p = pieces[seg];
    let out = '';
    let pos = 0;
    for (const [s, e] of spans.sort((x, y) => x[0] - y[0])) {
      out += `${p.slice(pos, s)}<b>${p.slice(s, e)}</b>`;
      pos = e;
    }
    pieces[seg] = out + p.slice(pos);
  }
  return {html: pieces.join(''), made};
};

/* ---- the main text the reader has now ---- */

const _sections = new Map();   // section ref -> {data: [segments], prev: section ref | null, tanach}
const _baseCache = new Map();  // anchor ref -> {used: [[section ref, its segments]], base}
let _results = new WeakMap();  // base -> Map(html -> bold html)

/** The Gemara (a daf's amud: "Berakhot 2a"): the whole amud is looked at */
const isAmud = sectionRef => /\d+[ab]$/.test(sectionRef);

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

/**
 * The text a comment on `anchorRef` belongs to, as compared: {words (plainWords), strict (strictWords of
 * its own pasuk and the one beside it each side, counted - one word alone only from there: Sofer ebc7d470),
 * wide (strictWords of all the text looked at, counted: a name it says again and again is no word quoted
 * alone), tanach}; null when it is not loaded.
 */
export const baseFor = anchorRef => {
  if (typeof anchorRef !== 'string') { return null; }
  const first = anchorRef.split('-')[0].trim();
  // (made again when any passage it was made from is new: a library update, the chapter before loaded)
  const cached = _baseCache.get(first);
  if (cached && cached.used.every(([sec, entry]) => _sections.get(sec) === entry)) { return cached.base; }
  const colon = first.lastIndexOf(':');
  if (colon < 0) { return null; }
  const sec = first.slice(0, colon);
  const number = parseInt(first.slice(colon + 1), 10);
  const entry = _sections.get(sec);
  if (!entry || !Number.isFinite(number)) { return null; }
  const he = s => (s && typeof s.he === 'string' ? s.he : '');
  let htmls;
  let close = [];
  const used = [[sec, entry]];
  if (isAmud(sec)) {
    htmls = entry.data.map(he);
  } else {
    const i = segIndex(entry.data, number);
    const prevEntry = entry.prev ? _sections.get(entry.prev) : null;
    if (i - BEFORE < 0 && prevEntry) { used.push([entry.prev, prevEntry]); }
    const before = i - BEFORE < 0 && prevEntry ? prevEntry.data.slice(i - BEFORE).map(he) : [];
    htmls = before.concat(entry.data.slice(Math.max(0, i - BEFORE), i + AFTER + 1).map(he));
    // (its own pasuk, the one before - from the chapter before too - and the one after)
    const own = htmls.length - (entry.data.slice(i + 1, i + AFTER + 1).length) - 1;
    close = htmls.slice(Math.max(0, own - 1), own + 2);
  }
  const base = {
    words: htmls.flatMap(plainWords),
    strict: entry.tanach ? countOf(close.flatMap(strictWords)) : new Set(),
    wide: entry.tanach ? countOf(htmls.flatMap(strictWords)) : null,
    tanach: entry.tanach,
  };
  _baseCache.set(first, { used, base });
  if (_baseCache.size > 400) { _baseCache.delete(_baseCache.keys().next().value); }
  return base;
};

/* ---- a supercommentary (Siftei Chakhamim on Rashi): what it quotes from its commentary ---- */
// (Sofer's apply_notes: the note's passage and the one before and after it, the commentary's comments
//  there; no Tanach rules. Loaded when first needed; the panel is drawn again when they come.)

const _noteBases = new Map();   // parent title|anchor -> {words} | null while loading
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
  const key = `${noteTitle}|${anchorTitle}`;
  if (_parents.has(key)) { return _parents.get(key); }
  const { indexOf } = sources();
  const bases = baseTitles(indexOf(noteTitle));
  const parent = !anchorTitle || bases.includes(anchorTitle) ? null
    : bases.find(b => b.endsWith(` on ${anchorTitle}`) || baseTitles(indexOf(b)).includes(anchorTitle)) || null;
  // (kept only once the catalogue knows the book: it may not be loaded at the first look)
  if (indexOf(noteTitle)) { _parents.set(key, parent); }
  return parent;
};

/** The passages a note on `first` is compared around: the one before it (from the section before too, when
 *  loaded), its own, the one after */
const neighbours = first => {
  const colon = first.lastIndexOf(':');
  const sec = first.slice(0, colon);
  const n = parseInt(first.slice(colon + 1), 10);
  const out = [];
  if (n > 1) { out.push(`${sec}:${n - 1}`); } else {
    const entry = _sections.get(sec);
    const prev = entry && entry.prev ? _sections.get(entry.prev) : null;
    const last = prev && prev.data.length ? prev.data[prev.data.length - 1] : null;
    if (last) { out.push(`${entry.prev}:${Number(last.segmentNumber) || prev.data.length}`); }
  }
  out.push(first, `${sec}:${n + 1}`);
  return out;
};

/** A note's base: {words} of its commentary's comments around `anchorRef`; null while they load;
 *  undefined when `noteRef` is not on a commentary of the text */
export const noteBaseFor = (noteRef, anchorRef) => {
  if (typeof noteRef !== 'string' || typeof anchorRef !== 'string') { return undefined; }
  const first = anchorRef.split('-')[0].trim();
  if (first.lastIndexOf(':') < 0) { return undefined; }
  const { titleForRef, loadComments } = sources();
  const anchorTitle = titleForRef(first);
  const parent = anchorTitle && first.startsWith(anchorTitle) ? parentCommentary(titleForRef(noteRef), anchorTitle) : null;
  if (!parent) { return undefined; }
  const key = `${parent}|${first}`;
  if (_noteBases.has(key)) { return _noteBases.get(key); }
  _noteBases.set(key, null);
  if (_noteBases.size > 400) { _noteBases.delete(_noteBases.keys().next().value); }
  const refs = neighbours(first).map(r => parent + r.slice(anchorTitle.length));
  Promise.all(refs.map(r => Promise.resolve().then(() => loadComments(r)).catch(() => [])))
    .then(lists => {
      const words = lists.flat().filter(h => typeof h === 'string').flatMap(plainWords);
      _noteBases.set(key, { words });
      _baseListeners.forEach(fn => fn());
    });
  return null;
};

/** A comment on `anchorRef` with its quotes in bold (cached for that text); as it is when not loaded.
 *  sourceRef: the comment's own ref - a supercommentary's note is compared with its commentary. */
export const withQuotesBold = (html, anchorRef, sourceRef = null) => {
  const note = sourceRef ? noteBaseFor(sourceRef, anchorRef) : undefined;
  if (note !== undefined) {
    if (!note || !note.words.length || typeof html !== 'string') { return html; }
    let cache = _results.get(note);
    if (!cache) { cache = new Map(); _results.set(note, cache); }
    if (!cache.has(html)) {
      if (cache.size > 500) { cache.delete(cache.keys().next().value); }
      cache.set(html, boldQuotes(html, note.words).html);
    }
    return cache.get(html);
  }
  const base = baseFor(anchorRef);
  if (!base || typeof html !== 'string') { return html; }
  let cache = _results.get(base);
  if (!cache) { cache = new Map(); _results.set(base, cache); }
  // (Radak, Ibn Ezra, Metzudas Tzion ...: their comparisons too - Sofer's is_grammarian, by the book)
  const grammarian = isGrammarian(sourceRef);
  const ck = grammarian ? `grammarian|${html}` : html;
  if (cache.has(ck)) { return cache.get(ck); }
  const out = boldQuotes(html, base.words, { tanach: base.tanach, baseStrict: base.strict, baseWide: base.wide, grammarian }).html;
  if (cache.size > 500) { cache.delete(cache.keys().next().value); }
  cache.set(ck, out);
  return out;
};

export const _resetQuoteBoldForTests = () => {
  _sections.clear(); _baseCache.clear(); _results = new WeakMap(); _noteBases.clear(); _parents.clear(); _sources = null;
};
