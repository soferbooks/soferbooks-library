/**
 * Otzaria (github.com/Otzaria/otzaria-library) as an extra source.
 *
 * Where it comes from (Otzaria's own servers, nothing hosted by SoferBooks):
 *   catalogue  raw.githubusercontent.com/Otzaria/otzaria-library/main/files_manifest.json
 *              every file of the library's repository with its sha256; a book is
 *              "<Collection folder>/ספרים/אוצריא/<category>/.../<name>.txt"
 *   one book   raw.githubusercontent.com/Otzaria/otzaria-library/main/<that path>
 * (The library's GitHub release, otzaria_latest.zip, is the same files in one 1.2 GB zip;
 *  the repository serves each book on its own, so a reader downloads only the books opened.)
 *
 * A book's text is plain lines with heading markup: <h1> the title, then (often) the author on
 * a line of its own, then <h2>..<h6> headings over lines of text, a line a paragraph.
 * Converted as Sofer's importer converts it (importers._otzaria_tree, extras/tree.js).
 *
 * Licences are per collection (the folder). Sofer's table (importers.OTZARIA_LICENSES), brought
 * up to date with the library's README of 2026-11 (see COLLECTIONS): collections whose texts the
 * README says may not be taken (special permission, all rights reserved, personal use only) are
 * not offered. Each book's own notice is checked as Sofer does (tree.restricted), from the
 * bundled list made by Sofer's scripts/library_app/otzaria_rules.py and again on download.
 * Otzaria's copies of Dicta's books (DictaToOtzaria) belong to the Dicta source (one copy of
 * each sefer: Dicta's, laid out by Otzaria - credited to Dicta); bookUrlForPath lets it fetch them.
 */
import {releaseTag} from '../releaseTags';
import {Node, plain, splitLines, inlineSections, safe, restricted, permission} from './tree';
import RULES from './otzariaRules.json';

export const ID = 'otzaria';
export const REPO = 'Otzaria/otzaria-library';
export const BRANCH = 'main';
export const RAW_BASE = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`;
export const CATALOG_URL = `${RAW_BASE}/files_manifest.json`;
export const HOME_URL = `https://github.com/${REPO}`;
// The converter's own version: books converted by an older one are converted again (as an update)
// (2: the book's links are downloaded with it - books converted by 1 are updated to get them)
// (3: the release's links have Sofer's placements of the comments of the Talmud commentaries with no links of
//  their own (otzaria-2026-12-07) - books converted by 2 are updated to get them)
export const CONVERTER_VERSION = 3;

// Otzaria's credit line, as its README asks for every use of its content
export const CREDIT_HE = "התכנים שלפניכם נאספו, מוינו, סוננו ונערכו בעמל רב ובמסירות על ידי צוות פרויקט 'אוצריא' (otzaria.org).";

// (what Hameshiv asked for: Otzaria's README, and his own leave to SoferBooks)
export const HAMESHIV_HE = 'הטקסט נוצר ע"י OCR של המשיב (hameshiv.com).';

/**
 * Collection folder -> {source (Sofer's name for it, as in SourcesBooks.csv), license, offered}.
 * offered: false - not listed at all; 'permitted' - only books in RULES.permitted.
 * books: {Hebrew title: licence} - books of a collection not offered whose text was traced to a source
 *   with a licence of its own, offered under it (Otzaria cannot make a CC BY-SA or CC BY-NC-SA text
 *   stricter - owner, 2026-12-10: "If they're under ccbysa, then we can take them from otzaria").
 * A folder not listed here (a collection added later) is not offered until it is reviewed.
 */
export const COLLECTIONS = {
  'Ben-YehudaToOtzaria': {source: 'Ben-Yehuda', license: 'Public Domain', offered: true},
  // Otzaria asked us (owner, 2026-12-10) to treat their books whose licence is unknown strictly: the
  // collections whose README gives no licence of their own - "subject to the source's licence" with no
  // source named (On Your Way, Orayta), or not listed at all (KSK) - are not offered until cleared.
  // The non-commercial ones (Torat Emet, National Library) stay: this app is free (owner: "Obviously
  // they can't make us remove sa nc books"). (On Your Way's label is Sofer's, kept as the website's importer has it.)
  // Checked at the sources themselves (2026-12-10): On Your Way is Roi Reshef's iPhone app ("ובלכתך
  // בדרך"); its store page says only that the content is "taken from external sources", and a 2011
  // interview names Wikisource and Torat Emet "and others" - no licence, and it includes Iggerot Moshe,
  // which is under copyright. Orayta's books (github.com/MosheWagner/Orayta-Books) carry each its own
  // notice: Kitzur Yalkut Yosef is Rav Yitzchak Yosef's own work, the Ramchal books are from the Ramchal
  // community's site - none gives a licence. Chok LeYisrael carries one (CC 2.5, Torat Emet's) and is
  // offered on its own (extras/chok.js). Books whose text was traced, by comparing it, to Torat Emet's or
  // Wikisource's are offered under that licence (books below; tools: the 2026-12-10 check, 6-word runs
  // of the text against Sefaria's copies from those sites and Otzaria's own Torat Emet and Wikisource).
  'OnYourWayToOtzaria': {
    source: 'OnYourWay', license: 'Public Domain', offered: false,
    books: {
      // Wikisource's ספר התניא (Sefaria's copy from it: 21-68% of 6-word runs, the rest of these books ~0-1%)
      'אגרת הקדש': 'CC-BY-SA', 'אגרת התשובה': 'CC-BY-SA', 'תניא שער היחוד והאמונה': 'CC-BY-SA',
      // Wikisource's page of the same name: 89-100% of its 6-word runs in Otzaria's copy (2026-12-10;
      // מאמר על ההגדות, 65%, another typing, and the others with ~0-5%, stay off)
      ...Object.fromEntries(['זמרת הארץ', 'זמרת הארץ לקוטי תנינא', 'עלים לתרופה', 'ספר שמות הצדיקים',
        'ספר חיי העולם הבא', 'פירוש הרמק לספר יצירה', 'ספר הפליאה', 'ספר התמונה', 'ספר שושן סודות',
        'ספר החשמל', 'ספר גלגולי נשמות', 'מאמר החכמה'].map(t => [t, 'CC-BY-SA'])),
    },
  },
  // README: CC BY-NC-SA 2.5 (Sofer had public domain); non-commercial use: a free app may
  'ToratEmetToOtzaria': {source: 'ToratEmet', license: 'CC-BY-NC-SA 2.5', offered: true},
  'wikisourceToOtzaria': {source: 'wikiSource', license: 'CC-BY-SA', offered: true},
  // README: GNU FDL 1.3, their corrected copies too
  'pninimToOtzaria': {source: 'Pninim', license: 'GFDL 1.3', offered: true},
  // README: CC BY-NC-SA 4.0, "the rights are theirs"
  'National-LibraryToOtzaria': {source: 'National-Library', license: 'CC-BY-NC-SA 4.0', offered: true},
  'OraytaToOtzaria': {
    source: 'Orayta', license: 'unknown', offered: false,
    // Torat Emet's Zohar, Aramaic and Hebrew translation (Orayta's notice: R' Pinchas Reuven, Torat Emet's
    // typist; the translation is the one Sefaria has from toratemetfreeware.com, line for line)
    books: {...Object.fromEntries(['הקדמה', 'בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים', 'זוהר חדש', 'תקוני הזהר']
      .map(v => [`הזהר המתורגם - ${v}`, 'CC-BY-NC-SA 2.5'])),
      // Wikisource's דרך חכמה (95% of its 6-word runs in Otzaria's copy, 2026-12-10)
      'ספר דרך חכמה': 'CC-BY-SA'},
  },
  'KSK': {source: 'KSK', license: 'unknown', offered: false},
  // README: free Torah libraries may copy (all of it, with credit to Yam HaChochma and a link)
  'yam-HaHachmaToOtzaria': {
    source: 'yam-HaHachma', offered: true,
    license: 'Yam HaChochma licence: free Torah libraries may copy, with credit (github.com/torahtyh/yam-HaHachma)',
  },
  // Hameshiv's sefarim, in a folder of their own since the library of 2026-12 (the Mordechai, Meromei Sadeh, the Levush,
  // the Rashba's responsa ...): Moshe of Hameshiv gave SoferBooks leave himself to have them in the app, with a credit
  // (2026-12-13; every one of his in Otzaria: 2026-12-20 - Sofer's importers.HAMESHIV_LICENSE)
  'hameshivToOtzaria': {source: 'Hameshiv', license: 'By permission of Hameshiv (hameshiv.com)', offered: true},
  // README 2026-11: "Personal Use License" for the texts too - only the books whose holder gave
  // permission (Rav Yosef Peretz's, Sofer's licenses.PERMISSIONS) are offered
  'MoreBooks': {source: 'MoreBooks', license: 'Personal Use License (Otzaria)', offered: 'permitted'},
  // README: special permission only, "do not take the texts without permission"
  'wikiJewishBooksToOtzaria': {source: 'wiki_jewish_books', license: 'special permission only', offered: false},
  'tashmaToOtzaria': {source: 'Tashma', license: 'All rights reserved (Tashma)', offered: false},
  'BeitAharonVeYisraelToOtzaria': {source: 'Beit-Aharon-VeYisrael', license: 'All rights reserved (Beit Aharon VeYisrael)', offered: false},
  // Otzaria's copies of Dicta's books: the Dicta source's (see above)
  'DictaToOtzaria': {source: 'Dicta', license: 'CC-BY-SA', offered: false},
};

/**
 * Sefarim that only share their name with another one in the library (Sefaria's or Dicta's; compared word for word,
 * 2026-12-25: 0-2% the same): each under a name of its own, or it is taken for the same sefer and left out.
 */
export const OTHER_SEFER = {
  'MoreBooks|ישועות יעקב': 'ישועות יעקב על חושן משפט',                    // (Dicta's: on the Shulchan Arukh's other parts)
  'MoreBooks|חכמת שלמה': 'חכמת שלמה (הספרים החיצונים)',                  // (not the Maharshal's)
  'MoreBooks|הערות על חכמת שלמה': 'הערות על חכמת שלמה (הספרים החיצונים)',
  'MoreBooks|קובץ יסודות וחקירות': 'קובץ יסודות וחקירות (מהדורה מורחבת)',
  'MoreBooks|תשובות הריטב״א': 'שו״ת הריטב״א',                            // (Sefaria's: one responsum, in English)
  'National-Library|דברי יוסף': 'דברי יוסף על משנה תורה',
  'National-Library|זרע אברהם': 'זרע אברהם על משנה תורה',
  'National-Library|קול יעקב': 'קול יעקב על משנה תורה',
  'National-Library|תורת משה': 'תורת משה על משנה תורה',
  // the same sefer, but the library's copy is only a part of it (Sefaria's has 4 of the Rashba's 1,255 simanim; the others half)
  'Hameshiv|שות הרשבא חלק א': 'שות הרשבא חלק א (השלם)',
  'MoreBooks|הר שפר': 'הר שפר (השלם)',
  'Pninim|משיבת נפש חלק ב': 'משיבת נפש חלק ב (השלם)',
};

// Otzaria's top folders -> Sefaria's top categories (importers.OTZARIA_CATEGORIES)
export const CATEGORIES = {
  'תלמוד בבלי': 'Talmud', 'תלמוד ירושלמי': 'Talmud', 'הלכה': 'Halakhah', 'שות': 'Responsa',
  'מדרש': 'Midrash', 'תנך': 'Tanakh', 'קבלה': 'Kabbalah', 'ספרות עזר': 'Reference', 'משנה': 'Mishnah',
  'ספרי מוסר': 'Musar', 'חסידות': 'Chasidut', 'מחשבת ישראל': 'Jewish Thought', 'סדר התפילה': 'Liturgy',
  'לימוד יומי': 'Reference', 'בית שני': 'Second Temple',
};
// Hebrew names of those (importers.CATEGORY_HE)
export const CATEGORY_HE = {
  Responsa: 'שו"ת', Talmud: 'תלמוד', Halakhah: 'הלכה', Reference: 'ספרות עזר', Chasidut: 'חסידות',
  Tanakh: 'תנ"ך', 'Jewish Thought': 'מחשבת ישראל', Midrash: 'מדרש', Kabbalah: 'קבלה', Mishnah: 'משנה',
  Musar: 'ספרי מוסר', Liturgy: 'סדר התפילה', 'Second Temple': 'בית שני', Otzaria: 'אוצריא', General: 'כללי',
};
const NOT_BOOKS = new Set(['אודות התוכנה']);   // the program's own files

const BOOK_PATH = /^([^/]+)\/(?:[^/]+\/)?ספרים\/אוצריא\/(.+)\.txt$/;

/** A file of the repository as a catalogue entry, or null (not a book, or not offered). */
export function entryForPath(path, hash, rules = RULES) {
  const m = BOOK_PATH.exec(path);
  if (!m) { return null; }
  const folder = m[1];
  const parts = m[2].split('/');
  const he = parts.pop();
  if (!parts.length || NOT_BOOKS.has(parts[0])) { return null; }
  const coll = COLLECTIONS[folder];
  const traced = coll && coll.books && coll.books[he];
  if (!coll || (!coll.offered && !traced)) { return null; }
  const key = `${coll.source}|${he}`;
  const permitted = (rules.permitted || {})[key];
  if (coll.offered === 'permitted' && !permitted) { return null; }
  if ((rules.restricted || []).includes(key) && !permitted) { return null; }
  // the same sefer as a Sefaria book under one of its other Hebrew names (the phone's toc has
  // only each book's main name; extras/catalog.js compares those)
  if ((rules.in_sefaria || []).includes(key) && !OTHER_SEFER[key]) { return null; }
  const top = CATEGORIES[parts[0]] || 'Reference';
  const sub = parts.length > 1 ? safe(parts[1]) : 'General';
  return {
    source: ID,
    id: path,
    hash,
    heTitle: OTHER_SEFER[key] || he,
    categories: [top, 'Otzaria', sub],
    heCategories: [CATEGORY_HE[top] || top, CATEGORY_HE.Otzaria, CATEGORY_HE[sub] || sub],
    collection: coll.source,
    license: permitted || traced || coll.license,
  };
}

/**
 * Otzaria's folders of commentaries ("<folder>/מפרשים/...") on a book whose commentaries Sefaria's
 * library groups ("Commentary") -> that group, so they stand with the others (owner, 2026-11-20:
 * המאיר לארץ on the Rambam was on an Otzaria shelf of its own). 288 on the Mishneh Torah, 148 on
 * the Shulchan Arukh, 61 on the Yerushalmi (2026-11); the others stay on Otzaria's shelves.
 */
export const COMMENTARY_SHELVES = {
  'הלכה/משנה תורה': [['Halakhah', 'Mishneh Torah', 'Commentary'], ['הלכה', 'משנה תורה', 'מפרשים']],
  'הלכה/שולחן ערוך': [['Halakhah', 'Shulchan Arukh', 'Commentary'], ['הלכה', 'שולחן ערוך', 'מפרשים']],
  'תלמוד ירושלמי': [['Talmud', 'Yerushalmi', 'Commentary'], ['תלמוד', 'ירושלמי', 'מפרשים']],
};
const BOOKS_DIR = '/ספרים/אוצריא/';

/** The entry on the shelf it belongs on (a catalogue kept on the phone has the one it was made with) */
export function currentEntry(e) {
  if (!e || typeof e.id !== 'string' || !e.id.includes(BOOKS_DIR)) { return e; }
  const parts = e.id.split(BOOKS_DIR)[1].split('/').slice(0, -1);
  const i = parts.indexOf('מפרשים');
  const shelf = i > 0 && COMMENTARY_SHELVES[parts.slice(0, i).join('/')];
  if (!shelf) { return e; }
  return {...e, categories: shelf[0], heCategories: shelf[1]};
}

/** files_manifest.json -> the catalogue's entries */
export function parseCatalog(manifestText, rules = RULES) {
  const manifest = typeof manifestText === 'string' ? JSON.parse(manifestText) : manifestText;
  const out = [];
  for (const [path, info] of Object.entries(manifest || {})) {
    if (!path.endsWith('.txt')) { continue; }
    const e = currentEntry(entryForPath(path, info && info.hash, rules));
    if (e) {
      // (whether Otzaria has links for it: downloaded with it - extras/links.js)
      e.links = !!manifest[linksPathFor(path)];
      out.push(e);
    }
  }
  return out;
}

const encodePath = path => path.split('/').map(encodeURIComponent).join('/');
export const bookUrlForPath = path => `${RAW_BASE}/${encodePath(path)}`;
export const bookUrl = entry => bookUrlForPath(entry.id);

/**
 * Otzaria's links of a book (its lines tied to the texts it explains, to its commentaries and to its
 * notes), in the same repository: "<collection>[/<sub>]/links/<name>_links.json" beside
 * "<collection>[/<sub>]/ספרים/אוצריא/.../<name>.txt". A JSON list of {line_index_1 (the book's
 * line, from 1), path_2 (the other book's file name), line_index_2, ref_2 (Sefaria's ref, when the
 * other book is Sefaria's), heRef_2, "Conection Type" (source / commentary / footnotes / reference)}.
 */
export function linksPathFor(path) {
  const m = /^(.*?)ספרים\/אוצריא\/(?:.+\/)?([^/]+)\.txt$/.exec(path || '');
  return m ? `${m[1]}links/${m[2]}_links.json` : null;
}
export const linksUrlForPath = path => {
  const p = linksPathFor(path);
  return p ? bookUrlForPath(p) : null;
};

// ---------------------------------------------------------------- the text

const H = /^\s*<h([1-6])[^>]*>(.*?)<\/h\1>\s*$/i;

/**
 * importers._otzaria_tree: [sections, author line].
 * The tree also gets lineParas ({line: paragraph}, as importers' root.para_lines): the line of the
 * file (from 1, as Otzaria's link files count them) of each paragraph, counted over all the
 * book's paragraphs in order; a heading's line goes with the paragraph under it. Not kept when the
 * paragraphs were cut at headings inside the text (no longer a line each).
 */
export function otzariaTree(text) {
  const root = new Node('');
  const stack = [];
  let author = '';
  let paras = 0;
  const lineParas = {};
  let headings = [];                            // heading lines waiting for their first paragraph
  // (Otzaria counts lines by '\n'; the pieces a line splits into besides are on the same line)
  String(text || '').replace(/^﻿/, '').split('\n').forEach((whole, i) => {
    const line = i + 1;
    for (const raw of splitLines(whole)) {
      const ln = raw.trim();
      if (!ln) { continue; }
      const m = H.exec(ln);
      if (m) {
        const level = parseInt(m[1], 10);
        if (level === 1) { continue; }
        const depth = level - 1;                // h2 = top-level section
        while (stack.length && stack[stack.length - 1][0] >= depth) { stack.pop(); }
        const parent = stack.length ? stack[stack.length - 1][1] : root;
        stack.push([depth, parent.addChild(plain(m[2]))]);
        headings.push(line);
        continue;
      }
      if (!author && !stack.length && !root.paras.length && ln.length < 60 && !ln.includes('<')) {
        author = ln;                            // the line under the title
        continue;
      }
      (stack.length ? stack[stack.length - 1][1] : root).addPara(ln);
      for (const h of headings.concat(line)) { if (!(h in lineParas)) { lineParas[h] = paras; } }
      headings = [];
      paras += 1;
    }
  });
  const tree = inlineSections(root);
  if (tree === root) {
    tree.lineParas = lineParas;
    tree.paraCount = paras;
  }
  return [tree, author];
}

/** Whether the book may not be offered: its own notice (unless its holder gave permission). */
export function isRestricted(text) {
  return restricted(text) && !permission(text);
}

/** What the converter needs besides the tree: the version's name, source and licence. */
export function versionOf(entry, text) {
  return {
    versionTitle: `Otzaria (${entry.collection})`,
    versionSource: `Otzaria library, from ${entry.collection} (${HOME_URL})`,
    license: permission(text) || entry.license,
    versionNotesInHebrew: entry.collection === 'Hameshiv' ? `${HAMESHIV_HE} ${CREDIT_HE}` : CREDIT_HE,
    librarySource: ID,
  };
}

// ---------------------------------------------------------------- all the books in one download
// SoferBooks' copy of every book offered, as Otzaria publishes them, in one zip on its GitHub
// (tools/library-export/build_otzaria_release.js; owner, 2026-11-20). A book is taken from it
// while Otzaria's hash of it is the one there; otherwise (Otzaria changed it since) the book is
// fetched from Otzaria's own server, as before.
export const HOSTED_REPO = 'soferbooks/soferbooks-library-data';
export const HOSTED_TAG = 'otzaria-2026-12-07';
export const HOSTED_URL = `https://github.com/${HOSTED_REPO}/releases/download/${HOSTED_TAG}`;
// (the release named by the nightly manifest when newer - releaseTags.js; this one built in)
export const hostedUrl = () => `https://github.com/${HOSTED_REPO}/releases/download/${releaseTag('otzaria', HOSTED_TAG)}`;
export const HOSTED_INDEX = 'otzaria-index.json';

let hostedIndex = null;
/** The release's index ({file, size, md5, books: {path: {hash, text, links}}}), or null */
export async function hostedOtzariaIndex(fetchFn = (...a) => fetch(...a)) {
  if (hostedIndex) { return hostedIndex; }
  try {
    const res = await fetchFn(`${hostedUrl()}/${HOSTED_INDEX}`);
    if (!res || !res.ok) { return null; }
    const index = await res.json();
    if (!index || index.format !== 1 || !index.books) { return null; }
    hostedIndex = index;
    return index;
  } catch (e) {
    return null;
  }
}
export const _resetHostedIndex = () => { hostedIndex = null; };

/** The entries the release has as they are now (Otzaria's hash the same) */
export const inBundle = (entries, index) => (entries || []).filter(e => {
  const b = index && index.books && index.books[e.id];
  return !!b && (!e.hash || !b.hash || b.hash === e.hash);
});

/**
 * Download the release's zip once and give each book in it to onBook(entry, {text, links}), as if
 * fetched from Otzaria. false when there is none (or no room for it): the books then come one by one.
 */
export async function fetchBundleDocs(entries, {onBook, isCancelled = () => false} = {}) {
  const FileSystem = require('expo-file-system/legacy');
  const {hasRoom} = require('../storage');
  const {downloadBundleArchive} = require('./sofer');
  const index = await hostedOtzariaIndex();
  const wanted = inBundle(entries, index);
  if (!wanted.length) { return false; }
  // (the zip and the files unzipped from it, about 4.5 times the zip, with room to spare)
  if (!(await hasRoom((index.size || 0) * 4.5))) { return false; }
  let unpacked;
  try {
    unpacked = await downloadBundleArchive(`${hostedUrl()}/${index.file}`, index.md5 || null, {isCancelled});
  } catch (e) {
    console.log('otzaria: bundle fallback to per-book downloads:', e && e.message);
    return false;
  }
  try {
    for (const entry of wanted) {
      if (isCancelled()) { break; }
      const b = index.books[entry.id];
      try {
        const text = await FileSystem.readAsStringAsync(`${unpacked.dir}${b.text}`);
        const links = b.links ? await FileSystem.readAsStringAsync(`${unpacked.dir}${b.links}`).catch(() => null) : null;
        await onBook(entry, {text, links});
      } catch (e) {
        console.log('otzaria: bundle entry skipped for', entry.heTitle, e && e.message);
      }
    }
    return true;
  } finally {
    await unpacked.cleanup();
  }
}

// (a book is its text, or - from the release - {text, links})
const textOf = doc => (doc && typeof doc === 'object' ? doc.text : doc);

export default {
  id: ID,
  release: () => releaseTag('otzaria', HOSTED_TAG),
  currentEntry,
  converterVersion: CONVERTER_VERSION,
  catalogUrl: CATALOG_URL,
  parseCatalog,
  bookUrl,
  fetchBundleDocs,
  toTree: doc => otzariaTree(textOf(doc)),
  isRestricted: doc => isRestricted(textOf(doc)),
  versionOf: (entry, doc) => versionOf(entry, textOf(doc)),
  // where the book's connections come from (extras/links.js): Otzaria's links of this file
  // (from the release when the book came from it: no request)
  // (a book Otzaria has no links for may have them in the release: Sofer's placements of its comments)
  linksOf: (entry, doc) => (doc && typeof doc === 'object' && doc.links ? {otzariaPath: entry.id, otzariaLinks: doc.links}
    : entry.links === false ? {} : {otzariaPath: entry.id}),
};
