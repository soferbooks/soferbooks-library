'use strict';

/**
 * The sections kept in memory (Sefaria._jsonSectionData), limited by what they weigh and not only by how
 * many they are: Genesis 1 alone has 12,701 links, some 2 MB, where most sections are a few KB, and the
 * 32-bit tablet was killed by Android for the memory it used. The ones not used for longest go first;
 * a section let go is read from its book again when it is next opened.
 */
import { isLowMemoryAndroid } from './lowMemory';

export const MAX_ENTRIES = 400;
export const MAX_WEIGHT = isLowMemoryAndroid ? 12e6 : 60e6;
const KEEP_NEWEST = 12;       // (what is being put together now is never let go)
const LINK_WEIGHT = 300;      // a link: its two refs, category, and the object itself

const textWeight = x => (typeof x === 'string' ? x.length * 2
  : Array.isArray(x) ? x.reduce((n, y) => n + textWeight(y), 16) : 0);
const linksWeight = links => (Array.isArray(links)
  ? links.reduce((n, l) => n + (Array.isArray(l) ? l.length * LINK_WEIGHT : 0), 0) : 0);

/** About how many bytes a kept value takes (a section, a version's text, a file's sections) */
export function weigh(value) {
  if (!value || typeof value !== 'object') { return 50; }
  if (Array.isArray(value)) {
    // [section's metadata, its file's name], or a version's text
    return value.length === 2 && value[0] && typeof value[0] === 'object' && !Array.isArray(value[0])
      ? weigh(value[0]) : textWeight(value) + 50;
  }
  if (Array.isArray(value.content)) {
    return value.content.reduce((n, seg) => n + 100 + textWeight(seg && seg.he) + textWeight(seg && seg.text)
      + (Array.isArray(seg && seg.links) ? seg.links.length * LINK_WEIGHT : 0), 500);
  }
  return 500 + linksWeight(value.links);
}

const books = new WeakMap();    // the cache object -> {weights: Map(key -> weight), total}
const bookOf = cache => {
  if (!books.has(cache)) { books.set(cache, { weights: new Map(), total: 0 }); }
  return books.get(cache);
};

/** Keep `value` under `key`; `weight` when it is known (0: it is part of a value already kept) */
export function keepSection(cache, key, value, weight = weigh(value)) {
  if (!cache || !key) { return; }
  const book = bookOf(cache);
  book.total += weight - (book.weights.get(key) || 0);
  book.weights.delete(key);
  book.weights.set(key, weight);
  cache[key] = value;
  if (book.weights.size <= MAX_ENTRIES && book.total <= MAX_WEIGHT) { return; }
  // (some more than needed, so that this does not run for every section)
  const goalSize = MAX_ENTRIES * 0.75, goalWeight = MAX_WEIGHT * 0.75;
  for (const k of [...book.weights.keys()].slice(0, -KEEP_NEWEST)) {
    if (book.weights.size <= goalSize && book.total <= goalWeight) { break; }
    if (k.endsWith('|fileOrder') || k.endsWith('|fullyUnzipped')) { continue; }
    book.total -= book.weights.get(k);
    book.weights.delete(k);
    delete cache[k];
  }
}

/** The value kept under `key`, now the last used */
export function keptSection(cache, key) {
  const value = cache && key ? cache[key] : undefined;
  if (value !== undefined) {
    const { weights } = bookOf(cache);
    if (weights.has(key)) { const w = weights.get(key); weights.delete(key); weights.set(key, w); }
  }
  return value;
}

/** (tests) */
export const keptWeight = cache => bookOf(cache).total;
