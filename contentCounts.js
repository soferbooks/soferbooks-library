// A book's chapters for its table of contents, when its index does not list them (owner, 2026-12-08:
// Kitzur Hadar Zekenim "does not load chapters on toc"). The contents page lists a part's chapters from
// its content_counts, which Sefaria's server adds to an index it sends; the indexes on the phone - the
// books downloaded, Sefaria's and the other libraries' - often have none (none of 60 books in parts,
// Hadar Zekenim's included, in a sample of 150), so offline such a book showed its parts with nothing
// in them. They are worked out here from the book's own section files, as offline.js has them.

const META = '.metadata.json';

/** The book's parts that need their chapters ({node, path}): numbered parts of two levels or more */
export function partsWithoutCounts(schema, title) {
  const out = [];
  const walk = (node, path) => {
    if (!node) { return; }
    if (Array.isArray(node.nodes)) {
      for (const child of node.nodes) {
        walk(child, child.default ? path : `${path}, ${child.title || child.key}`);
      }
      return;
    }
    const numbered = (node.nodeType === 'JaggedArrayNode' || node.nodeType === undefined) && typeof node.depth === 'number';
    if (numbered && node.depth >= 2 && !node.content_counts) { out.push({node, path}); }
  };
  walk(schema, title);
  return out;
}

export const needsCounts = (schema, title) => partsWithoutCounts(schema, title).length > 0;

/** "15" -> 14, "2a" -> 2 (Talmud), "3c" -> 10 (Folio); null when it is not one */
export function addressIndex(part, addressType) {
  const s = String(part || '').trim();
  if (addressType === 'Talmud') {
    const m = /^(\d+)([ab])$/.exec(s);
    return m ? (parseInt(m[1], 10) - 1) * 2 + (m[2] === 'b' ? 1 : 0) : null;
  }
  if (addressType === 'Folio') {
    const m = /^(\d+)([a-d])$/.exec(s);
    return m ? (parseInt(m[1], 10) - 1) * 4 + 'abcd'.indexOf(m[2]) : null;
  }
  if (!/^\d+$/.test(s)) { return null; }
  const n = parseInt(s, 10);
  return n >= 1 ? n - 1 : null;
}

/** A section file's name -> its ref ("X, Genesis 15.metadata.json" -> "X, Genesis 15"); null for another file */
export function sectionStemOf(name, title) {
  if (typeof name !== 'string' || !name.endsWith(META)) { return null; }
  // ("X 3" - a book of one part - or "X, Part 3"; not "X Extra, Part 3", another book)
  const rest = name.slice(title.length);
  if (!name.startsWith(title) || !(/^ \d/.test(rest) || rest.startsWith(', '))) { return null; }
  return name.slice(0, -META.length);
}

/**
 * The schema with each part's content_counts made from `refs`, the refs of the book's sections ("X,
 * Genesis 15:3"): one for each section there is, nested as the part's levels are (to the last but one,
 * the passages themselves not counted). Pure; the schema given is not changed. Parts with counts of
 * their own, and refs of no part, are left as they are.
 */
export function withCountsFromRefs(schema, title, refs) {
  const copy = JSON.parse(JSON.stringify(schema));
  // (the longest name first: "X, Part 2" before "X, Part")
  const parts = partsWithoutCounts(copy, title).sort((a, b) => b.path.length - a.path.length);
  if (!parts.length) { return copy; }
  const counts = new Map(parts.map(p => [p, []]));
  for (const ref of refs || []) {
    const part = parts.find(p => String(ref).startsWith(`${p.path} `));
    if (!part) { continue; }
    const types = part.node.addressTypes || [];
    const levels = Math.max(1, part.node.depth - 1);
    const address = String(ref).slice(part.path.length + 1).split(':').slice(0, levels);
    const at = address.map((a, k) => addressIndex(a, types[k]));
    if (!at.length || at.some(i => i === null)) { continue; }
    let list = counts.get(part);
    for (let k = 0; k < at.length - 1; k++) {
      if (!Array.isArray(list[at[k]])) { list[at[k]] = []; }
      list = list[at[k]];
    }
    const last = at[at.length - 1];
    list[last] = typeof list[last] === 'number' ? list[last] + 1 : 1;
  }
  const filled = list => Array.from(list, x => (Array.isArray(x) ? filled(x) : (x || 0)));
  for (const [part, list] of counts.entries()) {
    if (list.length) { part.node.content_counts = filled(list); }
  }
  return copy;
}
