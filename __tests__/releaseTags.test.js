// New releases of the book collections reach phones without an app update (owner, 2026-12-18: "make sure that
// all text we will do can be added easily"): the nightly manifest's "releases" names them (releaseTags.js)
import AsyncStorage from '@react-native-async-storage/async-storage';
import { releaseTag, rememberReleaseTags, loadReleaseTags, _resetReleaseTags } from '../releaseTags';
import * as sofer from '../extras/sofer';
import * as otzaria from '../extras/otzaria';
import soferSource from '../extras/sofer';

beforeEach(async () => { await AsyncStorage.clear(); _resetReleaseTags(); });

test('built in until the manifest names a newer one; then that, remembered', async () => {
  expect(sofer.catalogUrl()).toBe(sofer.CATALOG_URL);
  const changed = await rememberReleaseTags({ releases: { 'sofer-library': 'sofer-library-2027-01-05', otzaria: 'otzaria-2027-01-02' } });
  expect(changed).toEqual(['sofer-library', 'otzaria']);
  expect(sofer.catalogUrl()).toBe('https://github.com/soferbooks/soferbooks-library-data/releases/download/sofer-library-2027-01-05/sofer-library-catalog.json');
  expect(soferSource.catalogUrl).toBe(sofer.catalogUrl());
  expect(soferSource.release()).toBe('sofer-library-2027-01-05');
  expect(sofer.fileUrl('a b.zip')).toBe('https://github.com/soferbooks/soferbooks-library-data/releases/download/sofer-library-2027-01-05/a%20b.zip');
  expect(otzaria.hostedUrl()).toMatch(/\/otzaria-2027-01-02$/);
  expect(await rememberReleaseTags({ releases: { 'sofer-library': 'sofer-library-2027-01-05' } })).toEqual([]);
  _resetReleaseTags();
  await loadReleaseTags();
  expect(releaseTag('sofer-library', 'x')).toBe('sofer-library-2027-01-05');
});

test('only a tag of the collection\'s own name', async () => {
  await rememberReleaseTags({ releases: { 'sofer-library': 'otzaria-2027-01-02', dicta: 'dicta-../../x', wikisource: 5 } });
  expect(releaseTag('sofer-library', 'built')).toBe('built');
  expect(releaseTag('dicta', 'built')).toBe('built');
  expect(releaseTag('wikisource', 'built')).toBe('built');
  expect(await rememberReleaseTags({})).toEqual([]);
});
