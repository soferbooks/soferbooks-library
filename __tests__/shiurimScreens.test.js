/**
 * Shiurim on screen (owner, 2026-12-04: "i would want b and c", the converter in "all four places"):
 * the card (its opinions, the reader's first; "Open converter"), the measure of a word looked up in the dictionary,
 * the reader's measures of the passage and opening the converter, Search, Settings and the home page.
 */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import TestContextWrapper from '../TestContextWrapper';
import strings from '../LocalizedStrings';
import ReaderApp from '../ReaderApp';
import AutocompletePage from '../search/AutocompletePage';
import { TextsPage } from '../TextsPage';
import Sefaria from '../sefaria';
import { ShiurCard, MeasurementsBox } from '../shiurim/ShiurCard';
import { measureForWord, findMeasures } from '../shiurim/shiurim';
import { setShiurimOpinion } from '../shiurim/shiurimPrefs';
import ConnectionsPanel from '../ConnectionsPanel';

const texts = inst => inst.root.findAllByType(Text).map(t => [].concat(t.props.children).join(''));
const mount = (child, props) => {
  let inst;
  act(() => { inst = renderer.create(<TestContextWrapper child={child} childProps={props} />); });
  return inst;
};

describe('the card', () => {
  afterEach(() => act(() => setShiurimOpinion('naeh')));

  test("every opinion, the reader's first; Open converter opens it on this measure", () => {
    const open = jest.fn();
    const inst = mount(ShiurCard, { id: 'amah', amount: 20, text: 'עשרים אמה', onOpenConverter: open });
    let shown = texts(inst);
    expect(shown[0]).toBe('20 amos · עשרים אמה');
    expect(shown.indexOf("R' Chaim Naeh")).toBeLessThan(shown.indexOf('Chazon Ish'));
    expect(shown).toContain('9.6 m · 31.5 ft');
    expect(shown).toContain('11.6 m · 38.1 ft');
    act(() => setShiurimOpinion('chazon_ish'));
    shown = texts(inst);
    expect(shown.indexOf('Chazon Ish')).toBeLessThan(shown.indexOf("R' Chaim Naeh"));
    const button = inst.root.findAll(n => n.props.accessibilityRole === 'button' && n.props.onPress)[0];
    act(() => button.props.onPress());
    expect(open).toHaveBeenCalledWith('amah', 20);
    act(() => inst.unmount());
  });
});

describe("the panel's Measurements", () => {
  test('each card opens the converter on its own measure when tapped; no "Open converter" under each', () => {
    const open = jest.fn();
    const inst = mount(MeasurementsBox, { measurements: findMeasures('מבוי שהוא גבוה למעלה מעשרים אמה. והרחב מעשר אמות'), onOpenConverter: open });
    expect(texts(inst)).not.toContain(strings.shiurim.open_converter);
    const cards = inst.root.findAll(n => typeof n.type !== 'string' && n.props.accessibilityRole === 'button' && n.props.onPress && n.props.testID, { deep: false });
    expect(cards.length).toBe(2);
    act(() => cards[1].props.onPress());
    expect(open).toHaveBeenCalledWith('amah', 10);
    act(() => inst.unmount());
  });
});

describe('a word looked up in the dictionary', () => {
  const passage = findMeasures('מבוי שהוא גבוה למעלה מעשרים אמה ימעט. והרחב מעשר אמות ימעט');
  test('the measure written with it in the passage', () => {
    expect(measureForWord('אַמָּה', passage)).toMatchObject({ id: 'amah', amount: 20 });
    expect(measureForWord('אמות', passage)).toMatchObject({ id: 'amah', amount: 10 });
  });
  test('a word that is only a measure; any other word, none', () => {
    expect(measureForWord('כזית', [])).toMatchObject({ id: 'kezayis', amount: 1 });
    expect(measureForWord('מבוי', passage)).toBeNull();
    expect(measureForWord('אמה', [])).toBeNull();  // (a maidservant, without a number)
  });
});

describe('the dictionary', () => {
  // (no word in the text is long-pressed for the dictionary since 2026-11-22: a word is typed in its
  //  search box; a measure typed there shows its card above the definitions)
  const panel = (words, measurements) => mount(ConnectionsPanel, {
    connectionsMode: 'dictionary', dictLookup: words, measurements, openShiurim: jest.fn(),
    segmentRef: 'Mishnah Eruvin 1:1', textListFlex: 0.5, theme: {}, themeStr: 'white', interfaceLanguage: 'english',
    setConnectionsMode: jest.fn(), closeCat: jest.fn(), openRef: jest.fn(), handleOpenURL: jest.fn(),
    linkSummary: [], linkContents: [], versionContents: [], recentFilters: [], versionRecentFilters: [],
    filterIndex: 0, versionFilterIndex: 0, translations: {}, currVersionObjects: {},
  });
  beforeEach(() => { Sefaria.api.lexicon = jest.fn(async () => []); Sefaria.categoriesForTitle = () => ['Mishnah']; });
  test("a measure word of the passage, or one typed with its number: its card", () => {
    let inst = panel('אמה', findMeasures('מבוי שהוא גבוה למעלה מעשרים אמה'));
    expect(inst.root.findAll(n => n.props.testID === 'dictionary-shiur').length).toBeGreaterThan(0);
    expect(texts(inst)).toContain('9.6 m · 31.5 ft');
    act(() => inst.unmount());
    inst = panel("ד' אמות", []);
    expect(texts(inst)).toContain('1.92 m · 6.3 ft');
    act(() => inst.unmount());
    inst = panel('מבוי', []);
    expect(inst.root.findAll(n => n.props.testID === 'dictionary-shiur').length).toBe(0);
    act(() => inst.unmount());
  });
});

describe('the reader', () => {
  const makeApp = () => {
    const app = new ReaderApp({ textLanguage: 'hebrew', dispatch: jest.fn(), showErrorBoundary: jest.fn(),
      theme: {}, themeStr: 'white', biLayout: 'stacked', fontSize: 20, interfaceLanguage: 'english' });
    app.setState = (u, cb) => {
      const part = typeof u === 'function' ? u(app.state, app.props) : u;
      if (part) { app.state = { ...app.state, ...part }; }
      if (cb) { cb(); }
    };
    app.forceUpdate = () => {};
    app.modifyHistory = jest.fn();
    return app;
  };
  test("the measures of the passage the panel is on", () => {
    const app = makeApp();
    app.state = { ...app.state, sectionIndexRef: 0, segmentIndexRef: 1, segmentRef: 'Mishnah Eruvin 1:2', sheet: null,
      data: [[{ he: 'אחד' }, { he: 'קורה שהיא רחבה טפח' }]] };
    expect(app._measurementsOnScreen()).toEqual([{ id: 'tefach', amount: 1, text: 'טפח' }]);
    expect(app._measurementsOnScreen()).toBe(app._measurementsOnScreen());   // once per passage
  });
  test('Open converter: the page, on that measure', () => {
    const app = makeApp();
    app.openShiurim('reviis', 2);
    expect(app.state.menuOpen).toBe('shiurim');
    expect(app.state.shiurimStart).toEqual({ id: 'reviis', amount: 2 });
  });
});

describe('Search and the home page', () => {
  test('a measure typed in Search: its card above the results', () => {
    const open = jest.fn();
    const inst = mount(AutocompletePage, { query: '4 amos', openShiurim: open, onBack: jest.fn(), openSearch: jest.fn(),
      setIsNewSearch: jest.fn(), onChange: jest.fn(), openRef: jest.fn(), openTextTocDirectly: jest.fn(), setCategories: jest.fn(),
      openUri: jest.fn(), interfaceLanguage: 'english', theme: {}, themeStr: 'white' });
    expect(inst.root.findAll(n => n.props.testID === 'search-shiur').length).toBeGreaterThan(0);
    expect(texts(inst)).toContain('1.92 m · 6.3 ft');
    act(() => inst.unmount());
  });
  test('the home page: a link to the converter beside About', () => {
    // (no calendar file in the tests: taken as loaded and empty, as in i18nRendering.test.js)
    Sefaria.calendar = {};
    Sefaria.toc = [{ category: 'Tanakh', heCategory: 'תנ״ך', enShortDesc: 'The Hebrew Bible.', heShortDesc: 'המקרא.' }];
    Sefaria.history.lastPlace = [];
    const open = jest.fn();
    const inst = mount(TextsPage, { categories: [], setCategories: jest.fn(), openRef: jest.fn(), openLearningSchedules: jest.fn(),
      onBack: jest.fn(), openAbout: jest.fn(), openHistory: jest.fn(), openShiurim: open });
    const link = inst.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => [].concat(t.props.children).join('') === strings.shiurim.title))[0];
    act(() => link.props.onPress());
    expect(open).toHaveBeenCalled();
    act(() => inst.unmount());
  });
});
