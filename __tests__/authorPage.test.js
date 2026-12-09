/**
 * The author's page (owner, 2026-12-09: "author data and profiles for them based of public info"):
 * his names, years and places, a short life with its source, and his books in the library, which open.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AuthorPage } from '../search/AuthorPage';
import { profileOf, yearsOf, _resetAuthorsForTests } from '../search/authors';
import { GlobalStateContext, DEFAULT_STATE } from '../StateManager';

jest.mock('../extras', () => ({...jest.requireActual('../extras'), getBooks: () => ({})}));

const HE = {'Mesillat Yesharim': 'מסילת ישרים'};
beforeEach(() => {
  _resetAuthorsForTests();
  global.Sefaria = {booksDict: {'Mesillat Yesharim': 1, 'Guide for the Perplexed': 1}, index: t => (HE[t] ? {heTitle: HE[t]} : null),
    util: {get_menu_language: l => (l === 'hebrew' ? 'hebrew' : 'english')}};
});

const page = (key, lang = 'english', openBook = jest.fn()) => {
  let tree;
  act(() => {
    tree = renderer.create(
      <GlobalStateContext.Provider value={{...DEFAULT_STATE, interfaceLanguage: lang}}>
        <AuthorPage authorKey={key} close={jest.fn()} openBook={openBook} />
      </GlobalStateContext.Provider>);
  });
  return tree;
};
const texts = tree => tree.root.findAll(n => n.type === 'Text').map(n => [].concat(n.props.children).join(''));

test("the Rambam's page: Sefaria's profile of him, and his book in the library", () => {
  const p = profileOf('rambam');
  expect(p.source).toBe('sefaria');
  expect(p.born.year).toBe(1137);
  expect(p.died.year).toBe(1204);
  expect(p.about.en).toMatch(/Maimonides/);
  expect(p.about.he).toMatch(/רמב"ם/);
  const openBook = jest.fn();
  const tree = page('rambam', 'english', openBook);
  const t = texts(tree);
  expect(t).toContain('Moses ben Maimon (Rambam)');
  expect(t).toContain('רמב"ם');
  expect(t.some(x => x.startsWith('1137 - 1204'))).toBe(true);
  expect(t.some(x => x.startsWith('Born: Cordoba'))).toBe(true);
  expect(t.some(x => /perhaps the greatest/.test(x))).toBe(true);
  expect(t.some(x => x.includes('*'))).toBe(false);   // (Sefaria's *marks* shown plain)
  expect(t).toContain("From Sefaria's page on him.");
  act(() => { tree.root.findByProps({testID: 'author-book-Guide for the Perplexed'}).props.onPress(); });
  expect(openBook).toHaveBeenCalledWith('Guide for the Perplexed');
});

test('in Hebrew: his Hebrew name first, the life in Hebrew, the books by their Hebrew names', () => {
  const t = texts(page('moses-chaim-luzzatto-(ramchal)', 'hebrew'));
  expect(t[0]).toBe('משה חיים לוצאטו');
  expect(t).toContain('מסילת ישרים');
  expect(t.some(x => /מקובל/.test(x))).toBe(true);   // (his life in Hebrew)
});

test('no links: nothing on the page leaves the app', () => {
  const tree = page('rambam');
  expect(tree.root.findAll(n => n.props.accessibilityRole === 'link')).toHaveLength(0);
  expect(profileOf('rambam').links).toBeUndefined();
});

test('an author not in the library: the page is only its back button', () => {
  expect(texts(page('nobody'))).toEqual([]);
});

test('years', () => {
  expect(yearsOf({born: 1137, died: 1204})).toBe('1137 - 1204');
  expect(yearsOf({born: null, died: 1204})).toBe('d. 1204');
  expect(yearsOf({born: -20, died: 50})).toBe('20 BCE - 50');
  expect(yearsOf({})).toBe('');
});
