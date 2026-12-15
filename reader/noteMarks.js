'use strict';
/**
 * The open commentary's numbers for the reader's rows and the panel: reader/noteNumbers.js (marks the
 * text has) and reader/glossPlace.js (the Bach and Gilyon HaShas on the Gemara, placed by their words,
 * once their texts have loaded), one way for the phone's rows, the Mac's page and the panel.
 */
import { useEffect, useState } from 'react';
import { loadCommentText } from './InlineCommentary';
import { editionOffsets, noteLabels, noteTags, pairNotes, withNoteNumbers } from './noteNumbers';
import { insertAfterWords, isPrintedGloss, placeGloss, readGloss } from './glossPlace';
import { key, tokens } from '../extras/wordmatch';

const _sources = new Map();
/** A commentary as the marks are matched to it; the same object for the same commentary */
export const noteSourceOf = (collectiveTitle, textTitle = null, heTitle = null) => {
  if (!collectiveTitle && !textTitle) { return null; }
  const id = `${collectiveTitle || ''}|${textTitle || ''}|${heTitle || ''}`;
  if (!_sources.has(id)) { _sources.set(id, { id, collectiveTitle, textTitle, heTitle }); }
  return _sources.get(id);
};

const encode = n => Sefaria.hebrew.encodeHebrewNumeral(n);

/** The passage's links that are the open commentary's comments: their refs, in order */
export const noteRefs = (links, source) => {
  if (!source) { return []; }
  const names = [source.collectiveTitle, source.textTitle].filter(Boolean);
  return [...new Set((links || [])
    .filter(l => l && l.sourceRef && (names.includes(l.collectiveTitle) || names.includes(l.textTitle)))
    .map(l => l.sourceRef))];
};

const _offsets = new WeakMap();
/** How many of an edition's notes the section has before this passage (0 for other commentaries) */
export const noteOffset = (section, source, rowIndex) => {
  if (!source || !Array.isArray(section)) { return 0; }
  let by = _offsets.get(section);
  if (!by || by.length !== section.length) { by = { length: section.length, sources: {} }; _offsets.set(section, by); }
  if (!(source.id in by.sources)) { by.sources[source.id] = editionOffsets(section, source); }
  return (by.sources[source.id] && by.sources[source.id][rowIndex]) || 0;
};

/* ---------- the glosses placed by their words ---------- */

const _glosses = new Map();      // ref -> the gloss read (null: not on the Gemara's own words), undefined: not loaded
const _loading = new Set();
const _listeners = new Set();
let _version = 0;
const GLOSS_LIMIT = 3000;

const loadGlosses = refs => {
  const want = refs.filter(r => !_glosses.has(r) && !_loading.has(r));
  if (!want.length) { return; }
  want.forEach(r => _loading.add(r));
  Promise.all(want.map(r => loadCommentText(r).then(t => [r, t && t.heRawHtml ? readGloss(t.heRawHtml) : null]).catch(() => [r, null])))
    .then(got => {
      if (_glosses.size > GLOSS_LIMIT) { _glosses.clear(); }
      got.forEach(([r, g]) => { _glosses.set(r, g); _loading.delete(r); });
      _version++;
      _listeners.forEach(fn => fn(_version));
    });
};

/** Changes when glosses have loaded: their rows are drawn again. `on`: only where they are wanted */
export const useGlossVersion = on => {
  const [v, setV] = useState(_version);
  useEffect(() => {
    if (!on) { return undefined; }
    setV(_version);
    _listeners.add(setV);
    return () => { _listeners.delete(setV); };
  }, [on]);
  return on ? v : 0;
};

const withGlosses = (html, refs) => {
  const marks = [];
  let keys = null;
  refs.forEach(ref => {
    const gloss = _glosses.get(ref);
    if (!gloss) { return; }
    keys = keys || tokens(html).map(key);
    const word = placeGloss(gloss, keys);
    if (word >= 0) {
      marks.push({ word, html: `<sup class="noteNumber" data-ref="${ref.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${gloss.label || '*'}</sup>` });
    }
  });
  return insertAfterWords(html, marks);
};

export const needsGlosses = source => isPrintedGloss(source);

/** A passage's text with the open commentary's numbers drawn in it */
export const markPassage = (html, { source, links = null, offset = 0, hebrew = true }) => {
  if (!source || typeof html !== 'string' || !html) { return html; }
  if (hebrew && isPrintedGloss(source) && !noteTags(html, source).length) {
    const refs = noteRefs(links, source);
    loadGlosses(refs);
    return withGlosses(html, refs);
  }
  return withNoteNumbers(html, source, { offset, hebrew, encode });
};

/** The number beside each of the passage's comments: {ref: text | [texts]} */
export const passageLabels = ({ row, links, source, offset = 0, hebrew = true, passageRef = null }) => {
  if (!source || !row) { return {}; }
  const html = noteTags(row.he, source).length ? row.he : row.text;
  return noteLabels(html, source, noteRefs(links, source), { offset, hebrew, encode, passageRef });
};

/** The comment a tapped number belongs to: `mark` is {note: its index} or {ref} (a gloss'); null if unknown */
export const refOfMark = ({ row, links, source, passageRef }, mark) => {
  if (mark.ref) { return mark.ref; }
  if (!source || !row) { return null; }
  const html = noteTags(row.he, source).length ? row.he : row.text;
  const tags = noteTags(html, source);
  const refs = noteRefs(links, source);
  if (refs.length === 1) { return refs[0]; }
  const pairs = pairNotes(refs, tags, passageRef);
  return refs.find(r => pairs[r] === mark.note) || null;
};

/** Does the note open with its own number already - "(1)", "א." (R' Hartman's)? Then it is not put twice */
export const opensWithNumber = (text, label) => {
  const own = /^\s*(?:[([]\s*([^\s()[\].]{1,6})\s*[)\]]|([^\s()[\].]{1,6})\.(?=\s))/.exec(String(text).replace(/<[^>]*>/g, ''));
  return !!own && (own[1] || own[2]) === label;
};

/** The number put at a comment's opening: "א " ; an edition's notes of one paragraph, each with its own */
export const labelHtml = text => `<span class="noteLabel">${text}</span> `;
export const withLabel = (html, label, parts = null) => {
  if (!label || typeof html !== 'string' || !html || opensWithNumber(html, labelText(label))) { return html; }
  if (!Array.isArray(label)) { return labelHtml(label) + html; }
  if (label.length > 1 && parts && parts.length === label.length) {
    // (each its own block: a number tapped in the text goes to it - TextList.js, MacTextList.js)
    return parts.map((p, i) => `<div class="notePart" data-part="${i}">${labelHtml(label[i])}${p}</div>`).join('');
  }
  return labelHtml(labelText(label)) + html;
};
export const labelText = label => (!Array.isArray(label) ? label
  : (label.length > 1 ? `${label[0]}\u2013${label[label.length - 1]}` : label[0]));
