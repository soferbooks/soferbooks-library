/**
 * "Order a printed copy": a link to the sefer's page on soferbooks.com, shown only for books
 * Sofer can sell.
 *
 * How the app knows: soferbooks.com's public library search (GET /api/library/search?q=...,
 * the one the site's own "New book" search uses) lists only books a customer can order -
 * Sofer's catalog.orderable: a Hebrew edition whose licence allows selling, and not on
 * not_offered.py. So a book is sellable when the search for its title finds it. Sofer's
 * catalogue uses Sefaria's titles; a book Sofer splits (Ben Ish Hai into its Derashos and
 * Halachos, the Tur into its four parts) is found by the name it answers to ("matched"); an
 * extra source's book (Dicta, Otzaria, Wikisource) by its Hebrew name.
 *
 * A book Sofer has in parts: the part being read is the one ordered; no link where none is known (the
 * book's contents opened without reading it). (2026-12-15: the first part found was taken, and the site
 * lists Even HaEzer first, so the link from any part of the Tur opened Even HaEzer.)
 *
 * The site is asked once about a book, and its answer kept on the phone (AsyncStorage) with no time limit
 * (owner, 2026-12-15: "no need to check that often. App can just check new books"). A new version of the
 * app asks afresh, so a book Sofer has added or withdrawn since is right after an update. Offline or on
 * any error nothing is kept: the link is not shown, and the book is asked about again the next time.
 *
 * The extension (Sefaria Customizer, tools/print_list.mjs) uses pickMatch from here and normTitle from
 * extras/tree.js: tell its chat before either moves or changes.
 *
 * The link: https://soferbooks.com/?tab=new&book=<Sofer's title> opens the site's book editor
 * with that sefer chosen (web/src/components/HomeTabs.tsx in Sofer).
 */
import {useEffect, useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import VersionNumber from 'react-native-version-number';
import {normTitle} from './extras/tree';

export const SOFER_SITE = 'https://soferbooks.com';
const CACHE_KEY = 'soferPrintable:v4';   // {app: the app's version that asked, books: {title: answer}}

/** The site's address that opens its book editor on this sefer */
export const orderUrl = soferTitle => `${SOFER_SITE}/?tab=new&book=${encodeURIComponent(soferTitle)}`;

const low = s => String(s || '').trim().toLowerCase();

const usable = results => (results || []).filter(r => r && r.title && !r.shnayim_mikra);

/** The parts Sofer split this book into, of the site's results: ["Tur, Even HaEzer", "Tur, Orach Chayim" ...] */
export const partsOf = (results, title) => {
  const t = low(title);
  return t ? usable(results).map(r => r.title).filter(p => low(p).startsWith(`${t}, `)) : [];
};

/**
 * Which of the site's search results is this book (pure; tested). Returns Sofer's title or null.
 * In order: the same title; a result that answered to this title (a book Sofer splits or
 * renamed); the same Hebrew name; the first of the parts Sofer split it into (which says only that it is
 * sold: the part to order is partFor's).
 */
export function pickMatch(results, title, heTitle) {
  const list = usable(results);
  const t = low(title);
  const he = heTitle ? normTitle(heTitle) : '';
  const found = list.find(r => low(r.title) === t)
    || list.find(r => t && low(r.matched) === t)
    || (he && list.find(r => normTitle(r.he_title) === he));
  return found ? found.title : (partsOf(list, title)[0] || null);
}

/** What to order (pure): the book, or of a book in parts the one `ref` is in (null when it is in none) */
export function partFor(answer, ref) {
  if (!answer || !answer.sofer) { return null; }
  if (!answer.parts) { return answer.sofer; }
  const r = low(ref);
  return answer.parts.find(p => r === low(p) || r.startsWith(`${low(p)} `) || r.startsWith(`${low(p)},`)) || null;
}

/** The site's results as an answer: {sofer: title | null, parts: [...] when the book is sold in parts} */
const answerOf = (results, title, heTitle) => {
  const sofer = pickMatch(results, title, heTitle);
  const parts = partsOf(results, title);
  return sofer && parts.includes(sofer) ? {sofer, parts} : {sofer};
};

async function searchSite(q) {
  const res = await fetch(`${SOFER_SITE}/api/library/search?q=${encodeURIComponent(q)}&limit=10`,
    {headers: {Accept: 'application/json'}});
  if (!res.ok) { throw new Error(`soferbooks.com search: ${res.status}`); }
  return ((await res.json()) || {}).results || [];
}

/** What the site has of this book (answerOf; sofer null when not sold). Throws when the site can't be reached. */
export async function lookUp(title, heTitle) {
  let found = answerOf(await searchSite(title), title, heTitle);
  if (!found.sofer && heTitle && normTitle(heTitle) !== normTitle(title)) {
    found = answerOf(await searchSite(heTitle), title, heTitle);
  }
  return found;
}

const appVersion = () => VersionNumber.appVersion || '';

let memory = null;   // {title: answer}
async function cache() {
  if (memory) { return memory; }
  let kept = null;
  try { kept = JSON.parse(await AsyncStorage.getItem(CACHE_KEY)); } catch (e) { /* asked again */ }
  if (!memory) { memory = (kept && kept.app === appVersion() && kept.books) || {}; }   // (two may have been reading)
  ['v1', 'v2', 'v3'].forEach(v => AsyncStorage.removeItem(`soferPrintable:${v}`).catch(() => {}));   // (earlier builds' answers)
  return memory;
}

const pending = {};
/** lookUp, asked once and kept on the phone. null: unknown (offline). */
export async function printable(title, heTitle) {
  if (!title) { return null; }
  const books = await cache();
  if (books[title]) { return books[title]; }
  if (!pending[title]) {
    pending[title] = lookUp(title, heTitle).then(async found => {
      books[title] = found;
      try { await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({app: appVersion(), books})); } catch (e) { /* kept in memory */ }
      return found;
    }).catch(() => null).finally(() => { delete pending[title]; });
  }
  return pending[title];
}

/** For tests: forget what was kept in memory */
export const _reset = () => { memory = null; };

/** Sofer's title for the book, or for its part that `ref` is in (once known), or null */
export function usePrintableTitle(title, heTitle, ref) {
  const [answer, setAnswer] = useState(null);
  useEffect(() => {
    let live = true;
    setAnswer(null);
    if (title) {
      printable(title, heTitle).then(a => { if (live) { setAnswer(a); } }).catch(() => {});
    }
    return () => { live = false; };
  }, [title, heTitle]);
  return partFor(answer, ref);
}
