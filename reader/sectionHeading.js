// A section's heading without the parts it shares with the section before it (owner, 2026-12-14:
// "I would want it not to say chapter one by every heading within the chapter" - Shuvu Lachem
// LeOhaleichem's sections were headed "פרק א - ..., שובו לכם לאהליכם", "פרק א - ..., הנסיון הגדול" ...).
// The first section of a chapter, and the first one read, keep the whole heading.
//
// The parts come from the book's schema (its nodes' keys, as the refs name them), not from the
// commas of the heading: a Hebrew title may have a comma of its own.

const keysOf = (ref, title) => {
  const s = String(ref || '');
  if (!title || !s.startsWith(title)) { return null; }
  const rest = s.slice(title.length).replace(/^,\s*/, '');
  if (!rest) { return []; }
  return rest.split(/,\s*/);
};

// (a node is named in a ref by its key - "S10" in an extra book - or by its English title in Sefaria's)
const nodeFor = (nodes, part) => (nodes || []).find(n => n && (n.key === part || n.title === part || n.enTitle === part
  || (Array.isArray(n.titles) && n.titles.some(t => t && t.lang === 'en' && t.text === part))));

const heTitleOf = n => n.heTitle || ((n.titles || []).find(t => t && t.lang === 'he' && t.primary) || {}).text || '';
const enTitleOf = n => ((n.titles || []).find(t => t && t.lang === 'en' && t.primary) || {}).text || n.enTitle || n.title || '';

/**
 * The beginning to take off this section's heading: its chapters' names, when the section before
 * it (prevRef) is in the same chapters ('' when nothing is shared, or the schema does not say).
 */
export function sharedHeadingPrefix(index, title, ref, prevRef, hebrew) {
  const schema = index && index.schema;
  if (!schema || !Array.isArray(schema.nodes) || !prevRef) { return ''; }
  const cur = keysOf(ref, title);
  const prev = keysOf(prevRef, title);
  if (!cur || !prev || cur.length < 2) { return ''; }
  const names = [];
  let nodes = schema.nodes;
  // (the last part is the section itself: never taken off)
  for (let i = 0; i < cur.length - 1 && i < prev.length - 1 && cur[i] === prev[i]; i++) {
    const node = nodeFor(nodes, cur[i]);
    if (!node) { break; }
    const name = hebrew ? heTitleOf(node) : enTitleOf(node);
    if (!name) { break; }
    names.push(name);
    nodes = node.nodes;
  }
  return names.length ? `${names.join(', ')}, ` : '';
}

/** The heading (already without the book's name) without what it shares with the section before */
export function headingAfter(heading, index, title, ref, prevRef, hebrew) {
  const prefix = sharedHeadingPrefix(index, title, ref, prevRef, hebrew);
  const h = String(heading || '');
  return prefix && h.startsWith(prefix) && h.length > prefix.length ? h.slice(prefix.length) : h;
}
