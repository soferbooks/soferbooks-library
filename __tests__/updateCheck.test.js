// The weekly library update check asks the server's stamp on last_updated.json first (under 1 KB)
// and downloads the index files (about 8.5 MB) only when it changed (owner, 2026-12-14: "Keep it
// weekly. You can do the few kb one first anyways")
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import Sefaria from '../sefaria';
import {checkUpdatesFromServer, serverLibraryStamp, LIBRARY_STAMP_KEY, FILE_DIRECTORY} from '../DownloadControl';

const head = (etag, ok = true) => jest.fn(() => Promise.resolve({ok, headers: {get: h => (h === 'etag' ? etag : null)}}));
const CORE = ['last_updated.json', 'toc.json', 'search_toc.json', 'topic_toc.json', 'hebrew_categories.json',
  'people.json', 'packages.json', 'calendar.json'];
const coreDownloads = () => FileSystem.downloadAsync.mock.calls.filter(([url]) => CORE.some(f => url.endsWith(`/${f}`)));

beforeEach(async () => {
  FileSystem.clear();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  for (const f of ['_loadTOC', '_loadSearchTOC', '_loadHebrewCategories', '_loadPeople', '_loadCalendar']) {
    jest.spyOn(Sefaria, f).mockImplementation(() => Promise.resolve());
  }
});
afterEach(() => { delete global.fetch; });

test('the stamp: the ETag of a HEAD request, null when the server cannot be asked', async () => {
  const fetchFn = head('"6adc01d7-6c219"');
  expect(await serverLibraryStamp(fetchFn)).toBe('"6adc01d7-6c219"');
  expect(fetchFn.mock.calls[0][0]).toMatch(/\/last_updated\.json$/);
  expect(fetchFn.mock.calls[0][1]).toEqual({method: 'HEAD'});
  expect(await serverLibraryStamp(head('x', false))).toBeNull();
  expect(await serverLibraryStamp(() => Promise.reject(new Error('offline')))).toBeNull();
});

test('nothing new on the server: the index files are not downloaded again', async () => {
  global.fetch = head('"same"');
  await AsyncStorage.setItem(LIBRARY_STAMP_KEY, '"same"');
  await FileSystem.writeAsStringAsync(`${FILE_DIRECTORY}/last_updated.json`, JSON.stringify({schema_version: 7, titles: {}}));
  // (what follows - which books to download - needs the packages, not loaded here)
  await checkUpdatesFromServer().catch(() => {});
  expect(coreDownloads()).toHaveLength(0);
  expect(await AsyncStorage.getItem('lastUpdateCheck')).toBeTruthy();
});

test('a new stamp: the index files are downloaded, and the stamp kept only when all came', async () => {
  global.fetch = head('"new"');
  await AsyncStorage.setItem(LIBRARY_STAMP_KEY, '"old"');
  // (none served: each download fails, so the stamp must stay old for the next check)
  await checkUpdatesFromServer().catch(() => {});
  expect(coreDownloads().length).toBeGreaterThan(0);
  expect(await AsyncStorage.getItem(LIBRARY_STAMP_KEY)).toBe('"old"');
});
