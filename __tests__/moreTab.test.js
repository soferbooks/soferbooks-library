/** The Talmud's "More" tab: the other libraries' shelves there can be reached by browsing. SYNTHETIC TEST FIXTURE. */
import React from 'react';
import renderer, {act} from 'react-test-renderer';

jest.mock('../learningSchedules/LearningSchedulesBox', () => ({LearningSchedulesBoxFactory: () => null}));
import Sefaria from '../sefaria';
import {GlobalStateContext, getTheme} from '../StateManager';
import {TextCategoryPage, MORE} from '../TextCategoryPage';

const book = title => ({title, heTitle: `ע${title}`, firstSection: `${title} 1`, categories: []});
const shelf = (category, contents) => ({category, heCategory: `ע${category}`, contents});
const page = (categories, setCategories = () => {}) => {
  let tree;
  const state = {interfaceLanguage: 'english', menuLanguage: 'english', textLanguage: 'english', themeStr: 'white', theme: getTheme('white')};
  act(() => {
    tree = renderer.create(<GlobalStateContext.Provider value={state}>
      <TextCategoryPage categories={categories} setCategories={setCategories} openRef={() => {}} onBack={() => {}} />
    </GlobalStateContext.Provider>);
  });
  return tree;
};
const words = tree => JSON.stringify(tree.toJSON());
beforeEach(() => {
  Sefaria.util = {...Sefaria.util, clone: x => JSON.parse(JSON.stringify(x))};
  Sefaria.history = {getHistoryRefForTitle: () => null};
  Sefaria.toc = [
    shelf('Talmud', [shelf('Bavli', [book('Berakhot')]), shelf('Yerushalmi', [book('Jerusalem Peah')]),
      shelf('Otzaria', [shelf('Rishonim', [book('Ri'), book('Ra')])]), book('Chashukei Chemed on Yoma')]),
    shelf('Tosefta', [shelf('Vilna Edition', [book('Tosefta Peah')]), shelf('Lieberman Edition', [book('L')])])];
});

test('the tab is there when the Talmud has more than its two, and shows what they are', () => {
  expect(words(page(['Talmud']))).toContain('More');
  expect(words(page(['Talmud']))).not.toContain('Chashukei');
  const more = words(page(['Talmud', MORE]));
  expect(more).toContain('Chashukei Chemed on Yoma');
  expect(more).toContain('Rishonim');
  expect(more).not.toContain('Berakhot');
});

test('no tab where there is nothing more', () => { expect(words(page(['Tosefta']))).not.toContain('More'); });

test('a shelf opened from it has its own place in the library', () => {
  const set = jest.fn();
  const tree = page(['Talmud', MORE], set);
  const hits = tree.root.findAll(n => typeof n.props.onPress === 'function');
  act(() => { hits.forEach(n => { try { n.props.onPress(); } catch (e) { /* others */ } }); });
  expect(set.mock.calls.map(c => c[0])).toContainEqual(['Talmud', 'Otzaria', 'Rishonim']);
  expect(words(page(['Talmud', 'Otzaria']))).toContain('OTZARIA');
});
