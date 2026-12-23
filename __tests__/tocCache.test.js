/**
 * The finished list of books is kept from one start to the next (tocCache.js), and made again when anything it
 * is made from changes. SYNTHETIC TEST FIXTURE - not real books.
 */
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as tocCache from '../tocCache';
import * as offline from '../offline';
import * as extras from '../extras';
import * as shomer from '../shomer';
import '../sefaria';
import { configForPreset } from '../shomer/presets';

const TOC = () => [{ category: 'Tanakh', heCategory: 'תנ"ך', contents: [
  { title: 'Genesis', heTitle: 'בראשית', categories: ['Tanakh'], enShortDesc: '' },
  { title: 'Orot', heTitle: 'אורות', categories: ['Tanakh'], enShortDesc: '' },
] }];
const stamps = {};
let read;

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  FileSystem.clear();
  FileSystem.documentDirectory = 'doc/';
  for (const k of Object.keys(stamps)) { delete stamps[k]; }
  FileSystem.getInfoAsync.mockImplementation(async p => (stamps[p] ? { exists: true, size: 5, modificationTime: stamps[p] } : { exists: false }));
  read = jest.spyOn(offline, 'openFileInSources').mockImplementation(async () => TOC());
  extras._reset({});
  shomer.setConfig(configForPreset('centrist_mo'));
  read.mockClear();
});
afterEach(() => { FileSystem.documentDirectory = undefined; jest.useRealTimers(); jest.restoreAllMocks(); });

const load = async () => { read.mockClear(); await Sefaria._loadTOC(); return read.mock.calls.length; };
const settle = async () => { jest.advanceTimersByTime(tocCache.SAVE_AFTER_MS + 1); for (let i = 0; i < 30; i++) { await new Promise(r => setImmediate(r)); } };

test('the second start reads the kept list, the same as the one made', async () => {
  expect(await load()).toBe(1);
  const made = JSON.stringify([Sefaria.toc, Sefaria.booksDict, shomer.getHiddenBooks()]);
  await settle();
  shomer.restoreToc({}); Sefaria.toc = null; Sefaria.booksDict = {};
  expect(await load()).toBe(0);
  expect(JSON.stringify([Sefaria.toc, Sefaria.booksDict, shomer.getHiddenBooks()])).toBe(made);
});

test('made again when Sefaria\'s list, the libraries turned on, a catalogue or the filter changes', async () => {
  await load(); await settle();
  expect(await load()).toBe(0);
  stamps['doc//library/toc.json'] = 7;
  expect(await load()).toBe(1); await settle();
  expect(await load()).toBe(0);
  await AsyncStorage.setItem(extras.ENABLED_KEY, '{"otzaria":true}');
  expect(await load()).toBe(1); await settle();
  stamps[(await extras.tocSources()).files[1]] = 9;
  expect(await load()).toBe(1); await settle();
  expect(await load()).toBe(0);
});

test('the filter changed while the kept list is in use: the list is made again and the screens told', async () => {
  await load(); await settle(); await load();
  const told = jest.fn();
  const off = shomer.subscribe(told);
  read.mockClear();
  shomer.setConfig(configForPreset('strict_charedi'));
  await settle();
  off();
  expect(read).toHaveBeenCalledTimes(1);
  expect(told).toHaveBeenCalledTimes(2);
  expect(Sefaria.booksDict.Orot).toBeUndefined();
  expect(shomer.isBookHidden('Orot')).toBe(true);
});

test('a write cut short, or a damaged file: made again', async () => {
  await load(); await settle();
  await FileSystem.writeAsStringAsync('doc/tocCache/toc.json', '{"toc":[');
  expect(await load()).toBe(1);
});

test('what was changed before it could be kept is not kept', async () => {
  expect(await tocCache.saveToc('a', { toc: [1] }, async () => 'b')).toBe(false);
  expect(await tocCache.readToc('a')).toBe(null);
});
