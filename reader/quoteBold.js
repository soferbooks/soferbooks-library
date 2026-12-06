/**
 * The words a commentary quotes from the main text, in bold like its dibbur hamaschil (owner,
 * 2026-12-06: "make all the words that are quotes in the commentary of the main bold like the dibbur
 * hamatchil"; "I don't mind if a third of the comment is bold if that's what it really is"; Rashi
 * sometimes goes back to the last few pesukim; "in pesukim many times its just 1"; "things written out
 * and abbreviation don't confuse it"). A port of Sofer's quote_bold.py
 * (C:\Users\morde\Sofer\src\sofer\quote_bold.py, commit d4694a18; its tests are in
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

// (the shva na / dagesh chazak U+05C8-9 and the CGJ inside the Tanach's words: part of the word)
const MARKS = '\u0591-\u05C7\u05C8\u05C9\u034F';
const NIKUD = new RegExp(`[${MARKS}]`, 'g');
const WORD = new RegExp(`[\u05D0-\u05EA${MARKS}"'\u05F3\u05F4]+`, 'g');
const WORD_CHAR = new RegExp(`[\u05D0-\u05EA${MARKS}"'\u05F3\u05F4]`);
const FINALS = {'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ'};
const unfinal = s => s.replace(/[ךםןףץ]/g, c => FINALS[c]);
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
  // (a reference's words - "בפסחים דף", "פרק ב" - are no quote)
  'דף', 'פרק', 'סימן', 'סעיף', 'הלכה', 'עמוד', 'משנה', 'פסוק',
];

export const ABBR = '~';
const ABBR_PREFIX = 'והבכלמשד';      // (Aramaic's ד too: דא"ר)
export const NAME = '#name';
const NAME_FORMS = new Set(['יהה', 'ה', 'יי', 'ד']);
// gershayim between letters: an abbreviation, not a quotation mark
const ABBR_INSIDE = /[\u05D0-\u05EA]["\u05F4][\u05D0-\u05EA]/;

/** A word as the Tanach's word counts know it: no nikud or marks, no final letters (spelling kept). */
export const formOf = w => unfinal(w.replace(NIKUD, '').replace(/["'\u05F3\u05F4]/g, ''));

/** A word as compared: no nikud or marks, no final letters, no ו / י inside it. An abbreviation
 *  (א"ר, הקב"ה, רשב"ג) is "~" and its letters: matched to the words it stands for (spell). Hashem's Name
 *  however written - יהוה, ה', יי, ד' - is NAME, so "תורת ה'" quotes "תורת יהוה"; אלקים is אלהים; ר' is רב. */
export const keyOf = w => {
  const bare = w.replace(NIKUD, '');
  if (ABBR_INSIDE.test(bare)) { return ABBR + unfinal(bare.replace(/[^\u05D0-\u05EA]/g, '')); }
  const f = unfinal(bare.replace(/["'\u05F3\u05F4]/g, ''));
  const k = f.length > 2 ? f[0] + f.slice(1).replace(/[וי]/g, '') : f;
  if (NAME_FORMS.has(k)) { return NAME; }
  if (k === 'ר') { return 'רב'; }
  return k.startsWith('אלק') ? 'אלה' + k.slice(3) : k;
};

/**
 * How many words of `seq` from `s` an abbreviation's `letters` stand for (0: none): each word gives its
 * first letter, or its first two when the first is a prefix (ה-קדוש ברוך הוא: הקב"ה); a prefix letter of
 * the abbreviation itself (וא"ר) may be on the first word or not. At least two words.
 */
export const spell = (letters, seq, s, blocked = null) => {
  const go = (p, t) => {
    if (p === letters.length) { return t - s >= 2 ? t - s : 0; }
    if (t >= seq.length || (blocked && blocked.has(t)) || !seq[t] || seq[t][0] === ABBR || seq[t][0] === '#') { return 0; }
    const w = seq[t];
    if (w[0] === letters[p]) {
      const got = go(p + 1, t + 1);
      if (got) { return got; }
      if (w.length > 1 && ABBR_PREFIX.includes(w[0]) && w.slice(1, 2) === letters.slice(p + 1, p + 2)) {
        return go(p + 2, t + 1);
      }
    }
    // (the first word with a prefix the abbreviation leaves out: שאמר רבי for א"ר)
    if (t === s && w.length > 2 && ABBR_PREFIX.includes(w[0]) && w[1] === letters[p]) { return go(p + 1, t + 1); }
    return 0;
  };
  // (the abbreviation's own prefix letters - ד, ו, ש: דא"ר, ושהקב"ה - on the first word or not)
  for (let skip = 0; skip < 3; skip++) {
    if (skip && (letters.length - skip < 2 || !ABBR_PREFIX.includes(letters[skip - 1]))) { break; }
    const got = go(skip, s);
    if (got) { return got; }
  }
  return 0;
};

const same = (a, b) => a === b
  || (b.length > 2 && PREFIX.includes(b[0]) && b.slice(1) === a)
  || (a.length > 2 && PREFIX.includes(a[0]) && a.slice(1) === b);

/** A word written otherwise in a quote (האורה for האור, ויאמרו for ויאמר): one holds the other, a prefix
 *  letter aside, or they open with the same three letters. */
export const alike = (a, b) => {
  const forms = x => [x, x.length > 2 && PREFIX.includes(x[0]) ? x.slice(1) : x];
  for (const a2 of forms(a)) {
    for (const b2 of forms(b)) {
      if (Math.min(a2.length, b2.length) >= 2
          && (b2.includes(a2) || a2.includes(b2) || (a2.length >= 3 && a2.slice(0, 3) === b2.slice(0, 3)))) { return true; }
    }
  }
  return false;
};

const COMMON_KEYS = new Set(COMMON.map(keyOf));
const ETC_KEYS = new Set(ETC.map(keyOf));
const common = k => {
  if (k.startsWith(ABBR)) { return k.length <= 3; }
  return COMMON_KEYS.has(k) || (k.length > 2 && PREFIX.includes(k[0]) && COMMON_KEYS.has(k.slice(1)));
};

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
 * join(a, b): whether words a and b (b - a at most 2) may be in one quote with one word missing or
 * changed between them. spelled: filled with the comment's words matched by an abbreviation (either
 * side's) - a quote's own words, never trimmed. breaks: words a quote never runs on past.
 */
export const runs = (words, base, { alone = null, blocked = new Set(), minReal = MIN_REAL, join = null,
  spelled = new Set(), breaks = new Set() } = {}) => {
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
      if (words.slice(i, endI).filter(w => !common(w)).length >= minReal) {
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

/**
 * `html` with the words it quotes from `baseWords` (plainWords) in <b>: {html, made: words made bold}.
 * tanach: the text is Tanach - one rare word found in baseStrict (a Set of strictWords) may be a quote,
 * and never a word quoting another pasuk after its reference.
 */
export const boldQuotes = (html, baseWords, { tanach = false, baseStrict = new Set() } = {}) => {
  if (typeof html !== 'string' || !html || !baseWords || !baseWords.length) { return {html, made: 0}; }
  const pieces = html.split(/(<[^>]+>)/);
  const ws = wordsOutsideTags(pieces);
  const keys = ws.map(w => w[3]);
  const blocked = new Set();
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
  const spelled = new Set();
  // a word in a reference: right by a bracket, or an abbreviation (ב"י) - never a quote's edge
  const aside = k => {
    const [seg, s, e, key] = ws[k];
    const p = pieces[seg];
    if (key === NAME || spelled.has(k) || (key === 'רב' && "'\u05F3".includes(p[e - 1]))) {
      return false;                              // (ה' is the Name, ר' is רבי: not abbreviations)
    }
    return ['(', '['].includes(p.slice(Math.max(0, s - 1), s)) || [')', ']'].includes(p.slice(e, e + 1))
      || abbreviated(p.slice(s, e));
  };
  // words a and b in one stretch of text with no stop between them, the word between not blocked
  const join = (a, b) => {
    if (ws[a][0] !== ws[b][0]) { return false; }
    // (nor past a quotation mark: breaks - Sofer d4694a18 checked only the stops here)
    for (let k = a; k < b; k++) { if (breaks.has(k)) { return false; } }
    for (let k = a + 1; k < b; k++) {
      if (blocked.has(k) || keys[k] === '#cut' || ETC_KEYS.has(keys[k])) { return false; }
    }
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
  const marks = new Map();   // piece -> [[start, end]] to bold
  let made = 0;
  const found = runs(keys, baseWords, { alone, blocked, minReal: tanach ? MIN_REAL_TANACH : MIN_REAL, join, spelled, breaks });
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
      const txt = pieces[seg];
      let st = ws[k][1];
      let en = ws[e][2];
      while (st < en && QUOTE_MARK(txt[st])) { st++; }        // (quotation marks outside the bold)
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
  if (cache.has(html)) { return cache.get(html); }
  const out = boldQuotes(html, base.words, { tanach: base.tanach, baseStrict: base.strict }).html;
  if (cache.size > 500) { cache.delete(cache.keys().next().value); }
  cache.set(html, out);
  return out;
};

export const _resetQuoteBoldForTests = () => {
  _sections.clear(); _baseCache.clear(); _results = new WeakMap(); _noteBases.clear(); _parents.clear(); _sources = null;
};
