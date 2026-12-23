/**
 * A book's text as the search index has it (searchDb.js, and tools/search-db/build_search_db.py on the computer:
 * the two are held to the same examples, tools/search-db/cases.json).
 */
import {decodeHTML} from 'entities';

const POINTS = /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u00ad\u034f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/;
const QUOTES = /[\u05f3\u05f4'"\u2018\u2019\u201c-\u201e]/;
const DROPPED = new RegExp(`${POINTS.source}|${QUOTES.source}`, 'g');
const MAQAF = /\u05be/g;
const isDropped = ch => POINTS.test(ch) || QUOTES.test(ch);

/** `text` without points and quote marks, a maqaf as a space */
export const searchText = text => String(text).replace(MAQAF, ' ').replace(DROPPED, '');

/** A segment of a section's file as plain text (as Sofer's build_search.py writes it) */
export function cleanText(text) {
  if (text === null || text === undefined) { return ''; }
  if (Array.isArray(text)) { return text.filter(p => p !== null && p !== undefined).map(cleanText).join(' '); }
  if (typeof text === 'object') { return cleanText(Object.values(text)); }
  return decodeHTML(String(text).replace(/<[^>]*>/g, '')).replace(/[ \t\r\n]+/g, ' ').trim();
}

const WORD = 'A-Za-z0-9\\u00c0-\\u024f\\u05d0-\\u05ea';
const escapeRegExp = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Where the words of a search are in `text` (its place in the text as it is, points and all): the words as a phrase,
 * else next to each other, else the first of them that is there; -1 when none is.
 */
export function findWords(text, words) {
  if (!words.length) { return -1; }
  let plain = '';
  const at = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (isDropped(ch)) { continue; }
    plain += ch === '\u05be' ? ' ' : ch;
    at.push(i);
  }
  const body = words.map(escapeRegExp).join(`[^${WORD}]+`);
  const tries = [`(^|[^${WORD}])${body}(?![${WORD}])`, `()${body}`,
    ...words.map(w => `(^|[^${WORD}])${escapeRegExp(w)}`), ...words.map(w => `()${escapeRegExp(w)}`)];
  for (const source of tries) {
    const m = new RegExp(source, 'i').exec(plain);
    if (m) { return at[m.index + m[1].length]; }
  }
  return -1;
}
