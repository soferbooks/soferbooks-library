'use strict';

/**
 * Footnotes in a passage, shown as a number to tap (owner, 2026-12-02: Pinot HaMerkavah's 437
 * translator's notes). A note comes as Sefaria writes one:
 *
 *   <sup class="footnote-marker">3</sup><i class="footnote">the note, with <em>its</em> tags</i>
 *
 * (Sofer's own editions add data-sofer-note="3": build_sofer_library.with_note_markers). The note's
 * text is taken out of the passage, the number is left as a link the reader taps ("sofer-note:<n>",
 * caught by TextSegment before it is opened as a ref), and the open notes are shown under the passage.
 * A note with no number before it gets one (its place among the passage's notes). Pure; tested in
 * __tests__/footnotes.test.js.
 */

export const NOTE_SCHEME = 'sofer-note:';

const MARKER = /<sup\b[^>]*\bclass\s*=\s*["'][^"']*\bfootnote-marker\b[^"']*["'][^>]*>([\s\S]*?)<\/sup>\s*$/i;
const NOTE_OPEN = /<i\b[^>]*\bclass\s*=\s*["'][^"']*\bfootnote\b[^"']*["'][^>]*>/gi;
const I_TAG = /<(\/?)i\b[^>]*>/gi;

const stripTags = s => String(s || '').replace(/<[^>]*>/g, '').trim();

/** The end of the <i> opened just before `from` (its matching </i>, nested <i> counted) -> [start, end] of the close, or null */
function closeOf(html, from) {
  I_TAG.lastIndex = from;
  let depth = 1;
  for (let m = I_TAG.exec(html); m; m = I_TAG.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) { return [m.index, m.index + m[0].length]; }
  }
  return null;
}

/** Whether the passage has notes (cheap: before any work) */
export const hasFootnotes = html => typeof html === 'string' && /class\s*=\s*["'][^"']*\bfootnote\b/i.test(html);

/**
 * The passage without its notes' text, each number a link to tap -> {html, notes: [{id, label, html}]}.
 * id: the note's place in the passage (0, 1 ...), label: its number as printed.
 */
export function splitFootnotes(html) {
  if (!hasFootnotes(html)) { return {html, notes: []}; }
  const notes = [];
  let out = '';
  let at = 0;
  NOTE_OPEN.lastIndex = 0;
  for (let m = NOTE_OPEN.exec(html); m; m = NOTE_OPEN.exec(html)) {
    const close = closeOf(html, m.index + m[0].length);
    if (!close) { break; }                                   // (an unclosed note: the rest left as it is)
    let before = html.slice(at, m.index);
    const marker = before.match(MARKER);
    let label = marker ? stripTags(marker[1]) : '';
    if (marker) { before = before.slice(0, marker.index); }
    const id = notes.length;
    if (!label) { label = String(id + 1); }
    notes.push({id, label, html: html.slice(m.index + m[0].length, close[0]).trim()});
    out += `${before}<sup class="footnote-marker"><a href="${NOTE_SCHEME}${id}">${label}</a></sup>`;
    at = close[1];
    NOTE_OPEN.lastIndex = close[1];
  }
  out += html.slice(at);
  return {html: out, notes};
}

/** The note a tapped link names ("sofer-note:2" -> 2), or null */
export function noteOfUrl(url) {
  const m = typeof url === 'string' && url.match(/^sofer-note:(\d+)$/);
  return m ? Number(m[1]) : null;
}

/** The open notes as HTML shown under the passage (each its number, then its text) */
export function openNotesHtml(notes, open) {
  const shown = (notes || []).filter(n => open && open.has(n.id));
  if (!shown.length) { return ''; }
  return shown.map(n => `<div class="footnote-text"><b>${n.label}</b> ${n.html}</div>`).join('');
}
