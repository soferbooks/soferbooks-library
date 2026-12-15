/**
 * The library's order: as it comes (alphabetical, or the library's own), or chronological (owner, 2026-12-15: "can
 * there be an option for it to be chronological (like we have for the site)"). By the year each sefer's author was
 * born: search/bookYears.json, made by tools/library-export/build_book_years.py with the site's own rule; the other
 * libraries' sefarim by their authors' years (search/authors.js). What has no year comes last, as it was.
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'libraryOrder.v1';
const CORE = new Set(['Tanakh', 'Mishnah', 'Bavli', 'Yerushalmi', 'Tosefta']);

let years = null;
function tableOfYears() {
  if (!years) {
    years = new Map();
    for (const [y, names] of Object.entries(require('./search/bookYears.json'))) { for (const n of names) { years.set(n, Number(y)); } }
  }
  return years;
}
let extra = { of: null, map: new Map() };
function yearOfExtra(title) {
  let list = [];
  try { list = require('./search/authors').allAuthors(); } catch (e) { list = []; }
  if (extra.of !== list) {
    const map = new Map();
    for (const a of list) {
      const [b, d] = [parseInt(a.born, 10), parseInt(a.died, 10)];
      const y = Number.isFinite(b) ? b : Number.isFinite(d) ? d - 70 : null;
      if (y !== null) { for (const t of a.books) { if (!(map.get(t) <= y)) { map.set(t, y); } } }
    }
    extra = { of: list, map };
  }
  return extra.map.has(title) ? extra.map.get(title) : null;
}

/** An entry of the library's contents -> its year; -Infinity for Tanach, Mishnah, Gemara themselves; null: not known */
export function yearOfItem(item) {
  if (item.category) {
    // (a shelf of commentaries stands after what it explains)
    if (item.category === 'Commentary') { return Infinity; }
    return (item.contents || []).reduce((least, i) => { const y = yearOfItem(i); return y !== null && y !== Infinity && (least === null || y < least) ? y : least; }, null);
  }
  if (CORE.has(item.corpus)) { return -Infinity; }
  const table = tableOfYears();
  for (const n of [item.title, item.collectiveTitle]) { if (n && table.has(n)) { return table.get(n); } }
  return yearOfExtra(item.title);
}

/** In the order of their years; those of one year, and those with none, stay as they were */
export const chronological = items => items.map((item, i) => ({ item, i, y: yearOfItem(item) }))
  .map(x => ({ ...x, y: x.y === null ? Infinity : x.y, known: x.y !== null }))
  .sort((a, b) => (a.y === b.y ? (b.known - a.known) || (a.i - b.i) : a.y < b.y ? -1 : 1)).map(x => x.item);

/** Whether a list has two years or more: else there is nothing to put in order */
export const hasOrder = items => new Set(items.map(yearOfItem).filter(Number.isFinite)).size > 1;

let chrono = false;
let loaded = null;
const listeners = new Set();
const tell = () => listeners.forEach(fn => fn(chrono));
export const loadOrder = () => { loaded = loaded || AsyncStorage.getItem(KEY).then(v => { chrono = v === 'chronological'; tell(); }).catch(() => {}); return loaded; };
export const setChronological = on => { chrono = on; loaded = Promise.resolve(); AsyncStorage.setItem(KEY, on ? 'chronological' : 'usual').catch(() => {}); tell(); };

/** Whether the library is shown in chronological order: one choice for the library and the tracker's chooser */
export function useChronological() {
  const [on, setOn] = useState(chrono);
  useEffect(() => { listeners.add(setOn); setOn(chrono); loadOrder(); return () => { listeners.delete(setOn); }; }, []);
  return on;
}
