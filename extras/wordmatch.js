/**
 * When two Hebrew words are "the same word": one place for every part of the app that matches a
 * commentary's words to a text, as Sofer's src/sofer/wordmatch.py (commit 69a1728e; owner, 2026-12-06:
 * "merge it as much as possible"), so the app places and bolds as the printed books do:
 *
 * - reader/noteMarks.js, reader/glossPlace.js: where a note or a gloss belongs in the text;
 * - extras/inferred.js: a commentary with no links placed by the words it opens with or quotes
 *   (placeComments: mg_books.QuotePlacer; placeLoose: loose_placement).
 *
 * Nikud and ta'amim never count (the Tanach's shva na / dagesh chazak U+05C8-9 and the CGJ too); final
 * letters are the ordinary ones; ו and י inside a word never count; one prefix letter (ו ה ב כ ל מ ש) on
 * either word, also before a word opening with ו / י (ויש = יש); Hashem's Name however written - יהוה,
 * ה', יי - is one word (NAME); אלקים / אלוקים are אלהים; ר' is רבי; an abbreviation (א"ר, הקב"ה) keeps its
 * letters (ABBR + letters) and matches the words it stands for (spell); a final א and ה are the same
 * (מילתא = מילתה); the Tanach's ktiv and kri are one word, either spelling (ALT between them: tokens).
 * Kept to Sofer's own answers by __tests__/wordmatchPairs.test.js (Sofer's tests/fixtures/wordmatch_pairs.json).
 */

export const MARKS = '֑-ׇ׈׉͏';
export const NIKUD = new RegExp(`[${MARKS}]`, 'g');
export const WORD = new RegExp(`[א-ת${MARKS}"'׳״]+`, 'g');
export const ALT = '\uE010';               // (between a ktiv and its kri: one word of the text, either spelling)
const WORD_ALT = new RegExp(`[א-ת${MARKS}"'׳״${ALT}]+`, 'g');
// the Tanach's ktiv and kri, each one word: "(וירדתי) [וירדת]"
const KQ = /<span class="mam-kq"><span class="mam-kq-k">\(([^()<\s]+)\)<\/span>\s*<span class="mam-kq-q">\[([^[\]<\s]+)\]<\/span><\/span>/g;
const FINALS = {'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ'};
export const unfinal = s => s.replace(/[ךםןףץ]/g, c => FINALS[c]);
export const PREFIX = 'והבכלמש';
export const ABBR = '~';
export const ABBR_PREFIX = 'והבכלמשד';      // (Aramaic's ד too: דא"ר)
export const NAME = '#name';
// (ד' is not one: it was taken for the pieces of ד"ה - Sofer 69a1728e)
const NAME_FORMS = new Set(['יהה', 'ה', 'יי']);
const NAME_WRITTEN = new Set(['יהה', 'יהוה', 'יי', 'ה']);
// gershayim between letters: an abbreviation, not a quotation mark
export const ABBREVIATED = /[א-ת]["״][א-ת]/;

const _keys = new Map();
/** A word as compared: no nikud or marks, no final letters, no ו / י inside it; the Name one word; an
 *  abbreviation "~" and its letters. */
export const key = w => {
  let k = _keys.get(w);
  if (k !== undefined) { return k; }
  const bare = w.replace(NIKUD, '');
  if (w.includes(ALT)) {
    k = w.split(ALT).map(key).join(ALT);
  } else if (ABBREVIATED.test(bare)) {
    k = ABBR + unfinal(bare.replace(/[^א-ת]/g, ''));
  } else {
    const f = unfinal(bare.replace(/["'׳״]/g, ''));
    k = f.length > 2 ? f[0] + f.slice(1).replace(/[וי]/g, '') : f;
    // (only as written so: היו and הוי are not ה' - their ו / י taken out leave "ה" too; Sofer, 2026-12-06)
    if (NAME_FORMS.has(k) && NAME_WRITTEN.has(f)) { k = NAME; } else if (k === 'ר') { k = 'רב'; } else if (k.startsWith('אלק')) { k = 'אלה' + k.slice(3); }
  }
  if (_keys.size > 200000) { _keys.clear(); }
  _keys.set(w, k);
  return k;
};

/** Two keys the same, a final א / ה aside (מילתא = מילתה) */
const eq = (a, b) => a === b || (a.length >= 3 && a.length === b.length && a.slice(0, -1) === b.slice(0, -1)
  && 'אה'.includes(a[a.length - 1]) && 'אה'.includes(b[b.length - 1]));

/** Two keys the same word, a prefix letter on either aside */
export const sameKey = (a, b) => {
  if (a === b) { return true; }
  if (a.includes(ALT) || b.includes(ALT)) {          // (a ktiv and its kri: either)
    return a.split(ALT).some(x => b.split(ALT).some(y => sameKey(x, y)));
  }
  if (eq(a, b)) { return true; }
  if ((b.length > 2 && PREFIX.includes(b[0]) && eq(b.slice(1), a)) || (a.length > 2 && PREFIX.includes(a[0]) && eq(a.slice(1), b))) { return true; }
  // (a word opening with ו / י after a prefix lost that letter in its key: ויש -> וש, יש; ויאמר -> ואמר, יאמר)
  return (a.length >= 2 && 'וי'.includes(a[0]) && b.length === a.length && PREFIX.includes(b[0]) && eq(b.slice(1), a.slice(1)))
    || (b.length >= 2 && 'וי'.includes(b[0]) && a.length === b.length && PREFIX.includes(a[0]) && eq(a.slice(1), b.slice(1)));
};

/** Two words (as written) the same word */
export const same = (a, b) => a === b || sameKey(key(a), key(b));

/** Two keys of a word written otherwise in a quote (האורה for האור, ויאמרו for ויאמר): one holds the
 *  other, a prefix letter aside, or they open with the same three letters. */
export const alike = (a, b) => {
  if (a.includes(ALT) || b.includes(ALT)) { return a.split(ALT).some(x => b.split(ALT).some(y => alike(x, y))); }
  const forms = x => [x, x.length > 2 && PREFIX.includes(x[0]) ? x.slice(1) : x];
  for (const a2 of forms(a)) {
    for (const b2 of forms(b)) {
      if (Math.min(a2.length, b2.length) >= 2
          && (b2.includes(a2) || a2.includes(b2) || (a2.length >= 3 && a2.slice(0, 3) === b2.slice(0, 3)))) { return true; }
    }
  }
  return false;
};

/**
 * How many words of `seq` (keys) from `s` an abbreviation's `letters` stand for (0: none): each word
 * gives its first letter, or its first two when the first is a prefix (ה-קדוש ברוך הוא: הקב"ה); a prefix
 * letter of the abbreviation itself (וא"ר) may be on the first word or not. At least two words.
 */
export const spell = (letters, seq, s, blocked = null) => {
  const go = (p, t) => {
    if (p === letters.length) { return t - s >= 2 ? t - s : 0; }
    if (t >= seq.length || (blocked && blocked.has(t)) || !seq[t] || seq[t][0] === ABBR || seq[t][0] === '#') { return 0; }
    const w = seq[t].split(ALT).pop();          // (a ktiv and its kri: as read)
    if (!w) { return 0; }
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

/** A text's words as written, an abbreviation one word, a ktiv and its kri one word (ALT between them;
 *  no tags; a maqaf is a space) */
export const tokens = html => {
  const text = (html || '').replace(KQ, (m, k, q) => k + ALT + q).replace(/<[^>]+>/g, ' ').replace(/־/g, ' ');
  const strip = w => w.replace(new RegExp(`^${ALT}+|${ALT}+$`, 'g'), '');
  return (text.match(WORD_ALT) || []).map(strip).filter(Boolean);
};

/** Where `quote` (keys) ends in `text` (keys) when it starts at word `p` - the index after its last
 *  word - or null: word for word, or an abbreviation on either side for the words it stands for. */
export const matchAt = (quote, text, p) => {
  let q = 0, t = p;
  while (q < quote.length) {
    if (t >= text.length) { return null; }
    const a = quote[q], b = text[t];
    let c;
    if (sameKey(a, b)) { q++; t++; }
    else if (a.startsWith(ABBR) && (c = spell(a.slice(1), text, t))) { q++; t += c; }
    else if (b.startsWith(ABBR) && (c = spell(b.slice(1), quote, q))) { q += c; t++; }
    else { return null; }
  }
  return t;
};
