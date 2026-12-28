/**
 * The words of the main text each comment explains, in bold like its dibbur hamaschil (owner, 2026-12-06), as
 * Sofer worked them out and stored them (reader/storedQuoteBold.js): here is the text a comment is on, which the
 * stored entry must have been made from. Where nothing stored fits (none for the comment, another edition of the
 * text, the file not on the phone yet) the comment is shown with no quote bold; its dibbur stays bold.
 *
 * The app does not work any out itself (owner, 2026-12-27; its port of Sofer's quote_bold.py, which fell behind
 * with each change there, was here until then): new rules come with Sofer's next stored bold (packs.js).
 */
import * as stored from './storedQuoteBold';

export const BACK_TANACH = 2;      // pesukim before its own that a comment on Tanach is compared with too

/* ---- the main text the reader has now ---- */

const _sections = new Map();   // section ref -> {data: [segments], prev: section ref | null, tanach}
const _baseCache = new Map();  // anchor ref -> {used: [[section ref, its entry]], base}

/**
 * The reader's loaded passages: sectionArray[i] ("Genesis 1", "Berakhot 2a") and data[i] (its segments,
 * each {he, segmentNumber}); tanach: the book is Tanach (its categories start with "Tanakh"). Called
 * whenever the reader renders; cheap (keeps references).
 */
export const registerSections = (sectionArray, data, { tanach = false } = {}) => {
  if (!Array.isArray(sectionArray) || !Array.isArray(data)) { return; }
  sectionArray.forEach((ref, i) => {
    const segs = Array.isArray(data[i]) ? data[i] : null;
    if (typeof ref !== 'string' || !segs) { return; }
    const old = _sections.get(ref);
    const prev = i > 0 && typeof sectionArray[i - 1] === 'string' ? sectionArray[i - 1] : (old ? old.prev : null);
    if (!old || old.data !== segs || old.prev !== prev || old.tanach !== !!tanach) {
      _sections.set(ref, { data: segs, prev, tanach: !!tanach });
    }
  });
};

const segIndex = (segs, number) => {
  const byNumber = segs.findIndex(s => s && Number(s.segmentNumber) === number);
  return byNumber >= 0 ? byNumber : number - 1;
};
const nextSection = sec => {
  for (const [ref, entry] of _sections) { if (entry.prev === sec) { return [ref, entry]; } }
  return null;
};

/**
 * The text a comment on `anchorRef` is compared with (Sofer's apply): its own passage and the next -
 * on Tanach also the BACK_TANACH pesukim before it (from the chapter before too); never the rest of the
 * amud (owner, 2026-12-07). {htmls: the passages, in order}; null when it is not loaded.
 */
export const baseFor = anchorRef => {
  if (typeof anchorRef !== 'string') { return null; }
  const first = anchorRef.split('-')[0].trim();
  // (made again when any passage it was made from is new: a library update, the chapter before loaded)
  const cached = _baseCache.get(first);
  if (cached && cached.used.every(([sec, entry]) => _sections.get(sec) === entry)
      && cached.nextSec === (nextSection(cached.sec) || [null])[0]) { return cached.base; }
  const colon = first.lastIndexOf(':');
  if (colon < 0) { return null; }
  const sec = first.slice(0, colon);
  const number = parseInt(first.slice(colon + 1), 10);
  const entry = _sections.get(sec);
  if (!entry || !Number.isFinite(number)) { return null; }
  const he = s => (s && typeof s.he === 'string' ? s.he : '');
  const used = [[sec, entry]];
  const i = segIndex(entry.data, number);
  if (i < 0 || i >= entry.data.length) { return null; }
  const back = entry.tanach ? BACK_TANACH : 0;
  const prevEntry = entry.prev ? _sections.get(entry.prev) : null;
  if (i - back < 0 && prevEntry) { used.push([entry.prev, prevEntry]); }
  const before = (i - back < 0 && prevEntry ? prevEntry.data.slice(i - back) : []).concat(entry.data.slice(Math.max(0, i - back), i)).map(he);
  const nxt = nextSection(sec);
  let after = entry.data.slice(i + 1, i + 2).map(he);
  if (!after.length && nxt) { used.push(nxt); after = nxt[1].data.slice(0, 1).map(he); }
  // (what a stored entry's guard is made from - reader/storedQuoteBold.js)
  const base = { htmls: [...before, he(entry.data[i]), ...after] };
  _baseCache.set(first, { used, base, sec, nextSec: nxt ? nxt[0] : null });
  if (_baseCache.size > 400) { _baseCache.delete(_baseCache.keys().next().value); }
  return base;
};

/* ---- a supercommentary (Siftei Chakhamim on Rashi): what it explains of its commentary ---- */
// (Sofer's apply_notes: the commentary's comments on the note's own passage, then the next. Loaded when first needed; the panel is drawn again when they come.)

const _noteBases = new Map();   // parent title|anchor -> {htmls} | null while loading
const _baseListeners = new Set();
let _sources = null;

/** How the catalogue and the texts are read: {indexOf(title), titleForRef(ref), loadComments(ref) ->
 *  Promise of [html]} - the app's own unless a test gives others */
export const setNoteSources = sources => { _sources = sources; _noteBases.clear(); _parents.clear(); };
const sources = () => {
  if (!_sources) {
    const Sefaria = require('../sefaria').default;
    const { loadText } = require('../offlineOnline');
    _sources = {
      indexOf: t => Sefaria.index(t),
      titleForRef: r => Sefaria.textTitleForRef(r),
      loadComments: ref => loadText(ref, false, null, true, true).then(({ result }) => {
        const he = result && result.he;
        return (Array.isArray(he) ? he.flat(Infinity) : [he]).filter(s => typeof s === 'string');
      }),
    };
  }
  return _sources;
};

/** Drawn again when a supercommentary's commentary has come: fn() */
export const subscribeQuoteBases = fn => { _baseListeners.add(fn); return () => _baseListeners.delete(fn); };

const baseTitles = entry => ((entry && entry.base_text_titles) || []).map(b => (typeof b === 'string' ? b : b && b.en)).filter(Boolean);

/** The commentary on `anchorTitle` that the book `noteTitle` is written on (Siftei Chakhamim: Rashi on
 *  Genesis); null for a book on the text itself */
const _parents = new Map();
export const parentCommentary = (noteTitle, anchorTitle) => {
  const pk = `${noteTitle}|${anchorTitle}`;
  if (_parents.has(pk)) { return _parents.get(pk); }
  const { indexOf } = sources();
  const bases = baseTitles(indexOf(noteTitle));
  const parent = !anchorTitle || bases.includes(anchorTitle) ? null
    : bases.find(b => b.endsWith(` on ${anchorTitle}`) || baseTitles(indexOf(b)).includes(anchorTitle)) || null;
  // (kept only once the catalogue knows the book: it may not be loaded at the first look)
  if (indexOf(noteTitle)) { _parents.set(pk, parent); }
  return parent;
};

/** A note's base: {htmls} of its commentary's comments on `anchorRef` and the passage after it;
 *  null while they load; undefined when `noteRef` is not on a commentary of the text */
export const noteBaseFor = (noteRef, anchorRef) => {
  if (typeof noteRef !== 'string' || typeof anchorRef !== 'string') { return undefined; }
  const first = anchorRef.split('-')[0].trim();
  const colon = first.lastIndexOf(':');
  if (colon < 0) { return undefined; }
  const { titleForRef, loadComments } = sources();
  const anchorTitle = titleForRef(first);
  const parent = anchorTitle && first.startsWith(anchorTitle) ? parentCommentary(titleForRef(noteRef), anchorTitle) : null;
  if (!parent) { return undefined; }
  const nk = `${parent}|${first}`;
  if (_noteBases.has(nk)) { return _noteBases.get(nk); }
  _noteBases.set(nk, null);
  if (_noteBases.size > 400) { _noteBases.delete(_noteBases.keys().next().value); }
  const n = parseInt(first.slice(colon + 1), 10);
  const refs = [first, `${first.slice(0, colon)}:${n + 1}`].map(r => parent + r.slice(anchorTitle.length));
  Promise.all(refs.map(r => Promise.resolve().then(() => loadComments(r)).catch(() => [])))
    .then(([mine, nxt]) => {
      const strs = l => (l || []).filter(h => typeof h === 'string');
      _noteBases.set(nk, { htmls: [...strs(mine), ...strs(nxt)] });
      _baseListeners.forEach(fn => fn());
    });
  return null;
};

/** Sofer's own result for this comment on this text (reader/storedQuoteBold.js): `html` with its stretches
 *  bold, or null when there is none that fits. rawHtml: the comment as the
 *  book has it (before the app's changes), which the stored guard was made from. */
let _stored = new WeakMap();   // base -> Map(sourceRef|raw|html -> html | null)
const storedBold = (html, rawHtml, base, sourceRef) => {
  if (!sourceRef || typeof rawHtml !== 'string' || !base || !base.htmls) { return null; }
  let cache = _stored.get(base);
  if (!cache) { cache = new Map(); _stored.set(base, cache); }
  const ck = `${stored.storedGeneration()}\u0001${sourceRef}\u0001${rawHtml}\u0001${html}`;
  if (cache.has(ck)) { return cache.get(ck); }
  let title = null;
  try { title = sources().titleForRef(sourceRef); } catch (e) { title = null; }
  const value = stored.storedValue(title, sourceRef);
  if (value === undefined) { return null; }   // (its file is being read: drawn again when it is)
  const stretches = value ? stored.stretchesFor(value, stored.guardOf(rawHtml, base.htmls)) : null;
  const got = stretches ? stored.applyStretches(html, stretches) : null;
  if (cache.size > 500) { cache.delete(cache.keys().next().value); }
  cache.set(ck, got);
  return got;
};
// (a commentary's stored bold read from the phone: the comments shown are drawn again)
stored.subscribeStoredQuoteBold(() => _baseListeners.forEach(fn => fn()));

/** A comment on `anchorRef` with the words it explains in bold, as Sofer stored them; as it is when nothing stored
 *  fits it. sourceRef: the comment's own ref - a supercommentary's note is compared with its commentary.
 *  rawHtml: the comment as the book has it, which the stored result was made from. */
export const withQuotesBold = (html, anchorRef, sourceRef = null, rawHtml = null) => {
  if (!sourceRef || typeof html !== 'string') { return html; }
  const note = noteBaseFor(sourceRef, anchorRef);   // (null while its commentary loads)
  const kept = storedBold(html, rawHtml, note !== undefined ? note : baseFor(anchorRef), sourceRef);
  return kept !== null ? kept : html;
};

export const _resetQuoteBoldForTests = () => {
  _sections.clear(); _baseCache.clear(); _noteBases.clear(); _parents.clear();
  _sources = null; _stored = new WeakMap(); stored.clearStoredQuoteBold();
};
