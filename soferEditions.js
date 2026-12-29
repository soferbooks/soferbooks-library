/**
 * Sofer's own editions of Sefaria's books (owner, 2026-12-17/18: Onkelos "Sofer Library, additions in bold" with
 * CAL's credit, Shekalim's English "changed by Sofer" as an option, the other bold Targumim as options).
 *
 * Sefaria's book zips stay as Sefaria serves them. The SoferBooks release brings sofer-editions.zip (packs.js),
 * unpacked into library/_sofer_editions/<Title>/ (made by Sofer's scripts/library_app/sofer_editions.py):
 *
 *     <Title>_versions.json                 {"title", "sha256", "versions": [index entries, each with "files"]}
 *     <section>.<vhash>.<lang>.json          named exactly as Sefaria names a version's section file
 *
 * offline.js adds these versions after Sefaria's own (so no default changes - only offlineOnline's
 * PREFERRED_HEBREW picks one), for the book's index and for each section whose file the edition has, and reads
 * an edition's section file from here. Nothing is copied into the book's own files, so a book updated from
 * Sefaria keeps them.
 */
import * as FileSystem from 'expo-file-system/legacy';
import {uriName} from './storage';

export const EDITIONS_DIR = `${FileSystem.documentDirectory}library/_sofer_editions`;

// (as sofer_editions.py _fs names a book's folder)
export const folderName = title => String(title).replace(/[<>:"/\\|?*]/g,
  c => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

const cache = new Map();  // title -> Promise of [version entries]

export function clearSoferEditions() { cache.clear(); }

const pathIn = (title, name) => `${EDITIONS_DIR}/${uriName(folderName(title))}/${uriName(name)}`;

async function readJSON(path) {
  const info = await FileSystem.getInfoAsync(path);
  if (!info.exists) { return null; }
  return JSON.parse(await FileSystem.readAsStringAsync(path));
}

// The versions a reader can choose from are the "primary" ones (AboutBox.js), and what is not a "source" counts as a
// translation: the release says neither for our Hebrew editions, so ours of Shekalim and the bold Targumim were in no
// list and could not be chosen (owner, 2026-12-29: "why isn't our yerushalmi available").
const asListed = v => (v.language === 'he' ? {...v, isSource: true, isPrimary: true} : v);

/** The book's Sofer editions ([] when none, or none downloaded). */
export function editionsOf(title) {
  if (!title) { return Promise.resolve([]); }
  if (!cache.has(title)) {
    cache.set(title, readJSON(pathIn(title, `${title}_versions.json`))
      .then(doc => (doc && Array.isArray(doc.versions) ? doc.versions.filter(v => v && v.versionTitle && v.language).map(asListed) : []))
      .catch(() => []));
  }
  return cache.get(title);
}

const key = v => `${v.versionTitle}|${v.language}`;
const withoutFiles = ({files, ...v}) => v;  // eslint-disable-line no-unused-vars

/** `versions` with the editions not in it added at the end (their "files" left out). */
export function addVersions(versions, editions) {
  const list = Array.isArray(versions) ? versions : [];
  if (!editions || !editions.length) { return list; }
  const have = new Set(list.map(key));
  const extra = editions.filter(e => !have.has(key(e))).map(withoutFiles);
  return extra.length ? [...list, ...extra] : list;
}

/** The book's index with its Sofer editions among its versions. */
export async function indexWithEditions(index, title) {
  if (!index) { return index; }
  const eds = await editionsOf(title || index.title);
  if (!eds.length) { return index; }
  return {...index, versions: addVersions(index.versions, eds)};
}

/** A section's versions (its metadata's) with the Sofer editions that have a file `<stem>.<vhash>.<lang>.json`. */
export async function sectionVersionsWithEditions(versions, title, stem, fileName) {
  const eds = await editionsOf(title);
  if (!eds.length) { return versions; }
  const here = eds.filter(e => Array.isArray(e.files) && e.files.includes(`${fileName(stem, e.versionTitle, e.language)}.json`));
  return addVersions(versions, here);
}

/** The path of an edition's section file, or null when that version and section is not one of Sofer's here. */
export async function editionSectionPath(title, vtitle, lang, sectionFileName) {
  const eds = await editionsOf(title);
  const ed = eds.find(e => e.versionTitle === vtitle && e.language === lang);
  const name = `${sectionFileName}.json`;
  if (!ed || !Array.isArray(ed.files) || !ed.files.includes(name)) { return null; }
  return pathIn(title, name);
}

export async function readEditionSection(path) {
  return readJSON(path);
}
