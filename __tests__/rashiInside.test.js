/** The Gemara with Rashi inside it (reader/rashiInside.js): two more versions of a masechta, listed, loaded and drawn */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as storage from '../storage';
import { rememberReleaseTags, _resetReleaseTags } from '../releaseTags';
import { fingerprint, pieces, readPassage, withLabels, wordsOf } from '../reader/gemaraLabels';
import { canHaveRashiInside, INSIDE_DIR, INSIDE_VERSIONS, insideFont, insideIdOf, insideVersions, isRashiInside, withRashiInside,
  _resetRashiInside, insideOnScreen, namedNow } from '../reader/rashiInside';
import { editionNotesFor, readingEditions } from '../reader/editionNotes';
import Sefaria from '../sefaria';

const [VILNA, CORRECTED] = INSIDE_VERSIONS.map(v => v.versionTitle);
const FILE = { sources: [], amudim: { '2b': ['קורין <span class="r">את <b>שמע</b></span> בערבין', 'שורה'] } };
const RELEASE = { releases: { 'rashi-inside': 'rashi-inside-2026-12-28' } };
const DRAWN = '<span class="rashiInside">קורין <span class="rashiWords">את <b>שמע</b></span> בערבין</span>';
const section = ref => ({ textContent: { sectionRef: ref, heVersionTitle: 'Wikisource', versionTitle: 'English',
  content: [{ segmentNumber: '1', he: 'א', text: 'a' }, { segmentNumber: '2', he: 'ב', text: 'b' }, { segmentNumber: '3', he: 'ג', text: 'c' }] } });

beforeEach(async () => {
  _resetRashiInside(); _resetReleaseTags();
  await AsyncStorage.clear();
  for (const n of ['Berakhot.vilna', 'Bava_Batra.corrected']) { await FileSystem.deleteAsync(`${INSIDE_DIR}/${n}.json`, { idempotent: true }); }
  await FileSystem.deleteAsync(INSIDE_DIR, { idempotent: true });
  FileSystem.downloadAsync = jest.fn(async () => ({ status: 200 }));
  jest.spyOn(storage, 'safeUnzip').mockImplementation(async (zip, dir) => {
    await FileSystem.writeAsStringAsync(`${dir}/${zip.split('/').pop().replace('.zip', '.json')}`, JSON.stringify(FILE));
  });
});
afterAll(() => jest.restoreAllMocks());

test('36 masechtos: the Bavli\'s but Tamid, no commentary and no other sefer', () => {
  expect(['Berakhot', 'Bava Batra', 'Niddah'].every(canHaveRashiInside)).toBe(true);
  expect(['Tamid', 'Rashi on Berakhot', 'Genesis', undefined].some(canHaveRashiInside)).toBe(false);
  expect(insideIdOf('Berakhot', VILNA)).toBe('vilna');
  expect(insideIdOf('Berakhot', 'Wikisource Talmud Bavli')).toBeNull();
  expect(insideIdOf('Genesis', VILNA)).toBeNull();
});

test('listed only once a release is named', async () => {
  expect(await insideVersions('Berakhot')).toEqual([]);
  await rememberReleaseTags(RELEASE);
  expect((await insideVersions('Berakhot')).map(v => v.versionTitle)).toEqual([VILNA, CORRECTED]);
  expect(await insideVersions('Tamid')).toEqual([]);
});

test('a section: its Hebrew from the version, its English as it was; the loaded section itself is not changed', async () => {
  await rememberReleaseTags(RELEASE);
  const data = section('Berakhot 2b');
  const { textContent } = await withRashiInside('Berakhot 2b:1', 'Berakhot', 'vilna', data);
  expect(textContent.content.map(s => s.he)).toEqual([DRAWN, '<span class="rashiInside">שורה</span>', 'ג']);
  expect(textContent.content[0].text).toBe('a');
  expect(textContent.heVersionTitle).toBe(VILNA);
  expect(textContent.versionTitle).toBe('English');
  expect(data).toEqual(section('Berakhot 2b'));
  expect(isRashiInside(textContent.content[0].he)).toBe(true);
});

test('an amud it has not, or no connection: the section as it was, under its own version\'s name', async () => {
  await rememberReleaseTags(RELEASE);
  const other = section('Berakhot 2a');
  expect(await withRashiInside('Berakhot 2a', 'Berakhot', 'vilna', other)).toBe(other);
  FileSystem.downloadAsync = jest.fn(async () => ({ status: 404 }));
  const data = section('Bava Batra 2b');
  expect(await withRashiInside('Bava Batra 2b', 'Bava Batra', 'corrected', data)).toBe(data);
});

test('a passage alone, as in the versions panel', async () => {
  await rememberReleaseTags(RELEASE);
  const got = await withRashiInside('Berakhot 2b:1', 'Berakhot', 'vilna', { result: { he: 'א', en: 'a' } });
  expect(got.result).toEqual({ he: DRAWN, en: 'a' });
});

test('downloaded once, and again for a newer release', async () => {
  await rememberReleaseTags(RELEASE);
  const open = () => withRashiInside('Bava Batra 2b', 'Bava Batra', 'corrected', section('Bava Batra 2b'));
  await Promise.all([open(), open()]);
  expect(FileSystem.downloadAsync.mock.calls.map(c => c[0])).toEqual([
    'https://github.com/soferbooks/soferbooks-library-data/releases/download/rashi-inside-2026-12-28/Bava_Batra.corrected.zip']);
  _resetRashiInside(); await open();
  expect(FileSystem.downloadAsync).toHaveBeenCalledTimes(1);
  await rememberReleaseTags({ releases: { 'rashi-inside': 'rashi-inside-2027-01-10' } });
  _resetRashiInside(); await open();
  expect(FileSystem.downloadAsync).toHaveBeenCalledTimes(2);
});

test('the Gemara labels: on the Gemara\'s own words, never on Rashi\'s', () => {
  expect(wordsOf(DRAWN)).toEqual(['קורין', 'בערבין']);
  expect(pieces(DRAWN).map(p => p.parts.join('')).join('')).toBe(DRAWN);
  const labels = readPassage(`${fingerprint(wordsOf(DRAWN))}:q0//`, wordsOf(DRAWN));
  expect(withLabels(DRAWN, labels, { steps: true }, () => '')).toBe('<span class="rashiInside"><span class="glStep_q">קורין </span>'
    + '<span class="rashiWords">את <b>שמע</b></span><span class="glStep_q"> בערבין</span></span>');
});

test('the Gemara in Vilna Sofer, unless the reader chose a font', () => {
  expect(insideFont('FrankSofer')).toBe('VilnaSofer');
  expect(insideFont('Hadassah')).toBe('Hadassah');
});

test('no "this section is not in Rashi Inline" over one that is, when a line of it was loaded for a panel meanwhile (Sanhedrin 91a)', async () => {
  await rememberReleaseTags(RELEASE);
  const { textContent } = await withRashiInside('Berakhot 2b', 'Berakhot', 'corrected', section('Berakhot 2b'));
  // the panel's load: the amud's own edition in the record all sections share
  Sefaria.cacheCurrVersionsBySection({ he: 'William Davidson Edition - Vocalized Aramaic' }, 'Berakhot 2b');
  Sefaria.cacheVersionsAvailableBySection('Berakhot 2b', [{ versionTitle: 'William Davidson Edition - Vocalized Aramaic', language: 'he' }]);
  const reading = readingEditions({ sectionRef: 'Berakhot 2b', selected: { he: CORRECTED } });
  expect(editionNotesFor('Berakhot 2b', reading, 'hebrew', textContent.content)).toEqual([]);
  expect(insideOnScreen(textContent.content, reading).versionTitle).toBe(CORRECTED);
  // an amud that really is not in it still says so
  const other = section('Berakhot 2b').textContent.content;
  expect(editionNotesFor('Berakhot 2b', reading, 'hebrew', other)).toHaveLength(1);
  expect(insideOnScreen(other, reading)).toBeNull();
});

test('it is called Rashi Inline; a tab or saved place with its former name still opens it', () => {
  expect([VILNA, CORRECTED]).toEqual(['Rashi Inline, Vilna', 'Rashi Inline, corrected']);
  const former = 'Gemara with Rashi inside it, corrected';
  expect(insideIdOf('Berakhot', former)).toBe('corrected');
  expect(namedNow({ he: former, en: 'x' })).toEqual({ he: CORRECTED, en: 'x' });
  expect(readingEditions({ sectionRef: 'Berakhot 2b', selected: { he: former } })).toEqual({ he: CORRECTED });
  const others = { he: 'Wikisource Talmud Bavli' };
  expect(namedNow(others)).toBe(others);
  expect(namedNow(null)).toBeNull();
});
