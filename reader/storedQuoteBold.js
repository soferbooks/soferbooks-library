/**
 * The words of the main text a comment explains, as Sofer worked them out (owner, 2026-12-08: Sofer's
 * stored bold quotes rather than working them out on the phone). Sofer's quote_bold.py is run once,
 * over the very zips the phone reads, and its result shipped in the SoferBooks release of Sefaria's
 * books (quote-bold-<shelf>.zip -> library/_quotebold/<Commentary Title>.json; packs.js downloads them).
 * The format and its rules: Sofer's docs/STORED_QUOTE_BOLD.md (src/sofer/stored_quote_bold.py).
 *
 *   {"title", "v": 1, "code", "comments": {"<comment ref>": [guard, [[words, n], ...]]
 *                                          | [[guard, [[words, n], ...]], ...]}}
 *
 * A stretch may have a third item, what is bold of each of its words, where the comment's own prefix or
 * ending stays plain: ["דשמאי והלל", 0, "שמאי והלל"] (owner, 2026-12-16: "Shammai should be bold, ד no").
 *
 * An entry is used only when its guard - md5 of the comment's plain words and the text it is compared
 * with - is this comment's and this text's now; otherwise (and for a comment not stored) the
 * comment has no quote bold (owner, 2026-12-27: none of the app's own).
 */
import md5 from 'md5';
import * as FileSystem from 'expo-file-system/legacy';
import { letterSpan } from './dibbur';

export const QUOTEBOLD_DIR = `${FileSystem.documentDirectory}library/_quotebold`;
export const FORMAT = 1;

/* ---- words, exactly as Sofer has them (stored_quote_bold.py) ---- */

// (exactly these: Python's and JS's whitespace differ, so neither's own is used)
const SPACE = '\t\n\u000b\u000c\r    -     　﻿־';
const SPLIT = new RegExp(`[${SPACE}]+`);
const WORD = new RegExp(`[^${SPACE}]+`, 'g');
const TAG_OR_TEXT = /<[^>]*>|[^<]+/g;

export const plainWords = html => String(html || '').replace(/<[^>]*>/g, ' ').split(SPLIT).filter(Boolean);
export const compared = w => String(w).replace(/[^א-תA-Za-z0-9]/g, '');
const LETTER = /[א-תA-Za-z0-9]/;
// (the marks that belong to the letter before them: nikud and ta'amim, not maqaf, paseq or sof pasuq)
const MARK = /[֑-ׇֽֿׁׂׅׄ]/;

export function guardOf(commentHtml, baseHtmls) {
  const base = (baseHtmls || []).flatMap(h => plainWords(typeof h === 'string' ? h : ''));
  try {
    return md5(`${plainWords(commentHtml).join(' ')}\u0000${base.join(' ')}`).substring(0, 12);
  } catch (e) {
    return null;
  }
}

/** The stretches of the entry whose guard is `guard` (a value of "comments"), or null */
export function stretchesFor(value, guard) {
  if (!Array.isArray(value) || !value.length || !guard) { return null; }
  const entries = typeof value[0] === 'string' ? [value] : value;
  for (const e of entries) {
    if (Array.isArray(e) && e[0] === guard && Array.isArray(e[1])) { return e[1]; }
  }
  return null;
}

/** The plain words of `html` at their places: [{start, end, word, bold}] (bold: inside <b> or <strong>) */
function tokensOf(html) {
  const out = [];
  let bold = 0;
  for (const m of html.matchAll(TAG_OR_TEXT)) {
    const piece = m[0];
    if (piece[0] === '<') {
      const t = /^<\s*(\/?)\s*(b|strong)\b/i.exec(piece);
      if (t) { bold = Math.max(0, bold + (t[1] ? -1 : 1)); }
      continue;
    }
    for (const w of piece.matchAll(WORD)) {
      out.push({ start: m.index + w.index, end: m.index + w.index + w[0].length, word: w[0], bold: bold > 0, run: m.index });
    }
  }
  return out;
}

/** Where the bold part of a stored word starts in it: after the comment's own prefix, or before its ending */
const partAt = (whole, part) => (whole.endsWith(part) || compared(whole).endsWith(compared(part))
  ? whole.lastIndexOf(part) : whole.indexOf(part));

/**
 * `html` (the comment as the app shows it: its verse marker taken off, its dibbur bold) with each
 * stretch in <b>: the n-th place (0-based, overlapping ones counted) where its words follow one
 * another among the comment's words (compared as letters only; words with none skipped), from the first
 * letter of its first word (of what is bold of it) to the last of its last; never across a tag, never again where it is bold.
 * A stretch not found is left out.
 */
export function applyStretches(html, stretches) {
  if (typeof html !== 'string' || !Array.isArray(stretches) || !stretches.length) { return html; }
  const toks = tokensOf(html);
  const seq = toks.filter(t => compared(t.word));
  const keys = seq.map(t => compared(t.word));
  // token -> {stretch: its number, whole: the word as stored, part: what is bold of it when not all}
  const wrap = new Map();
  stretches.forEach((s, id) => {
    if (!Array.isArray(s) || typeof s[0] !== 'string' || !Number.isInteger(s[1]) || s[1] < 0) { return; }
    const parts = s[0].split(' ').filter(w => compared(w));
    const want = parts.map(compared);
    if (!want.length) { return; }
    // (what is bold of each, word for word; one that does not fit them is not used)
    let bolds = typeof s[2] === 'string' ? s[2].split(' ').filter(w => compared(w)) : null;
    if (bolds && (bolds.length !== parts.length || bolds.some((b, k) => !want[k].includes(compared(b))))) { bolds = null; }
    let seen = -1;
    for (let p = 0; p + want.length <= keys.length; p++) {
      if (want.every((w, k) => keys[p + k] === w) && ++seen === s[1]) {
        want.forEach((w, k) => { if (!wrap.has(seq[p + k])) { wrap.set(seq[p + k], { stretch: id, whole: parts[k], part: bolds && bolds[k] !== parts[k] ? bolds[k] : null }); } });
        break;
      }
    }
  });
  if (!wrap.size) { return html; }
  // (one <b> for each stretch's words in one piece of text between tags)
  const groups = [];
  let last = null;
  for (const t of toks) {
    const w = wrap.get(t);
    if (!w && !compared(t.word)) { continue; }   // (a dash between two words of a stretch is bold with them)
    if (!w || t.bold) { last = null; continue; }
    // the part of the word Sofer made bold (a quotation mark outside, a geresh inside: ה'); else its letters
    let a = t.word.indexOf(w.whole);
    let b = a + w.whole.length;
    const inWhole = w.part ? partAt(w.whole, w.part) : -1;
    if (a >= 0 && inWhole >= 0) {
      a += inWhole;
      b = a + w.part.length;
    } else if (w.part) {
      // (the word shown with other nikud than stored: by its letters)
      const all = compared(w.whole);
      const some = compared(w.part);
      const lo = all.endsWith(some) ? all.length - some.length : all.indexOf(some);
      [a, b] = letterSpan(t.word, lo, lo + some.length);
      while (b > a && !LETTER.test(t.word[b - 1]) && !MARK.test(t.word[b - 1])) { b--; }
    } else if (a < 0) {
      a = 0;
      while (a < t.word.length && !LETTER.test(t.word[a])) { a++; }
      b = t.word.length;
      while (b > a && !LETTER.test(t.word[b - 1])) { b--; }
      while (b < t.word.length && MARK.test(t.word[b])) { b++; }   // (the last letter's nikud with it)
    }
    if (b <= a) { last = null; continue; }
    if (last && last.run === t.run && last.stretch === w.stretch) {
      last.end = t.start + b;
    } else {
      last = { start: t.start + a, end: t.start + b, run: t.run, stretch: w.stretch };
      groups.push(last);
    }
  }
  let out = '';
  let pos = 0;
  for (const g of groups) {
    out += `${html.slice(pos, g.start)}<b>${html.slice(g.start, g.end)}</b>`;
    pos = g.end;
  }
  return out + html.slice(pos);
}

/* ---- the files on the phone ---- */

const _files = new Map();   // commentary title -> {comments} | null (none) | a promise while it is read
const _listeners = new Set();
let _dir = QUOTEBOLD_DIR;

/** Called when a book's stored bold has been read (the panel is drawn again): fn() */
export const subscribeStoredQuoteBold = fn => { _listeners.add(fn); return () => _listeners.delete(fn); };

async function readFile(title) {
  try {
    const path = `${_dir}/${title}.json`;
    if (!(await FileSystem.getInfoAsync(path)).exists) { return null; }
    const data = JSON.parse(await FileSystem.readAsStringAsync(path));
    return data && data.v === FORMAT && data.comments && typeof data.comments === 'object' ? data.comments : null;
  } catch (e) {
    return null;   // a damaged file: as if none
  }
}

/**
 * The stored value for the comment `sourceRef` of the commentary `title`: the value, null when there is
 * none, undefined while the book's file is being read (it is read once; listeners hear when it is).
 */
export function storedValue(title, sourceRef) {
  if (!title || typeof sourceRef !== 'string') { return null; }
  if (!_files.has(title)) {
    const p = readFile(title).then(comments => {
      _files.set(title, comments);
      if (comments) { _listeners.forEach(fn => { try { fn(); } catch (e) { /* drawn anyway */ } }); }
    });
    _files.set(title, p);
    if (_files.size > 200) { _files.delete(_files.keys().next().value); }
    return undefined;
  }
  const got = _files.get(title);
  if (got && typeof got.then === 'function') { return undefined; }
  return (got && got[sourceRef]) || null;
}

let _generation = 0;
/** Changes whenever what was read is forgotten (results made from it are then made again) */
export const storedGeneration = () => _generation;

/** Forget what was read (after new files are installed); what is shown is drawn again */
export function clearStoredQuoteBold() {
  _files.clear();
  _generation += 1;
  _listeners.forEach(fn => { try { fn(); } catch (e) { /* drawn anyway */ } });
}

export function _setDirForTests(dir) { _dir = dir || QUOTEBOLD_DIR; _files.clear(); }
