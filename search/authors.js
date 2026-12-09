/**
 * Authors in the search box: typing an author's name lists him, and choosing him lists his books
 * (owner, 2026-12-09, after Rav Ben David's shelf: "what about other authors?"). Sefaria's Name API
 * names its authors (AuthorTopic), but SoferBooks has no topic pages, so they were left out of the
 * list and an author could not be found at all.
 *
 * Sefaria's authors and their books: search/authors.json (tools/library-export/build_authors.js, from
 * Sefaria's export). Dicta's books name their authors in the catalogue (entry.author, authorEnglish).
 * Only books in the library now are listed (the content filter's hidden ones, and copies another
 * book is used instead of, are not in booksDict).
 *
 * Profiles (owner, 2026-12-09: "author data and profiles for them based of public info"):
 * tools/library-export/build_author_profiles.js - each Sefaria author's other names and years
 * (authors.json), Dicta's authors that are Sefaria's (authorAliases.json: their books listed with his),
 * and the profiles themselves (authorProfiles.json, read when one is opened: AuthorPage.js).
 */
import {plain, words, score} from './names';

let sefariaAuthors = null;   // {slug: {key, en, he, books, others, born, died}}
function fromSefaria() {
  if (!sefariaAuthors) {
    sefariaAuthors = {};
    try {
      const data = require('./authors.json');
      for (const [slug, en, he, books, others, born, died] of (data && data.authors) || []) {
        sefariaAuthors[slug] = {key: slug, en, he, books, others: others || [], born: born ?? null, died: died ?? null};
      }
    } catch (e) { /* none */ }
  }
  return sefariaAuthors;
}

let aliasMap = null;
function authorAliases() {
  if (!aliasMap) {
    try { aliasMap = require('./authorAliases.json') || {}; } catch (e) { aliasMap = {}; }
  }
  return aliasMap;
}

let profileMap = null;
/** The author's profile (authorProfiles.json), or null */
export function profileOf(key) {
  if (!profileMap) {
    try { profileMap = require('./authorProfiles.json') || {}; } catch (e) { profileMap = {}; }
  }
  return profileMap[key] || null;
}

/** Every author with a book in the library now: [{key, en, he, books: [titles, in the library's order]}] */
let cached = null;
export function allAuthors() {
  const S = global.Sefaria;
  const inLibrary = (S && S.booksDict) || {};
  let extraBooks = {};
  try { extraBooks = require('../extras').getBooks() || {}; } catch (e) { extraBooks = {}; }
  // (worked out again only when the library changed: the box asks at every letter typed)
  if (cached && cached.dict === inLibrary && cached.extra === extraBooks && cached.size === Object.keys(inLibrary).length) {
    return cached.list;
  }
  const order = {};
  Object.keys(inLibrary).forEach((t, i) => { order[t] = i; });
  const byKey = {};
  for (const a of Object.values(fromSefaria())) {
    byKey[a.key] = {...a, books: a.books.filter(t => t in inLibrary)};
  }
  // (Dicta's: by the names in its catalogue - with the Sefaria author of that name, when there is one)
  const aliases = authorAliases();
  for (const [title, e] of Object.entries(extraBooks)) {
    const he = typeof e.author === 'string' ? e.author.trim() : '';
    const en = typeof e.authorEnglish === 'string' ? e.authorEnglish.trim() : '';
    if ((!he && !en) || !(title in inLibrary)) { continue; }
    const key = (aliases[he] && byKey[aliases[he]] ? aliases[he] : null) || `extra:${he || en}`;
    const a = byKey[key] || (byKey[key] = {key, en, he, books: [], others: [], born: null, died: null});
    if (!a.books.includes(title)) { a.books.push(title); }
  }
  const list = Object.values(byKey).filter(a => a.books.length)
    .map(a => ({...a, books: a.books.slice().sort((x, y) => order[x] - order[y])}));
  cached = {dict: inLibrary, extra: extraBooks, size: Object.keys(inLibrary).length, list};
  return list;
}

export const authorByKey = key => allAuthors().find(a => a.key === key) || null;

/** The name to show: in Hebrew when the query is, else in English (each the other when missing) */
export const authorName = (a, isHe) => (isHe ? a.he || a.en : a.en || a.he);

/** Name API-shaped completions for the authors `query` names: [{title, key, type: 'author', s}] */
export function authorsMatching(query, isHe) {
  const q = plain(query);
  if (q.length < 3) { return []; }
  const out = [];
  for (const a of allAuthors()) {
    // (his other names too: "Maimonides", "RaMBaM")
    const s = [isHe ? a.he : a.en, isHe ? a.en : a.he, ...(a.others || [])].reduce((best, n) => {
      const x = score(n, q);
      return x >= 0 && (best < 0 || x < best) ? x : best;
    }, -1);
    if (s >= 0) { out.push({title: authorName(a, isHe), key: a.key, type: 'author', is_primary: s === 0, s, n: a.books.length}); }
  }
  return out.sort((x, y) => (x.s - y.s) || (y.n - x.n));
}

/**
 * The author the search box's whole query names, or null: his name as typed, one of its parts in
 * brackets ("Rambam"), or - two or more words, titles of respect left out - the one author whose
 * name has them all.
 */
export function authorForQuery(query) {
  const q = plain(query);
  if (!q) { return null; }
  const all = allAuthors();
  const names = a => [a.en, a.he, ...(a.others || [])].filter(Boolean);
  const bracketed = n => (plain(n).match(/\(([^)]*)\)/g) || []).flatMap(m => m.slice(1, -1).split(/[;,]/)).map(x => x.trim());
  const exact = all.filter(a => names(a).some(n => plain(n) === q || bracketed(n).includes(q)));
  if (exact.length) { return exact.sort((x, y) => y.books.length - x.books.length)[0].key; }
  const want = words(query);
  if (want.length < 2) { return null; }
  const hits = all.filter(a => names(a).some(n => { const have = words(n); return want.every(w => have.includes(w)); }));
  return hits.length === 1 ? hits[0].key : null;
}

/** "1137 - 1204", "d. 1204", "b. 1910", "" (a year before 0: BCE) */
export function yearsOf(a) {
  const y = n => (n < 0 ? `${-n} BCE` : `${n}`);
  const b = a && Number.isFinite(a.born) ? a.born : null;
  const d = a && Number.isFinite(a.died) ? a.died : null;
  if (b !== null && d !== null) { return `${y(b)} - ${y(d)}`; }
  if (d !== null) { return `d. ${y(d)}`; }
  return b !== null ? `b. ${y(b)}` : '';
}

export function _resetAuthorsForTests() { sefariaAuthors = null; cached = null; aliasMap = null; profileMap = null; }
