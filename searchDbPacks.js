/**
 * The hosted search indexes (searchDb.js): one SQLite file for each shelf of Sefaria's library, made by
 * tools/search-db/build_search_db.py and published as a release of its own ("search-db-<date>"), so the search
 * lines older versions of the app download (packs.js) stay as they are.
 *
 * search-db.json: {format, shards: {id: {name, size, sha256, bytes, books, same}}, packages: {PACKAGE: [ids]}}
 * same: [sha256] of earlier files that find just the same (tools/search-db/compare.py): a phone with one keeps it
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import {safeUnzip, workDir, cleanWork, hasRoom, LOW_SPACE_BYTES} from './storage';
import {releaseTag} from './releaseTags';
import {HOSTED_DIR, hostedShelves, removeHostedShelf, shelfTitles} from './searchDb';

export const SEARCH_DB_TAG = 'search-db-2026-12-23';
export const SEARCH_DB_KEY = 'soferbooksSearchDb';     // {tag, shards: {id: sha256}, library: [every shelf's id]}
const FORMATS = [1, 2];          // (2: a sefer's name once, 2026-12-24. Versions of the app before it read only 1)
const COMPLETE = 'COMPLETE LIBRARY';
const LIBRARY_DIR = `${FileSystem.documentDirectory}library/`;
const REPO = 'soferbooks/soferbooks-library-data';

export const searchDbUrl = () => `https://github.com/${REPO}/releases/download/${releaseTag('search-db', SEARCH_DB_TAG)}`;

export async function loadSearchDbState() {
  try { return JSON.parse(await AsyncStorage.getItem(SEARCH_DB_KEY)) || {}; } catch (e) { return {}; }
}

/** The published list of the shelves, or null (no internet; not published) */
export async function listSearchDb() {
  try {
    const response = await fetch(`${searchDbUrl()}/search-db.json`, {cache: 'no-store'});
    const manifest = response.ok ? await response.json() : null;
    return manifest && FORMATS.includes(manifest.format) && manifest.shards && manifest.packages ? manifest : null;
  } catch (e) {
    return null;
  }
}

/** Whether every shelf of Sefaria's library is on the phone */
export async function hasWholeSearchDb() {
  const {library} = await loadSearchDbState();
  if (!Array.isArray(library) || !library.length) { return false; }
  const have = new Set(await hostedShelves());
  return library.every(id => have.has(id));
}

/** The shelves the chosen packages need */
export function shelvesFor(manifest, selected) {
  const names = selected.includes(COMPLETE) ? [COMPLETE] : selected;
  const out = new Set();
  for (const name of names) { for (const id of manifest.packages[name] || []) { if (manifest.shards[id]) { out.add(id); } } }
  return [...out];
}

/** Delete the search lines an index takes the place of */
async function removeOldLines(titles, everything) {
  for (const title of titles) { await FileSystem.deleteAsync(`${LIBRARY_DIR}${title}_search.txt`, {idempotent: true}).catch(() => {}); }
  if (!everything) { return; }
  let names = [];
  try { names = await FileSystem.readDirectoryAsync(LIBRARY_DIR); } catch (e) { names = []; }
  for (const name of names.filter(n => n.endsWith('_search.idx'))) {
    await FileSystem.deleteAsync(`${LIBRARY_DIR}${name}`, {idempotent: true}).catch(() => {});
  }
}

/**
 * Download the shelves the chosen packages need and the phone has not got (or has older ones of).
 * download(base, asset): packs.js downloadAsset. Returns {downloaded, failed}, or null when the list of them cannot
 * be had (no internet; not published).
 */
export async function syncSearchDb(selected, download) {
  const base = searchDbUrl();
  const manifest = await listSearchDb();
  if (!manifest) { return null; }

  const state = await loadSearchDbState();
  const have = new Set(await hostedShelves());
  const next = {tag: releaseTag('search-db', SEARCH_DB_TAG), shards: {...(state.shards || {})}, library: manifest.packages[COMPLETE] || []};
  const save = () => AsyncStorage.setItem(SEARCH_DB_KEY, JSON.stringify(next)).catch(() => {});
  const downloaded = [];
  const failed = [];
  const wanted = shelvesFor(manifest, selected);
  for (const id of wanted) {
    const asset = manifest.shards[id];
    if (have.has(id) && next.shards[id] && [asset.sha256, ...(asset.same || [])].includes(next.shards[id])) { continue; }
    if (!(await hasRoom((asset.size || 0) + (asset.bytes || 0), LOW_SPACE_BYTES))) { failed.push(asset.name); continue; }
    const file = await download(base, asset);
    if (!file) { failed.push(asset.name); continue; }
    try {
      const dir = await workDir('searchdb');
      await safeUnzip(file, dir);
      await removeHostedShelf(id);
      await FileSystem.makeDirectoryAsync(HOSTED_DIR, {intermediates: true}).catch(() => {});
      await FileSystem.moveAsync({from: `${dir}searchdb/${id}.db`, to: `${HOSTED_DIR}${id}.db`});
      await removeOldLines(await shelfTitles(id), false);      // (reading it also shows that it is whole)
      next.shards[id] = asset.sha256;
      downloaded.push(asset.name);
      await save();
    } catch (e) {
      console.log('searchDbPacks:', id, e && e.message);
      delete next.shards[id];
      await removeHostedShelf(id);
      failed.push(asset.name);
    }
    await FileSystem.deleteAsync(file, {idempotent: true}).catch(() => {});
    await cleanWork('searchdb');
  }
  if (wanted.length && !failed.length) { await removeOldLines([], true); }
  await save();
  return {downloaded, failed};
}
