import * as FileSystem from 'expo-file-system/legacy';
import { uriName, plainPath } from '../storage';
import { withFileNames, leafStems } from '../reader/sectionOrder';
import { readZipFiles } from '../extras/sofer';
import { unzip } from 'react-native-zip-archive';

jest.mock('react-native-zip-archive', () => ({ unzip: jest.fn(), zip: jest.fn() }));

const TITLE = 'Will We Have Jewish Grandchildren? Jewish Continuity and How to Achieve It.zip';
// (what a phone makes of a file address: it ends at "?" or "#", and is then unescaped)
const onDisk = uri => decodeURIComponent(String(uri).split(/[?#]/)[0]);

test('a name with ? # % is encoded whole in a file address, other names are as they are', () => {
  for (const name of [TITLE, 'A #1 100%', 'שאלה? תשובה']) {
    expect(uriName(name)).not.toMatch(/[?# ]/);
    expect(onDisk(uriName(name))).toBe(name);
    expect(plainPath(`file:///data/My%20App/${uriName(name)}`)).toBe(`file:///data/My%20App/${name}`);
  }
  expect(uriName('Genesis')).toBe('Genesis');
  expect(uriName('Shuvu Lachem LeOhaleichem, Introduction')).toBe('Shuvu Lachem LeOhaleichem, Introduction');
});

// (owner, 2026-12-15: Shuvu Lachem LeOhaleichem did not download, after its sections got their names)
test('a book with "?" in its sections\' names is read from its zip', async () => {
  const names = ['Test Book_index.json', 'Test Book, What is a Test?.metadata.json'];
  const disk = {};
  unzip.mockImplementation(async (zip, dest) => { names.forEach(n => { disk[`${onDisk(dest)}${n}`] = JSON.stringify({ n }); }); return dest; });
  jest.spyOn(FileSystem, 'getInfoAsync').mockResolvedValue({ exists: true, size: 10 });
  jest.spyOn(FileSystem, 'readDirectoryAsync').mockResolvedValue(names);
  jest.spyOn(FileSystem, 'readAsStringAsync').mockImplementation(async uri => {
    if (!(onDisk(uri) in disk)) { throw new Error(`no file ${onDisk(uri)}`); }
    return disk[onDisk(uri)];
  });
  const files = await readZipFiles('file:///test/b.zip', 'Test Book');
  expect(Object.keys(files).sort()).toEqual([...names].sort());
});

// (the same book: its contents said "S1, S1" where its files have the sections' English names)
test('contents that name the sections otherwise than the files do are put right', () => {
  const node = (key, en, nodes) => ({ key, title: key, titles: [{ text: en, lang: 'en', primary: true }], ...(nodes ? { nodes } : {}) });
  const index = { title: 'B', schema: { nodes: [node('S1', 'Introduction'), node('S2', 'Chapter 1', [node('S1', 'Who?')])] } };
  const files = ['B, Introduction.metadata.json', 'B, Chapter 1, Who?.metadata.json', 'B_index.json'];
  expect(leafStems(withFileNames(index, files)).map(x => x.stem)).toEqual(['B, Introduction', 'B, Chapter 1, Who?']);
  expect(withFileNames(index, ['B, S1.metadata.json', 'B, S2, S1.metadata.json'])).toBe(index);
  expect(withFileNames(index, ['B.metadata.json'])).toBe(index);
});
