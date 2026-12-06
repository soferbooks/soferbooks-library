/**
 * The words a commentary quotes from the main text, in bold like its dibbur hamaschil (owner,
 * 2026-12-06: "make all the words that are quotes in the commentary of the main bold like the dibbur
 * hamatchil"; "I don't mind if a third of the comment is bold if that's what it really is"; Rashi
 * sometimes goes back to the last few pesukim). A port of Sofer's quote_bold.py
 * (C:\Users\morde\Sofer\src\sofer\quote_bold.py, commit a4945a06; its tests are in
 * __tests__/quoteBold.test.js).
 *
 * A comment is compared only with the text it belongs to: its own passage, the three before it and the
 * one after (the whole amud on the Gemara). A quote is at least MIN_RUN words in a row of that text,
 * MIN_REAL of them not COMMON little words; nikud, final letters, a ו / י inside a word and one prefix
 * letter are not differences. Left alone: words already marked (in <b> or any other tag), so the dibbur
 * hamaschil boldDibbur made bold first; וגו׳ / וכו׳; at a quote's edges, a word by a bracket or an
 * abbreviation. One <b> per stretch of text between tags.
 *
 * Done when the comment is shown, from the text the reader has now: nothing is stored in the books,
 * so a library update (a word fixed in the text or the comment) gives the right result next time.
 * The main text comes from registerSections (the reader's loaded passages); results are cached per
 * base text, and a new base text (new data) starts a new cache.
 */

export const MIN_RUN = 3;          // words in a row
export const MIN_REAL = 2;         // of them, words that are not COMMON
const BEFORE = 3;
const AFTER = 1;

const NIKUD = /[\u0591-\u05C7]/g;
const WORD = /[\u05D0-\u05EA\u0591-\u05C7"'\u05F3\u05F4]+/g;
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

/** A word as compared: no nikud or marks, no final letters, no ו / י inside it. */
export const keyOf = w => {
  let k = w.replace(NIKUD, '').replace(/["'\u05F3\u05F4]/g, '').replace(/[ךםןףץ]/g, c => FINALS[c]);
  return k.length > 2 ? k[0] + k.slice(1).replace(/[וי]/g, '') : k;
};

const same = (a, b) => a === b
  || (b.length > 2 && PREFIX.includes(b[0]) && b.slice(1) === a)
  || (a.length > 2 && PREFIX.includes(a[0]) && a.slice(1) === b);

const COMMON_KEYS = new Set(COMMON.map(keyOf));
const ETC_KEYS = new Set(ETC.map(keyOf));
const common = k => COMMON_KEYS.has(k) || (k.length > 2 && PREFIX.includes(k[0]) && COMMON_KEYS.has(k.slice(1)));

/** The compared words of a passage's text (its HTML): tags taken out, a maqaf a space. */
export const plainWords = html => {
  const text = String(html || '').replace(/<[^>]+>/g, ' ').replace(/\u05BE/g, ' ');
  return (text.match(WORD) || []).map(keyOf);
};

/**
 * The quotes: [first, last+1) word ranges of `words` found as a run of `base`, longest first from each
 * place, not overlapping, each at least MIN_RUN words with MIN_REAL that are not COMMON.
 */
export const runs = (words, base) => {
  const n = words.length;
  const m = base.length;
  if (n < MIN_RUN || m < MIN_RUN) { return []; }
  // longest run of base starting at each word (dynamic programming from the end)
  const best = new Array(n + 1).fill(0);
  let nxt = new Int32Array(m + 1);
  for (let i = n - 1; i >= 0; i--) {
    const cur = new Int32Array(m + 1);
    let top = 0;
    if (!ETC_KEYS.has(words[i])) {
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
    if (length >= MIN_RUN && words.slice(i, i + length).filter(w => !common(w)).length >= MIN_REAL) {
      found.push([i, i + length]);
      i += length;
      continue;
    }
    i++;
  }
  return found;
};

// (tags whose words are text, not marked: a paragraph or a line break)
const UNMARKED_TAGS = new Set(['br', 'img', 'wbr', 'hr', 'p', 'div']);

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
    while ((m = WORD.exec(p))) { out.push([i, m.index, m.index + m[0].length, keyOf(m[0])]); }
  });
  return out;
};

/** `html` with the words it quotes from `baseWords` (plainWords) in <b>: {html, made: words made bold} */
export const boldQuotes = (html, baseWords) => {
  if (typeof html !== 'string' || !html || !baseWords || baseWords.length < MIN_RUN) { return {html, made: 0}; }
  const pieces = html.split(/(<[^>]+>)/);
  const ws = wordsOutsideTags(pieces);
  // a word in a reference: right by a bracket, or an abbreviation (ב"י) - never a quote's edge
  const aside = k => {
    const [seg, s, e] = ws[k];
    const p = pieces[seg];
    return ['(', '['].includes(p.slice(Math.max(0, s - 1), s)) || [')', ']'].includes(p.slice(e, e + 1))
      || /["'\u05F3\u05F4]/.test(p.slice(s, e));
  };
  const marks = new Map();   // piece -> [[start, end]] to bold
  let made = 0;
  for (let [a, b] of runs(ws.map(w => w[3]), baseWords)) {
    while (a < b && aside(a)) { a++; }
    while (b > a && aside(b - 1)) { b--; }
    if (b - a < MIN_RUN) { continue; }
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

const _sections = new Map();   // section ref -> {segs: [he html], prev: section ref | null}
const _baseCache = new Map();  // anchor ref -> {used: [segment arrays it was made from], base: [keys]}
let _results = new WeakMap();  // base array -> Map(html -> bold html)

/** The Gemara (a daf's amud: "Berakhot 2a"): the whole amud is looked at */
const isAmud = sectionRef => /\d+[ab]$/.test(sectionRef);

/**
 * The reader's loaded passages: sectionArray[i] ("Genesis 1", "Berakhot 2a") and data[i] (its segments,
 * each {he, segmentNumber}). Called whenever the reader's data changes; cheap (keeps references).
 */
export const registerSections = (sectionArray, data) => {
  if (!Array.isArray(sectionArray) || !Array.isArray(data)) { return; }
  sectionArray.forEach((ref, i) => {
    const segs = Array.isArray(data[i]) ? data[i] : null;
    if (typeof ref !== 'string' || !segs) { return; }
    const old = _sections.get(ref);
    const prev = i > 0 && typeof sectionArray[i - 1] === 'string' ? sectionArray[i - 1] : (old ? old.prev : null);
    if (!old || old.data !== segs || old.prev !== prev) { _sections.set(ref, { data: segs, prev }); }
  });
};

const segIndex = (segs, number) => {
  const byNumber = segs.findIndex(s => s && Number(s.segmentNumber) === number);
  return byNumber >= 0 ? byNumber : number - 1;
};

/** The compared words of the text a comment on `anchorRef` belongs to; null when it is not loaded */
export const baseFor = anchorRef => {
  if (typeof anchorRef !== 'string') { return null; }
  const first = anchorRef.split('-')[0].trim();
  // (made again when any passage it was made from is new: a library update, the chapter before loaded)
  const cached = _baseCache.get(first);
  if (cached && cached.used.every(([sec, segs]) => _sections.get(sec) && _sections.get(sec).data === segs)) {
    return cached.base;
  }
  const colon = first.lastIndexOf(':');
  if (colon < 0) { return null; }
  const sec = first.slice(0, colon);
  const number = parseInt(first.slice(colon + 1), 10);
  const entry = _sections.get(sec);
  if (!entry || !Number.isFinite(number)) { return null; }
  const he = s => (s && typeof s.he === 'string' ? s.he : '');
  let htmls;
  const used = [[sec, entry.data]];
  if (isAmud(sec)) {
    htmls = entry.data.map(he);
  } else {
    const i = segIndex(entry.data, number);
    const prevEntry = entry.prev ? _sections.get(entry.prev) : null;
    if (i - BEFORE < 0 && prevEntry) { used.push([entry.prev, prevEntry.data]); }
    const before = i - BEFORE < 0 && prevEntry ? prevEntry.data.slice(i - BEFORE).map(he) : [];
    htmls = before.concat(entry.data.slice(Math.max(0, i - BEFORE), i + AFTER + 1).map(he));
  }
  const base = htmls.flatMap(plainWords);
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
  const out = boldQuotes(html, base).html;
  if (cache.size > 500) { cache.delete(cache.keys().next().value); }
  cache.set(html, out);
  return out;
};

export const _resetQuoteBoldForTests = () => { _sections.clear(); _baseCache.clear(); _results = new WeakMap(); };
