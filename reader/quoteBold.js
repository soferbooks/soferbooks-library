/**
 * The words a commentary quotes from the main text, in bold like its dibbur hamaschil (owner,
 * 2026-12-06: "make all the words that are quotes in the commentary of the main bold like the dibbur
 * hamatchil"; "I don't mind if a third of the comment is bold if that's what it really is"; Rashi
 * sometimes goes back to the last few pesukim; "in pesukim many times its just 1"). A port of Sofer's
 * quote_bold.py (C:\Users\morde\Sofer\src\sofer\quote_bold.py, commit 377d1656; its tests are in
 * __tests__/quoteBold.test.js).
 *
 * A comment is compared only with the text it belongs to: its own passage, the three before it and the
 * one after (the whole amud on the Gemara). A quote is at least MIN_RUN words in a row of that text, two
 * of them not COMMON little words (on Tanach one); on Tanach also one rare word alone (the Tanach has it
 * at most RARE_MAX times, its ending as the pasuk's), and never the words quoting another pasuk after its
 * reference in parentheses. Nikud, final letters, a ו / י inside a word and one prefix letter are not
 * differences. Left alone: words already marked (in <b> or any other tag), so the dibbur hamaschil
 * boldDibbur made bold first; וגו׳ / וכו׳; at a quote's edges, a word by a bracket or an abbreviation; a
 * word cut by a tag. One <b> per stretch of text between tags.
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

// (the shva na / dagesh chazak U+05C8-9 and the CGJ inside the Tanach's words: part of the word)
const MARKS = '\u0591-\u05C7\u05C8\u05C9\u034F';
const NIKUD = new RegExp(`[${MARKS}]`, 'g');
const WORD = new RegExp(`[\u05D0-\u05EA${MARKS}"'\u05F3\u05F4]+`, 'g');
const WORD_CHAR = new RegExp(`[\u05D0-\u05EA${MARKS}"'\u05F3\u05F4]`);
const FINALS = {'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ'};
const PREFIX = 'והבכלמש';
const ETC = ['וגו', 'וכו', 'וגומר', 'וכולי', "וכו'", "וגו'"];
// little words found in any text: a run of only these (and one other) is no quote (Sofer's COMMON)
export const COMMON = [
  'את', 'אתה', 'של', 'על', 'אל', 'כי', 'לא', 'אשר', 'הוא', 'היא', 'הם', 'הן', 'כל', 'מן', 'עם', 'זה', 'זו',
  'זאת', 'אם', 'גם', 'או', 'אבל', 'אין', 'יש', 'כן', 'לו', 'לה', 'לי', 'לך', 'לכם', 'להם', 'בו', 'בה', 'בהם',
  'אותו', 'אותה', 'אותם', 'אמר', 'ויאמר', 'אמרו', 'רבי', 'רב', 'ר', 'מה', 'מי', 'איך', 'היה', 'היו', 'יהיה',
  'ה', 'יי', 'אלהים', 'עד', 'אחר', 'אחרי', 'לפני', 'בין', 'תחת', 'עוד', 'כך', 'כמו', 'דבר', 'וזה', 'והוא',
  'ולא', 'וכל', 'ואת', 'ועל', 'שלא', 'שהוא', 'דאמר', 'קאמר', 'תנן', 'תניא', 'איתמר', 'הכא', 'התם', 'נמי',
  'אף', 'פי', 'אפילו', 'אלא', 'אינו', 'אינה', 'שם', 'כאן', 'הרי', 'דהיינו', 'היינו', 'וכן', 'ואם', 'כגון',
  'לפי', 'מפני', 'משום', 'כדי', 'כמה', 'שאין', 'שיש', 'והיה', 'ויהי', 'לכן', 'כאשר', 'אמנם',
];

/** A word as the Tanach's word counts know it: no nikud or marks, no final letters (spelling kept). */
export const formOf = w => w.replace(NIKUD, '').replace(/["'\u05F3\u05F4]/g, '').replace(/[ךםןףץ]/g, c => FINALS[c]);

/** A word as compared: no nikud or marks, no final letters, no ו / י inside it. */
export const keyOf = w => {
  const k = formOf(w);
  return k.length > 2 ? k[0] + k.slice(1).replace(/[וי]/g, '') : k;
};

const same = (a, b) => a === b
  || (b.length > 2 && PREFIX.includes(b[0]) && b.slice(1) === a)
  || (a.length > 2 && PREFIX.includes(a[0]) && a.slice(1) === b);

const COMMON_KEYS = new Set(COMMON.map(keyOf));
const ETC_KEYS = new Set(ETC.map(keyOf));
const common = k => COMMON_KEYS.has(k) || (k.length > 2 && PREFIX.includes(k[0]) && COMMON_KEYS.has(k.slice(1)));

let _frequent = null;
const frequent = () => {
  if (!_frequent) { _frequent = new Set(require('./tanachFrequentWords.json').words); }
  return _frequent;
};

/** One word that may be a quote alone: in the Tanach at most RARE_MAX times (with and without a prefix
 *  letter), at least RARE_MIN_LETTERS letters, not a common word. */
export const rare = w => {
  const f = formOf(w);
  const k = keyOf(w);
  if (f.length < RARE_MIN_LETTERS || common(k) || ETC_KEYS.has(k)) { return false; }
  const many = frequent();
  return !many.has(f) && !(f.length > 3 && PREFIX.includes(f[0]) && many.has(f.slice(1)));
};

/** A word as one word alone must match: full / short spelling inside it aside, its ending kept
 *  (משיחו is not המשיח). */
export const strictOf = w => {
  const f = formOf(w);
  return f.length < 3 ? f : f[0] + f.slice(1, -1).replace(/[וי]/g, '') + f[f.length - 1];
};

const inBase = (w, base) => {
  const s = strictOf(w);
  if (base.has(s) || (s.length > 3 && PREFIX.includes(s[0]) && base.has(s.slice(1)))) { return true; }
  // (the text's word with one or two prefix letters: ובתורתו for תורתו)
  for (const b of base) {
    const extra = b.length - s.length;
    if (extra > 0 && extra <= 2 && b.endsWith(s) && [...b.slice(0, extra)].every(c => PREFIX.includes(c))) { return true; }
  }
  return false;
};

// a reference in parentheses - "(שמות י׳:א׳)", "(להלן ט ג)" - and the words after it up to the next stop:
// a quote of ANOTHER pasuk, never this one's
const REF = /\(([^()]{1,40})\)/g;
const STOP = /[:.,;?!()[\]]|וגו|וכו/g;
const otherVerseSpans = text => {
  const out = [];
  REF.lastIndex = 0;
  let m;
  while ((m = REF.exec(text))) {
    const inner = m[1].split(/\s+/).filter(Boolean);
    if (inner.length < 2 || inner.length > 6 || inner[inner.length - 1].replace(/["'\u05F3\u05F4:]/g, '').length > 4) { continue; }
    const after = m.index + m[0].length;
    STOP.lastIndex = after;
    const stop = STOP.exec(text);
    out.push([after, stop ? stop.index : text.length]);
  }
  return out;
};

const plainText = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\u05BE/g, ' ');
/** The compared words of a passage's text (its HTML): tags taken out, a maqaf a space. */
export const plainWords = html => (plainText(html).match(WORD) || []).map(keyOf);
/** The words of a passage as one word alone must match them (strictOf) */
export const strictWords = html => (plainText(html).match(WORD) || []).map(strictOf);

/**
 * The quotes: [first, last+1) word ranges of `words` found as a run of `base`, longest first from each
 * place, not overlapping, each at least MIN_RUN words with minReal that are not COMMON - or one word
 * alone where alone(i) allows it (a rare word, on Tanach). blocked: word indexes never a quote.
 */
export const runs = (words, base, { alone = null, blocked = new Set(), minReal = MIN_REAL } = {}) => {
  const n = words.length;
  const m = base.length;
  if (!n || !m) { return []; }
  // longest run of base starting at each word (dynamic programming from the end)
  const best = new Array(n + 1).fill(0);
  let nxt = new Int32Array(m + 1);
  for (let i = n - 1; i >= 0; i--) {
    const cur = new Int32Array(m + 1);
    let top = 0;
    if (!blocked.has(i) && !ETC_KEYS.has(words[i])) {
      for (let j = m - 1; j >= 0; j--) {
        if (same(words[i], base[j])) {
          cur[j] = nxt[j + 1] + 1;
          if (cur[j] > top) { top = cur[j]; }
        }
      }
    }
    best[i] = top;
    nxt = cur;
  }
  const found = [];
  let i = 0;
  while (i < n) {
    const length = best[i];
    if (length >= MIN_RUN && words.slice(i, i + length).filter(w => !common(w)).length >= minReal) {
      found.push([i, i + length]);
      i += length;
      continue;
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

/**
 * `html` with the words it quotes from `baseWords` (plainWords) in <b>: {html, made: words made bold}.
 * tanach: the text is Tanach - one rare word found in baseStrict (a Set of strictWords) may be a quote,
 * and never a word quoting another pasuk after its reference.
 */
export const boldQuotes = (html, baseWords, { tanach = false, baseStrict = new Set() } = {}) => {
  if (typeof html !== 'string' || !html || !baseWords || !baseWords.length) { return {html, made: 0}; }
  const pieces = html.split(/(<[^>]+>)/);
  const ws = wordsOutsideTags(pieces);
  let blocked = new Set();
  let alone = null;
  if (tanach) {
    const spans = new Map();
    for (const [seg] of ws) { if (!spans.has(seg)) { spans.set(seg, otherVerseSpans(pieces[seg])); } }
    ws.forEach((w, k) => { if (spans.get(w[0]).some(([a, b]) => a <= w[1] && w[1] < b)) { blocked.add(k); } });
    alone = k => {
      const w = pieces[ws[k][0]].slice(ws[k][1], ws[k][2]);
      return rare(w) && inBase(w, baseStrict);
    };
  }
  // a word in a reference: right by a bracket, or an abbreviation (ב"י) - never a quote's edge
  const aside = k => {
    const [seg, s, e] = ws[k];
    const p = pieces[seg];
    return ['(', '['].includes(p.slice(Math.max(0, s - 1), s)) || [')', ']'].includes(p.slice(e, e + 1))
      || /["'\u05F3\u05F4]/.test(p.slice(s, e));
  };
  const marks = new Map();   // piece -> [[start, end]] to bold
  let made = 0;
  const found = runs(ws.map(w => w[3]), baseWords, { alone, blocked, minReal: tanach ? MIN_REAL_TANACH : MIN_REAL });
  for (let [a, b] of found) {
    const least = b - a === 1 ? 1 : MIN_RUN;
    while (a < b && aside(a)) { a++; }
    while (b > a && aside(b - 1)) { b--; }
    if (b - a < least) { continue; }
    made += b - a;
    // one <b> per stretch of text the run crosses (never across a tag)
    let k = a;
    while (k < b) {
      const seg = ws[k][0];
      let e = k;
      while (e + 1 < b && ws[e + 1][0] === seg) { e++; }
      if (!marks.has(seg)) { marks.set(seg, []); }
      marks.get(seg).push([ws[k][1], ws[e][2]]);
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
 * The text a comment on `anchorRef` belongs to, as compared: {words (plainWords), strict (a Set of
 * strictWords, on Tanach), tanach}; null when it is not loaded.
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
  const used = [[sec, entry]];
  if (isAmud(sec)) {
    htmls = entry.data.map(he);
  } else {
    const i = segIndex(entry.data, number);
    const prevEntry = entry.prev ? _sections.get(entry.prev) : null;
    if (i - BEFORE < 0 && prevEntry) { used.push([entry.prev, prevEntry]); }
    const before = i - BEFORE < 0 && prevEntry ? prevEntry.data.slice(i - BEFORE).map(he) : [];
    htmls = before.concat(entry.data.slice(Math.max(0, i - BEFORE), i + AFTER + 1).map(he));
  }
  const base = {
    words: htmls.flatMap(plainWords),
    strict: entry.tanach ? new Set(htmls.flatMap(strictWords)) : new Set(),
    tanach: entry.tanach,
  };
  _baseCache.set(first, { used, base });
  if (_baseCache.size > 400) { _baseCache.delete(_baseCache.keys().next().value); }
  return base;
};

/** A comment on `anchorRef` with its quotes in bold (cached for that text); as it is when not loaded */
export const withQuotesBold = (html, anchorRef) => {
  const base = baseFor(anchorRef);
  if (!base || typeof html !== 'string') { return html; }
  let cache = _results.get(base);
  if (!cache) { cache = new Map(); _results.set(base, cache); }
  if (cache.has(html)) { return cache.get(html); }
  const out = boldQuotes(html, base.words, { tanach: base.tanach, baseStrict: base.strict }).html;
  if (cache.size > 500) { cache.delete(cache.keys().next().value); }
  cache.set(html, out);
  return out;
};

export const _resetQuoteBoldForTests = () => { _sections.clear(); _baseCache.clear(); _results = new WeakMap(); };
