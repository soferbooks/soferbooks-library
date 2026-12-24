/**
 * The search index (searchDb.js, searchDbPacks.js, offlineSearch.js), on a real SQLite.
 * SYNTHETIC TEST FIXTURE - short made-up lines under real book names; not to be shown as the books' text.
 */
import fs from 'fs';
import path from 'path';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {_makeDb, openDatabaseAsync} from 'expo-sqlite';
import {unzip} from 'react-native-zip-archive';
import {
  SCHEMA, addLocalBook, removeLocalBook, localBooks, searchDbs, closeSearchDbs, matchQueries, rangesOf, rowsOf, hostedDbVersions,
} from '../searchDb';
import {searchText, findWords} from '../searchText';
import {syncSearchDb, hasWholeSearchDb, searchDbUrl, shelvesFor} from '../searchDbPacks';
import {executeOfflineQuery, executeSearchQuery, clearOfflineSearchCache} from '../offlineSearch';
import * as offline from '../offline';

jest.mock('react-native-zip-archive', () => ({unzip: jest.fn()}));

const TOOLS = path.join(__dirname, '../tools/search-db');
const line = (ref, he, lang, version, text) => [ref, he, lang, version, text].join('\t');

/** A shelf as build_search_db.py makes it */
function shelf(where, books) {
  return _makeDb(where, db => {
    SCHEMA.forEach(s => db.exec(s.replace('CONTENTLESS', 'columnsize=0')));
    const vers = new Map();
    let row = 0;
    for (const [title, lines] of Object.entries(books)) {
      const {secs, texts, last} = rowsOf(lines, row, (l, v) => {
        const k = `${l}|${v}`;
        if (!vers.has(k)) { vers.set(k, vers.size + 1); db.prepare('INSERT INTO ver VALUES (?,?,?)').run(vers.size, l, v); }
        return vers.get(k);
      });
      const id = Number(db.prepare("INSERT INTO book(title,kind,first,last) VALUES (?,'h',?,?)").run(title, row + 1, last).lastInsertRowid);
      secs.forEach(([first, ref, heRef, n, ver]) => db.prepare('INSERT INTO sec VALUES (?,?,?,?,?,?)').run(first, id, ref, heRef, n, ver));
      new Set(secs.map(s => s[4])).forEach(v => db.prepare('INSERT INTO bookver VALUES (?,?)').run(id, v));
      texts.forEach(t => db.prepare('INSERT INTO t(rowid,x) VALUES (?,?)').run(...t));
      row = last;
    }
  });
}

const GENESIS = [
  line('Genesis 1:1', 'בראשית א:1', 'he', 'M', 'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹקִ֑ים אֵ֥ת הַשָּׁמַ֖יִם'),
  line('Genesis 1:2', 'בראשית א:2', 'he', 'M', 'עַל־הָאָ֖רֶץ וְהַשָּׁמַ֥יִם'),
  line('Genesis 1:3', 'בראשית א:3', 'he', 'M', 'רש"י אמר ברא דבר'),
  line('Genesis 1:1', 'בראשית א:1', 'en', 'JPS', 'In the beginning of everything'),
  line('Genesis 2:1', 'בראשית ב:1', 'en', 'JPS', 'the heavens began; a beginning'),
];
const RASHI = [line('Rashi on Genesis 1:1:1', 'רש"י על בראשית א:א:1', 'he', 'V', 'בראשית ברא - אמר רבי')];

beforeEach(async () => {
  await closeSearchDbs();
  FileSystem.clear();
  await AsyncStorage.clear();
  clearOfflineSearchCache();
  jest.restoreAllMocks();
  global.Sefaria = {
    booksDict: {Genesis: 1, 'Rashi on Genesis': 1, Extra: 1},
    index: t => (t.startsWith('Rashi') ? {dependence: 'Commentary'} : {}),
    categoriesForTitle: t => (t === 'Extra' ? ['Other'] : ['Tanakh', t]),
  };
});

const onPhone = async (...titles) => { for (const t of titles) { await FileSystem.writeAsStringAsync(`library/${t}.zip`, 'zip'); } };
const refs = rows => rows.map(r => r.ref);

test('the tables and the text are the same here and in the maker', () => {
  expect(JSON.parse(fs.readFileSync(path.join(TOOLS, 'schema.json'), 'utf8')).statements).toEqual(SCHEMA);
  for (const c of JSON.parse(fs.readFileSync(path.join(TOOLS, 'cases.json'), 'utf8'))) { expect(searchText(c.text)).toBe(c.search); }
});

test('phrase first, then near it, then anywhere; prefixes, points, maqaf and quote marks', async () => {
  shelf('library/searchdb/a.db', {Genesis: GENESIS, 'Rashi on Genesis': RASHI});
  const got = await searchDbs(['ברא', 'אלקים']);
  expect(got).toEqual([{tier: 0, title: 'Genesis', sectionRef: 'Genesis 1', n: 1, ref: 'Genesis 1:1', heRef: 'בראשית א:1', lang: 'he', version: 'M'}]);
  expect((await searchDbs(['שמים'])).map(r => [r.ref, r.tier])).toEqual([['Genesis 1:1', 2], ['Genesis 1:2', 2]]);
  expect(refs(await searchDbs(['על', 'הארץ']))).toEqual(['Genesis 1:2']);
  expect(refs(await searchDbs(['רשי']))).toEqual(['Genesis 1:3']);
  expect((await searchDbs(['אמר', 'ברא'])).map(r => [r.ref, r.tier])).toEqual([['Genesis 1:3', 0], ['Rashi on Genesis 1:1:1', 2]]);
  expect(refs(await searchDbs(['begin']))).toEqual(['Genesis 1:1', 'Genesis 2:1']);
  expect(refs(await searchDbs(['begin'], {exact: true}))).toEqual([]);
  expect(await searchDbs(['egin'])).toEqual([]);
});

test('hidden versions and unwanted books are not looked for; the limit is of what may be shown', async () => {
  shelf('library/searchdb/a.db', {Genesis: GENESIS, Extra: [line('Extra 1', 'x', 'en', 'E', 'beginning')], 'Rashi on Genesis': RASHI});
  expect(refs(await searchDbs(['begin'], {versionHidden: (l, v) => v === 'JPS'}))).toEqual(['Extra 1']);
  expect(refs(await searchDbs(['begin'], {bookWanted: t => t === 'Extra', limit: 1}))).toEqual(['Extra 1']);
  expect(await hostedDbVersions()).toEqual({Genesis: ['en|JPS', 'he|M'], Extra: ['en|E'], 'Rashi on Genesis': ['he|V']});
  const books = [{id: 1, first: 1, last: 5}, {id: 2, first: 6, last: 6}, {id: 3, first: 7, last: 9}];
  expect(rangesOf(books, new Set([1, 2]))).toEqual([[1, 6]]);
  expect(rangesOf(books, new Set([1, 3]))).toEqual([[1, 5], [7, 9]]);
});

test('no index: null; what a reader types is never read as SQLite\'s own search language', async () => {
  expect(await searchDbs(['x'])).toBe(null);
  shelf('library/searchdb/a.db', {Genesis: GENESIS});
  for (const odd of ['NOT', '*', '(a', 'x:y', '^b', 'a-b', '-']) { await expect(searchDbs([searchText(odd)])).resolves.toEqual(expect.any(Array)); }
  expect(matchQueries(['א', 'ב'])[2]).toBe('("א") AND ("ב")');
});

test('the phone\'s own lines: put in, put in again, taken out; two at once', async () => {
  await Promise.all([addLocalBook('Extra', GENESIS, 'x'), addLocalBook('Genesis', RASHI, 'l')]);
  expect(await localBooks('x')).toEqual(new Set(['Extra']));
  await addLocalBook('Extra', [line('Extra 5', 'x', 'he', 'E', 'מילה חדשה')], 'x');
  expect(await searchDbs(['אלקים'])).toEqual([]);
  expect((await searchDbs(['חדשה']))[0]).toMatchObject({ref: 'Extra 5', n: 0, title: 'Extra'});
  expect(await removeLocalBook('Extra')).toBe(true);
  expect(await searchDbs(['חדשה'])).toEqual([]);
  expect(refs(await searchDbs(['אמר']))).toEqual(['Rashi on Genesis 1:1:1']);
});

test('a sefer\'s name is kept once; an index made before that goes on, its books as they were', async () => {
  await addLocalBook('Extra', [line('Extra, S1:1', 'ספר, א:1', 'he', 'E', 'מילה'), line('Extra, S2:1', 'ספר, ב:1', 'he', 'E', 'חדשה')], 'x');
  const db = await openDatabaseAsync('local.db', {}, 'local_search/');
  expect(await db.getAllAsync('SELECT b.ref, b.heRef, s.ref AS r, s.heRef AS h FROM sec s JOIN book b ON b.id = s.book'))
    .toEqual([{ref: 'Extra, S', heRef: 'ספר, ', r: '1', h: 'א'}, {ref: 'Extra, S', heRef: 'ספר, ', r: '2', h: 'ב'}]);
  expect((await searchDbs(['חדשה']))[0]).toMatchObject({ref: 'Extra, S2:1', heRef: 'ספר, ב:1', sectionRef: 'Extra, S2'});
  // as version 1 made it: whole refs, no columns for the names
  await closeSearchDbs();
  await db.execAsync("UPDATE sec SET ref = 'Extra, S' || ref, heRef = 'ספר, ' || heRef; ALTER TABLE book DROP COLUMN ref; ALTER TABLE book DROP COLUMN heRef; PRAGMA user_version = 1");
  expect(refs(await searchDbs(['חדשה']))).toEqual(['Extra, S2:1']);
  await addLocalBook('Other', [line('Other 5', 'אחר', 'he', 'E', 'חדשה')], 'x');
  expect(refs(await searchDbs(['חדשה']))).toEqual(['Extra, S2:1', 'Other 5']);
});

test('closed as FTS5 needs: its own statements are left to it (else the app crashes when search is turned off)', async () => {
  openDatabaseAsync.mockClear();
  await addLocalBook('Extra', GENESIS, 'x');
  expect(openDatabaseAsync.mock.calls[0][1]).toMatchObject({finalizeUnusedStatementsBeforeClosing: false});
});

test('a damaged local index is made again', async () => {
  await FileSystem.writeAsStringAsync('local_search/local.db', 'damaged');
  await addLocalBook('Extra', [line('Extra 5', 'x', 'he', 'E', 'מילה')], 'x');
  expect(refs(await searchDbs(['מילה']))).toEqual(['Extra 5']);
});

test('a search: main texts first, text from the book around the words, books not on the phone left out', async () => {
  shelf('library/searchdb/a.db', {'Rashi on Genesis': RASHI, Genesis: GENESIS});
  await onPhone('Genesis', 'Rashi on Genesis');
  const read = jest.spyOn(offline, 'segmentTextOffline').mockImplementation(async s => `<b>${s.sectionRef}</b> בְּרֵאשִׁ֖ית בָּרָ֣א`);
  const r = await executeOfflineQuery({query: 'בראשית ברא', size: 1});
  expect(r.hits.total).toBe(2);
  expect(r.hits.hits[0]._source).toMatchObject({ref: 'Genesis 1:1', version: 'M'});
  expect(r.hits.hits[0].highlight.exact).toEqual(['Genesis 1 בְּרֵאשִׁ֖ית בָּרָ֣א']);
  expect(read).toHaveBeenCalledTimes(1);            // (only those shown are read)
  expect(r.aggregations.path.buckets).toContainEqual({key: 'Tanakh', doc_count: 2});
  await executeOfflineQuery({query: 'בראשית ברא', size: 1});
  expect(read).toHaveBeenCalledTimes(1);
  const inRashi = await executeOfflineQuery({query: 'בראשית', applied_filters: ['Tanakh/Rashi on Genesis']});
  expect(inRashi.hits.hits.map(h => h._source.ref)).toEqual(['Rashi on Genesis 1:1:1']);
  await FileSystem.deleteAsync('library/Genesis.zip');
  clearOfflineSearchCache();
  expect((await executeOfflineQuery({query: 'בראשית ברא'})).hits.hits.map(h => h._source.ref)).toEqual(['Rashi on Genesis 1:1:1']);
});

test('the reader\'s own books beside Sefaria\'s online results: their text is read too', async () => {
  await addLocalBook('Extra', [line('Extra 1:1', 'x:1', 'he', 'E', 'מילה')], 'x');
  await onPhone('Extra');
  jest.spyOn(offline, 'segmentTextOffline').mockImplementation(async () => 'זו מילה');
  const online = jest.fn(async () => ({hits: {hits: [{_id: 'o'}], total: 1}}));
  const r = await executeSearchQuery({query: 'מילה', size: 5}, {online, isLocalOnly: t => t === 'Extra'});
  expect(r.hits.hits[0].highlight.exact).toEqual(['זו מילה']);
  expect(r.hits.hits[1]).toEqual({_id: 'o'});
});

test('findWords gives the place in the text as it is', () => {
  const t = 'אמר עַל־הָאָ֖רֶץ וגו׳';
  expect(t.slice(findWords(t, ['על', 'הארץ']))).toBe('עַל־הָאָ֖רֶץ וגו׳');
  expect(findWords(t, ['שמים'])).toBe(-1);
});

describe('downloading the shelves', () => {
  const LIST = {format: 1, packages: {'COMPLETE LIBRARY': ['a', 'b'], TORAH: ['a']},
    shards: {a: {name: 'search-a.db.zip', size: 5, sha256: 'A', bytes: 9}, b: {name: 'search-b.db.zip', size: 5, sha256: 'B', bytes: 9}}};
  let got;
  beforeEach(() => {
    global.fetch = jest.fn(async url => ({ok: url === `${searchDbUrl()}/search-db.json`, json: async () => LIST}));
    got = [];
    const make = {a: {Genesis: GENESIS}, b: {'Rashi on Genesis': RASHI}};
    unzip.mockImplementation(async (from, to) => {
      const id = /search-(.)/.exec(from)[1];
      if (make[id]) { shelf(`${to}searchdb/${id}.db`, make[id]); }
    });
  });
  const download = async (base, asset) => { got.push(asset.name); await FileSystem.writeAsStringAsync(`work/${asset.name}`, 'z'); return `work/${asset.name}`; };

  test('what the packages need, once; the old search files it replaces go', async () => {
    expect(shelvesFor(LIST, ['TORAH', 'nothing'])).toEqual(['a']);
    await FileSystem.writeAsStringAsync('library/Genesis_search.txt', 'old');
    await FileSystem.writeAsStringAsync('library/Other_search.txt', 'old');
    expect(await syncSearchDb(['TORAH'], download)).toEqual({downloaded: ['search-a.db.zip'], failed: []});
    expect((await FileSystem.getInfoAsync('library/Genesis_search.txt')).exists).toBe(false);
    expect((await FileSystem.getInfoAsync('library/Other_search.txt')).exists).toBe(true);
    expect(refs(await searchDbs(['אלקים']))).toEqual(['Genesis 1:1']);
    expect(await hasWholeSearchDb()).toBe(false);
    await syncSearchDb(['COMPLETE LIBRARY'], download);
    expect(got).toEqual(['search-a.db.zip', 'search-b.db.zip']);
    expect(await hasWholeSearchDb()).toBe(true);
    LIST.shards.a.sha256 = 'A2';
    await syncSearchDb(['COMPLETE LIBRARY'], download);
    expect(got).toHaveLength(3);
    LIST.shards.a = {...LIST.shards.a, sha256: 'A3', same: ['A2']};      // (made another way, finds the same: not again)
    await syncSearchDb(['COMPLETE LIBRARY'], download);
    expect(got).toHaveLength(3);
  });

  test('a file that is not an index is not kept, and is asked for again', async () => {
    unzip.mockImplementation(async (from, to) => { await FileSystem.writeAsStringAsync(`${to}searchdb/a.db`, 'broken'); });
    expect((await syncSearchDb(['TORAH'], download)).failed).toEqual(['search-a.db.zip']);
    expect((await FileSystem.getInfoAsync('library/searchdb/a.db')).exists).toBe(false);
    global.fetch = jest.fn(async () => { throw new Error('offline'); });
    expect(await syncSearchDb(['TORAH'], download)).toBe(null);
  });
});
