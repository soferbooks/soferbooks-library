/**
 * How the search box compares a name with what was typed (search/localAutocomplete.js, search/authors.js).
 */
// (a hyphen or maqaf is a space: "ben david" finds "Ben-David"; a title of respect is not needed:
//  "Rav Ben David" finds "Rabbi Eliezer Ben-David", owner 2026-12-09)
// (and a quote mark is nothing: "רמבם" finds רמב"ם)
export const plain = s => String(s || '').toLowerCase().replace(/["'`׳״‘’“”]/g, '').replace(/[-־_]+/g, ' ').replace(/\s+/g, ' ').trim();
export const TITLES = new Set(['rav', 'rabbi', 'r', 'harav', 'hrav', 'rebbe', 'הרב', 'רב', 'רבי', 'ר', "ר'", 'הגאון']);
// (a name's parts: "Moses ben Maimon (Rambam)" has the word "rambam")
const PARTS = /[\s,;()[\]]+/;
export const words = s => plain(s).split(PARTS).filter(w => w && !TITLES.has(w));

/** 0: starts with the query, 1: a word starts with it, 2: contains it, 3: its words (titles of
 *  respect left out, two or more) each start a word of it, -1: no match. */
export function score(name, q) {
  if (!name) { return -1; }
  const n = plain(name);
  const p = plain(q);
  if (n.startsWith(p)) { return 0; }
  if (n.split(PARTS).some(w => w.startsWith(p))) { return 1; }
  if (n.includes(p)) { return 2; }
  const want = words(q);
  const have = words(name);
  return want.length >= 2 && want.every(w => have.some(h => h.startsWith(w))) ? 3 : -1;
}

