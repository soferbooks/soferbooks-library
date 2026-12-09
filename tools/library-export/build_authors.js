/**
 * search/authors.json: Sefaria's authors and their books, for the search box's "books by this author"
 * (owner, 2026-12-09, after Rav Ben David's shelf: "what about other authors?"). A book's authors are
 * in its index (schemas/<Title>.json "authors": [{en, he, slug}]), which the phone has only for the
 * books it downloaded; this is all of them, read from Sefaria's export (read-only).
 *
 *   node tools\library-export\build_authors.js [<sefaria-export folder>]
 *
 * Format: {"v": 1, "authors": [[slug, en, he, [book titles]], ...]} (by slug).
 */
const fs = require('fs');
const path = require('path');

const root = process.argv[2] || path.join(process.env.SOFER_LIBRARY || 'C:\\Users\\morde\\SoferShared\\library', 'sefaria-export');
const dir = path.join(root, 'schemas');
const authors = {};
for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.json')).sort()) {
  let d;
  try { d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { continue; }
  if (!d || !d.title || !Array.isArray(d.authors)) { continue; }
  for (const a of d.authors) {
    if (!a || typeof a !== 'object' || !a.slug || !(a.en || a.he)) { continue; }
    const e = authors[a.slug] || (authors[a.slug] = [a.slug, a.en || '', a.he || '', []]);
    if (!e[3].includes(d.title)) { e[3].push(d.title); }
  }
}
const list = Object.values(authors).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const out = path.join(__dirname, '..', '..', 'search', 'authors.json');
fs.writeFileSync(out, `${JSON.stringify({v: 1, authors: list})}\n`);
console.log(`${list.length} authors, ${list.reduce((n, a) => n + a[3].length, 0)} books -> ${out}`);
