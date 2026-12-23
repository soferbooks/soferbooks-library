/**
 * The Sofer Library (ספריית סופר) as an extra source: the books only Sofer has.
 *
 * Owner's decision (2026-11-11): SoferBooks hosts ONLY the books the app cannot get from
 * their own source (every other book still comes from its source's server): the books Sofer
 * splits out of a Sefaria book (Ben Ish Hai's Derashos and Halachos, the Tur and its
 * commentaries in parts, Shaar HaBitachon), the Ben-Yehuda collections, Rabbi Eliezer
 * Ben-David's sefarim, Sofer's combined editions, and the like - and two Wikisource books
 * Sofer makes into other books than the site's page, which extras/wikisource.js does not
 * convert (kind "wikisource", 2026-11-12): Megillat Antiochus in Rabbi Menashe Zelicha's
 * edition with its Targum ("(מהדורת הרב מנשה זליכה)" in its Hebrew name, so it stays beside
 * Sefaria's "מגילת אנטיוכוס"), and Chashukei Chemed on each masechta, by amud ("... 2a").
 *
 * Where it comes from: one GitHub Release of github.com/soferbooks/soferbooks-library-data,
 * made by Sofer's scripts/library_app/build_sofer_library.py:
 *   catalogue  <release>/sofer-library-catalog.json   each book: title, heTitle, kind, its shelf
 *              (Sofer's catalog.shelf_of), licences, file, size, sha256, md5, firstSection, and
 *              the editors' notes book that comes with it (companions)
 *   one book   <release>/<file>   the book's schema-7 files, zipped (export_v7.py: Sofer's
 *              corrections in, only editions whose licence allows giving them out)
 * The books come ready made, so nothing is converted: they are unzipped, their editions marked
 * as this library's (librarySource: "Report an error" goes to SoferBooks) and put in the library
 * as every extra book is (extras/index.js: convert). Their own connections (the links in their
 * sections' metadata: each piece of Chashukei Chemed on its Gemara line) are kept with the other
 * extra books' (linksOf, extras/links.js), so they show on the other end too - under the Gemara's
 * passage, in its Commentary and "Under each passage".
 */
import {releaseTag} from '../releaseTags';
import * as FileSystem from 'expo-file-system/legacy';
import {safeUnzip as unzip, WORK_DIR, uriName} from '../storage';
import {withRetry, mapLimit, CONCURRENCY} from '../downloadPool';
import md5 from 'md5';
import {withFileNames} from '../reader/sectionOrder';
import {safe, Node} from './tree';

export const ID = 'sofer_library';
export const REPO = 'soferbooks/soferbooks-library-data';
// THE ONE LINE a new release of the Sofer Library changes (made with --latest=false: the
// repository's "latest" release is the Sefaria search packs' one, packs.js)
export const RELEASE_TAG = 'sofer-library-2026-11-17';
export const RELEASE_URL = `https://github.com/${REPO}/releases/download/${RELEASE_TAG}`;
export const CATALOG_NAME = 'sofer-library-catalog.json';
export const CATALOG_URL = `${RELEASE_URL}/${CATALOG_NAME}`;
// (the release named by the nightly manifest when newer - releaseTags.js; this one built in)
export const releaseUrl = () => `https://github.com/${REPO}/releases/download/${releaseTag('sofer-library', RELEASE_TAG)}`;
export const catalogUrl = () => `${releaseUrl()}/${CATALOG_NAME}`;
export const CATALOG_FORMAT = 1;
export const HOME_URL = `https://github.com/${REPO}`;
// (a book of an older release is downloaded again as an update when its sha256 changes; this
//  only when what the phone does with the files changes)
export const CONVERTER_VERSION = 1;

const SEPARATED_TUR = /^(?:Tur|Beit Yosef|Bach|Darkhei Moshe|Drisha|Prisha), (?:Orach Chayim|Yoreh De'ah|Even HaEzer|Choshen Mishpat)$/i;
const SEPARATED_SPLIT = /^(?:Ben Ish Hai (?:Drashot|Halachot)|Shaar HaBitachon|.*, Gate of Trust)$/i;

/** One book of the catalogue as a catalogue entry (null: not usable) */
export function entryFor(b) {
  if (!b || !b.title || !b.heTitle || !b.file || !Array.isArray(b.categories) || !b.categories.length) { return null; }
  if (b.kind === 'combined' || b.kind === 'split' || /\(Combined editions\)$/i.test(b.title) || /\(מהדורות משולבות\)$/.test(b.heTitle)) {
    return null;
  }
  if (SEPARATED_TUR.test(b.title) || SEPARATED_SPLIT.test(b.title)) {
    return null;
  }
  // (the book's files name it by its title: a title the library would change cannot be used)
  if (safe(b.title) !== b.title) { return null; }
  const entry = {
    source: ID,
    id: b.title,
    hash: b.sha256 || null,
    title: b.title,
    heTitle: b.heTitle,
    categories: b.categories,
    heCategories: b.heCategories || [],
    kind: b.kind || 'sofer',
    license: (b.license || []).join(' / '),
    file: b.file,
    size: b.size || 0,
    md5: b.md5 || null,
    firstSection: b.firstSection || b.title,
  };
  if (b.dependence) { entry.dependence = b.dependence; }
  // (a book with SoferBooks' own editions - its translation with notes, its checked Hebrew: Pinot
  //  HaMerkavah, Moreh BeEtzba, Sefer HaHiggayon, owner 2026-12-02 - is shown instead of the other
  //  sources' copies of it, Sefaria's too: extras/catalog.js chooseBooks)
  if (b.preferred === true) {
    entry.preferred = true;
    const replaces = Array.isArray(b.replaces) ? b.replaces.filter(n => typeof n === 'string' && n) : [];
    if (replaces.length) { entry.replaces = replaces; }
  }
  // (an edition's notes its licence asks to keep with it: Pninim's notice, extras/pninim.js)
  if (typeof b.versionNotesInHebrew === 'string' && b.versionNotesInHebrew) { entry.versionNotesInHebrew = b.versionNotesInHebrew; }
  if (b.base_text_titles) { entry.base_text_titles = b.base_text_titles; }
  // (a book numbered otherwise than Sefaria's copy - the Tur by se'if: Sefaria's links into it are dropped,
  //  its own stand instead - extras/links.js withExtraLinks)
  // (read from an old print by OCR: shown with a "Beta" label - reader/BetaNote.js)
  if (b.beta === true) { entry.beta = true; }
  if (b.ownLinksOnly === true) { entry.ownLinksOnly = true; }
  // (what the book is about, shown under its name in the library's lists - when the catalogue has it)
  for (const k of ['enShortDesc', 'heShortDesc']) {
    if (typeof b[k] === 'string' && b[k].trim()) { entry[k] = b[k].trim(); }
  }
  // its English name (English interfaces show it) and its other names (a title search finds the
  // book by them: "Return to Your Homes" -> Shuvu Lachem LeOhaleichem, whose English edition it is)
  if (typeof b.enTitle === 'string' && b.enTitle) { entry.enTitle = b.enTitle; }
  const names = list => (Array.isArray(list) ? list.filter(n => typeof n === 'string' && n) : []);
  if (names(b.titleVariants).length) { entry.titleVariants = names(b.titleVariants); }
  if (names(b.heTitleVariants).length) { entry.heTitleVariants = names(b.heTitleVariants); }
  // the zips of earlier releases whose text is this one's (only the sections' metadata changed:
  // prev/next, names, Hebrew refs - which the reader works out itself): a phone that has one is
  // not sent the book again (extras/index.js booksToUpdate)
  if (names(b.sameTextAs).length) { entry.sameTextAs = names(b.sameTextAs); }
  const companions = (b.companions || []).map(entryFor).filter(Boolean);
  if (companions.length) { entry.companions = companions; }
  return entry;
}

let lastBundle = null;

/**
 * SoferBooks' own editions that the app adds to the Sofer Library itself (owner, 2026-11-20: "our
 * siddur with shva na and all", the default Sephardi siddur): one file in Sefaria's JSON format each,
 * on the app's own release, converted on the phone (toTree). `replaces`: Sefaria's copy, which this
 * one is used instead of (extras/catalog.js: the library, links and refs open ours).
 */
export const APP_BOOKS_URL = `https://github.com/${REPO}/releases/download/sofer-app-books-2026-11-22`;
export const APP_BOOKS = [{
  source: ID,
  id: 'app:siddur-edot-hamizrach',
  kind: 'sefaria-json',
  hash: '251eee3182f4af2705c8f0287afcf667',
  md5: '251eee3182f4af2705c8f0287afcf667',
  title: 'Siddur Edot HaMizrach (SoferBooks)',
  enTitle: 'Siddur Edot HaMizrach',
  heTitle: 'סידור נוסח עדות המזרח',
  categories: ['Liturgy', 'Siddur'],
  heCategories: ['סדר התפילה', 'סידור'],
  license: 'CC-BY-SA',
  file: 'siddur-edot-hamizrach-sofer.zip',
  url: `${APP_BOOKS_URL}/siddur-edot-hamizrach-sofer.zip`,
  size: 1092983,
  versionTitle: 'SoferBooks (Shaliehsaboo edition, Wikisource)',
  versionSource: 'https://he.wikisource.org/wiki/סידור_(מהדורת_מרדכי_שליח_ציבור)',
  preferred: true,
  replaces: ['Siddur Edot HaMizrach', 'סידור עדות המזרח'],
  firstSection: 'Siddur Edot HaMizrach (SoferBooks), S1',
}];
export const SIDDUR_TITLE = APP_BOOKS[0].title;

/** sofer-library-catalog.json -> the catalogue's entries (and the app's own editions) */
export function parseCatalog(text) {
  const catalog = typeof text === 'string' ? JSON.parse(text) : text;
  if (!catalog || catalog.format !== CATALOG_FORMAT || !Array.isArray(catalog.books)) {
    throw new Error('sofer library: not a catalogue this app reads');
  }
  lastBundle = catalog.bundle && catalog.bundle.file ? catalog.bundle : null;
  // betaBooks: SoferBooks' own OCR editions, in a list of their own so that an app from before the "Beta" label
  // (1.0.4 and earlier, which reads only `books`) never shows one without it (owner, 2026-12-19)
  const beta = (Array.isArray(catalog.betaBooks) ? catalog.betaBooks : []).map(b => entryFor({...b, beta: true}));
  const books = catalog.books.map(entryFor).concat(beta).filter(Boolean);
  const have = new Set(books.map(b => b.title));
  return books.concat(APP_BOOKS.filter(b => !have.has(b.title)).map(b => ({...b})));
}

/** An app edition's file: downloaded, checked, unzipped -> {json} (Sefaria's format) */
async function appBookDoc(entry, job) {
  const dir = `${WORK_DIR}extras/`;
  const base = `${dir}app-${md5(entry.id)}`;
  await FileSystem.makeDirectoryAsync(dir, {intermediates: true}).catch(() => {});
  try {
    const res = await withRetry(async () => {
      if (job) { job.check(); }
      const r = await download(entry.url, `${base}.zip`, job, null);
      if (r.status >= 500) { throw new Error(`sofer library: HTTP ${r.status} for ${entry.url}`); }
      return r;
    }, {shouldRetry: e => !(job && job.cancelled) && !(e && e.name === 'DownloadCancelledError')});
    if (res.status < 200 || res.status >= 300) { throw new Error(`sofer library: HTTP ${res.status} for ${entry.url}`); }
    if (entry.md5) {
      const info = await FileSystem.getInfoAsync(`${base}.zip`, {md5: true});
      if (info && info.md5 && info.md5 !== entry.md5) { throw new Error(`sofer library: ${entry.title} did not arrive whole`); }
    }
    await FileSystem.makeDirectoryAsync(`${base}/`, {intermediates: true}).catch(() => {});
    await unzip(`${base}.zip`, `${base}/`);
    return {json: JSON.parse(await FileSystem.readAsStringAsync(`${base}/book.json`))};
  } finally {
    await FileSystem.deleteAsync(`${base}.zip`, {idempotent: true}).catch(() => {});
    await FileSystem.deleteAsync(`${base}/`, {idempotent: true}).catch(() => {});
  }
}

/**
 * A book in Sefaria's JSON format ({schema, text}) as the library's tree: each part of its schema
 * (a heading, or a section of paragraphs: the siddur's tefillot) in order -> [tree, author].
 */
export function sefariaJsonTree(json) {
  const root = new Node('');
  const heOf = n => (n.heTitle || ((n.titles || []).find(t => t.lang === 'he' && t.primary) || (n.titles || []).find(t => t.lang === 'he') || {}).text || n.key);
  const add = (parent, node, text) => {
    const here = parent.addChild(heOf(node));
    if (Array.isArray(node.nodes) && node.nodes.length) {
      for (const child of node.nodes) { add(here, child, text && typeof text === 'object' ? text[child.key] : null); }
      return;
    }
    const flat = x => (Array.isArray(x) ? x.flatMap(flat) : (typeof x === 'string' && x.trim() ? [x] : []));
    flat(text).forEach(p => here.addPara(p));
  };
  for (const node of (json && json.schema && json.schema.nodes) || []) { add(root, node, json.text && json.text[node.key]); }
  return [root, ''];
}

/**
 * The contents a book in Sefaria's JSON format gives itself ("sofer_contents": the siddur's parts as
 * Wikisource has them, each prayer in its part and the headings inside it - owner, 2026-11-22: "It
 * should have main and sub categories like it has in wiki") as the index's own structure, which the
 * book's contents page shows in place of its one long list (ReaderTextTableOfContents: alts). The
 * sections stay as they are, so every ref stays the same. refs: the book's sections' refs, in order
 * (bookFiles). -> {alts, default_struct, exclude_structs} or null.
 */
export function soferContentsExtras(json, tree, refs) {
  const parts = json && json.sofer_contents;
  if (!Array.isArray(parts) || !parts.length || !tree) { return null; }
  // (the schema's sections, each its ref: an empty one has none - bookFiles leaves it out)
  const refOf = [];
  let k = 0;
  for (const c of tree.children) { refOf.push(c.empty() ? null : refs[k++] || null); }
  const link = (he, ref) => ({nodeType: 'ArrayMapNode', title: he, heTitle: he, wholeRef: ref, depth: 0});
  const nodes = parts.map(p => {
    const secs = (p.secs || []).map(s => {
      const ref = refOf[s.i];
      if (!ref) { return null; }
      const subs = (s.subs || []).filter(([he, n]) => he && n >= 1);
      if (!subs.length) { return link(s.he, ref); }
      // (the prayer from its start, then its headings: each opens at its own paragraph)
      return {
        title: s.he, heTitle: s.he,
        nodes: [link(s.he, ref), ...subs.map(([he, n]) => link(he, n > 1 ? `${ref} ${n}` : ref))],
      };
    }).filter(Boolean);
    return secs.length ? {title: p.he, heTitle: p.he, nodes: secs} : null;
  }).filter(Boolean);
  if (!nodes.length) { return null; }
  return {alts: {Contents: {nodes}}, default_struct: 'Contents', exclude_structs: ['schema']};
}

export async function hostedBundle(fetchFn = (...a) => fetch(...a)) {
  if (lastBundle) { return lastBundle; }
  try {
    const res = await fetchFn(catalogUrl());
    if (!res || !res.ok) { return null; }
    parseCatalog(await res.json());
    return lastBundle;
  } catch (e) {
    return null;
  }
}

export const _resetBundleCache = () => { lastBundle = null; };

export const fileUrl = file => `${releaseUrl()}/${encodeURIComponent(file)}`;
export const bookUrl = entry => fileUrl(entry.file);

/** The zip at url saved at path; share(0..1) as it comes; stopped by job's Cancel */
async function download(url, path, job, share) {
  if (!FileSystem.createDownloadResumable) { return FileSystem.downloadAsync(url, path); }
  const transfer = FileSystem.createDownloadResumable(url, path, {}, p => {
    if (share && p.totalBytesExpectedToWrite > 0) { share(Math.min(1, p.totalBytesWritten / p.totalBytesExpectedToWrite)); }
  });
  if (job) { job.onCancel(() => { transfer.cancelAsync().catch(() => {}); }); }
  const res = await transfer.downloadAsync();
  if (job) { job.check(); }
  if (!res) { throw new Error(`sofer library: the download of ${url} stopped`); }
  return res;
}

export async function readZipFiles(zipPath, title, expectedMd5 = null) {
  if (expectedMd5) {
    const info = await FileSystem.getInfoAsync(zipPath, {md5: true});
    if (info && info.md5 && info.md5 !== expectedMd5) { throw new Error(`sofer library: ${title} did not arrive whole`); }
  }
  const filesDir = `${WORK_DIR}extras/sofer-${md5(`${zipPath}|${title}`)}/`;
  await FileSystem.makeDirectoryAsync(filesDir, {intermediates: true}).catch(() => {});
  try {
    await unzip(zipPath, filesDir);
    const files = {};
    for (const name of (await FileSystem.readDirectoryAsync(filesDir)).filter(n => n.endsWith('.json'))) {
      files[name] = JSON.parse(await FileSystem.readAsStringAsync(`${filesDir}${uriName(name)}`));
    }
    if (!files[`${title}_index.json`]) { throw new Error(`sofer library: ${title} has no index`); }
    return files;
  } finally {
    await FileSystem.deleteAsync(filesDir, {idempotent: true}).catch(() => {});
  }
}

export async function downloadBundleArchive(url, expectedMd5 = null, {isCancelled = () => false} = {}) {
  const dir = `${WORK_DIR}extras/`;
  const base = `${dir}bundle-${md5(url)}`;
  const zipPath = `${base}.zip`;
  const outDir = `${base}/`;
  await FileSystem.makeDirectoryAsync(dir, {intermediates: true}).catch(() => {});
  await FileSystem.deleteAsync(outDir, {idempotent: true}).catch(() => {});
  try {
    const res = await withRetry(async () => {
      if (isCancelled()) { throw new Error('cancelled'); }
      const r = await download(url, zipPath, null, null);
      if (r.status >= 500) { throw new Error(`bundle: HTTP ${r.status} for ${url}`); }
      return r;
    }, {shouldRetry: e => !isCancelled()});
    if (res.status < 200 || res.status >= 300) { throw new Error(`bundle: HTTP ${res.status} for ${url}`); }
    if (expectedMd5) {
      const info = await FileSystem.getInfoAsync(zipPath, {md5: true});
      if (info && info.md5 && info.md5 !== expectedMd5) { throw new Error(`bundle ${url} did not arrive whole`); }
    }
    await FileSystem.makeDirectoryAsync(outDir, {intermediates: true}).catch(() => {});
    await unzip(zipPath, outDir);
    return {
      dir: outDir,
      cleanup: () => FileSystem.deleteAsync(outDir, {idempotent: true}).catch(() => {}),
    };
  } finally {
    await FileSystem.deleteAsync(zipPath, {idempotent: true}).catch(() => {});
  }
}

export async function fetchBundleDocs(entries, {onBook, isCancelled = () => false, bundleOf = hostedBundle, urlOf = fileUrl} = {}) {
  // (bundleOf, urlOf: another library hosted alike - extras/pninim.js)
  const bundle = await bundleOf();
  if (!bundle || !bundle.file || !entries.length) { return false; }
  let unpacked;
  try {
    unpacked = await downloadBundleArchive(urlOf(bundle.file), bundle.md5 || null, {isCancelled});
  } catch (e) {
    console.log('sofer library: bundle fallback to per-book downloads:', e && e.message);
    return false;
  }
  try {
    for (const entry of entries) {
      if (isCancelled()) { break; }
      try {
        const mainFiles = await readZipFiles(`${unpacked.dir}${entry.file}`, entry.title, entry.md5 || null);
        const companions = [];
        for (const c of entry.companions || []) {
          companions.push({entry: c, files: await readZipFiles(`${unpacked.dir}${c.file}`, c.title, c.md5 || null)});
        }
        await onBook(entry, {book: {entry, files: mainFiles}, companions});
      } catch (e) {
        console.log('sofer library: bundle entry skipped for', entry.title, e && e.message);
      }
    }
    return true;
  } finally {
    await unpacked.cleanup();
  }
}

/**
 * One book's zip: downloaded, checked (md5), unzipped and read -> {file name: its JSON}.
 * entry: {title, file, md5}; url: where it is (this release's, or another's: extras/wikisource.js)
 */
export async function bookZipFiles(entry, {job = null, share = null, url = bookUrl(entry)} = {}) {
  const dir = `${WORK_DIR}extras/`;   // (not the cache folder, which Android empties when space runs low)
  const base = `${dir}sofer-${md5(entry.file)}`;
  const zipPath = `${base}.zip`;
  await FileSystem.makeDirectoryAsync(dir, {intermediates: true}).catch(() => {});
  try {
    // (a dropped connection or a server error is tried again; a missing file or a cancel is not)
    const res = await withRetry(async () => {
      if (job) { job.check(); }
      const r = await download(url, zipPath, job, share);
      if (r.status >= 500) { throw new Error(`sofer library: HTTP ${r.status} for ${url}`); }
      return r;
    }, {shouldRetry: e => !(job && job.cancelled) && !(e && e.name === 'DownloadCancelledError')});
    if (res.status < 200 || res.status >= 300) { throw new Error(`sofer library: HTTP ${res.status} for ${url}`); }
    if (share) { share(1); }
    return await readZipFiles(zipPath, entry.title, entry.md5 || null);
  } finally {
    await FileSystem.deleteAsync(zipPath, {idempotent: true}).catch(() => {});
  }
}

/**
 * The book and the books that come with it (its editors' notes), several zips at once
 * (downloadPool.js), each a share of the whole by size
 */
export async function fetchBook(entry, job = null, urlOf = bookUrl) {
  if (entry.kind === 'sefaria-json') { return appBookDoc(entry, job); }
  const all = [entry, ...(entry.companions || [])];
  const total = all.reduce((n, e) => n + (e.size || 1), 0);
  const got = all.map(() => 0);
  if (job) { job.progress(0, 100, 'percent'); }
  const out = await mapLimit(all, CONCURRENCY.files, async (e, i) => {
    const share = f => {
      got[i] = f * (e.size || 1);
      if (job) { job.progress(Math.round((100 * got.reduce((a, b) => a + b, 0)) / total), 100, 'percent'); }
    };
    if (job) { job.check(); }
    return {entry: e, files: await bookZipFiles(e, {job, share, url: urlOf(e)})};
  });
  if (job) { job.check(); }
  return {book: out[0], companions: out.slice(1)};
}

/**
 * The book's editions marked as this library's (its error reports go to SoferBooks); `edition`:
 * what another library hosted alike adds to them (Pninim's licence and notice: extras/pninim.js)
 */
export function withSource(files, title, id = ID, edition = {}) {
  const name = `${title}_index.json`;
  if (!files[name]) { return files; }
  const index = withFileNames(files[name], Object.keys(files));
  return {
    ...files,
    [name]: {...index, librarySource: id, versions: (index.versions || []).map(v => ({...v, ...edition, librarySource: id}))},
  };
}

/** What extras/index.js puts in the library: the files as they came (nothing to convert) */
export function convert(entry, doc, id = ID, editionOf = () => ({})) {
  if (entry.kind === 'sefaria-json') { return null; }      // (converted from its JSON: toTree)
  return {
    files: withSource(doc.book.files, entry.title, id, editionOf(entry)),
    firstSection: entry.firstSection || entry.title,
    companions: (doc.companions || []).map(c => ({
      entry: {title: c.entry.title, heTitle: c.entry.heTitle, categories: c.entry.categories,
        heCategories: c.entry.heCategories, ...(c.entry.dependence ? {dependence: c.entry.dependence} : {}),
        ...(c.entry.base_text_titles ? {base_text_titles: c.entry.base_text_titles} : {})},
      files: withSource(c.files, c.entry.title, id, editionOf(c.entry)),
      firstSection: c.entry.firstSection || c.entry.title,
    })),
  };
}

/**
 * The book's own connections, as its files give them (export: each section's metadata, a list of
 * links for each passage - build_sofer_library.py puts there the links Sofer's library has: each
 * piece of Chashukei Chemed tied to its Gemara line, 2026-11-12) -> extras/links.js's links
 * [{a, ah, t, th, r}]: 'base' (the passage explains the other end) when the other end is in a book
 * it is on (base_text_titles), else 'cite'.
 */
export function ownLinks(entry, files) {
  const bases = (entry.base_text_titles || []).map(b => (typeof b === 'string' ? b : b && b.en)).filter(Boolean);
  const out = [];
  const metaSections = [];
  for (const [name, doc] of Object.entries(files || {})) {
    if (!name.endsWith('.metadata.json') || !doc) { continue; }
    const list = doc.sections ? Object.values(doc.sections) : [doc];
    for (const meta of list) {
      if (!meta || !meta.ref) { continue; }
      metaSections.push(meta);
      if (!Array.isArray(meta.links)) { continue; }
      meta.links.forEach((seg, j) => {
        for (const l of seg || []) {
          if (!l || !l.sourceRef) { continue; }
          const t = String(l.sourceRef);
          out.push({a: `${meta.ref}:${j + 1}`, ah: `${meta.heRef || meta.ref} ${j + 1}`, t, th: l.sourceHeRef || t,
            // (a link the build marks "commentary" - the Tur's Beit Yosef, Bach ... on its pieces: t explains a)
            r: l.type === 'commentary' ? 'commentary'
              : bases.some(b => t.startsWith(`${b} `) || t.startsWith(`${b},`)) ? 'base' : 'cite'});
        }
      });
    }
  }
  // Some Sofer Library commentaries (e.g. Rabbi Eliezer Ben-David's sefarim on Shir HaShirim & Mishlei)
  // were exported with empty links_index ({}): derive their base-verse links from their section structure.
  if (!out.length && (entry.dependence === 'Commentary' || entry.dependence === 'Targum') && bases.length) {
    const base = bases[0];
    const prefix = `${entry.title} `;
    const metaByRef = new Map(metaSections.map(m => [m.ref, m]));
    const segsByRef = new Map();
    for (const [name, doc] of Object.entries(files || {})) {
      if (!name.endsWith('.json') || name.endsWith('.metadata.json') || name.endsWith('_index.json') || !doc) { continue; }
      if (doc.sections && typeof doc.sections === 'object') {
        for (const [sRef, sData] of Object.entries(doc.sections)) {
          if (!segsByRef.has(sRef) && Array.isArray(sData)) { segsByRef.set(sRef, sData); }
        }
      } else if (Array.isArray(doc) || Array.isArray(doc.content)) {
        const stem = name.replace(/\.[0-9a-f]+\.(?:he|en)\.json$/, '').replace(/\.(?:he|en)\.json$/, '');
        const segs = Array.isArray(doc) ? doc : doc.content;
        if (stem && !segsByRef.has(stem)) { segsByRef.set(stem, segs); }
      }
    }
    for (const [sRef, segs] of segsByRef.entries()) {
      if (!sRef.startsWith(prefix)) { continue; }
      const coord = sRef.slice(prefix.length).trim();
      const meta = metaByRef.get(sRef);
      const heSec = (meta && meta.heRef) || sRef;
      const isDepth3 = coord.includes(':');
      segs.forEach((seg, j) => {
        const hasText = typeof seg === 'string' ? seg.trim().length > 0 : !!(seg && (seg.he || seg.text));
        if (!hasText) { return; }
        const target = isDepth3 ? `${base} ${coord}` : `${base} ${coord}:${j + 1}`;
        out.push({a: `${sRef}:${j + 1}`, ah: `${heSec}:${j + 1}`, t: target, th: '', r: 'base'});
      });
    }
  }
  return out;
}

/**
 * A companion's own connections (extras/index.js: collected with its book's), as its files give them:
 * our commentary that comes with its book (Insights on Pinot HaMerkavah), each comment on its passage
 */
export function companionLinksOf(companion) {
  const links = companion && companion.files ? ownLinks(companion.entry || {}, companion.files) : [];
  return links.length ? {ownLinks: links} : {};
}

/** Where the book's connections are (extras/index.js collectLinks): its own files */
export function linksOf(entry, doc) {
  const links = doc && doc.book ? ownLinks(entry, doc.book.files) : [];
  return links.length ? {ownLinks: links} : {};
}

export function versionOf(entry) {
  return {versionTitle: entry.versionTitle || 'Sofer Library', versionSource: entry.versionSource || HOME_URL,
    license: entry.license, librarySource: ID};
}

/**
 * Sofer's books made from another source's flat copy, shown instead of that copy (the names of the
 * copies they replace). Dicta's "Aderet Eliyahu (nevi'im ketuvim)" is one running text; Sofer made a
 * book of it by sefer and pasuk, linked to the pesukim (owner via Sofer, 2026-12-08: hide Dicta's
 * flat one, "it would show beside ours as a duplicate"). Only when ours is in the catalogue: until
 * then Dicta's stays, and a phone that has Dicta's drops it once ours is downloaded
 * (extras/catalog.js chooseBooks: superseded).
 */
export const BETTER_THAN = {
  'Aderet Eliyahu on Nach': ["Aderet Eliyahu (nevi'im ketuvim)", 'אדרת אליהו על נביאים כתובים'],
};

/** An entry with this version's preference (the catalogue kept on the phone has the one it was fetched with) */
export const currentEntry = e => (e && BETTER_THAN[e.title]
  ? {...e, preferred: true, replaces: [...new Set([...(e.replaces || []), ...BETTER_THAN[e.title]])]} : e);

export default {
  id: ID,
  APP_BOOKS,
  currentEntry,
  converterVersion: CONVERTER_VERSION,
  get catalogUrl() { return catalogUrl(); },
  release: () => releaseTag('sofer-library', RELEASE_TAG),
  parseCatalog,
  bookUrl,
  fetchBook,
  fetchBundleDocs,
  convert,
  // (the app's own editions only - the others come ready made: convert)
  toTree: doc => sefariaJsonTree(doc && doc.json),
  // (the siddur's own contents: its parts and the headings inside its prayers)
  indexExtras: (doc, tree, refs) => soferContentsExtras(doc && doc.json, tree, refs),
  // (the licences are checked when the release is built: build_sofer_library.py)
  isRestricted: () => false,
  versionOf,
  linksOf,
  companionLinksOf,
};
