'use strict';
/**
 * A passage read online, as a downloaded book has it: Sefaria's footnotes and page overlays taken out, the
 * commentaries' marks (<i data-commentator>) kept - the open commentary's numbers are drawn at them
 * (reader/noteNumbers.js). Sefaria's own `stripItags` takes all of them out, so the app no longer asks for
 * it for the text being read.
 */
const PIECE = /<[^>]*>|[^<]+|</g;

const withoutFootnotes = html => {
  if (typeof html !== 'string' || !/footnote|data-overlay/.test(html)) { return html; }
  let out = '';
  let name = null;     // the element being taken out
  let depth = 0;
  for (const piece of html.match(PIECE) || []) {
    const tag = (/^<(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(piece) || []);
    if (name) {
      if (tag[2] && tag[2].toLowerCase() === name && !/\/>$/.test(piece)) { depth += tag[1] ? -1 : 1; }
      if (!depth) { name = null; }
      continue;
    }
    if (tag[2] && !tag[1]) {
      const el = tag[2].toLowerCase();
      if ((el === 'i' && (/class\s*=\s*["'][^"']*\bfootnote\b/.test(piece) || /\sdata-overlay\s*=/.test(piece)))
        || (el === 'sup' && /class\s*=\s*["'][^"']*\bfootnote-marker\b/.test(piece))) {
        if (!/\/>$/.test(piece)) { name = el; depth = 1; }
        continue;
      }
    }
    out += piece;
  }
  return name ? html : out;   // (an element never closed: the passage as it came, not cut short)
};

/** The text API's `text`/`he`: a string, or lists of them */
export const onlineText = text => (Array.isArray(text) ? text.map(onlineText) : withoutFootnotes(text));
