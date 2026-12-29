/**
 * Sofer's own editions of Sefaria's books (soferEditions.js): the bold Onkelos and Shekalim's English, read
 * offline beside Sefaria's book, never its default; and downloaded from the release (packs.js).
 */
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import md5 from 'md5';
import Sefaria from '../sefaria';
import {
  EDITIONS_DIR, folderName, addVersions, clearSoferEditions, editionsOf,
} from '../soferEditions';
import {planPacks, syncPacks, loadPackState} from '../packs';

jest.mock('react-native-zip-archive', () => {
  const fs = require('expo-file-system/legacy');
  return {
    unzip: jest.fn(async (zipPath, dest) => {
      const entries = JSON.parse(await fs.readAsStringAsync(zipPath));
      for (const [name, content] of Object.entries(entries)) {
        await fs.writeAsStringAsync(`${dest}/${name}`, content);
      }
      return dest;
    }),
  };
});

const BOLD = 'Sofer Library, additions in bold';
const METSUDAH = 'Sifsei Chachomim Chumash, Metsudah Publications, 2009';
const TITLE = 'Onkelos Genesis';
const STEM = 'Onkelos Genesis 1';
const h8 = v => md5(v).substring(0, 8);
const boldEntry = {
  language: 'he', title: TITLE, versionTitle: BOLD, license: 'Public Domain', isPrimary: false, priority: 0,
  soferEdition: true, calCredit: true, credit: {en: 'The bold ...', he: 'ההדגשה ...'},
  files: [`${STEM}.${h8(BOLD)}.he.json`],
};

async function writeBook() {
  const dd = FileSystem.documentDirectory;
  await FileSystem.writeAsStringAsync(encodeURI(`${dd}/${TITLE}_index.json`), JSON.stringify({
    title: TITLE, schema: {nodeType: 'JaggedArrayNode', depth: 2, addressTypes: ['Integer', 'Integer']},
    versions: [{language: 'he', versionTitle: METSUDAH, priority: 1}],
  }));
  await FileSystem.writeAsStringAsync(encodeURI(`${dd}/${STEM}.metadata.json`), JSON.stringify({
    ref: STEM, heRef: 'א', indexTitle: TITLE, sectionRef: STEM,
    versions: [{language: 'he', versionTitle: METSUDAH}], links: [[], []],
  }));
  await FileSystem.writeAsStringAsync(encodeURI(`${dd}/${STEM}.${h8(METSUDAH)}.he.json`), JSON.stringify(['בקדמין', 'וארעא']));
}

async function writeEditions(entry = boldEntry) {
  const dir = `${EDITIONS_DIR}/${TITLE}`;
  await FileSystem.writeAsStringAsync(`${dir}/${TITLE}_versions.json`,
    JSON.stringify({title: TITLE, sha256: 'e1', versions: [entry]}));
  await FileSystem.writeAsStringAsync(`${dir}/${STEM}.${h8(BOLD)}.he.json`, JSON.stringify(['<b>בקדמין</b>', 'וארעא']));
}

describe('read offline beside Sefaria\'s book', () => {
  let savedIndex;
  let savedBooks;
  beforeEach(async () => {
    FileSystem.clear();
    clearSoferEditions();
    Sefaria._jsonSectionData = {};
    savedIndex = Sefaria._index;
    savedBooks = Sefaria.booksDict;
    Sefaria._index = {...savedIndex, [TITLE]: {title: TITLE, heTitle: 'תרגום אונקלוס על בראשית', categories: ['Tanakh', 'Targum', 'Onkelos']}};
    Sefaria.booksDict = {...savedBooks, [TITLE]: 1};
    await writeBook();
  });
  afterEach(() => {
    Sefaria._index = savedIndex;
    Sefaria.booksDict = savedBooks;
  });

  test('the edition asked for is read from its own folder; Sefaria\'s stays the default', async () => {
    await writeEditions();
    const {loadTextOffline, loadTextIndexOffline} = require('../offline');
    const bold = await loadTextOffline(STEM, {he: BOLD}, true);
    expect(bold.textContent.content[0].he).toBe('<b>בקדמין</b>');
    expect(bold.textContent.versions.map(v => v.versionTitle)).toEqual([METSUDAH, BOLD]);
    const plain = await loadTextOffline(STEM, {}, true);
    expect(plain.textContent.content[0].he).toBe('בקדמין');
    const index = await loadTextIndexOffline(TITLE);
    const v = index.versions.find(x => x.versionTitle === BOLD);
    expect(v).toMatchObject({calCredit: true, soferEdition: true, license: 'Public Domain'});
    expect(v.files).toBeUndefined();
    // (in the reader's list of versions, and not counted a translation - AboutBox.js; its file says isPrimary: false)
    expect(v).toMatchObject({isPrimary: true, isSource: true});
    expect(index.versions[0].versionTitle).toBe(METSUDAH);
  });

  test('without the editions downloaded, the book is as Sefaria made it', async () => {
    const {loadTextOffline, loadTextIndexOffline} = require('../offline');
    const r = await loadTextOffline(STEM, {}, true);
    expect(r.textContent.versions.map(v => v.versionTitle)).toEqual([METSUDAH]);
    expect((await loadTextIndexOffline(TITLE)).versions.map(v => v.versionTitle)).toEqual([METSUDAH]);
  });

  test('a section the edition has no file for does not list it', async () => {
    await writeEditions({...boldEntry, files: [`Onkelos Genesis 2.${h8(BOLD)}.he.json`]});
    const {loadTextOffline} = require('../offline');
    const r = await loadTextOffline(STEM, {}, true);
    expect(r.textContent.versions.map(v => v.versionTitle)).toEqual([METSUDAH]);
  });
});

test('addVersions adds only what is new, at the end, without its files', () => {
  const list = [{versionTitle: 'A', language: 'he'}];
  expect(addVersions(list, [])).toBe(list);
  expect(addVersions(list, [{versionTitle: 'A', language: 'he', files: []}, {versionTitle: 'B', language: 'en', files: ['x']}]))
    .toEqual([{versionTitle: 'A', language: 'he'}, {versionTitle: 'B', language: 'en'}]);
  expect(folderName('Shekalim: a/b?')).toBe('Shekalim%3A a%2Fb%3F');
});

describe('downloaded from the release', () => {
  const BASE = 'https://github.com/soferbooks/soferbooks-library-data/releases/latest/download';
  const TAGGED = 'https://github.com/soferbooks/soferbooks-library-data/releases/download/library-2026-12-18';
  const manifest = (sha = 'e1') => ({
    format: 1, tag: 'library-2026-12-18',
    sofer_editions: {name: 'sofer-editions.zip', size: 0, sha256: sha, books: {[TITLE]: {sha256: 'b1'}}},
  });
  const serve = m => {
    global.fetch = jest.fn(async url => (url === `${BASE}/manifest.json`
      ? {ok: true, json: async () => m} : {ok: false, json: async () => null}));
    FileSystem.setRemote(`${TAGGED}/sofer-editions.zip`, JSON.stringify({
      [`_sofer_editions/${TITLE}/${TITLE}_versions.json`]: JSON.stringify({title: TITLE, sha256: 'b1', versions: [boldEntry]}),
      [`_sofer_editions/${TITLE}/${STEM}.${h8(BOLD)}.he.json`]: JSON.stringify(['<b>x</b>']),
    }));
  };
  beforeEach(async () => {
    FileSystem.clear();
    clearSoferEditions();
    await AsyncStorage.clear();
    FileSystem.downloadAsync.mockClear();
  });

  test('planned while one of its books is on the phone; kept while unchanged', () => {
    const present = {books: new Set([TITLE]), soferEditions: false};
    expect(planPacks(manifest(), [], {}, present).soferEditions.name).toBe('sofer-editions.zip');
    expect(planPacks(manifest(), [], {}, {books: new Set(['Genesis'])}).soferEditions).toBe(null);
    const kept = planPacks(manifest(), [], {soferEditions: 'e1'}, {...present, soferEditions: true});
    expect(kept.soferEditions).toBe(null);
    expect(kept.keep.soferEditions).toBe('e1');
    expect(planPacks(manifest('e2'), [], {soferEditions: 'e1'}, {...present, soferEditions: true}).soferEditions.sha256).toBe('e2');
  });

  test('installed into library/_sofer_editions, once; also by an update check by itself', async () => {
    serve(manifest());
    await FileSystem.writeAsStringAsync(`library/${TITLE}.zip`, 'zip');
    let result = await syncPacks([], {base: BASE, smallOnly: true});
    expect(result.downloaded).toEqual(['sofer-editions.zip']);
    expect((await loadPackState()).soferEditions).toBe('e1');
    expect((await editionsOf(TITLE)).map(v => v.versionTitle)).toEqual([BOLD]);
    result = await syncPacks([], {base: BASE});
    expect(result.downloaded).toEqual([]);
  });
});

test('an edition the website team marks the default is opened first, Hebrew or English; else as before', () => {
  const { withPreferredHebrew, _resetPreferredMissing } = require('../offlineOnline');
  _resetPreferredMissing();
  const saved = Sefaria._index;
  const savedBooks = Sefaria.booksDict;
  Sefaria._index = {...saved, 'Jerusalem Talmud Shekalim': {title: 'Jerusalem Talmud Shekalim', categories: ['Talmud', 'Yerushalmi']}};
  Sefaria.booksDict = {...savedBooks, 'Jerusalem Talmud Shekalim': 1};
  try {
    const defs = [{language: 'en', versionTitle: 'Ours in English', default: true}];
    expect(withPreferredHebrew('Jerusalem Talmud Shekalim 1:1', {}, defs)).toEqual({en: 'Ours in English'});
    expect(withPreferredHebrew('Jerusalem Talmud Shekalim 1:1', {en: 'Chosen'}, defs)).toEqual({en: 'Chosen'});
    const none = {};
    expect(withPreferredHebrew('Jerusalem Talmud Shekalim 1:1', none, [])).toBe(none);
  } finally {
    Sefaria._index = saved;
    Sefaria.booksDict = savedBooks;
  }
});

test('Onkelos not downloaded: a passage alone is asked for in the next edition when Sefaria has not Sofer\'s', async () => {
  const api = require('../api');
  const { loadText, _resetPreferredMissing } = require('../offlineOnline');
  _resetPreferredMissing();
  FileSystem.clear();
  const index = Sefaria._index;
  const books = Sefaria.booksDict;
  Sefaria._index = {...index, [TITLE]: {title: TITLE, heTitle: 'x', categories: ['Tanakh', 'Targum', 'Onkelos', 'Torah']}};
  Sefaria.booksDict = {...books, [TITLE]: 1};
  const asked = [];
  const spy = jest.spyOn(api, '_request').mockImplementation(async (ref, type, urlify, {versions}) => {
    asked.push(versions.he);
    return versions.he === BOLD
      ? {text: 'en', he: [], sectionRef: 'Onkelos Genesis 49', nonExistantVersions: {he: BOLD}}
      : {text: 'en', he: 'בנימן', sectionRef: 'Onkelos Genesis 49'};
  });
  const {result} = await loadText('Onkelos Genesis 49:27', false, null, true, true);
  expect(asked).toEqual([BOLD, METSUDAH]);
  expect(result.he).toBe('בנימן');
  spy.mockRestore();
  Sefaria._index = index;
  Sefaria.booksDict = books;
});
