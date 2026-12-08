/**
 * Owner, 2026-12-08: "make the Aa menu on the home screen more comprehensive. add app colors, separate menu and
 * sefer languages". The home page's Aa button opens a menu: app colors, menu language, sefer language, font. Each
 * row is the global setting Settings has, set on its own.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Modal, TouchableOpacity } from 'react-native';
import TestContextWrapper from '../TestContextWrapper';
import HomeDisplayMenu from '../HomeDisplayMenu';
import { ButtonToggleSet } from '../Misc';
import strings from '../LocalizedStrings';

const render = () => {
  let tree;
  act(() => { tree = renderer.create(<TestContextWrapper child={HomeDisplayMenu} />); });
  return tree;
};
const state = tree => tree.root.findAll(n => n.props && n.props._globalState)[0].props._globalState;
const rowSets = tree => tree.root.findAllByType(ButtonToggleSet);
const press = (tree, rowIndex, name) => act(() => { rowSets(tree)[rowIndex].props.options.find(o => o.name === name).onPress(); });

describe('the home Aa menu', () => {
  test('closed at first; the Aa button opens it with four rows', () => {
    const tree = render();
    expect(tree.root.findByType(Modal).props.visible).toBe(false);
    act(() => { tree.root.findByProps({ testID: 'home-display-menu' }).props.onPress(); });
    expect(tree.root.findByType(Modal).props.visible).toBe(true);
    const labels = JSON.stringify(tree.toJSON());
    for (const label of [strings.settings.app_colors, strings.settings.menu_language, strings.settings.sefer_language, strings.reader.font]) {
      expect(labels).toContain(label);
    }
    expect(rowSets(tree).map(s => s.props.options.map(o => o.name))).toEqual([
      ['white', 'cream', 'black'], ['english', 'hebrew'], ['english', 'bilingual', 'hebrew'],
      ['FrankSofer', 'VilnaSofer', 'Hadassah'],
    ]);
  });

  test('each row sets its own setting and leaves the others', () => {
    const tree = render();
    act(() => { tree.root.findByProps({ testID: 'home-display-menu' }).props.onPress(); });
    const before = state(tree);
    press(tree, 0, 'cream');
    expect(state(tree).themeStr).toBe('cream');
    press(tree, 1, 'hebrew');
    expect(state(tree).interfaceLanguage).toBe('hebrew');
    expect(state(tree).textLanguage).toBe(before.textLanguage);     // (the menu language alone)
    press(tree, 2, 'english');
    expect(state(tree).textLanguage).toBe('english');
    expect(state(tree).savedTextLanguage).toBe('english');
    expect(state(tree).interfaceLanguage).toBe('hebrew');           // (the sefer language alone)
    press(tree, 3, 'VilnaSofer');
    expect(state(tree).hebrewFont).toBe('VilnaSofer');
    expect(rowSets(tree).map(s => s.props.active)).toEqual(['cream', 'hebrew', 'english', 'VilnaSofer']);
  });

  test('the dark backdrop closes it', () => {
    const tree = render();
    act(() => { tree.root.findByProps({ testID: 'home-display-menu' }).props.onPress(); });
    const backdrop = tree.root.findByType(Modal).findAll(n => n.props && typeof n.props.onPress === 'function' && n.type !== TouchableOpacity)[0];
    act(() => { backdrop.props.onPress(); });
    expect(tree.root.findByType(Modal).props.visible).toBe(false);
  });
});
