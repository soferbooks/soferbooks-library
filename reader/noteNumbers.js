'use strict';
/**
 * The numbers of a commentary's notes in the main text, while that commentary is open (owner,
 * 2026-12-15: "should we put note numbers in the main text when the commentary is open? ... use the
 * format of sefaria of r y hartman notes on maharal"; "For commentaries that traditionally do not have
 * note numbers like rishonim on tanach and on Gemara do not have. When traditionally they do like the
 * bach, put them in. Have option to turn off in settings").
 *
 * The places are the text's own: Sefaria's <i data-commentator="Turei Zahav" data-order="1"></i> (the
 * Shulchan Arukh's and Tur's commentaries, R' Hartman's notes on the Maharal, the Rif's margins, Siftei
 * Chakhamim in Rashi ...) and our sefarim's <i data-commentator="הערות" data-order="1"></i> (an edition's
 * notes). They are there because the print has them, so a commentary printed without marks - Rashi,
 * Ramban, Tosafos - has none here either. As on Sefaria's site (its TextRange.jsx formatItag), only the
 * open commentary's are drawn: its label when it has one, else its number - a Hebrew numeral in Hebrew.
 *
 * Pure: no React here, so it is tested by itself. (The stored texts have these tags without their
 * </i>, Sefaria's server sends them with it: both are read.)
 */

const TAG = /<i\b[^>]*\bdata-commentator\s*=[^>]*>(?:\s*<\/i>)?/g;
// (one in sixteen thousand lost its first quotation mark: <i data-commentator=Mishnah Berurah" data-label="א">)
const NAME = /\bdata-commentator\s*=\s*(?:"([^"]*)"|'([^']*)'|([^"'>]*?)(?:"|\s+data-|\s*\/?>))/;
const attr = (tag, name) => {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`).exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '').trim() : '';
};
const unescape = s => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

/** An edition's own notes ("הערות"): numbered anew in each paragraph in the file, so here through the section */
export const EDITION_NOTES = 'הערות';

const fold = s => unescape(String(s || '')).replace(/_/g, ' ').toLowerCase().replace(/[^a-z0-9\u05d0-\u05ea]+/g, '');
// tags that name their commentary otherwise than its book does
const ALIASES = {
  darcheimoshe: 'darkheimoshe',
  nekudathakesef: 'nekudothakesef',
  hagahotsheeritzion: 'hagahotsheerittzion',
  pitheiteshuva: 'pitcheiteshuva',
  ikkartosfotyomtov: 'ikartosafotyomtov',
  rakivaeiger: 'tosafotrabbiakivaeiger',
  haggahotofrdavidluria: 'haggahotofradal',
};
const keyOf = s => { const k = fold(s); return ALIASES[k] || k; };
const before = (s, sep) => { const i = String(s || '').indexOf(sep); return i > 0 ? s.slice(0, i) : s; };

const _sourceKeys = new Map();
/** The names a tag may call the commentary `source` by: {collectiveTitle, textTitle, heTitle}, whichever are known */
const keysOf = source => {
  const titles = [source.collectiveTitle, source.textTitle, source.heTitle].filter(Boolean);
  const id = titles.join('|');
  let keys = _sourceKeys.get(id);
  if (!keys) {
    keys = new Set();
    for (const t of titles) {
      const last = t.lastIndexOf(' on ');       // ("Notes and Corrections on Midrash Lekach Tov on Esther")
      for (const form of [t, before(t, ' on '), last > 0 ? t.slice(0, last) : t, before(t, ' על ')]) { keys.add(keyOf(form)); }
      if (/^הערות(?:\s|$)/.test(t)) { keys.add(EDITION_NOTES); }
    }
    keys.delete('');
    _sourceKeys.set(id, keys);
  }
  return keys;
};

const tagName = tag => { const m = NAME.exec(tag); return m ? (m[1] ?? m[2] ?? m[3] ?? '').trim() : ''; };
const isSources = (tag, keys) => {
  const name = tagName(tag);
  // (a book of two parts: "Urim VeTumim, Urim" and "Urim VeTumim, Tumim")
  return keys.has(keyOf(name)) || keys.has(keyOf(name.replace(/\s+on$/i, ''))) || keys.has(keyOf(before(name, ', ')));
};

export const hasNoteTags = html => typeof html === 'string' && html.includes('data-commentator');

/** The marks of `source` in a passage, in order: [{order, label, edition}] */
export const noteTags = (html, source) => {
  if (!source || !hasNoteTags(html)) { return []; }
  const keys = keysOf(source);
  return (html.match(TAG) || []).filter(t => isSources(t, keys))
    .map(t => ({ order: attr(t, 'data-order'), label: unescape(attr(t, 'data-label')), edition: tagName(t) === EDITION_NOTES, name: tagName(t) }));
};

/** What is drawn for a mark: its label, else its number (`offset`: how many of an edition's notes the
 *  section has before this passage; `i`: the mark's place in the passage). '' when it has neither. */
export const noteText = (tag, i, offset, hebrew, encode) => {
  if (tag.edition) { return String(offset + i + 1); }
  if (tag.label) { return tag.label; }
  const n = parseInt(tag.order, 10);        // ("3.1", the Tur's: its third note)
  if (!n) { return tag.order || ''; }
  return hebrew && encode ? encode(n) : String(n);
};

const PIECES = /<[^>]*>|&[a-zA-Z0-9#]+;|[\s\S]/g;
const SPACE = /^(?:\s|&nbsp;|&thinsp;|&#160;)$/;
const CLOSING = /^[.,:;!?)\]}]$/;
const BREAK = /^<\/?(?:br|p|div|li|h\d)\b/i;

/** Where the word a mark stands before ends (its full stop or bracket left out), or 0: the mark is after
 *  its word already, as a footnote's (R' Hartman's, our own editions'). `rest`: the text from the mark on. */
export const wordEnd = rest => {
  let at = 0;
  let end = 0;
  for (const piece of rest.match(PIECES) || []) {
    const tag = piece.length > 1 && piece[0] === '<';
    if (tag ? (end && BREAK.test(piece)) : (SPACE.test(piece) || (!end && CLOSING.test(piece)))) { break; }
    at += piece.length;
    if (!tag && !CLOSING.test(piece)) { end = at; }
  }
  return end;
};

/** The passage with the open commentary's marks drawn: <sup class="noteNumber" data-note="0">א</sup>.
 *  Each after its word, as a footnote (owner, 2026-12-15: "i would want the note to be after the words
 *  (like a footnote) not before"): the Shulchan Arukh's and Tur's marks stand before it, as in print. */
export const withNoteNumbers = (html, source, { offset = 0, hebrew = true, encode = null } = {}) => {
  if (!source || !hasNoteTags(html)) { return html; }
  const keys = keysOf(source);
  let i = -1;
  let out = '';
  let from = 0;
  let waiting = [];       // marks whose word is still to be written: [{at, sup}]
  const write = to => {
    for (const { at, sup } of waiting.filter(w => w.at <= to)) { out += html.slice(from, at) + sup; from = at; }
    waiting = waiting.filter(w => w.at > to);
    out += html.slice(from, to); from = to;
  };
  for (const m of html.matchAll(TAG)) {
    if (!isSources(m[0], keys)) { continue; }
    i++;
    const text = noteText({ order: attr(m[0], 'data-order'), label: unescape(attr(m[0], 'data-label')), edition: tagName(m[0]) === EDITION_NOTES },
      i, offset, hebrew, encode);
    write(m.index);
    from = m.index + m[0].length;
    if (text) { waiting.push({ at: from + wordEnd(html.slice(from)), sup: `<sup class="noteNumber" data-note="${i}">${text}</sup>` }); }
  }
  write(html.length);
  return out;
};

const ADDRESS = /(?:^|\s)(\d+[ab]?(?::\d+)*)(?:-[\d:ab]+)?$/;
const address = ref => { const m = ADDRESS.exec(String(ref || '')); return m ? m[1].split(':') : []; };

const GEMATRIA = {};
[...'אבגדהוזחט'].forEach((c, i) => { GEMATRIA[c] = i + 1; });
[...'יכלמנסעפצ'].forEach((c, i) => { GEMATRIA[c] = (i + 1) * 10; });
[...'קרשת'].forEach((c, i) => { GEMATRIA[c] = (i + 1) * 100; });
/** A mark's own number: "3", "3.1" (the Tur's), "כא" (the Mishnah Berurah's); 0 when it has none ("⚬") */
const numberOf = ({ order, label }) => {
  const n = parseInt(order || label, 10);
  if (n) { return n; }
  const letters = String(label || '').replace(/["'׳״()[\]\s]/g, '');
  return /^[א-ת]+$/.test(letters) && letters.length < 5 ? [...letters].reduce((sum, c) => sum + (GEMATRIA[c] || 0), 0) : 0;
};

const SA = 'Shulchan Arukh, ';
/** Is a comment linked to this passage one of those printed on it? Another siman's, or another part of
 *  the Shulchan Arukh's, linked because they speak of the same thing, has a number of its own place. */
const isHere = (ref, passageRef) => {
  if (!passageRef) { return true; }
  const at = passageRef.indexOf(SA) === 0 ? passageRef.replace(/\s[\d:]+$/, '') : null;
  const on = String(ref).indexOf(` on ${SA}`);
  if (at && on > 0 && !String(ref).slice(on + 4).startsWith(`${at} `)) { return false; }
  const a = address(ref), b = address(passageRef);
  return a.length < 2 || b.length < 2 || a[0] === b[0];
};

/**
 * Which mark of the passage each comment linked to it has: {ref: index of its mark}. A comment's number
 * is in its ref - the last ("Turei Zahav ... 87:3"), or the one after the siman with the comment's own
 * paragraphs following ("Siftei Kohen ... 87:3:1", "Bach ... 1:3:1" for "3.1") - whichever way fits
 * more of this passage's marks. Where the numbers are another count (the Rif's margins: the mark's is
 * its place in the passage, the comment's its place on the page) and there are as many comments as
 * marks, they are taken in their order. A comment that fits neither way has none.
 */
export const pairNotes = (refs, tags, passageRef = null) => {
  const here = [...new Set(refs || [])].filter(r => isHere(r, passageRef));
  if (!here.length || !tags.length) { return {}; }
  const numbers = tags.map(numberOf);
  // (two parts of one book each with their own numbers: Urim and Tumim)
  const parts = new Set(tags.map(t => t.name)).size > 1 && tags.every(t => t.name.includes(', '));
  const fits = (ref, i, n) => numbers[i] && numbers[i] === n && (!parts || ref.startsWith(tags[i].name));
  let best = {};
  const size = x => new Set(Object.values(x)).size;
  if (!tags[0].edition) {
    for (const back of [1, 2]) {
      const out = {};
      for (const ref of here) {
        const n = address(ref);
        if (n.length < back + (back > 1 ? 1 : 0)) { continue; }
        const i = tags.findIndex((t, k) => fits(ref, k, parseInt(n[n.length - back], 10)));
        if (i >= 0) { out[ref] = i; }
      }
      if (size(out) > size(best)) { best = out; }
    }
  }
  const all = Object.keys(best).length === here.length;
  const byPage = /\s\d+[ab](?::\d+)?$/.test(passageRef || '');
  if (!all && here.length === tags.length && (byPage || !Object.keys(best).length)) {
    best = {};
    const order = here.map(r => [r, parseInt(address(r).pop(), 10) || 0]).sort((x, y) => x[1] - y[1]);
    order.forEach(([ref], i) => { best[ref] = i; });
  } else if (!all && byPage) {
    return {};
  }
  return best;
};

/** The number shown on each comment of a passage: {ref: text}; on an edition's notes, whose comment is
 *  all the notes of its paragraph, {ref: [text, text ...]}, one for each */
export const noteLabels = (html, source, refs, { offset = 0, hebrew = true, encode = null, passageRef = null } = {}) => {
  const tags = noteTags(html, source);
  const text = i => noteText(tags[i], i, offset, hebrew, encode);
  if (tags.length && tags[0].edition) {
    const here = [...new Set(refs || [])];
    return here.length === 1 ? { [here[0]]: tags.map((t, i) => text(i)) } : mapValues(pairNotes(here, tags), i => [text(i)]);
  }
  return mapValues(pairNotes(refs, tags, passageRef), text);
};
const mapValues = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]).filter(([, v]) => v && v.length));

/** How many of an edition's notes come before each passage of a section: [0, 2, 2, 5 ...]; null when
 *  the commentary's marks are not an edition's notes (they have their own numbers) */
export const editionOffsets = (passages, source) => {
  if (!source || !keysOf(source).has(EDITION_NOTES)) { return null; }
  let n = 0;
  return (passages || []).map(p => {
    const at = n;
    n += noteTags(p && (p.he || p.text), source).filter(t => t.edition).length;
    return at;
  });
};
