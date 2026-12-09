/**
 * Authors in the search box (owner, 2026-12-09: "what about other authors?"): typing an author's name
 * lists him, choosing him (or searching his whole name) lists his books in the library.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import NetInfo from '@react-native-community/netinfo';
import { allAuthors, authorsMatching, authorForQuery, authorByKey, _resetAuthorsForTests } from '../search/authors';
import { localNameResults, withOwnBooks, noteNameApiSuccess } from '../search/localAutocomplete';
import AutocompleteList from '../search/AutocompleteList';
import { GlobalStateContext, DEFAULT_STATE } from '../StateManager';

jest.mock('../extras', () => {
  const actual = jest.requireActual('../extras');
  return {...actual, getBooks: () => ({
    "Aderet Eliyahu (nevi'im ketuvim)": {title: "Aderet Eliyahu (nevi'im ketuvim)", source: 'dicta',
      author: 'רבי אליהו בן שלמה זלמן מווילנה (הגר"א; הגאון מולינה)', authorEnglish: 'Rabbi Eliyahu ben Shlomo Zalman of Vilna (the Vilna Gaon; the Gra)'},
  })};
});

if (!Array.prototype.stableSort) {
  // eslint-disable-next-line no-extend-native
  Array.prototype.stableSort = function(cmp) {
    return this.map((el, i) => [el, i]).sort((a, b) => cmp(a[0], b[0]) || a[1] - b[1]).map(x => x[0]);
  };
}

const HE = {'Mishneh Torah, Prayer and the Priestly Blessing': 'משנה תורה, הלכות תפילה', 'Mesillat Yesharim': 'מסילת ישרים'};
beforeEach(() => {
  _resetAuthorsForTests();
  global.Sefaria = {
    // (the library now: some of the Rambam's books, the Ramchal's Mesillat Yesharim, Dicta's Gra)
    booksDict: {'Mishneh Torah, Prayer and the Priestly Blessing': 1, 'Guide for the Perplexed': 1, 'Mesillat Yesharim': 1, "Aderet Eliyahu (nevi'im ketuvim)": 1},
    index: t => (HE[t] ? {title: t, heTitle: HE[t]} : null),
    toc: [],
    recentQueries: [],
    shomer: null,
    addPageToWholeDafRef: ref => ref,
    saveRecentQuery: jest.fn(),
    api: {name: jest.fn(() => Promise.resolve({lang: 'en', completion_objects: []}))},
  };
});

test("Sefaria's authors with their books in the library, Dicta's by its catalogue's names", () => {
  const rambam = authorByKey('rambam');
  expect(rambam.en).toBe('Moses ben Maimon (Rambam)');
  expect(rambam.books).toEqual(['Mishneh Torah, Prayer and the Priestly Blessing', 'Guide for the Perplexed']);   // (the library's order; only these)
  expect(authorByKey('moses-chaim-luzzatto-(ramchal)').books).toEqual(['Mesillat Yesharim']);
  expect(allAuthors().every(a => a.books.length)).toBe(true);   // (an author with none in the library is not listed)
  // (Dicta's Gra is Sefaria's Vilna Gaon: his books together)
  expect(authorByKey('vilna-gaon').books).toEqual(["Aderet Eliyahu (nevi'im ketuvim)"]);
  expect(allAuthors().some(a => a.key.startsWith('extra:'))).toBe(false);
});

test('found by any part of the name, with or without a title of respect, in English or Hebrew', () => {
  expect(authorsMatching('rambam', false).map(a => a.key)).toContain('rambam');
  expect(authorsMatching('Moses ben Maimon', false)[0].key).toBe('rambam');
  expect(authorsMatching('ramchal', false).map(a => a.key)).toContain('moses-chaim-luzzatto-(ramchal)');
  expect(authorsMatching('משה חיים לוצאטו', true)[0].title).toBe('משה חיים לוצאטו');
  expect(authorsMatching('Vilna Gaon', false).map(a => a.key)).toContain('vilna-gaon');
  expect(authorsMatching('Maimonides', false)[0].key).toBe('rambam');   // (another of his names, Sefaria's)
  const local = localNameResults('ramchal');
  expect(local.completion_objects).toContainEqual(expect.objectContaining({type: 'author', key: 'moses-chaim-luzzatto-(ramchal)'}));
});

test('the whole name, or the name in brackets, is the author; a word alone is a search', () => {
  expect(authorForQuery('Rambam')).toBe('rambam');
  expect(authorForQuery('moses ben maimon (rambam)')).toBe('rambam');
  expect(authorForQuery('רמבם')).toBe('rambam');
  expect(authorForQuery('רמב"ם')).toBe('rambam');
  expect(authorForQuery('Ramchal')).toBe('moses-chaim-luzzatto-(ramchal)');
  expect(authorForQuery('Maimonides')).toBe('rambam');
  expect(authorForQuery('הגר"א')).toBe('vilna-gaon');
  expect(authorForQuery('tefillah')).toBeNull();
  expect(authorForQuery('')).toBeNull();
});

test("Sefaria's answer: its author (any name of his) is ours, once; the local ones stay", () => {
  const api = {lang: 'en', completion_objects: [{title: 'Moses ben Maimon (Rambam)', key: 'rambam', type: 'AuthorTopic'}]};
  const got = withOwnBooks('ramchal', api, () => false);
  expect(got.completion_objects.map(c => c.key)).toEqual(expect.arrayContaining(['rambam', 'moses-chaim-luzzatto-(ramchal)']));
  expect(withOwnBooks('rambam', api, () => false).completion_objects.filter(c => c.key === 'rambam')).toHaveLength(1);
});

test('in the list: the author, and choosing him lists his books, which open', async () => {
  noteNameApiSuccess();
  NetInfo.fetch.mockResolvedValue({isConnected: false});
  const openTextTocDirectly = jest.fn();
  let tree;
  const props = {interfaceLanguage: 'english', theme: {}, themeStr: 'white', query: 'Ramchal', openRef: jest.fn(),
    openTextTocDirectly, setCategories: jest.fn(), search: jest.fn(), openUri: jest.fn(), setQueryRef: jest.fn()};
  await act(async () => {
    tree = renderer.create(<GlobalStateContext.Provider value={DEFAULT_STATE}><AutocompleteList {...props} /></GlobalStateContext.Provider>);
  });
  const list = tree.root.findByType(AutocompleteList).instance;
  await act(async () => { list.onQueryChange('Ramchal'); });
  const item = list.state.completions.find(c => c.type === 'author');
  expect(item.title).toBe('Moses Chaim Luzzatto (Ramchal)');
  await act(async () => { list.openItem(item); });
  expect(list.state.completions.map(c => [c.type, c.title])).toEqual([
    ['authorHeading', 'Moses Chaim Luzzatto (Ramchal)'], ['book', 'Mesillat Yesharim'], ['searchFor', 'Search for: "Ramchal"']]);
  expect(Sefaria.saveRecentQuery).toHaveBeenCalledWith('Moses Chaim Luzzatto (Ramchal)', 'author', 'moses-chaim-luzzatto-(ramchal)', undefined);
  await act(async () => { list.openItem(list.state.completions[1]); });
  expect(openTextTocDirectly).toHaveBeenCalledWith('Mesillat Yesharim');
  // (a new letter typed: the suggestions for it again)
  await act(async () => { list.onQueryChange('Ramcha'); });
  expect(list.state.showingAuthor).toBe(false);
});
