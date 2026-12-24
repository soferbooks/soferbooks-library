/**
 * The search index on the phone: SQLite's own full text search (FTS5), through expo-sqlite.
 *
 *   library/searchdb/<shelf>.db   Sefaria's books, made on the computer by tools/search-db/build_search_db.py and
 *                                 hosted by SoferBooks (searchDbPacks.js). Only read here.
 *   local_search/local.db         lines made on the phone: the versions the release may not host (localSearch.js, kind
 *                                 'l') and the other libraries' books (extras, kind 'x').
 *
 * An index holds the words of every segment, not the text: what a result shows is read from the book (offline.js
 * segmentTextOffline), so nothing is stored twice. It takes about a third of the search lines used until version
 * 1.0.4 (<Title>_search.txt), and answers in milliseconds where those were read through.
 *
 * Tables: SCHEMA below, the same as tools/search-db/schema.json.
 */
import * as FileSystem from 'expo-file-system/legacy';
import {openDatabaseAsync} from 'expo-sqlite';
import {searchText} from './searchText';

export const HOSTED_DIR = `${FileSystem.documentDirectory}library/searchdb/`;
export const LOCAL_DIR = `${FileSystem.documentDirectory}local_search/`;
export const LOCAL_DB = 'local.db';
const LOCAL_VERSION = 2;          // (a local.db of another number is made again; but 1 is given the names' columns)
const ROWS_PER_INSERT = 100;
const MANY_RANGES = 40;           // more stretches of books than this are asked for as a list instead

export const SCHEMA = [
  'CREATE TABLE book(id INTEGER PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, first INTEGER, last INTEGER, ref TEXT, heRef TEXT)',
  'CREATE INDEX book_title ON book(title)',
  'CREATE TABLE ver(id INTEGER PRIMARY KEY, lang TEXT NOT NULL, title TEXT NOT NULL)',
  'CREATE TABLE bookver(book INTEGER NOT NULL, ver INTEGER NOT NULL, PRIMARY KEY(book, ver)) WITHOUT ROWID',
  'CREATE TABLE sec(first INTEGER PRIMARY KEY, book INTEGER NOT NULL, ref TEXT NOT NULL, heRef TEXT NOT NULL, n INTEGER NOT NULL, ver INTEGER NOT NULL)',
  'CREATE INDEX sec_book ON sec(book)',
  "CREATE VIRTUAL TABLE t USING fts5(x, content='', CONTENTLESS, tokenize='unicode61')",
];

// ------------------------------------------------------------- the open files

const open = new Map();           // path -> Promise<{db, books, vers}>
let writing = Promise.resolve();  // one book at a time

const listDir = async dir => { try { return await FileSystem.readDirectoryAsync(dir); } catch (e) { return []; } };
const exists = async path => { try { return !!(await FileSystem.getInfoAsync(path)).exists; } catch (e) { return false; } };

async function contents(db) {
  const named = (await db.getAllAsync('PRAGMA table_info(book)')).some(c => c.name === 'heRef');      // (else: made before 2026-12-24)
  const books = await db.getAllAsync(`SELECT id, title, kind, first, last${named ? ', ref, heRef' : ''} FROM book WHERE last >= first ORDER BY first`);
  const vers = await db.getAllAsync('SELECT id, lang, title FROM ver');
  return {db, books, vers};
}

function openFile(dir, name, prepare = null) {
  const path = `${dir}${name}`;
  if (!open.has(path)) {
    const p = (async () => {
      // (finalizeUnused...: FTS5 keeps statements of its own and ends them itself. expo-sqlite ending them too when the
      //  file is closed crashed the app - found on the emulator, 2026-12-23)
      const db = await openDatabaseAsync(name, {useNewConnection: true, finalizeUnusedStatementsBeforeClosing: false}, dir);
      try {
        if (prepare) { await prepare(db); }
        return await contents(db);
      } catch (e) {
        await db.closeAsync().catch(() => {});
        throw e;
      }
    })();
    open.set(path, p);
    p.catch(() => { if (open.get(path) === p) { open.delete(path); } });
  }
  return open.get(path);
}

async function closeFile(path) {
  const p = open.get(path);
  open.delete(path);
  try { if (p) { await (await p).db.closeAsync(); } } catch (e) { /* never opened */ }
}

/** Close every index (before its files are replaced or deleted) */
export async function closeSearchDbs() {
  await writing.catch(() => {});
  for (const path of [...open.keys()]) { await closeFile(path); }
}

async function deleteFiles(path) {
  await closeFile(path);
  for (const tail of ['', '-wal', '-shm', '-journal']) {
    await FileSystem.deleteAsync(`${path}${tail}`, {idempotent: true}).catch(() => {});
  }
}

/** The shelves on the phone: ['mishnah', ...] */
export const hostedShelves = async () => (await listDir(HOSTED_DIR)).filter(n => n.endsWith('.db')).map(n => n.slice(0, -3));

export const removeHostedShelf = id => deleteFiles(`${HOSTED_DIR}${id}.db`);

const localPath = `${LOCAL_DIR}${LOCAL_DB}`;

async function prepareLocal(db) {
  const row = await db.getFirstAsync('PRAGMA user_version');
  if (row && row.user_version === LOCAL_VERSION) { return; }
  if (row && row.user_version === 1) {      // (its books keep whole refs; those put in from now on have the names once)
    await db.execAsync(`BEGIN; ALTER TABLE book ADD COLUMN ref TEXT; ALTER TABLE book ADD COLUMN heRef TEXT; PRAGMA user_version = ${LOCAL_VERSION}; COMMIT`);
    return;
  }
  if (row && row.user_version) { throw new Error('searchDb: made by another version'); }
  for (const s of SCHEMA) { await db.execAsync(s.replace('CONTENTLESS', 'contentless_delete=1')); }
  await db.execAsync(`PRAGMA user_version = ${LOCAL_VERSION}`);
}

/** The phone's own index, made when `create`; one that cannot be read is made again. null: there is none. */
async function openLocal(create) {
  if (!open.has(localPath)) {
    if (!(await exists(localPath))) {
      if (!create) { return null; }
      await FileSystem.makeDirectoryAsync(LOCAL_DIR, {intermediates: true}).catch(() => {});
    }
  }
  try {
    return await openFile(LOCAL_DIR, LOCAL_DB, prepareLocal);
  } catch (e) {
    console.log('searchDb: the local index is made again', e && e.message);
    await deleteFiles(localPath);
    return create ? openFile(LOCAL_DIR, LOCAL_DB, prepareLocal) : null;
  }
}

/** Every index that opens: [{db, books, vers, local}] */
async function openAll() {
  const out = [];
  for (const id of (await hostedShelves()).sort()) {
    try { out.push({...(await openFile(HOSTED_DIR, `${id}.db`)), local: false}); }
    catch (e) { console.log('searchDb:', id, e && e.message); }
  }
  try {
    const local = await openLocal(false);
    if (local) { out.push({...local, local: true}); }
  } catch (e) { console.log('searchDb: local', e && e.message); }
  return out;
}

// ------------------------------------------------------------- the lines made on the phone

const NUMBERED = /^([\s\S]*):(\d+)$/;

/** Search lines ("ref TAB heRef TAB lang TAB version TAB text") as the tables' rows, from row `row` + 1 */
export function rowsOf(lines, row, verOf) {
  const secs = [];
  const texts = [];
  let cur = null;
  for (const line of lines) {
    const f = line.split('\t');
    if (f.length < 5) { continue; }
    const m = NUMBERED.exec(f[0]);
    const h = NUMBERED.exec(f[1]);
    const numbered = m && h && m[2] === h[2];
    const [ref, heRef, n] = numbered ? [m[1], h[1], Number(m[2])] : [f[0], f[1], 0];
    row += 1;
    const ver = verOf(f[2], f[3]);
    if (!(cur && n && cur.ref === ref && cur.heRef === heRef && cur.ver === ver && cur.n + 1 === n)) {
      secs.push([row, ref, heRef, n, ver]);
    }
    cur = {ref, heRef, ver, n};
    texts.push([row, searchText(f[4])]);
  }
  return {secs, texts, last: row};
}

/** What all of `list` begin with */
export function commonStart(list) {
  if (!list.length) { return ''; }
  let least = list[0];
  let most = list[0];
  for (const s of list) { if (s < least) { least = s; } if (s > most) { most = s; } }
  let n = 0;
  while (n < least.length && n < most.length && least[n] === most[n]) { n += 1; }
  return least.slice(0, n);
}

async function insertRows(db, into, width, rows) {
  for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
    const part = rows.slice(i, i + ROWS_PER_INSERT);
    const marks = `(${Array(width).fill('?').join(',')})`;
    await db.runAsync(`INSERT INTO ${into} VALUES ${part.map(() => marks).join(',')}`, part.flat());
  }
}

async function dropBook(db, title, kind) {
  const old = await db.getAllAsync('SELECT id, first, last FROM book WHERE title = ? AND kind = ?', [title, kind]);
  for (const b of old) {
    if (b.last >= b.first) { await db.runAsync('DELETE FROM t WHERE rowid BETWEEN ? AND ?', [b.first, b.last]); }
    await db.runAsync('DELETE FROM sec WHERE book = ?', [b.id]);
    await db.runAsync('DELETE FROM bookver WHERE book = ?', [b.id]);
    await db.runAsync('DELETE FROM book WHERE id = ?', [b.id]);
  }
  return old.length;
}

/** Do `work(db)` as one step (all of it or none), after what is being written; then the list of books is read again */
function write(create, work) {
  const run = writing.catch(() => {}).then(async () => {
    const local = await openLocal(create);
    if (!local) { return null; }
    let out;
    await local.db.withTransactionAsync(async () => { out = await work(local.db); });
    const now = await contents(local.db);
    local.books = now.books;
    local.vers = now.vers;
    return out;
  });
  writing = run;
  return run;
}

/** Put a book's search lines in the phone's index, in place of those it had. kind: 'l' or 'x' (above). */
export function addLocalBook(title, lines, kind) {
  return write(true, async db => {
    await dropBook(db, title, kind);
    const vers = new Map((await db.getAllAsync('SELECT id, lang, title FROM ver')).map(v => [`${v.lang}|${v.title}`, v.id]));
    let nextVer = Math.max(0, ...vers.values());
    const newVers = [];
    const verOf = (lang, version) => {
      const key = `${lang}|${version}`;
      if (!vers.has(key)) { nextVer += 1; vers.set(key, nextVer); newVers.push([nextVer, lang, version]); }
      return vers.get(key);
    };
    const top = await db.getFirstAsync('SELECT max(last) AS n FROM book');
    const start = (top && top.n) || 0;
    const {secs, texts, last} = rowsOf(lines, start, verOf);
    if (!texts.length) { return 0; }
    const refStart = commonStart(secs.map(s => s[1]));
    const heRefStart = commonStart(secs.map(s => s[2]));
    const book = (await db.runAsync('INSERT INTO book(title, kind, first, last, ref, heRef) VALUES (?, ?, ?, ?, ?, ?)',
      [title, kind, start + 1, last, refStart, heRefStart])).lastInsertRowId;
    await insertRows(db, 'ver(id, lang, title)', 3, newVers);
    await insertRows(db, 'bookver(book, ver)', 2, [...new Set(secs.map(s => s[4]))].map(v => [book, v]));
    await insertRows(db, 'sec(first, book, ref, heRef, n, ver)', 6, secs.map(([first, ref, heRef, n, ver]) => [first, book, ref.slice(refStart.length), heRef.slice(heRefStart.length), n, ver]));
    await insertRows(db, 't(rowid, x)', 2, texts);
    return texts.length;
  });
}

/** Take a book's lines out (of one kind, or all). Never throws. */
export async function removeLocalBook(title, kind = null) {
  try {
    const local = await openLocal(false);
    if (!local || !local.books.some(b => b.title === title && (!kind || b.kind === kind))) { return false; }
    await write(false, async db => { for (const k of kind ? [kind] : ['l', 'x']) { await dropBook(db, title, k); } });
    return true;
  } catch (e) {
    console.log('searchDb: taking out', title, e && e.message);
    return false;
  }
}

/** The titles of the books the phone's own index has, of one kind */
export async function localBooks(kind) {
  await writing.catch(() => {});
  const local = await openLocal(false).catch(() => null);
  return new Set(local ? local.books.filter(b => b.kind === kind).map(b => b.title) : []);
}

/** {title: ["lang|version", ...]} of the hosted shelves' books */
export async function hostedDbVersions() {
  const out = {};
  for (const x of await openAll()) {
    if (x.local) { continue; }
    const name = new Map(x.vers.map(v => [v.id, `${v.lang}|${v.title}`]));
    const title = new Map(x.books.map(b => [b.id, b.title]));
    for (const {book, ver} of await x.db.getAllAsync('SELECT book, ver FROM bookver')) {
      if (title.has(book)) { (out[title.get(book)] = out[title.get(book)] || []).push(name.get(ver)); }
    }
  }
  for (const list of Object.values(out)) { list.sort(); }
  return out;
}

/** The titles in one hosted shelf */
export async function shelfTitles(id) {
  return (await openFile(HOSTED_DIR, `${id}.db`)).books.map(b => b.title);
}

/** A mark that changes when what can be searched does (for the results kept by offlineSearch.js) */
export async function searchDbStamp() {
  return (await openAll()).map(x => `${x.books.length}:${x.books.length ? x.books[x.books.length - 1].last : 0}`).join(',');
}

// ------------------------------------------------------------- a search

// what is written before a Hebrew word as part of it, one or two together (also the Gemara's ד)
const PREFIXES = ['ו', 'ה', 'ב', 'ל', 'מ', 'ש', 'כ', 'ד', 'וה', 'וב', 'ול', 'ומ', 'וש', 'וכ', 'וד', 'שה', 'שב', 'של', 'שמ', 'שכ',
  'מה', 'לה', 'בה', 'כה', 'מש', 'לכ', 'בש', 'כש', 'דה', 'דב', 'דל', 'דמ', 'דכ', 'כד', 'מד', 'ושה', 'ושב', 'ושל', 'וכש', 'ומה', 'לכש', 'כשה'];
const HEBREW = /[\u05d0-\u05ea]/;
const quoted = s => `"${s}"`;

/** The forms of a word looked for: as it is, and (Hebrew) with what may be written before it */
const formsOf = w => (HEBREW.test(w) && w.length > 1 ? [w, ...PREFIXES.map(p => p + w)] : [w]);

/**
 * The FTS5 queries of a search, best first: the words as a phrase; the words next to each other, the first with a
 * prefix and the last going on; all of them anywhere. A single letter is only looked for as a word.
 */
export function matchQueries(words, exact = false) {
  if (!words.length) { return []; }
  const goesOn = w => (w.length > 1 ? '*' : '');
  const out = [quoted(words.join(' '))];
  if (exact) { return out; }
  const last = words[words.length - 1];
  if (words.length > 1) {
    out.push(formsOf(words[0]).map(f => `${quoted([f, ...words.slice(1)].join(' '))}${goesOn(last)}`).join(' OR '));
  }
  out.push(words.map(w => `(${formsOf(w).map(f => `${quoted(f)}${goesOn(w)}`).join(' OR ')})`).join(' AND '));
  return out;
}

/** The rows of `books` (in order) as [from, to] stretches */
export function rangesOf(books, wanted) {
  const out = [];
  let joined = false;
  for (const b of books) {
    if (!wanted.has(b.id)) { joined = false; continue; }
    if (joined) { out[out.length - 1][1] = b.last; } else { out.push([b.first, b.last]); }
    joined = true;
  }
  return out;
}

async function rowsFor(x, match, limit) {
  const {db, ranges, all, wantedIds, hiddenVers} = x;
  const hidden = hiddenVers.length ? ` AND s.ver NOT IN (${hiddenVers.join(',')})` : '';
  const sql = more => `SELECT t.rowid AS row, s.first, s.n, s.ref, s.heRef, s.book, s.ver FROM t CROSS JOIN sec s
    WHERE t MATCH ?${more}${hidden} AND s.first = (SELECT first FROM sec WHERE first <= t.rowid ORDER BY first DESC LIMIT 1)
    ORDER BY t.rowid LIMIT ?`;
  if (all) { return db.getAllAsync(sql(''), [match, limit]); }
  if (ranges.length > MANY_RANGES) { return db.getAllAsync(sql(` AND s.book IN (${wantedIds.join(',')})`), [match, limit]); }
  const out = [];
  for (const [from, to] of ranges) {
    if (out.length >= limit) { break; }
    out.push(...await db.getAllAsync(sql(' AND t.rowid BETWEEN ? AND ?'), [match, from, to, limit - out.length]));
  }
  return out;
}

/**
 * The segments with `words` (as searchText has them), at most `limit` of each closeness from each index:
 * [{tier, title, ref, heRef, sectionRef, n, lang, version}] - tier 0 the phrase, 1 near it, 2 anywhere. null: there
 * is no index on the phone.
 * bookWanted(title, isLocal), versionHidden(lang, version): what is not to be shown is not looked for.
 */
export async function searchDbs(words, {exact = false, limit = 1000, bookWanted = () => true, versionHidden = () => false} = {}) {
  const dbs = await openAll();
  if (!dbs.length) { return null; }
  const asked = dbs.map(x => {
    const wanted = new Set(x.books.filter(b => bookWanted(b.title, x.local)).map(b => b.id));
    return {
      ...x, wanted, wantedIds: [...wanted], all: wanted.size === x.books.length, ranges: rangesOf(x.books, wanted),
      hiddenVers: x.vers.filter(v => versionHidden(v.lang, v.title)).map(v => v.id),
      book: new Map(x.books.map(b => [b.id, b])), ver: new Map(x.vers.map(v => [v.id, v])), seen: new Set(),
    };
  }).filter(x => x.wanted.size);
  const out = [];
  const queries = matchQueries(words, exact);
  for (let q = 0; q < queries.length && out.length < limit; q++) {
    const tier = q === queries.length - 1 && !exact && q > 0 ? 2 : q;
    const found = await Promise.all(asked.map(x => rowsFor(x, queries[q], limit + x.seen.size)
      .catch(e => { console.log('searchDb: search', e && e.message); return []; })));
    found.forEach((rows, i) => {
      const x = asked[i];
      for (const r of rows) {
        if (x.seen.has(r.row)) { continue; }
        x.seen.add(r.row);
        const n = r.n ? r.n + r.row - r.first : 0;
        const v = x.ver.get(r.ver);
        const b = x.book.get(r.book);
        const ref = `${b.ref || ''}${r.ref}`;
        const heRef = `${b.heRef || ''}${r.heRef}`;
        out.push({
          tier, title: b.title, sectionRef: ref, n, lang: v.lang, version: v.title,
          ref: n ? `${ref}:${n}` : ref, heRef: n ? `${heRef}:${n}` : heRef,
        });
      }
    });
  }
  return out;
}
