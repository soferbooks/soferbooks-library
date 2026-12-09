/**
 * Autocomplete without the network: book titles, categories and simple refs from the
 * library's own TOC (Sefaria.toc / booksDict / index, already narrowed by the content
 * filter), in the shape of Sefaria's Name API (/api/name) so AutocompleteList can show
 * either.
 *
 * The Name API is only worth asking when the phone is online; while offline (or right
 * after it failed) the search box uses these results alone, so typing does not fire a
 * failing request per keystroke.
 */
import NetInfo from '@react-native-community/netinfo';

export const NAME_DEBOUNCE_MS = 300;    // wait for a pause in typing before asking the API
export const NAME_RETRY_MS = 30000;     // after a failure, do not ask again for this long
const MAX_COMPLETIONS = 10;
const HEBREW = /[א-ת]/;
const LATIN = /[A-Za-z]/;
const REF_TAIL = /^(\d+[ab]?)((?:[:. ]\d+)*)$/;   // "1", "1:1", "2a", "2a 5", "1.3"

let lastFailure = 0;

export function noteNameApiFailure(now = Date.now()) { lastFailure = now; }
export function noteNameApiSuccess() { lastFailure = 0; }

/** Whether to ask the Name API now: online, and no failure in the last NAME_RETRY_MS. */
export async function shouldCallNameApi(now = Date.now()) {
  if (lastFailure && now - lastFailure < NAME_RETRY_MS) { return false; }
  try {
    const state = await NetInfo.fetch();
    if (state && (state.isConnected === false || state.isInternetReachable === false)) { return false; }
  } catch (e) {
    // unknown: try the API
  }
  return true;
}

function books() {
  const S = global.Sefaria;
  if (!S || !S.booksDict) { return []; }
  return Object.keys(S.booksDict).map(title => {
    let index = null;
    try { index = S.index(title); } catch (e) { index = null; }
    return {title, heTitle: (index && index.heTitle) || null,
      // (its other names - the Sofer Library's "Return to Your Homes" for Shuvu Lachem LeOhaleichem)
      variants: (index && Array.isArray(index.titleVariants)) ? index.titleVariants : [],
      heVariants: (index && Array.isArray(index.heTitleVariants)) ? index.heTitleVariants : []};
  });
}

function categories() {
  const out = [];
  const count = node => (node.contents || []).reduce((n, c) => n + (c && c.contents ? count(c) : 1), 0);
  const walk = (nodes, path) => {
    for (const node of nodes || []) {
      if (!node || !node.contents || !node.category) { continue; }
      const p = path.concat(node.category);
      out.push({title: node.category, heTitle: node.heCategory || null, key: p, books: count(node)});
      walk(node.contents, p);
    }
  };
  try { walk(global.Sefaria && global.Sefaria.toc, []); } catch (e) { /* no TOC */ }
  // (one line per name: an author's shelf under two sections - Rabbi Eliezer Ben-David's, in Jewish
  //  Thought and in Acharonim on Tanakh - is the one with more of his books)
  const best = {};
  for (const c of out) {
    const k = c.title.toLowerCase();
    if (!best[k] || c.books > best[k].books) { best[k] = c; }
  }
  return out.filter(c => best[c.title.toLowerCase()] === c);
}

// (a hyphen or maqaf is a space: "ben david" finds "Ben-David"; a title of respect is not needed:
//  "Rav Ben David" finds "Rabbi Eliezer Ben-David", owner 2026-12-09)
const plain = s => String(s || '').toLowerCase().replace(/[-־_]+/g, ' ').replace(/\s+/g, ' ').trim();
const TITLES = new Set(['rav', 'rabbi', 'r', 'harav', 'hrav', 'rebbe', 'הרב', 'רב', 'רבי', 'ר', "ר'", 'הגאון']);
const words = s => plain(s).split(/[\s,]+/).filter(w => w && !TITLES.has(w));

/** 0: starts with the query, 1: a word starts with it, 2: contains it, 3: its words (titles of
 *  respect left out, two or more) each start a word of it, -1: no match. */
function score(name, q) {
  if (!name) { return -1; }
  const n = plain(name);
  const p = plain(q);
  if (n.startsWith(p)) { return 0; }
  if (n.split(/[\s,]+/).some(w => w.startsWith(p))) { return 1; }
  if (n.includes(p)) { return 2; }
  const want = words(q);
  const have = words(name);
  return want.length >= 2 && want.every(w => have.some(h => h.startsWith(w))) ? 3 : -1;
}

/** "Genesis 1:3" -> the ref parts of a query that starts with a book title, else null. */
function parseRef(query, all) {
  const low = query.toLowerCase();
  let best = null;
  for (const b of all) {
    for (const name of [b.title, b.heTitle]) {
      if (!name) { continue; }
      const n = name.toLowerCase();
      if ((low === n || low.startsWith(`${n} `)) && (!best || n.length > best.name.length)) {
        best = {book: b.title, name: n};
      }
    }
  }
  if (!best) { return null; }
  const rest = query.slice(best.name.length).trim();
  if (!rest) { return {book: best.book, ref: best.book, sections: [], is_book: true}; }
  const m = REF_TAIL.exec(rest);
  if (!m) { return null; }
  const sections = rest.split(/[:. ]/).filter(Boolean);
  return {book: best.book, ref: `${best.book} ${sections.join(':')}`, sections, is_book: false};
}

/** Name API-shaped results for `query`, from the library on the phone. */
export function localNameResults(query) {
  const q = (query || '').trim();
  const isHe = HEBREW.test(q);
  const out = {lang: isHe ? 'he' : 'en', completion_objects: [], completions: [], is_ref: false, offline: true};
  if (!q) { return out; }
  const low = q.toLowerCase();
  const all = books();

  const ref = parseRef(q, all);
  if (ref) {
    Object.assign(out, {
      is_ref: true, ref: ref.ref, book: ref.book, index: ref.book, sections: ref.sections,
      is_book: ref.is_book, is_section: !ref.is_book && ref.sections.length === 1,
      is_segment: !ref.is_book && ref.sections.length > 1,
    });
  }

  const found = [];
  const consider = (item, type) => {
    const names = isHe ? [item.heTitle, ...(item.heVariants || [])] : [item.title, ...(item.variants || [])];
    const s = names.reduce((best, n) => { const x = score(n, low); return x >= 0 && (best < 0 || x < best) ? x : best; }, -1);
    if (s < 0) { return; }
    // (an English query finds a book named in Hebrew by its English names: shown by one of them)
    const english = !isHe && !LATIN.test(item.title) ? (item.variants || []).find(v => LATIN.test(v)) : null;
    found.push({s, len: item.title.length, c: {
      title: isHe && item.heTitle ? item.heTitle : (english || item.title),
      key: item.key || item.title,
      type,
      is_primary: s === 0,
    }});
  };
  all.forEach(b => consider(b, 'ref'));
  categories().forEach(c => consider(c, 'toc'));
  found.sort((a, b) => (a.s - b.s) || (a.len - b.len));
  out.completion_objects = found.slice(0, MAX_COMPLETIONS).map(f => f.c)
    .filter(c => !(out.is_ref && out.is_book && c.key === out.ref));  // shown as the ref already
  out.completions = out.completion_objects.map(c => c.title);
  return out;
}

/**
 * The Name API's results with the books it cannot know - the extra sources' (the Sofer Library's
 * "Shuvu Lachem LeOhaleichem", Otzaria's ...) - from the library on the phone, first. The API's
 * answer replaced the local list, so those books could not be found by title (QA round 14).
 * isOwnBook(title): a book Sefaria's API does not have.
 */
export function withOwnBooks(query, results, isOwnBook) {
  if (!results || !Array.isArray(results.completion_objects) || typeof isOwnBook !== 'function') { return results; }
  const local = localNameResults(query);
  const keys = new Set(results.completion_objects.map(c => c.key));
  // (and the shelves on the phone the API does not name - the Sofer Library's "Rabbi Eliezer
  //  Ben-David": shown while typing, then gone when the API answered, owner 2026-12-09)
  const titles = new Set(results.completion_objects.map(c => plain(c.title)));
  const own = local.completion_objects.filter(c => (c.type === 'ref' ? isOwnBook(c.key) && !keys.has(c.key)
    : c.type === 'toc' && !titles.has(plain(c.title))));
  // (a ref in one of these books - "Shuvu Lachem LeOhaleichem 3" - the API does not know either; nor
  //  the book's whole title, which the local list gives as the ref and not as a line of its own: the
  //  book dropped out of the list once its title was typed in full - QA round 16, "Chashukei
  //  Chemed on Berakhot")
  const ownRef = local.is_ref && isOwnBook(local.book) && !(results.is_ref && results.book === local.book);
  if (!own.length && !ownRef) { return results; }
  const completion_objects = own.concat(results.completion_objects);
  const out = {...results, completion_objects, completions: completion_objects.map(c => c.title)};
  if (ownRef) {
    Object.assign(out, {
      is_ref: true, ref: local.ref, book: local.book, index: local.index, sections: local.sections,
      is_book: local.is_book, is_section: local.is_section, is_segment: local.is_segment,
    });
  }
  return out;
}

/**
 * The shelf the search box's whole query names, or null: its name (or its Hebrew name) as typed,
 * or - two or more words, titles of respect left out - the one shelf whose name has them all
 * ("Rav Ben David": Rabbi Eliezer Ben-David's). Search opens it rather than searching the texts
 * for its name (owner 2026-12-09: "it is a regular search and his books are nowhere to be found").
 */
export function shelfForQuery(query) {
  const q = plain(query);
  if (!q) { return null; }
  const all = categories();
  const exact = all.find(c => plain(c.title) === q || plain(c.heTitle) === q);
  if (exact) { return exact.key; }
  const want = words(query);
  if (want.length < 2) { return null; }
  const has = name => { const have = words(name); return !!name && want.every(w => have.includes(w)); };
  const hits = all.filter(c => has(c.title) || has(c.heTitle));
  return hits.length === 1 ? hits[0].key : null;
}
