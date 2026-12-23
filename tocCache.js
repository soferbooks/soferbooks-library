'use strict';

/**
 * The library's finished list of books, kept from one start to the next.
 *
 * At every start the app read Sefaria's list (toc.json, 4 MB), added the other libraries' books to it and took
 * out what the content filter hides: 85% of the time it took to open (measured 2026-12-23). The finished list is
 * kept in a file, under a key of everything it was made from - this version of the app, Sefaria's list, the
 * libraries turned on and their catalogues, the books downloaded, the filter's settings. The same key: it is
 * read as it is. Anything changed: it is made again as before, and kept again.
 */
import * as FileSystem from 'expo-file-system/legacy';
import VersionNumber from 'react-native-version-number';

const FORMAT = 1;       // (raise it when what is kept changes)
export const SAVE_AFTER_MS = 8000;
// (in a folder of its own: the loose .json files at the top are deleted at every start)
const DIR = () => `${FileSystem.documentDirectory}tocCache/`;
const DATA = () => `${DIR()}toc.json`;
const KEY = () => `${DIR()}key.txt`;

const stamp = async path => {
  try {
    const i = await FileSystem.getInfoAsync(path);
    return i && i.exists ? `${i.size}@${i.modificationTime}` : '-';
  } catch (e) { return '?'; }
};

/** What the list is made from, in one line. files: every file it reads; settings: every setting */
export async function tocKey(files, settings) {
  const stamps = await Promise.all(files.map(stamp));
  return JSON.stringify([FORMAT, VersionNumber.appVersion, VersionNumber.buildVersion, stamps, settings]);
}

/** The finished list kept under this key, or null */
export async function readToc(key) {
  try {
    if (!FileSystem.documentDirectory || key.includes('"?"')) { return null; }
    if (await FileSystem.readAsStringAsync(KEY()) !== key) { return null; }
    const kept = JSON.parse(await FileSystem.readAsStringAsync(DATA()));
    return kept && Array.isArray(kept.toc) && kept.toc.length ? kept : null;
  } catch (e) { return null; }
}

let waiting = null;
/**
 * Keep the finished list, once the app has settled. keyNow() -> the key at that moment: when it is no longer the
 * one the list was made under, it is not kept (whatever changed makes the list again itself).
 */
export function saveTocSoon(key, value, keyNow, after = SAVE_AFTER_MS) {
  if (waiting) { clearTimeout(waiting); waiting = null; }
  if (!FileSystem.documentDirectory) { return; }
  waiting = setTimeout(() => { waiting = null; saveToc(key, value, keyNow); }, after);
}

export async function saveToc(key, value, keyNow) {
  try {
    if (await keyNow() !== key) { return false; }
    await FileSystem.makeDirectoryAsync(DIR(), { intermediates: true }).catch(() => {});
    await FileSystem.deleteAsync(KEY(), { idempotent: true });     // (a write cut short leaves no key)
    await FileSystem.writeAsStringAsync(DATA(), JSON.stringify(value));
    await FileSystem.writeAsStringAsync(KEY(), key);
    return true;
  } catch (e) {
    console.log('the list of books could not be kept', e);
    return false;
  }
}

