/**
 * The section before and after a book's first section: from the names in its zip, without unpacking the
 * book (Bereishis on a tablet: 1,743 files, 8 s before the text showed). SYNTHETIC TEST FIXTURES.
 */
import * as FileSystem from 'expo-file-system/legacy';
import {unzip, extractPrefix, listEntries} from 'react-native-zip-archive';
import md5 from 'md5';

jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const P = {OS: 'android', Version: 34, select: o => (o.android !== undefined ? o.android : o.default)};
  return {__esModule: true, default: P, ...P};
});
jest.mock('react-native-zip-archive', () => ({unzip: jest.fn(), extractPrefix: jest.fn(), listEntries: jest.fn()}));

const T = 'Test Book', V = 'V', hash = md5(V).substring(0, 8);
const section = n => ({ref: `${T} ${n}`, sectionRef: `${T} ${n}`, heRef: '', indexTitle: T, heTitle: 'ספר', links: [[]],
  versions: [{versionTitle: V, language: 'he'}], prev: null, next: null});
const zip = {[`${T}_index.json`]: {title: T, schema: {nodeType: 'JaggedArrayNode', depth: 2, addressTypes: ['Integer', 'Integer'], sectionNames: ['Chapter', 'Verse']}}};
for (const n of [1, 2, 3]) {
  zip[`${T} ${n}.metadata.json`] = section(n);
  zip[`${T} ${n}.${hash}.he.json`] = [`פרק ${n}`];
}
const {openDir} = require('../storage');
const put = async (names) => { for (const n of names) { await FileSystem.writeAsStringAsync(`${openDir ? openDir() : ''}/${n}`, JSON.stringify(zip[n])); } return names.length; };

beforeEach(async () => {
  FileSystem.clear();
  jest.clearAllMocks();
  unzip.mockImplementation(async () => { await put(Object.keys(zip)); return 'ok'; });
  extractPrefix.mockImplementation(async (z, to, prefix) => put(Object.keys(zip).filter(n => n.startsWith(prefix))));
  listEntries.mockImplementation(async (z, suffix) => Object.keys(zip).filter(n => n.endsWith(suffix)));
  global.Sefaria = {
    _jsonSectionData: {}, _jsonData: {}, textTitleForRef: () => T, refUpOne: r => r.replace(/[:.]\d+$/, ''), refMissingColon: r => r,
    cacheCurrVersionsBySection: jest.fn(), cacheVersionsAvailableBySection: jest.fn(), primaryCategoryForTitle: () => 'Halakhah',
    debugNoLibrary: false, util: {objectHasNonNullValues: o => !!o && Object.values(o).some(v => v != null)},
  };
  await FileSystem.writeAsStringAsync(`/library/${T}.zip`, 'zip');
});
afterEach(() => { delete global.Sefaria; });
const open = async n => (await require('../offline').loadTextOffline(`${T} ${n}`, {}, true)).textContent;

test('the first section opens with only its own files and its neighbour\'s', async () => {
  const first = await open(1);
  expect(first.content.map(c => c.he)).toEqual(['פרק 1']);
  expect([first.prev, first.next]).toEqual([null, `${T} 2`]);
  expect(unzip).not.toHaveBeenCalled();
  expect(extractPrefix.mock.calls.map(c => c[2])).not.toContain(`${T} 3.`);
  const middle = await open(2);
  expect([middle.prev, middle.next]).toEqual([`${T} 1`, `${T} 3`]);
  expect(listEntries).toHaveBeenCalledTimes(1);
  expect(unzip).not.toHaveBeenCalled();
});

test('where the names cannot be listed (iPhone) the book is unpacked, with the same answer', async () => {
  listEntries.mockImplementation(async () => null);
  const first = await open(1);
  expect([first.prev, first.next]).toEqual([null, `${T} 2`]);
  expect(unzip).toHaveBeenCalledTimes(1);
});

test('a section the sefer has not is known from the names in its zip: nothing is unpacked', async () => {
  listEntries.mockImplementation(async (z, suffix) => Object.keys(zip).filter(n => n.endsWith(suffix)));
  await FileSystem.writeAsStringAsync(`/library/${T}.zip`, 'another zip');
  for (const ref of ['2a', '9', '9:1']) { await expect(open(ref)).rejects.toBe('Missing offline data'); }
  expect(unzip).not.toHaveBeenCalled();
  expect(listEntries).toHaveBeenCalledTimes(1);
  expect((await open(3)).content.map(c => c.he)).toEqual(['פרק 3']);
});
