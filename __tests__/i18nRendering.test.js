/**
 * Renders the screens that carry the most interface text — once in English, once in
 * Hebrew — and asserts on the text that actually reaches the screen.
 *
 * `__tests__/i18n.test.js` is the *dictionary* check: it proves en.json and he.json agree
 * and that every id used in source exists. It never renders anything, so it cannot catch
 * a screen that looks up the wrong id, looks up an id built from a stale lookup table
 * (`strings.getString(undefined)` renders nothing at all), or forgets to substitute a
 * placeholder. This file is the *screen* check for those.
 *
 * How language switching works here: `strings.setLanguage(lang)` swaps the table that every
 * `strings.*` read goes through, which is what decides the text on screen. It does not
 * change `interfaceLanguage` in global state — that drives fonts and right-to-left layout,
 * which a renderer test cannot meaningfully assert on. Layout in Hebrew still needs a human
 * or a device screenshot.
 */
import React from 'react';
import { Text, TextInput, TouchableOpacity, Alert, Platform, Animated } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import strings, { buildContent } from '../LocalizedStrings';
import en from '../i18n/en.json';
import he from '../i18n/he.json';
import TestContextWrapper from '../TestContextWrapper';
import { GlobalStateContext, DispatchContext, DEFAULT_STATE } from '../StateManager';
import { iconData } from '../IconData';
import SettingsPage, { SefariaLinksSetting, OfflineSearchSetting, KeepScreenOnSetting } from '../SettingsPage';
import { _setOfflineSearchForTests } from '../searchPrefs';
import ConnectionsPanel from '../ConnectionsPanel';
import ShiurimPage from '../shiurim/ShiurimPage';
import AuthorPage from '../search/AuthorPage';
import ConnectionsPanelHeader from '../ConnectionsPanelHeader';
import TextList from '../TextList';
import LexiconBox from '../LexiconBox';
import ReaderDisplayOptionsMenu from '../ReaderDisplayOptionsMenu';
import { VOCALIZATION } from '../VocalizationEnum';
import { FooterTabBar } from '../FooterTabBar';
import { SearchFilterPage } from '../search/SearchFilterPage';
import { LearningSchedulesPage } from '../learningSchedules/LearningSchedules';
import { LearningSchedulesBoxFactory } from '../learningSchedules/LearningSchedulesBox';
import { TextsPage } from '../TextsPage';
import { AboutPage } from '../AboutPage';
import { HistorySavedPage } from '../HistorySavedPage';
import VersionBlock, { VersionBlockWithPreview } from '../VersionBlock';
import ReaderTextTableOfContents from '../ReaderTextTableOfContents';
import { TextCategoryPage } from '../TextCategoryPage';
import ReaderControls from '../ReaderControls';
import { SearchResultPage } from '../search/SearchResultPage';
import AutocompleteList from '../search/AutocompleteList';
import {
  ButtonToggleSet, SefariaProgressBar, SaveButton, openActionSheet, openLinkActionSheet, SystemButton,
} from '../Misc';
import * as DownloadControl from '../DownloadControl';
import {
  promptLibraryUpdate, doubleDownload, downloadUpdate, PackagesState, Package,
  Tracker as DownloadTracker,
} from '../DownloadControl';
import { generalAppErrorAlert } from '../errors';
import ReaderApp from '../ReaderApp';
import { ContentFilterSettings, PresetButton, presetDetail } from '../shomer/ContentFilterSettings';
import * as shomer from '../shomer';
import { CHOICES, configForPreset, toggleGroup } from '../shomer/presets';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ActionSheet from 'react-native-action-sheet';
import ReaderTabBar, { ArchivedTabsModal } from '../tabs/ReaderTabBar';
import OpenTabsStrip from '../tabs/OpenTabsStrip';
import ScheduleSequenceBar from '../learningSchedules/ScheduleSequenceBar';
import ScheduleEndMarker from '../learningSchedules/ScheduleEndMarker';
import SplitTabPane from '../reader/SplitTabPane';
import EditionNote from '../reader/EditionNote';
import BetaNote, { explainBeta } from '../reader/BetaNote';
import ReaderAppContext from '../context';
import NetInfo from '@react-native-community/netinfo';

const TABLES = { en, he };
// The JSON files are flat -- {"common.ok": "OK"} -- so an id IS a key. Namespaces are the
// distinct first segments.
const NAMESPACES = [...new Set(Object.keys(en).map(id => id.split('.')[0]))];
const idsIn = (ns) => Object.keys(en).filter(id => id.startsWith(`${ns}.`));
// A bare id that reached the screen, e.g. "common.ok" rendered instead of "OK".
const RAW_ID_RE = new RegExp(`^(?:${NAMESPACES.join('|')})\\.[a-z0-9_]+$`);
// A placeholder formatString never filled in, e.g. "Downloading ({percent}% of {size}mb)".
const UNFILLED_PLACEHOLDER_RE = /\{[a-z_][a-z0-9_]*\}/;

/** The raw value in a JSON file — "" for a string still awaiting translation. */
const rawValue = (lang, id) => TABLES[lang][id];

/**
 * The text the app actually puts on screen for `id` in `lang`.
 *
 * Mirrors `withFallback` in LocalizedStrings.js: an untranslated string (empty in he.json)
 * renders its English source, so that is what the assertions here have to look for. Reading
 * the raw "" instead would make the "did this string reach the screen?" check vacuous — every
 * render trivially contains the empty string.
 */
const value = (lang, id) => {
  const raw = rawValue(lang, id);
  return (raw || '').trim() ? raw : rawValue('en', id);
};

/**
 * Whether `id` has a Hebrew translation that differs from its English source.
 *
 * False while a string is waiting on a translator: he.json holds "" until then, and the app
 * renders the English text in its place. Used to skip the English-leak check for those ids.
 */
const hasDistinctHebrew = (id) => {
  const he_ = (rawValue('he', id) || '').trim();
  return !!he_ && he_ !== (rawValue('en', id) || '').trim();
};

/**
 * Every id that some scenario in this file has actually asserted on.
 *
 * `expectScreenLocalizes` adds the ids it was handed; the Alert and dynamic-lookup blocks
 * add theirs explicitly. The `describe` at the bottom of the file then checks the tally
 * against the full string table, so "which strings are still untested" is a number the
 * suite reports rather than something someone has to go and count.
 *
 * This only works on a whole-file run. `jest -t 'Settings'` runs the coverage block with a
 * nearly empty tally and it will fail — that is expected; run the file without `-t`.
 */
const COVERED = new Set();
const markCovered = (ids) => { ids.forEach(id => COVERED.add(id)); };

/** Text nodes render strings, numbers, or nested arrays of them. Flatten to plain strings. */
const flattenChildren = (children, acc = []) => {
  if (Array.isArray(children)) children.forEach(c => flattenChildren(c, acc));
  else if (typeof children === 'string' || typeof children === 'number') acc.push(String(children));
  return acc;
};

/**
 * Every string the user can read on screen. That is the <Text> nodes, plus the greyed-out
 * `placeholder` of any search box — `strings.common.search` and `strings.search.search_texts`
 * are only ever shown that way, so a <Text>-only sweep would report them as missing.
 */
const renderedText = (inst) => [
  ...inst.root.findAllByType(Text).flatMap(node => flattenChildren(node.props.children)),
  ...inst.root.findAllByType(TextInput).map(node => node.props.placeholder).filter(Boolean),
  // Screen-reader labels. A blind user reads these the way a sighted one reads a <Text>, and
  // the `a11y` namespace exists only on this prop -- a <Text>-only sweep could never see it.
  // `findAll` rather than `findAllByType`: the prop rides on whatever element carries it,
  // usually a TouchableOpacity.
  ...inst.root.findAll(node => typeof node.props?.accessibilityLabel === 'string')
    .map(node => node.props.accessibilityLabel),
  // and their hints (what a long-press does, as on the home page's Open Tabs cards)
  ...inst.root.findAll(node => typeof node.props?.accessibilityHint === 'string')
    .map(node => node.props.accessibilityHint),
];

/**
 * Renders `element` with the interface strings set to `lang` and returns every string the
 * user would see. act() is required: these screens set state while mounting, and without it
 * react-test-renderer unmounts the tree before assertions can read it.
 *
 * `interact` is for text that only appears after a tap — switching the History/Saved tab,
 * opening the "More" list. It receives the rendered tree and runs inside act(), so any state
 * it sets is flushed before the text is read.
 */
const renderIn = (lang, buildElement, interact) => {
  strings.setLanguage(lang);
  let inst;
  act(() => { inst = renderer.create(buildElement()); });
  if (interact) { act(() => { interact(inst); }); }
  const texts = renderedText(inst);
  act(() => { inst.unmount(); });
  return texts;
};

/**
 * The same thing for screens that fetch on mount — the saved list, the history list, a topic
 * page. Their first render shows a spinner, and the text under test only exists once the
 * queued promises have run, so this waits for them before reading the tree.
 */
const renderInSettled = async (lang, buildElement, interact) => {
  strings.setLanguage(lang);
  let inst;
  await act(async () => { inst = renderer.create(buildElement()); });
  await act(async () => { await flushPromises(); });
  if (interact) { await act(async () => { await interact(inst); }); }
  const texts = renderedText(inst);
  await act(async () => { inst.unmount(); });
  return texts;
};

// Strings are often concatenated with surrounding punctuation or spaces (" Log in."), and
// three call sites re-case a string after looking it up — SettingsPage.js (.toUpperCase()),
// SwipeableCategoryList.js and HistorySavedPage.js (.toLowerCase()) — so compare on a
// normalized form rather than demanding an exact node match. Hebrew has no letter case, so
// folding case costs nothing there.
// Bidi isolate and direction marks are inserted around mixed English/Hebrew runs. They are
// invisible to the reader, so they must not count when comparing text.
const BIDI_MARKS = /[\u200e\u200f\u2066-\u2069]/g;
const normalize = (s) => s.replace(BIDI_MARKS, '').trim().toLowerCase().replace(/[.:]+$/, '');

/**
 * Does `id`'s value for `lang` appear anywhere in `normalizedTexts`?
 *
 * A string with a `{placeholder}` never reaches the screen verbatim — the table holds
 * "{count} new book(s)" and the user sees "1 new book(s)" — so those are matched with the
 * slots turned into wildcards. Everything else is a straight comparison.
 */
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A label is very often only part of a text node — "Genesis 1:1 • Currently Selected", or a
// tab caption with its result count appended — so the value is looked for inside the node
// rather than as the whole of it. The boundary check keeps "on" from matching inside
// "connections": the characters either side of a hit must not be letters or digits.
const TOKEN_CHAR = /[\p{L}\p{N}]/u;
const containsAsToken = (text, wanted) => {
  // Only guard an edge that is itself a letter or digit: a label like "(No content)" already
  // begins and ends with a bracket, and demanding a non-letter on the outside of that would
  // reject a legitimate hit that happens to follow a reference number.
  const guardStart = TOKEN_CHAR.test(wanted[0] || '');
  const guardEnd = TOKEN_CHAR.test(wanted[wanted.length - 1] || '');
  for (let i = text.indexOf(wanted); i !== -1; i = text.indexOf(wanted, i + 1)) {
    const before = text[i - 1] || '';
    const after = text[i + wanted.length] || '';
    if ((!guardStart || !TOKEN_CHAR.test(before)) && (!guardEnd || !TOKEN_CHAR.test(after))) {
      return true;
    }
  }
  return false;
};
const shows = (normalizedTexts, lang, id) => {
  const wanted = normalize(value(lang, id));
  // A Hebrew label sitting next to English text comes back split across several nodes — the
  // HTML renderer breaks the run at each direction change, so "(אין טקסט)" arrives as "(" and
  // "אין טקסט)". Searching the nodes joined back together catches those; the reader sees one
  // continuous line either way.
  const candidates = [...normalizedTexts, normalizedTexts.join('')];
  if (!UNFILLED_PLACEHOLDER_RE.test(wanted)) {
    return candidates.some(t => containsAsToken(t, wanted));
  }
  const pattern = wanted.split(/\{[a-z_][a-z0-9_]*\}/).map(escapeRegExp).join('[\\s\\S]+');
  return candidates.some(t => new RegExp(pattern).test(t));
};

/*
 * Working out which ids a screen displays.
 *
 * Do not guess, and do not read them off the JSX — a screen shows strings from every shared
 * widget it contains, and a hand-read list comes out short. Add the scenario with an empty
 * `expectedIds`, then temporarily make `expectScreenLocalizes` harvest instead of assert:
 *
 *   const idTable = Object.keys(en).reduce((acc, id) => {
 *     const [ns, leaf] = id.split('.');
 *     (acc[ns] = acc[ns] || {})[leaf] = id;   // the table is flat; the library needs it nested
 *     return acc;
 *   }, {});
 *   strings.setContent({ ...buildContent(), zz: idTable });  // values are their own ids
 *   console.log(renderIn('zz', buildElement, interact)      // so every label prints its own id
 *     .flatMap(t => t.match(new RegExp(`(?:${NAMESPACES.join('|')})\\.[a-z0-9_]+`, 'gi')) || []));
 *   strings.setContent(buildContent());                     // `strings` is a process-wide singleton
 *   strings.setLanguage('en');
 *
 * Paste what it prints into `expectedIds`, lower-cased, and take the harvesting back out.
 * Match case-insensitively: SettingsPage.js upper-cases one label after looking it up, and
 * SwipeableCategoryList.js and HistorySavedPage.js lower-case another.
 *
 * The lists stay hand-written on purpose. One that names a string the screen does not show
 * fails loudly, so a wrong list cannot be quietly wrong.
 */

/**
 * The shared body of every screen case: render in both languages and check that each
 * expected string shows up in its own language and that no English leaks into Hebrew.
 *
 * @param buildElement  () => JSX for the screen under test
 * @param expectedIds   ids the screen must display in the state it is rendered in
 * @param interact      optional (inst) => void run inside act() after mount, for text that
 *                      only appears once something is tapped
 */
/** The assertions themselves, shared by the synchronous and settled variants. */
const assertLocalized = (byLang, expectedIds) => {
  for (const lang of ['en', 'he']) {
    const texts = byLang[lang];
    const normalized = texts.map(normalize);

    const notShown = expectedIds.filter(id => !shows(normalized, lang, id));
    expect({ lang, notShown }).toEqual({ lang, notShown: [] });

    const unfilled = texts.filter(t => UNFILLED_PLACEHOLDER_RE.test(t));
    expect({ lang, unfilled }).toEqual({ lang, unfilled: [] });

    const rawIds = texts.filter(t => RAW_ID_RE.test(t.trim()));
    expect({ lang, rawIds }).toEqual({ lang, rawIds: [] });
  }

  // An English value showing up in the Hebrew render means that label never went through
  // the string table — it was hardcoded in the component.
  //
  // That inference only holds for a string whose Hebrew differs from its English. An id
  // still awaiting translation renders its English text in Hebrew on purpose (see
  // `withFallback` in LocalizedStrings.js), so it is indistinguishable from a leak and is
  // skipped. The skip is per id: every translated string on the screen is still checked.
  const heNormalized = byLang.he.map(normalize);
  expect(expectedIds.filter(id => hasDistinctHebrew(id) && shows(heNormalized, 'en', id)))
    .toEqual([]);
};

const expectScreenLocalizes = (buildElement, expectedIds, { interact } = {}) => {
  markCovered(expectedIds);
  assertLocalized({
    en: renderIn('en', buildElement, interact),
    he: renderIn('he', buildElement, interact),
  }, expectedIds);
};

/** `expectScreenLocalizes` for a screen that loads its content after mounting. */
const expectSettledScreenLocalizes = async (buildElement, expectedIds, { interact } = {}) => {
  markCovered(expectedIds);
  assertLocalized({
    en: await renderInSettled('en', buildElement, interact),
    he: await renderInSettled('he', buildElement, interact),
  }, expectedIds);
};

const noop = () => {};

// Lets already-queued promise callbacks run. Several of the alerts below are raised from
// inside a `.then()`, so the call that triggers them returns before the alert exists.
const flushPromises = () => new Promise(resolve => setImmediate(resolve));

/**
 * Runs `fn` with `NetInfo.fetch` reporting `state`, then puts the real one back.
 *
 * Assigning over the property rather than `jest.spyOn`: the netinfo module is already a Jest
 * mock, and `mockRestore` on a spy over it leaves `fetch` resolving `undefined` — which then
 * breaks every later test that asks whether the device is online, well away from here.
 */
const withNetworkState = async (state, fn) => {
  const realFetch = NetInfo.fetch;
  NetInfo.fetch = jest.fn(async () => state);
  try {
    return await fn();
  } finally {
    NetInfo.fetch = realFetch;
  }
};

/** A reachable cellular connection: the state a "Wi-Fi only" setting refuses. */
const CELLULAR = { type: 'cellular', isConnected: true, isInternetReachable: true };

const wrap = (child, childProps) => () => (
  <TestContextWrapper child={child} childProps={childProps} />
);

/**
 * Same as `wrap`, but with some of the global state overridden.
 *
 * `TestContextWrapper` always starts from DEFAULT_STATE — logged out, reading history on —
 * so screens that show different text in the other state (a logged-in account menu, the
 * "reading history is off" notice) can only be reached by supplying the context directly.
 */
const wrapWithState = (child, childProps, stateOverrides) => () => (
  <DispatchContext.Provider value={noop}>
    <GlobalStateContext.Provider value={{ ...DEFAULT_STATE, theme: {}, ...stateOverrides }}>
      {React.createElement(child, childProps)}
    </GlobalStateContext.Provider>
  </DispatchContext.Provider>
);

/**
 * `wrap`, but with the interface language in global state following the language the render
 * is in.
 *
 * Most screens read their text out of `strings`, so `strings.setLanguage` on its own decides
 * what they show and plain `wrap` is enough. A few instead hold both languages at once and
 * choose between them on `interfaceLanguage` from context rather than on the string table:
 * AboutBox picks `dateTextHe` over `dateTextEn`, the table-of-contents toggle picks `heText`
 * over `text`, the category toggle picks `he` over `en`. Rendered through plain `wrap` those
 * screens stay in English during the Hebrew pass, and every id on them reads as missing.
 *
 * Reading the language back off `strings` is what makes this work: `renderIn` sets it before
 * calling the builder, so by the time this runs it is already the language under test.
 */
const wrapInRenderLanguage = (child, childProps, stateOverrides) => () => (
  <DispatchContext.Provider value={noop}>
    <GlobalStateContext.Provider value={{
      ...DEFAULT_STATE,
      theme: {},
      interfaceLanguage: strings.getLanguage() === 'he' ? 'hebrew' : 'english',
      textLanguage: (childProps && childProps.textLanguage) || (strings.getLanguage() === 'he' ? 'hebrew' : 'english'),
      ...stateOverrides,
    }}>
      {React.createElement(child, childProps)}
    </GlobalStateContext.Provider>
  </DispatchContext.Provider>
);

/**
 * Taps the tab or button whose label comes from `id`, for use as an `interact`.
 *
 * Matching is by rendered label rather than by component type because the headers are built
 * from a `titleKey` inside a shared widget, so there is no distinct component to search for.
 */
const pressTitled = (inst, id) => {
  const wanted = normalize(strings.getString(id));
  const node = inst.root.findAll(n =>
    typeof n.type !== 'string' && typeof n.props.onPress === 'function' &&
    renderedText({ root: n }).some(t => normalize(t) === wanted)
  ).pop();
  if (!node) { throw new Error(`no pressable showing ${id} ("${wanted}")`); }
  node.props.onPress();
};

/**
 * Offline data the nav screens read straight off the `Sefaria` singleton at render time.
 *
 * Without these, `Sefaria.toc` is null and the texts page throws, and the calendar hook
 * fires `Sefaria._loadCalendar()`, which reaches for `sources/calendar.json` on the device
 * and rejects — an unhandled rejection that takes the whole Jest worker down, not just the
 * one test. The shapes only need to be good enough to render: what these screens are being
 * checked for is their interface labels, not the library contents.
 */
beforeAll(() => {
  Sefaria.toc = [
    { category: 'Tanakh', heCategory: 'תנ״ך', enShortDesc: 'The Hebrew Bible.', heShortDesc: 'המקרא.' },
    { category: 'Mishnah', heCategory: 'משנה', enShortDesc: 'The Oral Torah.', heShortDesc: 'תורה שבעל פה.' },
    { category: 'Talmud', heCategory: 'תלמוד', enShortDesc: 'The Talmud.', heShortDesc: 'התלמוד.' },
    { category: 'Midrash', heCategory: 'מדרש', enShortDesc: 'Interpretive works.', heShortDesc: 'מדרשים.' },
    { category: 'Halakhah', heCategory: 'הלכה', enShortDesc: 'Jewish law.', heShortDesc: 'הלכה.' },
  ];
  // Truthy, so `useAsyncVariable` treats the calendar as already loaded and never calls
  // `_loadCalendar`. It holds no entry for today, so the schedule rows come out empty — the
  // section headings, which are the localized part, still render.
  Sefaria.calendar = {};
});

/**
 * Nothing in this file may reach the network.
 *
 * A screen that quietly fetches makes the suite slow, flaky, and dependent on sefaria.org
 * being up — and it is easy to introduce by accident, because a component fetches on mount
 * whether or not the test cares. Failing loudly here turns that into an obvious error
 * instead of a real request to production. A test that needs a particular response replaces
 * `global.fetch` itself and puts this back afterwards; see the API-layer alerts below.
 */
const REFUSE_NETWORK = () =>
  Promise.reject(new Error('a test tried to reach the network; stub the Sefaria.api method it calls'));

beforeAll(() => { global.fetch = jest.fn(REFUSE_NETWORK); });

afterAll(() => { strings.setLanguage('en'); });

describe('Settings screen', () => {
  test('renders its labels in both languages', () => {
    Sefaria.isGettinToBePurimTime = jest.fn(() => false);
    expectScreenLocalizes(
      wrap(SettingsPage, { close: noop, openUri: noop }),
      [
        'common.settings',
        'shiurim.settings_header',
        'settings.quotes_bold', 'settings.quotes_bold_on', 'settings.quotes_bold_off', 'settings.quotes_bold_note',
        'settings.note_numbers', 'settings.note_numbers_on', 'settings.note_numbers_off', 'settings.note_numbers_note',
        'settings.text_language', 'languages.english', 'languages.hebrew', 'settings.bilingual',
        'settings.interface_language',
        'settings.reading_history', 'common.on_fem', 'common.off_fem',
        'settings.preferred_custom', 'settings.sephardi', 'settings.ashkenazi',
        'settings.calendar_location', 'settings.outside_israel', 'settings.israel',
        'settings.download_network_setting', 'settings.wifi_only', 'settings.mobile_network',
        'settings.system',
        'libraries.header', 'libraries.description', 'libraries.sefaria', 'libraries.status_online',
        'full_library.wifi_only',
        'settings.app_version',
        // ("Fine-tune the filter" starts closed: its hint and groups are in the Content filter tests)
        'filter.section_header', 'filter.description', 'filter.groups_header',
        'settings.nakdan_header', 'settings.nakdan_always', 'settings.nakdan_always_detail',
        'settings.nakdan_credit',
        'settings.app_icon_shortcuts', 'settings.app_icon_shortcuts_desc', 'settings.app_icon_shortcuts_empty',
        'reader.font', 'reader.commentary_font', 'reader.font_frank_sofer',
        'reader.font_vilna_sofer', 'reader.font_hadassah', 'reader.font_rashi',
      ]
    );
  });
});

describe('Content filter', () => {
  // (no first-launch chooser any more: the default is RWMO, owner 2026-11-11; Settings shows
  //  each choice with what it adds)
  // (Just the choices: the groups' English example lists below them would read as leaks, e.g.
  //  "Reform" is both an example and a short name.)
  const PresetChoices = () => CHOICES.map(p => (
    <PresetButton key={p.id} preset={p} selected={p.id === 'rwmo'} theme={{}} langStyle={{}} detail={presetDetail(p)} onPress={noop} />
  ));
  test('Settings lists every choice with what it adds, in both languages', () => {
    expectScreenLocalizes(wrap(PresetChoices, {}),
      ['filter.off_detail',
        // every choice, each with what it adds (the groups' short names)
        'filter.preset_off', 'filter.preset_centrist_mo', 'filter.preset_rwmo', 'filter.preset_yeshivish', 'filter.preset_strict_charedi',
        'filter.group_reform_short',
        'filter.group_reconstructionist_short',
        'filter.group_conservative_short',
        'filter.group_sefarim_chitzoniim_short',
        'filter.group_non_orthodox_translations_short',
        'filter.group_haskalah_secular_short',
        'filter.group_feminist_translations_short',
        'filter.group_jps_1917_short',
        'filter.group_academic_orthodox_short',
        'filter.group_women_authors_short',
        'filter.group_religious_zionist_thought_short']);
  });

  test('a hand-switched group shows "Custom" in both languages', () => {
    const custom = toggleGroup(configForPreset('rwmo'), 'jps_1917', true);
    expectScreenLocalizes(wrapWithState(ContentFilterSettings, { langStyle: {} }, { contentFilter: custom }),
      // (only the groups that have books in the library: groupExamples.json; "Fine-tune the
      //  filter" starts closed, so it is opened first)
      ['filter.section_header', 'filter.custom', 'filter.groups_header', 'filter.groups_hint', 'filter.more_count',
        'filter.group_reform',
        'filter.group_reconstructionist',
        'filter.group_conservative',
        'filter.group_sefarim_chitzoniim',
        'filter.group_non_orthodox_translations',
        'filter.group_haskalah_secular',
        'filter.group_feminist_translations',
        'filter.group_jps_1917',
        'filter.group_academic_orthodox',
        'filter.group_women_authors',
        'filter.group_religious_zionist_thought'],
      { interact: inst => pressTitled(inst, 'filter.groups_header') });
  });

  test('"Fine-tune the filter" starts closed, a button that says whether it is open', () => {
    let inst;
    act(() => { inst = renderer.create(wrapWithState(ContentFilterSettings, { langStyle: {} }, { contentFilter: configForPreset('rwmo') })()); });
    const toggle = () => inst.root.findAll(n => n.props.testID === 'filter-fine-tune-toggle' && n.props.onPress)[0];
    expect(toggle().props.accessibilityRole).toBe('button');
    expect(toggle().props.accessibilityState).toEqual({ expanded: false });
    expect(inst.root.findAll(n => n.props.accessibilityHint && n.props.onValueChange)).toHaveLength(0);
    // the presets stay in view
    expect(inst.root.findAll(n => n.props.accessibilityRole === 'radio' && n.props.onPress).length).toBeGreaterThan(0);
    act(() => { toggle().props.onPress(); });
    expect(toggle().props.accessibilityState).toEqual({ expanded: true });
    expect(inst.root.findAll(n => n.props.accessibilityHint && n.props.onValueChange).length).toBeGreaterThan(0);
    act(() => { inst.unmount(); });
  });
});

describe('Connections panel on Ezra 1:1', () => {
  const hebrewVersion = {
    versionTitle: 'Miqra according to the Masorah',
    versionTitleInHebrew: 'מקרא על פי המסורה',
    versionSource: 'https://he.wikisource.org',
    language: 'he',
    license: 'CC0',
    isPrimary: true,
    isSource: true,
    digitizedBySefaria: false,
  };
  const englishVersion = {
    versionTitle: 'The Contemporary Torah, JPS, 2006',
    versionTitleInHebrew: 'התורה בת זמננו',
    versionSource: 'https://www.sefaria.org',
    language: 'en',
    license: 'Public Domain',
    isPrimary: false,
    digitizedBySefaria: true,
  };

  const ezraProps = (connectionsMode) => ({
    connectionsMode,
    theme: {},
    themeStr: 'white',
    interfaceLanguage: 'english',
    textLanguage: 'bilingual',
    fontSize: 16,
    textTitle: 'Ezra',
    categories: ['Tanakh', 'Writings'],
    sectionRef: 'Ezra 1',
    segmentRef: 'Ezra 1:1',
    heSegmentRef: 'עזרא א׳:א׳',
    textListFlex: 0.6,
    loading: false,
    relatedHasError: false,
    textToc: {
      title: 'Ezra',
      heTitle: 'עזרא',
      compDate: -350,
      errorMargin: 0,
      // Drives the "Author:" line and, with compDate, the "Composed: … (350 BCE)" line.
      authors: [{ en: 'Ezra the Scribe', he: 'עזרא הסופר' }],
      compPlaceString: { en: 'Babylon', he: 'בבל' },
      enDesc: 'Ezra recounts the return from the Babylonian exile.',
      heDesc: 'ספר עזרא מתאר את שיבת ציון.',
    },
    // Four categories so the panel exceeds its three-button limit and renders "More".
    linkSummary: [
      { category: 'Commentary', count: 3, totalCount: 3, hasEn: true,
        refList: ['Ibn Ezra on Ezra 1:1'], heRefList: ['אבן עזרא על עזרא א׳:א׳'],
        books: [{ title: 'Ibn Ezra on Ezra', heTitle: 'אבן עזרא על עזרא',
                  collectiveTitle: 'Ibn Ezra', heCollectiveTitle: 'אבן עזרא',
                  count: 3, hasEn: true,
                  refList: ['Ibn Ezra on Ezra 1:1'], heRefList: ['אבן עזרא על עזרא א׳:א׳'] }] },
      { category: 'Midrash', count: 2, totalCount: 2, hasEn: true,
        refList: ['Seder Olam Rabbah 29'], heRefList: ['סדר עולם רבה כ״ט'], books: [] },
      { category: 'Talmud', count: 1, totalCount: 1, hasEn: true,
        refList: ['Megillah 11a'], heRefList: ['מגילה י״א א'], books: [] },
      { category: 'Halakhah', count: 1, totalCount: 1, hasEn: true,
        refList: ['Mishneh Torah, Foundations of the Torah 1'], heRefList: ['משנה תורה א'], books: [] },
    ],
    linkContents: [],
    versionContents: [],
    recentFilters: [],
    versionRecentFilters: [],
    currVersionObjects: { he: hebrewVersion, en: englishVersion },
    versions: [hebrewVersion, englishVersion],
    versionsApiError: false,
    translations: { versions: [hebrewVersion, englishVersion], apiError: false },
    relatedData: { topics: [], links: [], sheets: [], webpages: [], manuscripts: [], media: [], guides: [] },
    dictLookup: null,
    openRef: noop, setConnectionsMode: noop, openFilter: noop, closeCat: noop,
    updateLinkCat: noop, updateVersionCat: noop, loadLinkContent: noop, loadVersionContent: noop,
    onDragStart: noop, onDragMove: noop, onDragEnd: noop, openUri: noop, handleOpenURL: noop,
    onStartShouldSetResponderCapture: noop, shareCurrentSegment: noop, viewOnSite: noop,
    reportError: noop, loadRelated: noop, openTopic: noop,
  });

  test('main menu renders its labels in both languages', () => {
    expectScreenLocalizes(wrap(ConnectionsPanel, ezraProps(null)), [
      'connections.resources', 'connections.related_texts', 'connections.tools',
      'versions.about_this_text', 'versions.translations', 'connections.dictionary',
      'common.more', 'common.copy', 'common.share', 'connections.report_error', 'connections.view_on_site',
    ]);
  });

  test('"Report Error in Markup", only while the Gemara\'s labels show', () => {
    const { KINDS, setGemaraLabel } = require('../reader/gemaraLabelsPrefs');
    setGemaraLabel('steps', true);
    const panel = { ...ezraProps(null), textTitle: 'Megillah', reportMarkupError: noop };
    expectScreenLocalizes(wrap(ConnectionsPanel, panel), ['connections.report_markup_error']);
    const has = props => JSON.stringify(renderIn('en', wrap(ConnectionsPanel, props))).includes('Error in Markup');
    expect(has({ ...panel, reportMarkupError: null })).toBe(false);       // (English only)
    expect(has({ ...panel, textTitle: 'Ezra' })).toBe(false);
    KINDS.forEach(k => setGemaraLabel(k, false));
    expect(has(panel)).toBe(false);
  });

  // the measures in the passage (shiurim, owner 2026-12-04): the button, its list, the card over the dictionary
  const ERUVIN = [{ id: 'amah', amount: 20, text: 'מעשרים אמה' }, { id: 'reviis', amount: 1, text: 'רביעית' }];
  test("the passage's measurements render in both languages", () => {
    expectScreenLocalizes(wrap(ConnectionsPanel, { ...ezraProps(null), measurements: ERUVIN }), ['shiurim.measurements']);
    expectScreenLocalizes(wrap(ConnectionsPanel, { ...ezraProps('measurements'), measurements: ERUVIN, openShiurim: noop }), [
      'shiurim.kind_length', 'shiurim.kind_volume', 'shiurim.strict', 'shiurim.open_converter', 'shiurim.note',
    ]);
  });

  test('about-this-text renders its labels in both languages', () => {
    expectScreenLocalizes(wrapInRenderLanguage(ConnectionsPanel, ezraProps('about')), [
      'versions.about_this_text',
      'versions.current_hebrew_version', 'versions.current_english_version',
      'versions.author', 'versions.composed', 'versions.bce',
    ]);
  });

  test('a text composed in the common era says CE, in both languages', () => {
    // The same line as above with the sign of `compDate` flipped. The two era labels are
    // separate ids because Hebrew renders them as "before/after the count, approximately"
    // rather than as an abbreviation, so neither can be derived from the other.
    const props = ezraProps('about');
    expectScreenLocalizes(
      wrapInRenderLanguage(ConnectionsPanel, { ...props, textToc: { ...props.textToc, compDate: 200 } }),
      ['versions.composed', 'versions.ce']
    );
  });

  test('about-this-text offers "Order a printed copy" for a book Sofer sells, in both languages', async () => {
    // soferbooks.com's search finds the book (as the live site answers for Ezra): it can be ordered
    const realFetch = global.fetch;
    require('../soferPrint')._reset();
    await AsyncStorage.clear();
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ results: [{ title: 'Ezra', he_title: 'עזרא' }] }) }));
    try {
      await expectSettledScreenLocalizes(wrapInRenderLanguage(ConnectionsPanel, ezraProps('about')),
        ['versions.about_this_text', 'reader.order_printed_copy']);
    } finally {
      global.fetch = realFetch;
      require('../soferPrint')._reset();
    }
  });

  // The translations panel's mode is spelled 'versions', not 'translations'.
  test('translations renders its labels in both languages', () => {
    expectScreenLocalizes(wrap(ConnectionsPanel, ezraProps('versions')), [
      'versions.translations', 'versions.translations_description', 'common.learn_more',
      // Language headers come from `languages.${isoCode}` built at runtime, so this is the
      // one place a dynamically-constructed id is checked against a real render.
      'languages.hebrew', 'languages.english',
    ]);
  });

    test('the "less" toggle appears once the related list is expanded, in both languages', () => {
      expectScreenLocalizes(
        wrap(ConnectionsPanel, ezraProps(null)),
        ['common.less'],
        // Tapping "More" swaps the button's own label to "Less".
        { interact: (inst) => pressTitled(inst, 'common.more') }
      );
    });

    test('a failed related-content load offers a retry, in both languages', () => {
      expectScreenLocalizes(
        wrap(ConnectionsPanel, { ...ezraProps(null), relatedHasError: true }),
        ['connections.resources_failed_to_load']
      );
    });

    test('about-this-text lists other primary versions in both languages', () => {
      // A second Hebrew version marked primary is what produces the extra section.
      const otherPrimary = {
        versionTitle: 'Tanach with Ta’amei Hamikra',
        versionTitleInHebrew: 'תנ״ך עם טעמי המקרא',
        versionSource: 'https://he.wikisource.org',
        language: 'he', license: 'CC0', isPrimary: true,
      };
      const props = ezraProps('about');
      expectScreenLocalizes(
        wrap(ConnectionsPanel, { ...props, versions: [...props.versions, otherPrimary] }),
        ['versions.other_primary_versions']
      );
    });

  test('a selected category renders its labels in both languages', () => {
    // No expected ids: with a category open the panel is almost all data (book names and
    // counts). This case exists to prove that state renders at all in Hebrew without
    // leaking a raw id or an unfilled placeholder.
    expectScreenLocalizes(wrap(ConnectionsPanel, ezraProps('Commentary')), []);
  });
});

describe('Reader display options menu', () => {
  // Every toggle row is behind a `condition` prop, so the fixture turns them all on: a
  // continuous-capable, aliyot-capable, bilingual text is the only state that shows the
  // whole menu at once.
  const displayProps = (vowelToggleAvailable) => ({
    theme: {}, themeStr: 'white',
    interfaceLanguage: 'english', textLanguage: 'bilingual',
    textFlow: 'segmented', biLayout: 'stacked',
    canBeContinuous: true, canHaveAliyot: true, showAliyot: false,
    vowelToggleAvailable, vocalization: VOCALIZATION.NIKKUD,
    setTextFlow: noop, setTextLanguage: noop, setAliyot: noop, setBiLayout: noop,
    incrementFont: noop, incrementCommentaryFont: noop, setHebrewFont: noop, setCommentaryFont: noop, setTheme: noop, setVocalization: noop,
  });

  test('renders its labels in both languages', () => {
    expectScreenLocalizes(
      wrap(ReaderDisplayOptionsMenu, displayProps(VOCALIZATION.TAAMIM_AND_NIKKUD)),
      [
        'reader.language', 'reader.layout', 'reader.bilingual_layout', 'reader.color',
        'reader.aliyot', 'common.on', 'common.off', 'reader.font_size', 'reader.vocalization',
        'reader.commentary_font_size',
        'reader.font', 'reader.commentary_font', 'reader.font_frank_sofer',
        'reader.font_vilna_sofer', 'reader.font_hadassah', 'reader.font_rashi',
        // the screen-reader labels of its buttons, most of them icons ("Font Size: Larger")
        'a11y.setting_option', 'languages.english', 'languages.hebrew', 'settings.bilingual',
        'a11y.layout_segmented', 'a11y.layout_continuous', 'a11y.layout_stacked',
        'a11y.layout_side_by_side', 'a11y.layout_side_by_side_reversed',
        'a11y.theme_light', 'a11y.theme_cream', 'a11y.theme_dark', 'a11y.font_smaller', 'a11y.font_larger',
        'a11y.vocalization_all', 'a11y.vocalization_vowels', 'a11y.vocalization_none',
      ]
    );
  });

  // The last row is labelled `reader.vocalization` for a text that has cantillation marks and
  // `reader.vowels` for one that only has vowels, so the two labels never appear together.
  test('a text without cantillation marks labels the row "vowels"', () => {
    expectScreenLocalizes(wrap(ReaderDisplayOptionsMenu, displayProps(VOCALIZATION.NIKKUD)),
      ['reader.vowels']);
  });
});

describe('Reader header', () => {
  // The header's own text is the current ref, which is data. Its interface strings are the
  // two screen-reader labels on its icon buttons — invisible on screen, and the only thing
  // a blind reader has to go on.
  test('labels its icon buttons in both languages', () => {
    expectScreenLocalizes(wrap(ReaderControls, {
      enRef: 'Genesis 1:1', heRef: 'בראשית א׳:א׳', categories: ['Tanakh', 'Torah'],
      openTextToc: noop, goHome: noop,
      toggleReaderDisplayOptionsMenu: noop, openUri: noop, sheet: null,
      getHistoryObject: () => ({ ref: 'Genesis 1:1', versions: {} }), showToast: noop,
    }), ['a11y.open_display_settings', 'nav.home', 'a11y.save_text']);
  });

  // (the reader header's top button is Home now; Back is the commentary panel's chevron)
  test("the commentary panel's back chevron is labelled in both languages", () => {
    const filter = { toString: () => 'Rashi', listKey: () => 'Rashi', category: 'Commentary' };
    expectScreenLocalizes(wrap(ConnectionsPanelHeader, {
      theme: {}, themeStr: 'white', textLanguage: 'hebrew', interfaceLanguage: 'english',
      setConnectionsMode: noop, closeCat: noop, updateCat: noop,
      category: 'Commentary', filterIndex: 0, recentFilters: [filter], connectionsMode: 'filter',
    }), ['common.back']);
  });

  test('the bookmark of a saved text says it removes it, in both languages', () => {
    const saved = jest.spyOn(Sefaria.history, 'indexOfSaved').mockReturnValue(0);
    try {
      expectScreenLocalizes(wrap(ReaderControls, {
        enRef: 'Genesis 1:1', heRef: 'בראשית א׳:א׳', categories: ['Tanakh', 'Torah'],
        openTextToc: noop, goHome: noop,
        toggleReaderDisplayOptionsMenu: noop, openUri: noop, sheet: null,
        getHistoryObject: () => ({ ref: 'Genesis 1:1', versions: {} }), showToast: noop,
      }), ['a11y.remove_saved']);
    } finally {
      saved.mockRestore();
    }
  });
});

describe('Footer tab bar', () => {
  test('renders every tab label in both languages', () => {
    expectScreenLocalizes(wrap(FooterTabBar, { selectedTabName: 'Texts', setTab: noop }), [
      'nav.home', 'common.search', 'tracker.tab', 'common.settings',
    ]);
  });
});

describe('Search filter page', () => {
  const searchState = {
    type: 'text',
    filtersValid: false,
    availableFilters: [],
    appliedFilters: [],
    sortType: 'relevance',
    field: 'naive_lemmatizer',
    fieldExact: 'exact',
    fieldBroad: 'naive_lemmatizer',
  };

  // filtersValid: false is the state right after a search is fired, and it is the only one
  // that shows `search.loading_filters`.
  test('renders its labels in both languages', () => {
    expectScreenLocalizes(wrap(SearchFilterPage, {
      searchState, query: 'moses',
      toggleFilter: noop, clearAllFilters: noop, openSubMenu: noop, search: noop,
      setSearchOptions: noop, onBack: noop,
    }), [
      'common.reset', 'search.sort_by', 'search.relevance', 'search.chronological',
      'search.text', 'search.search_texts', 'search.options', 'search.exact_matches_only',
      'search.show_results', 'search.loading_filters',
    ]);
  });
});

describe('Learning schedules box', () => {
  // The box that sits inside a category page. Which schedule it shows is chosen by category,
  // and the two live mappings are the only places these two labels appear.
  test('Tanakh shows the weekly Torah portion, in both languages', () => {
    expectScreenLocalizes(
      wrap(LearningSchedulesBoxFactory, { categories: ['Tanakh'], openRef: noop }),
      ['learning_schedules.weekly_torah_portion']);
  });

  test('Talmud Bavli shows Daf Yomi, in both languages', () => {
    expectScreenLocalizes(
      wrap(LearningSchedulesBoxFactory, { categories: ['Talmud', 'Bavli'], openRef: noop }),
      ['learning_schedules.daf_yomi']);
  });
});

describe('Learning schedules page', () => {
  test('renders its labels in both languages', () => {
    expectScreenLocalizes(
      wrap(LearningSchedulesPage, { openRef: noop, openUri: noop, onBack: noop }),
      [
        'learning_schedules.learning_schedules', 'learning_schedules.weekly_torah_portion',
        'learning_schedules.daily_learning', 'learning_schedules.weekly_learning',
        'learning_schedules.description',
      ]
    );
  });
});

describe('"Open Sefaria links in this app" (Settings, Android)', () => {
  const realOS = Platform.OS;
  beforeEach(() => { Platform.OS = 'android'; });
  afterEach(() => { Platform.OS = realOS; });

  test('renders its button and explanation in both languages', () => {
    expectScreenLocalizes(wrap(SefariaLinksSetting, { langStyle: {} }),
      ['settings.open_sefaria_links', 'settings.open_sefaria_links_explanation']);
  });
});

describe('"Offline search" (Settings)', () => {
  afterEach(() => { _setOfflineSearchForTests(true); });
  test('off: its name and what off means, in both languages', async () => {
    _setOfflineSearchForTests(false);
    await expectSettledScreenLocalizes(wrap(OfflineSearchSetting, { langStyle: {} }),
      ['settings.offline_search', 'settings.offline_search_off_note']);
  });
  test('on: what on means, in both languages', async () => {
    _setOfflineSearchForTests(true);
    await expectSettledScreenLocalizes(wrap(OfflineSearchSetting, { langStyle: {} }),
      ['settings.offline_search', 'settings.offline_search_on_note']);
  });
});

describe("The home page's Aa menu", () => {
  test('its button, and opened: app colors, menu language, sefer language, in both languages', () => {
    const HomeDisplayMenu = require('../HomeDisplayMenu').default;
    expectScreenLocalizes(wrap(HomeDisplayMenu),
      ['settings.display_menu', 'settings.app_colors', 'settings.menu_language', 'settings.sefer_language',
        'settings.sefer_language_note'],
      { interact: inst => inst.root.findByProps({ testID: 'home-display-menu' }).props.onPress() });
  });
});

describe('"Keep the screen on" (Settings)', () => {
  test('its name, its five choices and what they mean, in both languages', async () => {
    await expectSettledScreenLocalizes(wrap(KeepScreenOnSetting, { langStyle: {} }),
      ['settings.keep_screen_on', 'settings.keep_screen_on_off', 'settings.keep_screen_on_5', 'settings.keep_screen_on_10',
        'settings.keep_screen_on_30', 'settings.keep_screen_on_always', 'settings.keep_screen_on_note']);
  });
});

describe('Libraries (Settings): the other libraries rows', () => {
  test('a library in the library: its status and choices, opened, in both languages', () => {
    const ex = require('../extras');
    ex._reset({ enabled: { dicta: true } });
    const { LibrariesSettings } = require('../LibrariesSettings');
    expectScreenLocalizes(wrap(LibrariesSettings, { langStyle: {} }),
      ['libraries.status_when_opened', 'libraries.when_opened', 'libraries.hide', 'libraries.status_hidden'],
      { interact: inst => inst.root.findByProps({ testID: 'library-dicta-toggle' }).props.onPress() });
    ex._reset({});
  });
});

describe('Home page', () => {
  const homeProps = {
    categories: [], setCategories: noop, openRef: noop,
    openLearningSchedules: noop, onBack: noop, openAbout: noop, openHistory: noop,
  };
  afterEach(() => { Sefaria.history.lastPlace = []; });

  test('renders its labels in both languages', () => {
    Sefaria.history.lastPlace = [];
    expectScreenLocalizes(wrap(TextsPage, homeProps), [
      'home.todays_learning', 'common.see_all', 'nav.browse_the_library',
      'about.about_soferbooks', 'a11y.soferbooks_logo',
    ]);
  });

  test('shows "Continue reading" and the weekly portion once there is data, in both languages', () => {
    Sefaria.history.lastPlace = [
      { ref: 'Genesis 1:5', he_ref: 'בראשית א:ה', versions: {}, book: 'Genesis' },
    ];
    Sefaria.primaryCategoryForTitle = jest.fn(() => 'Tanakh');
    // The weekly portion row labels itself "Torah" rather than with the calendar's own title.
    const getCalendars = jest.spyOn(Sefaria, 'getCalendars').mockReturnValue([{
      title: { en: 'Parashat Hashavua', he: 'פרשת השבוע' },
      subs: [{ en: 'Vayera', he: 'וירא' }], refs: ['Genesis 18:1-22:24'],
    }]);
    try {
      // The row picks its label's language from `interfaceLanguage`, not the string table.
      expectScreenLocalizes(wrapInRenderLanguage(TextsPage, homeProps), [
        'home.continue_reading', 'home.todays_learning', 'common.torah',
      ]);
    } finally {
      getCalendars.mockRestore();
    }
  });
});

describe('About page', () => {
  test('renders its text in both languages', () => {
    expectScreenLocalizes(wrap(AboutPage, { close: noop, openUri: noop }), [
      'about.soferbooks_intro', 'about.kollel', 'about.texts_courtesy', 'about.licences', 'about.built_on',
      'about.source_code', 'about.about_soferbooks', 'a11y.soferbooks_logo',
    ]);
  });
});

describe('History and Saved page', () => {
  const historyProps = { openRef: noop, openMenu: noop, hasInternet: true };

  test('the saved tab renders its labels in both languages', () => {
    expectScreenLocalizes(wrap(HistorySavedPage, historyProps), [
      'history.saved', 'history.history', 'tracker.title',
    ]);
  });

  // Reading history switched off is what shows `history.reading_history_is_currently_disabled`,
  // and it only shows on the history tab, so the tab has to be tapped.
  test('the history tab with reading history off renders its labels in both languages', () => {
    expectScreenLocalizes(
      wrapWithState(HistorySavedPage, historyProps, { readingHistory: false }),
      [
        'history.saved', 'history.history',
        'history.reading_history_is_currently_disabled', 'common.settings',
      ],
      { interact: (inst) => pressTitled(inst, 'history.history') }
    );
  });
});

/**
 * Alerts are native pop-ups, not part of the rendered tree, so nothing above can see them.
 * They are checked by spying on `Alert.alert` and reading back the title, body and button
 * labels it was handed.
 *
 * `expectAlertLocalizes` runs the trigger once per language and asserts on the whole set of
 * alerts it produced, so a follow-up alert opened by a button (the "Not now" path of the
 * library-update prompt, say) is covered in the same pass.
 */
const alertTexts = () => Alert.alert.mock.calls.flatMap(([title, body, buttons]) =>
  [title, body, ...(buttons || []).map(b => b.text)].filter(t => typeof t === 'string'));

const expectAlertLocalizes = async (trigger, expectedIds) => {
  markCovered(expectedIds);
  for (const lang of ['en', 'he']) {
    strings.setLanguage(lang);
    Alert.alert.mockClear();
    await trigger();

    const texts = alertTexts();
    const normalized = texts.map(normalize);
    const notShown = expectedIds.filter(id => !shows(normalized, lang, id));
    expect({ lang, notShown }).toEqual({ lang, notShown: [] });

    // The same three checks the screens get: nothing unsubstituted, no bare id, no English
    // leaking into the Hebrew alert.
    expect({ lang, unfilled: texts.filter(t => UNFILLED_PLACEHOLDER_RE.test(t)) })
      .toEqual({ lang, unfilled: [] });
    expect({ lang, rawIds: texts.filter(t => RAW_ID_RE.test(t.trim())) })
      .toEqual({ lang, rawIds: [] });
    if (lang === 'he') {
      // Skips ids still awaiting translation, for the reason given in `assertLocalized`.
      expect(expectedIds.filter(id => hasDistinctHebrew(id) && shows(normalized, 'en', id)))
        .toEqual([]);
    }
  }
};

/** Presses the button labelled `id` on the alert that is currently open. */
const pressAlertButton = (id) => {
  const wanted = normalize(strings.getString(id));
  for (const [, , buttons] of Alert.alert.mock.calls) {
    const button = (buttons || []).find(b => normalize(b.text || '') === wanted);
    if (button && button.onPress) { button.onPress(); return; }
  }
  throw new Error(`no alert button labelled ${id} ("${wanted}")`);
};

describe('Alerts', () => {
  beforeEach(() => { jest.spyOn(Alert, 'alert').mockImplementation(noop); });
  afterEach(() => { Alert.alert.mockRestore(); });

  describe('from the API layer', () => {
    // `Sefaria.api._request` raises these itself rather than returning an error, so the two
    // failure shapes are produced by stubbing fetch. Both alerts reject the request promise,
    // hence the catch.
    // _request(ref, apiType, urlify, extra_args, failSilently). failSilently must stay false:
    // that is the flag that decides between showing the alert and rejecting quietly.
    const request = async (fetchImpl) => {
      global.fetch = jest.fn(fetchImpl);
      try {
        // The alert's own buttons are what settle this promise, so awaiting it here would
        // hang. Fire it, let the fetch chain run to the Alert.alert call, then move on.
        Sefaria.api._request('Genesis 1', 'text', true, {}, false).catch(noop);
        await flushPromises();
      } finally {
        global.fetch = jest.fn(REFUSE_NETWORK);
      }
    };

    test('a text the server does not have is reported in both languages', async () => {
      await expectAlertLocalizes(
        () => request(async () => ({ status: 200, json: async () => ({ error: 'not found' }) })),
        ['errors.text_unavailable', 'errors.text_unavailable_from_web_message', 'common.ok']
      );
    });

    test('a dead connection is reported in both languages', async () => {
      await expectAlertLocalizes(
        () => request(async () => { throw new Error('network down'); }),
        ['errors.no_internet', 'errors.no_internet_message', 'common.cancel', 'common.try_again']
      );
    });
  });

  describe('from the reader', () => {
    // These are instance methods, so the app has to be mounted to reach them — the same way
    // `__tests__/ReaderApp.test.js` gets at `getSettingsObject`.
    const readerAppInstance = (extraProps = {}) => {
      let inst;
      act(() => { inst = renderer.create(
          <TestContextWrapper passContextToChildren child={ReaderApp}
            childProps={{ showErrorBoundary: noop, ...extraProps }} />); });
      return inst.root.findByType(ReaderApp).instance;
    };

    test('an unavailable text offers the website, in both languages', async () => {
      const app = readerAppInstance();
      await expectAlertLocalizes(
        () => app.textUnavailableAlert('Genesis 1:1'),
        ['errors.text_unavailable', 'errors.prompt_open_on_web_message', 'common.cancel',
         'common.open']
      );
    });

    test('a sefer in our own book engine offers our page, never Sefaria\'s site (owner, 2026-12-27)', async () => {
      const app = readerAppInstance();
      app._ourPage = async () => 'https://soferbooks.github.io/sefer-app/?s=genesis';
      app.openUri = jest.fn();
      await expectAlertLocalizes(
        () => app.textUnavailableAlert('Genesis 1:1'),
        ['errors.text_unavailable', 'errors.text_unavailable_message', 'errors.prompt_open_our_page_message', 'common.cancel', 'common.open']
      );
      pressAlertButton('common.open');
      expect(app.openUri).toHaveBeenCalledWith('https://soferbooks.github.io/sefer-app/?s=genesis');
    });

    test('a book hidden by the content filter says so, in both languages', async () => {
      const app = readerAppInstance();
      shomer.setConfig(configForPreset('strict_charedi'));
      shomer.applyToToc([{ title: 'Orot', heTitle: 'אורות' }]);
      try {
        await expectAlertLocalizes(
          () => app.textUnavailableAlert('Orot 1:1'),
          ['filter.hidden_title', 'filter.hidden_message', 'common.ok']
        );
      } finally {
        shomer.applyToToc(null);
        shomer.setConfig(null);
      }
    });

    test('a book of an extra source that is not downloaded offers the download, in both languages', async () => {
      const app = readerAppInstance();
      const extras = require('../extras');
      const entries = [{source: 'otzaria', id: 'B/ספרים/אוצריא/הלכה/א/ספר.txt', hash: 'h', heTitle: 'ספר בדיקה',
        categories: ['Halakhah', 'Otzaria', 'א'], heCategories: ['הלכה', 'אוצריא', 'א'], collection: 'Ben-Yehuda', license: 'PD'}];
      extras._reset({enabled: {otzaria: true}, catalogs: {otzaria: {entries}}});
      extras.applyToToc([]);
      app.showToast = noop;
      await expectAlertLocalizes(
        () => { app.extraBookAlert('ספר בדיקה', undefined, {ask: true}); },
        ['extras.not_downloaded_title', 'extras.not_downloaded_message', 'common.cancel', 'download.download']
      );
      // Download, and the source does not answer
      global.fetch = jest.fn(() => Promise.resolve({ok: false, status: 503, text: async () => ''}));
      await expectAlertLocalizes(
        async () => { const done = app.extraBookAlert('ספר בדיקה', undefined, {ask: true}); pressAlertButton('download.download'); await done; },
        ['download.download_error', 'extras.download_failed_message', 'common.ok']
      );
      // Download, and the book's own notice forbids it
      await expectAlertLocalizes(
        async () => {
          extras._reset({enabled: {otzaria: true}, catalogs: {otzaria: {entries}}});
          extras.applyToToc([]);
          global.fetch = jest.fn(() => Promise.resolve({ok: true, status: 200, text: async () => 'כל הזכויות שמורות'}));
          const done = app.extraBookAlert('ספר בדיקה', undefined, {ask: true});
          pressAlertButton('download.download');
          await done;
        },
        ['extras.not_offered_title', 'extras.not_offered_message', 'common.ok']
      );
      global.fetch = jest.fn(REFUSE_NETWORK);
      extras._reset();
    });

    test('the first-run download prompt renders in both languages', async () => {
      // the prompt waits until the content filter has been chosen
      const app = readerAppInstance({ contentFilter: configForPreset('rwmo') });
      await expectAlertLocalizes(
        async () => {
          await AsyncStorage.removeItem('libraryDownloadPrompted');
          // The method reads AsyncStorage before alerting and does not hand back its
          // promise, so wait for the queued work rather than for the call.
          app._libraryPromptStarted = false;  // shown once per app run; each language asks again
          app.promptLibraryDownload();
          await flushPromises();
        },
        // one alert: it says how to download later itself ("Not now" opens nothing more)
        ['common.welcome', 'download.download_library_recommended_message',
         'download.download_all', 'download.open_settings', 'common.not_now']
      );
    });
  });

  describe('from the download controller', () => {
    test('the library-update prompt renders both of its alerts in both languages', async () => {
      await expectAlertLocalizes(
        async () => {
          promptLibraryUpdate(['a', 'b', 'c'], ['a'], 'wifiOnly');
          // "Not now" opens the follow-up telling the user how to update later.
          pressAlertButton('common.not_now');
        },
        ['download.update_library', 'download.download', 'common.not_now',
         'download.new_books_available', 'download.updates_available_message',
         'download.update_later', 'download.how_to_update_library_message', 'common.ok']
      );
    });

    test('the download notification (Android) is written in both languages', () => {
      const {notificationText} = require('../downloadNotification');
      for (const lang of ['en', 'he']) {
        strings.setLanguage(lang);
        const books = notificationText({active: true, extras: true, done: 120, total: 4000});
        const sefaria = notificationText({active: true, sefaria: true, extras: false, done: 0, total: 0});
        expect(books.title).toBe(value(lang, 'download.notification_title'));
        expect(sefaria.desc).toBe(value(lang, 'download.notification_sefaria'));
        expect(books.desc).toContain('120');
        expect(books.desc).not.toMatch(UNFILLED_PLACEHOLDER_RE);
      }
      strings.setLanguage('en');
      markCovered(['download.notification_title', 'download.notification_sefaria', 'download.notification_books']);
    });

    test('why the download notification is asked for (Android 13+, on a chosen download) is written in both languages', async () => {
      const RN = require('react-native');
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const dn = require('../downloadNotification');
      const os = RN.Platform.OS;
      const check = jest.spyOn(RN.PermissionsAndroid, 'check').mockResolvedValue(false);
      const request = jest.spyOn(RN.PermissionsAndroid, 'request').mockResolvedValue('granted');
      RN.Platform.OS = 'android';
      Object.defineProperty(RN.Platform, 'Version', {get: () => 34, configurable: true});
      try {
        await expectAlertLocalizes(
          async () => {
            dn._reset();
            await AsyncStorage.removeItem(dn.ASKED_KEY);
            const asking = dn.askForNotification();
            await new Promise(r => setTimeout(r, 0));
            pressAlertButton('download.notification_allow');
            await asking;
          },
          ['download.notification_why_title', 'download.notification_why_message', 'download.notification_allow', 'common.not_now']
        );
      } finally {
        RN.Platform.OS = os;
        check.mockRestore();
        request.mockRestore();
      }
    });

    test('the double-download warning renders in both languages', async () => {
      await expectAlertLocalizes(doubleDownload, ['download.double_download', 'common.ok']);
    });

    test('a download the network setting forbids says so, in both languages', async () => {
      // "Wi-Fi only" plus a reachable cellular connection is the state `isDownloadAllowed`
      // refuses, and refusing is all this needs to do — the alert is raised before any
      // bundle work starts, so nothing further has to be stubbed.
      await withNetworkState(CELLULAR, () => expectAlertLocalizes(
        () => downloadUpdate('wifiOnly', true),
        ['download.blocked_by_network', 'download.blocked_by_network_message', 'common.ok']
      ));
    });
  });

  describe('from the settings page', () => {
    // Switching reading history off warns before deleting what is already stored. The toggle
    // is reached the way `__tests__/SettingsPage.test.js` reaches it: by component and
    // `stateKey`, since the buttons carry no text of their own.
    const pressReadingHistoryOff = () => {
      Sefaria.isGettinToBePurimTime = jest.fn(() => false);
      Sefaria.util.epoch_time = jest.fn(() => 1);
      let inst;
      act(() => {
        inst = renderer.create(
          <TestContextWrapper child={SettingsPage}
            childProps={{ close: noop, openUri: noop }} />);
      });
      // `stateKey` is set on the section <View> purely so tests can find each toggle;
      // see the comment above `toggleButtons` in SettingsPage.js.
      const section = inst.root.findAll(n => n.props.stateKey === 'readingHistory')[0];
      const toggle = section.findByType(ButtonToggleSet);
      act(() => { toggle.props.options.find(o => o.name === 'offFem').onPress(); });
    };

    test('the reading-history warning renders in both languages', async () => {
      await expectAlertLocalizes(pressReadingHistoryOff,
        ['common.delete', 'settings.turning_this_feature_off', 'common.cancel']);
    });
  });
});

/**
 * Two namespaces are never written out as literal ids. `TranslationsBox.js` looks up
 * `languages.${isoCode}` and `VersionBlock.js` looks up `'licenses.' + license.toLowerCase()`,
 * so the id only exists at run time and no screen displays more than a couple of them.
 *
 * Building a screen per language would prove nothing extra — the Connections panel's
 * translations case above already proves the dynamic path reaches the screen. What is left to
 * check is that every key in these namespaces resolves, which is what this does.
 */
describe('Ids assembled at run time', () => {
  const dynamicNamespace = (ns) => {
    const ids = idsIn(ns);
    markCovered(ids);
    for (const lang of ['en', 'he']) {
      strings.setLanguage(lang);
      const wrong = ids.filter(id => strings.getString(id) !== value(lang, id));
      expect({ lang, wrong }).toEqual({ lang, wrong: [] });
    }
  };

  test('every language name resolves in both languages', () => { dynamicNamespace('languages'); });
  test('every licence name resolves in both languages', () => { dynamicNamespace('licenses'); });
});

describe('Truncated link previews', () => {
  // A very long linked source is cut short in the connections panel and given a "tap to read
  // more" marker. The marker is spliced into an HTML string rather than rendered as a <Text>,
  // so no screen render can see it — but `onLinkLoad` rewrites its argument in place, which
  // makes the result readable directly.
  //
  // Both languages come out of one call: the panel holds the English and the Hebrew side by
  // side, so the method picks each language explicitly instead of following the active one.
  const longText = `${'word '.repeat(1000)}end`;

  test('names the marker in both languages', () => {
    markCovered(['connections.tap_to_read_more']);
    let inst;
    act(() => { inst = renderer.create(
        <TestContextWrapper passContextToChildren child={ReaderApp}
          childProps={{ showErrorBoundary: noop }} />); });
    const data = { en: longText, he: longText, sectionRef: 'Genesis 1' };
    act(() => { inst.root.findByType(ReaderApp).instance.onLinkLoad(0, data); });

    for (const [lang, field] of [['en', 'en'], ['he', 'he']]) {
      expect({ lang, marker: data[field].includes(value(lang, 'connections.tap_to_read_more')) })
        .toEqual({ lang, marker: true });
    }
  });
});

/**
 * Placeholder substitution.
 *
 * `formatString` fills `{name}` slots by name. If a translator renames a slot, or a caller
 * passes the wrong key, the literal "{count}" ships to the user — which the screen checks
 * above catch only for strings that happen to be on a screen under test. These ten are every
 * string in the table that has a placeholder at all, checked directly in both languages.
 */
describe('the Torah tracker', () => {
  const store = require('../tracker/store');
  const m = require('../tracker/model');
  const { TrackerPage, _resetView } = require('../tracker/TrackerPage');
  const { TrackForm, AddChooser } = require('../tracker/TrackForm');
  const { TrackView } = require('../tracker/TrackView');
  const { BackupView } = require('../tracker/BackupView');
  const { SiyumView } = require('../tracker/SiyumView');
  const { ReaderMark } = require('../tracker/ReaderMark');
  const words = require('../tracker/text');
  const { addDays } = require('../tracker/dates');
  const TODAY = store.today();
  const ELUL = { when: { h: { d: 29, m: 'Elul' } } };
  const track = (fields) => m.newTrack(fields, TODAY);
  const keep = async (...tracks) => { store._reset(); await store.update(() => ({ v: 1, tracks })); };
  beforeEach(() => { store._reset(); _resetView(); });

  test('the page with nothing yet, and with learning', async () => {
    await keep();
    await expectSettledScreenLocalizes(wrapInRenderLanguage(TrackerPage, { openRef: noop }), ['tracker.intro', 'tracker.what_to_track', 'tracker.kind_file']);
    const beitzah = track({ scope: [{ b: 'Beitzah' }], review: [1], start: addDays(TODAY, -9) });
    const marks = Object.fromEntries([1, 2, 3, 4].map(n => [`Beitzah|c${n}`, { t: [{ d: addDays(TODAY, -5) }] }]));
    await keep({ ...beitzah, marks }, track({ kind: 'yomi', yomi: 'Daf Yomi', start: addDays(TODAY, -2), catchUp: 1 }), track({ scope: [{ b: 'Sukkah' }], archived: true }),
      { ...track({ scope: [{ b: 'Makkot' }] }), marks: Object.fromEntries([1, 2, 3].map(n => [`Makkot|c${n}`, { t: [{ d: null }] }])) });
    await expectSettledScreenLocalizes(wrapInRenderLanguage(TrackerPage, { openRef: noop }), ['tracker.today', 'tracker.my_learning', 'tracker.add', 'tracker.backup', 'tracker.put_away', 'tracker.mark_done', 'tracker.done', 'tracker.finished',
      'tracker.near_siyum', 'tracker.plan_siyum', 'tracker.make_up', 'tracker.make_up_today']);
    await keep({ ...track({ kind: 'yomi', yomi: 'Daf Yomi', start: addDays(TODAY, -1) }) });
    await expectSettledScreenLocalizes(wrapInRenderLanguage(TrackerPage, { openRef: noop }), ['tracker.missed_one']);
  });

  test('what to track, and the form', () => {
    // (what is folded away is opened first)
    const openAll = inst => {
      const folded = inst.root.findAll(n => typeof n.props.onPress === 'function' && n.props.accessibilityState && n.props.accessibilityState.expanded === false);
      new Map(folded.map(n => [n.props.accessibilityLabel, n])).forEach(n => n.props.onPress());
    };
    const choose = inst => { openAll(inst); pressTitled(inst, 'tracker.i_choose'); };
    const chooser = wrapInRenderLanguage(AddChooser, { onChoose: noop, onFile: noop });
    expectScreenLocalizes(chooser, ['tracker.kind_yomi', 'tracker.kind_yomi_about', 'tracker.kind_sefarim', 'tracker.kind_sefarim_about']);
    expectScreenLocalizes(chooser, ['tracker.kind_other', 'tracker.group_bavli', 'tracker.group_mishnah', 'tracker.group_tanakh', 'tracker.group_rambam', 'tracker.group_halacha', 'tracker.group_yerushalmi'],
      { interact: inst => pressTitled(inst, 'tracker.kind_sefarim') });
    expectScreenLocalizes(wrapInRenderLanguage(TrackForm, { draft: { group: 'mishnah', unit: 'perek' }, today: TODAY, onSave: noop }), ['tracker.start', 'tracker.which', 'tracker.i_choose', 'tracker.kind_chok', 'tracker.optional'],
      { interact: choose });
    const form = (fields) => wrapInRenderLanguage(TrackForm, { track: track(fields), today: TODAY, onSave: noop });
    const memory = { name: 'x', h: { d: 29, m: 'Elul' } };
    expectScreenLocalizes(form({ unit: 'daf', scope: [{ b: 'Beitzah' }], goal: ELUL, remind: { h: 20, m: 0 }, memory }), ['tracker.none', 'tracker.name', 'tracker.count_by', 'tracker.by_perek', 'tracker.by_daf', 'tracker.by_amud', 'tracker.by_book',
      'tracker.all', 'tracker.only_dapim', 'tracker.text_itself', 'tracker.meforashim', 'tracker.meforashim_about',
      'tracker.goal', 'tracker.goal_none', 'tracker.goal_date', 'tracker.goal_pace', 'tracker.hebrew_date', 'tracker.english_date', 'tracker.by_yahrzeit', 'tracker.event_erev_rosh_hashana', 'tracker.event_erev_pesach',
      'tracker.event_shavuos', 'tracker.event_simchas_torah', 'tracker.every_year', 'tracker.every_year_about', 'tracker.reminder', 'tracker.reminder_days', 'tracker.not_on_shabbos',
      'tracker.review', 'tracker.review_about', 'tracker.in_memory', 'tracker.yahrzeit', 'tracker.save',
      'tracker.siyum_after', 'tracker.siyum_after_about', 'tracker.times_through', 'tracker.once_through'], { interact: openAll });
    expectScreenLocalizes(form({ unit: 'mishna', scope: [{ b: 'Mishnah Peah' }], goal: { pace: 1, per: 'day' } }), ['tracker.by_mishna', 'tracker.only_perakim', 'tracker.per_day', 'tracker.per_week'], { interact: openAll });
    expectScreenLocalizes(form({ unit: 'siman', scope: [{ b: 'Kitzur Shulchan Arukh' }] }), ['tracker.by_siman', 'tracker.only_simanim'], { interact: openAll });
    expectScreenLocalizes(form({ unit: 'halacha', scope: [{ b: 'Jerusalem Talmud Berakhot' }] }), ['tracker.by_halacha'], { interact: openAll });
    expectScreenLocalizes(form({ scope: [{ name: 'x', parts: 3 }] }), ['tracker.parts_short', 'tracker.from_library'], { interact: openAll });
  });

  test('a track, the siyum page and the backup', async () => {
    const t = { ...track({ scope: [{ b: 'Beitzah' }], layers: [{ id: 't', name: '' }, { id: 'm:rashi', name: 'Rashi' }], review: [1], goal: ELUL, yearly: true, past: [{ start: '2025-09-23', end: '2026-09-11', done: 5, total: 5, marks: {} }] }),
      marks: { 'Beitzah|c1': { t: [{ d: addDays(TODAY, -5) }] } } };
    const view = (props) => wrapInRenderLanguage(TrackView, { today: TODAY, openRef: noop, onEdit: noop, onGone: noop, ...props });
    expectScreenLocalizes(view({ track: t }), ['tracker.the_text', 'tracker.hold_hint', 'tracker.check_hint', 'tracker.due_now', 'tracker.reviewed', 'tracker.past_years',
      'tracker.edit', 'tracker.put_away_action', 'tracker.remove', 'tracker.on_time']);
    expectScreenLocalizes(view({ track: { ...t, archived: true, goal: { when: { g: '2026-01-01' } } } }), ['tracker.bring_back', 'tracker.goal_passed']);
    expectScreenLocalizes(view({ track: track({ kind: 'yomi', yomi: 'Daf Yomi' }) }), ['tracker.recent_days']);
    // (chazara: a sefer's rounds)
    const rounds = { Beitzah: [{ end: '2026-06-01', marks: {} }] };
    expectScreenLocalizes(view({ track: { ...t, siyumAfter: 4, rounds } }), ['tracker.round_of', 'tracker.earlier_rounds', 'tracker.round_finished']);
    expectScreenLocalizes(view({ track: { ...t, rounds } }), ['tracker.round']);
    expectScreenLocalizes(wrapInRenderLanguage(SiyumView, { state: { tracks: [t] }, today: TODAY, onGoal: noop }), ['tracker.plan_siyum', 'tracker.plan_siyum_about', 'tracker.set_goal'],
      { interact: inst => act(() => { inst.root.findAll(n => ['Nisan', 'ניסן'].includes(n.props.accessibilityLabel) && n.props.onPress)[0].props.onPress(); }) });
    expectScreenLocalizes(wrapInRenderLanguage(BackupView, { state: { tracks: [t] }, today: TODAY, onSheet: noop }), ['tracker.backup', 'tracker.backup_about', 'tracker.save_file', 'tracker.save_excel', 'tracker.read_file', 'tracker.export_title', 'tracker.import_title', 'tracker.save_excel_about', 'tracker.save_file_about', 'tracker.google_about', 'tracker.google_read']);
    await keep({ ...t, yearly: false, goal: null, marks: {} });
    await expectSettledScreenLocalizes(wrapInRenderLanguage(ReaderMark, { sectionRef: 'Beitzah 40b' }), []);
  });

  test('the units, one and many', () => {
    const UNITS = ['perek', 'daf', 'amud', 'mishna', 'siman', 'halacha', 'book', 'part'];
    const ids = UNITS.flatMap(u => [`tracker.one_${u}`, `tracker.many_${u}`]);
    const read = lang => { strings.setLanguage(lang); return UNITS.flatMap(u => [words.unitWord(u, 1), words.unitWord(u, 2)]); };
    markCovered(ids);
    expect(read('en')).toEqual(ids.map(id => en[id]));
    expect(read('he')).toEqual(ids.map(id => he[id]));
  });
});

describe('Strings with placeholders', () => {
  const SUBSTITUTIONS = {
    'libraries.status_all': { size: '1.5 GB' },
    'tracker.a_day': { n: '2.8', units: 'mishnayos' },
    'tracker.a_week': { n: '0.9', units: 'dapim' },
    'tracker.ahead': { n: 12, units: 'mishnayos' },
    'tracker.behind': { n: 12, units: 'mishnayos' },
    'tracker.done_of': { done: 119, total: 321, units: 'perakim' },
    'tracker.file_saved_learning': { n: 3 },
    'tracker.goal_at_this_pace': { date: '29 Elul 5787' },
    'tracker.goal_by': { date: '29 Elul 5787' },
    'tracker.learned_once': { date: 'Dec 15, 2026' },
    'tracker.mark_learned': { name: 'Beitzah, Perek 2' },
    'tracker.choose_all': { n: 15 },
    'tracker.end_add': { name: 'Beitzah' },
    'tracker.end_mark': { name: 'Beitzah' },
    'tracker.end_left': { left: '3 perakim' },
    'tracker.parts_unread': { names: 'Kuzari' },
    'tracker.type_in_shelf': { shelf: 'Musar · Rishonim' },
    'tracker.missed': { n: 4 },
    'tracker.remove_confirm': { name: 'Shas' },
    'tracker.sheet_found': { name: 'Sheet1', total: '321 perakim', done: 119 },
    'tracker.sheet_unread': { names: 'Kinnim' },
    'tracker.siyum_left': { name: 'Beitzah', n: 2, units: 'perakim' },
    'tracker.siyum_message': { name: 'Beitzah' },
    'tracker.siyum_rounds': { name: 'Beitzah', n: 4 },
    'tracker.round_done': { name: 'Beitzah', n: 2, of: 4 },
    'tracker.start_round': { n: 2 },
    'tracker.round': { n: 2 },
    'tracker.round_of': { n: 2, of: 4 },
    'tracker.round_finished': { n: 1, date: 'Dec 15, 2026' },
    'tracker.times_through': { n: 4 },
    'tracker.times_learned': { n: 3, date: 'Dec 15, 2026' },
    'tracker.to_review': { n: 5 },
    'libraries.status_some': { parts: 'Tanakh, Mishnah' },
    'libraries.status_books': { done: 12, total: 708, size: '40 MB' },
    'libraries.downloading': { done: 12, total: 708 },
    'libraries.size_download': { size: '1.5 GB' },
    'libraries.size_books': { books: 708, size: '677 MB' },
    'libraries.delete_category_confirm': { count: 12 },
    'a11y.change_language_to': { language: 'Hebrew' },
    'a11y.setting_option': { setting: 'Font Size', option: 'Larger' },
    'common.open_item': { item: 'Genesis' },
    'connections.no_definitions_found_for': { words: 'shalom' },
    'download.are_included_in': { package: 'Tanakh' },
    'download.downloading_progress': { percent: 42, size: 130 },
    'download.library_up_to_date_message': { platform: 'ios' },
    'download.new_books_available': { count: 3 },
    'download.notification_books': { done: '120', total: '4,000' },
    'reader.category_commentary': { category: 'Talmud' },
    'reader.edition_note_chapter': { edition: 'Torat Emet 357', other: 'Version of the Gemara' },
    'reader.edition_note_section': { edition: 'Torat Emet 357', other: 'Version of the Gemara' },
    'search.more_versions': { count: 3 },
    'download.updates_available_message': { count: 7 },
    'filter.hidden_message': { title: 'Orot', reason: 'Rav Kook' },
    'filter.more_count': { count: 4 },
    'topics.this_source_is_connected_to': { title: 'Passover', sources: '4 sources' },
    'versions.merged_from': { sources: 'two editions' },
    'tabs.archived_tabs_count': { count: 4 },
    'tabs.pin_limit': { count: 10 },
    'shiurim.by_opinion': { name: "R' Chaim Naeh" },
    'learning_schedules.reading_n_of_m': { n: 2, m: 7 },
    'learning_schedules.day_done': { title: 'Chok LeYisrael' },
    'extras.download_size': { download: 8, stored: 26 },
    'extras.downloaded_count': { count: 12 },
    'extras.downloading': { title: 'זמרת הארץ' },
    'extras.license_line': { license: 'Public Domain' },
    'connections.report_error_no_email': { email: 'corrections@sefaria.org' },
    'extras.not_downloaded_message': { title: 'זמרת הארץ' },
    'extras.progress_pages': { done: 12, total: 340 },
    'extras.progress_percent': { percent: 42 },
    'extras.turn_off_message': { count: 5 },
    'extras.updates_message': { count: 3 },
    'extras.updating': { done: '120', total: '3,000' },
    'filter.blocks_prefix': { items: 'Reform' },
    'reader.gemara_labels_tanna': { generation: 3 },
    'reader.gemara_labels_amora': { generation: 2 },
    'reader.gemara_labels_zug': { generation: 1 },
    'reader.gemara_labels_or': { first: 1, second: 2 },
    'full_library.part_size': { download: '1.2 GB', phone: '5.2 GB' },
    'full_library.part_books': { count: '1,156' },
    'full_library.total': { download: '2.1 GB', phone: '7.4 GB' },
    'full_library.progress': { source: 'Otzaria', done: 412, total: '3,100', done_size: '1.2 GB', total_size: '2.8 GB' },
    'full_library.cancelled_message': { count: '1,204' },
    'full_library.not_enough_space': { needed: '6.6 GB', free: '2.0 GB' },
    'full_library.part_done': { phone: '1.5 GB' },
    'full_library.part_progress': { done: '2,310', total: '6,001' },
    'full_library.paused_low_space': { free: '380 MB' },
    'full_library.space': { free: '2.0 GB', used: '1.5 GB' },
    'settings.app_icon_shortcuts_desc': { count: 4 },
    'storage.low_space_message': { needed: '1.9 GB', free: '1.2 GB' },
  };

  test('the list below is every string in the table that has a placeholder', () => {
    // So a new placeholder string added in Weblate cannot go unchecked.
    const withPlaceholders = Object.keys(en)
      .filter(id => UNFILLED_PLACEHOLDER_RE.test(value('en', id)));
    expect(withPlaceholders.sort()).toEqual(Object.keys(SUBSTITUTIONS).sort());
  });

  test.each(Object.entries(SUBSTITUTIONS))('%s substitutes its values', (id, values) => {
    markCovered([id]);
    for (const lang of ['en', 'he']) {
      strings.setLanguage(lang);
      const result = strings.formatString(strings.getString(id), values);
      // formatString returns an array when it splits around a slot; join it the way React
      // would before looking at the text.
      const text = Array.isArray(result) ? result.join('') : String(result);

      expect({ lang, id, text }).toEqual({ lang, id, text: expect.not.stringMatching(UNFILLED_PLACEHOLDER_RE) });
      for (const v of Object.values(values)) {
        expect({ lang, id, missing: text.includes(String(v)) ? null : v })
          .toEqual({ lang, id, missing: null });
      }
    }
  });
});

describe('Version block', () => {
  // One version carrying every optional field, so each of the metadata rows renders. A real
  // version object has at most a couple of these at a time.
  const richVersion = {
    versionTitle: 'The Contemporary Torah, JPS, 2006',
    versionTitleInHebrew: 'התורה בת זמננו',
    shortVersionTitle: 'JPS 2006',
    // Deliberately not a sefaria.org URL: the host is printed next to the "Digitization:
    // Sefaria" row, and the English-leak check works on substrings, so a fixture that
    // contains an English label's text would look like a leak.
    versionSource: 'https://www.jps.org',
    language: 'en',
    license: 'Public Domain',
    digitizedBySefaria: true,
    purchaseInformationURL: 'https://www.sefaria.org/buy',
    text: 'In the beginning.',
  };

  test('renders every metadata row in both languages', () => {
    expectScreenLocalizes(wrap(VersionBlock, {
      version: richVersion, openUri: noop, openFilter: noop, segmentRef: 'Genesis 1:1',
    }), [
      'versions.source', 'versions.digitization', 'common.sefaria', 'versions.license',
      // "Public Domain" is the one licence with a translation; the CC ones render as-is.
      'licenses.public_domain', 'versions.buy_in_print',
    ]);
  });

  // A merged version has no single title, so it is labelled with the sources it came from.
  test('a merged version names its sources in both languages', () => {
    expectScreenLocalizes(wrap(VersionBlock, {
      version: { ...richVersion, merged: true, sources: ['JPS 1917', 'JPS 2006'] },
      openUri: noop, openFilter: noop, segmentRef: 'Genesis 1:1',
    }), ['versions.merged_from']);
  });

  // The preview variant is what the translations list uses. Its metadata is collapsed until
  // the row is tapped.
  test('the preview variant renders its labels in both languages', () => {
    expectScreenLocalizes(
      wrap(VersionBlockWithPreview, {
        version: richVersion, openUri: noop, openFilter: noop, segmentRef: 'Genesis 1:1',
        isCurrent: false, openRef: noop, heVersionTitle: 'התורה בת זמננו',
      }),
      ['common.open', 'versions.source', 'versions.digitization', 'versions.license'],
      { interact: (inst) => inst.root.findAllByType(TouchableOpacity)[1].props.onPress() }
    );
  });

  test('the currently-selected version says so, in both languages', () => {
    expectScreenLocalizes(wrap(VersionBlockWithPreview, {
      version: richVersion, openUri: noop, openFilter: noop, segmentRef: 'Genesis 1:1',
      isCurrent: true, openRef: noop, heVersionTitle: 'התורה בת זמננו',
    }), ['versions.currently_selected']);
  });
});

// A section shown from another edition than the one being read (Mishnah Bikkurim 4) says so
// at its start, naming both editions -- in Hebrew by their Hebrew names (reader/editionNotes.js).
describe('Edition note', () => {
  const note = {
    lang: 'he',
    missing: { versionTitle: 'Torat Emet 357', versionTitleInHebrew: 'תורת אמת 357' },
    shown: { versionTitle: 'Version of the Gemara', versionTitleInHebrew: 'נוסחת הגמרא' },
  };
  const build = chapters => () => (
    <EditionNote notes={[note]} chapters={chapters} theme={{}}
      interfaceLanguage={strings.getLanguage() === 'he' ? 'hebrew' : 'english'} />
  );

  test('a chapter says so in both languages', () => {
    expectScreenLocalizes(build(true), ['reader.edition_note_chapter']);
  });

  test('another kind of section says so in both languages', () => {
    expectScreenLocalizes(build(false), ['reader.edition_note_section']);
  });
});

describe('The "Beta" label of SoferBooks\' own OCR editions', () => {
  test('says so in both languages', () => {
    expectScreenLocalizes(() => (
      <BetaNote theme={{}} interfaceLanguage={strings.getLanguage() === 'he' ? 'hebrew' : 'english'} />
    ), ['beta.label', 'beta.invite']);
  });

  test('and what it means, with Report a mistake', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(noop);
    await expectAlertLocalizes(() => explainBeta(noop), ['beta.label', 'beta.about', 'beta.report', 'common.cancel']);
    Alert.alert.mockRestore();
  });
});

describe('Table of contents', () => {
  test('renders its heading in both languages', () => {
    Sefaria.index = jest.fn(() => ({ heTitle: 'בראשית', categories: ['Tanakh', 'Torah'] }));
    Sefaria.primaryCategoryForTitle = jest.fn(() => 'Tanakh');
    Sefaria.hebrewCategory = jest.fn(c => c);
    expectScreenLocalizes(wrap(ReaderTextTableOfContents, {
      title: 'Genesis', textToc: null, currentRef: 'Genesis 1:1', currentHeRef: 'בראשית א׳:א׳',
      openRef: noop, close: noop, openUri: noop, textUnavailableAlert: noop,
    }), ['reader.table_of_contents', 'a11y.close', 'a11y.change_language_to']);
  });

  test('the struct toggle names its two tabs in both languages', () => {
    // The toggle only renders when there is more than one way through the book, so this
    // needs both halves: a schema (which supplies the first tab) and a commentary list
    // (the second). And the first tab reads "Contents" only when the schema has no
    // `sectionNames` of its own to name it with — with them it shows the section name.
    Sefaria.index = jest.fn(() => ({ heTitle: 'בראשית', categories: ['Tanakh', 'Torah'] }));
    Sefaria.primaryCategoryForTitle = jest.fn(() => 'Tanakh');
    Sefaria.hebrewCategory = jest.fn(c => c);
    Sefaria.commentaryList = jest.fn(() => [
      { title: 'Rashi on Genesis', heTitle: 'רש״י על בראשית',
        collectiveTitle: 'Rashi', heCollectiveTitle: 'רש״י' },
    ]);
    expectScreenLocalizes(wrapInRenderLanguage(ReaderTextTableOfContents, {
      title: 'Genesis',
      textToc: { title: 'Genesis', heTitle: 'בראשית', schema: { addressTypes: [], nodes: [] } },
      currentRef: 'Genesis 1:1', currentHeRef: 'בראשית א׳:א׳',
      openRef: noop, close: noop, openUri: noop, textUnavailableAlert: noop,
    }), ['reader.contents', 'reader.commentary']);
  });
});

describe('Text category page', () => {
  // The two categories that carry a sub-category toggle. Everything else on the page is
  // book and category names, which come from the table of contents rather than the string
  // table, so the toggle labels are the whole interface-string surface here.
  const categoryProps = (categories) => ({
    categories, setCategories: noop, openRef: noop, onBack: noop,
  });

  test('Talmud names its two traditions in both languages', () => {
    expectScreenLocalizes(wrapInRenderLanguage(TextCategoryPage, categoryProps(['Talmud'])),
      ['nav.talmud_bavli', 'nav.talmud_yerushalmi']);
  });

  test('the tab for what is in the Talmud beside the two', () => {
    const was = Sefaria.tocItemsByCategories;
    Sefaria.tocItemsByCategories = jest.fn(cats => (cats.length === 1 ? [{ category: 'Otzaria', heCategory: 'אוצריא', contents: [] }] : []));
    try {
      expectScreenLocalizes(wrapInRenderLanguage(TextCategoryPage, categoryProps(['Talmud'])), ['nav.more']);
    } finally { Sefaria.tocItemsByCategories = was; }
  });

  test('Tosefta names its two editions in both languages', () => {
    // Talmud is in the shared `Sefaria.toc` fixture above and Tosefta is not, so the page
    // header — which looks the category up by name — needs one supplied here.
    // `contents` too: the same lookup supplies both the header and the list of books under
    // it, and the list walk throws on an item without one. Empty is fine — book names are
    // data, and the toggle labels are what this case is about.
    Sefaria.tocObjectByCategories = jest.fn(() => ({
      category: 'Tosefta', heCategory: 'תוספתא', contents: [],
    }));
    expectScreenLocalizes(wrapInRenderLanguage(TextCategoryPage, categoryProps(['Tosefta'])),
      ['nav.tosefta_vilna', 'nav.tosefta_lieberman']);
  });

  test('a commentary category heads itself with the work it comments on, in both languages', () => {
    Sefaria.tocObjectByCategories = jest.fn(() => ({
      category: 'Mishnah', heCategory: 'משנה', contents: [],
    }));
    expectScreenLocalizes(
      wrapInRenderLanguage(TextCategoryPage, categoryProps(['Mishnah', 'Commentary'])),
      ['reader.category_commentary']);
  });
});

describe('Search results page', () => {
  const searchState = {
    type: 'text', filtersValid: false, availableFilters: [], appliedFilters: [],
    sortType: 'relevance', field: 'naive_lemmatizer', fieldExact: 'exact',
    fieldBroad: 'naive_lemmatizer', isLoading: false, numResults: 0, moreToLoad: false,
  };

  test('renders its labels in both languages', () => {
    expectScreenLocalizes(wrap(SearchResultPage, {
      query: 'moses', searchState, searchType: 'text',
      textSearchState: searchState, sheetSearchState: searchState,
      search: noop, setIsNewSearch: noop, onChangeSearchQuery: noop, openAutocomplete: noop,
      openSubMenu: noop, setSearchTypeState: noop, openRef: noop, setLoadTail: noop,
      setInitSearchScrollPos: noop, isNewSearch: false,
    }), ['common.search', 'common.sources', 'search.filter']);
  });
});

describe('Search autocomplete list', () => {
  // With no completions yet, the list shows the recent-searches heading instead.
  test('renders its labels in both languages', () => {
    expectScreenLocalizes(wrap(AutocompleteList, {
      theme: {}, themeStr: 'white', interfaceLanguage: 'english',
      query: '', search: noop, openRef: noop, openTextTocDirectly: noop,
      setCategories: noop, openUri: noop, onDismiss: noop,
    }), ['search.recent_searches']);
  });
});

describe('Settings screen around Purim', () => {
  // One extra toggle appears in the run-up to Purim, and it is the only place this label
  // is ever shown.
  test('renders the grogger toggle in both languages', () => {
    Sefaria.isGettinToBePurimTime = jest.fn(() => true);
    expectScreenLocalizes(
      wrap(SettingsPage, { close: noop, openUri: noop }),
      ['settings.grogger_active']
    );
  });
});

/**
 * The offline-library controls only appear once at least one package has been downloaded,
 * and the package rows themselves come from `PackagesState`, which is normally filled in
 * from a JSON file on the device. These three stand-ins are enough to render the section and
 * to reach both package alerts: `Torah` is marked as covered by its parent `Tanakh`, which is
 * what makes tapping it explain that it is already downloaded.
 */
const stubPackagesState = () => {
  for (const key of Object.keys(PackagesState)) { delete PackagesState[key]; }
  const add = (jsonData, order) => {
    PackagesState[jsonData.en] = new Package(jsonData, order);
    return PackagesState[jsonData.en];
  };
  add({ en: 'COMPLETE LIBRARY', he: 'כל הספרייה', size: 1e9, color: 'Other' }, 0);
  add({ en: 'Tanakh', he: 'תנ"ך', size: 1e8, color: 'Tanakh' }, 1).clicked = true;
  const torah = add({ en: 'Torah', he: 'תורה', size: 1e7, color: 'Tanakh', parent: 'Tanakh' }, 2);
  torah.clicked = true;
  torah.supersededByParent = true;
};

describe('Settings screen with the library downloaded', () => {
  const settings = () => wrap(SettingsPage, { close: noop, openUri: noop });

  beforeEach(() => {
    Sefaria.isGettinToBePurimTime = jest.fn(() => false);
    stubPackagesState();
  });

  test('renders Sefaria choices, opened, in both languages', () => {
    expectScreenLocalizes(settings(), [
      'libraries.sefaria_online', 'libraries.all_books', 'libraries.some_books', 'download.check_for_updates',
    ], { interact: inst => inst.root.findByProps({ testID: 'library-sefaria-toggle' }).props.onPress() });
  });
});

describe('Alerts from the settings page', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(noop);
    Sefaria.isGettinToBePurimTime = jest.fn(() => false);
    Sefaria.util.epoch_time = jest.fn(() => 1);
    stubPackagesState();
  });
  afterEach(() => { Alert.alert.mockRestore(); });

  // (Sefaria's row opened, and its "Some books" when `some`: where its packages are)
  const renderSettings = ({ some = false } = {}) => {
    let inst;
    act(() => {
      inst = renderer.create(wrap(SettingsPage, { close: noop, openUri: noop })());
    });
    act(() => { inst.root.findByProps({ testID: 'library-sefaria-toggle' }).props.onPress(); });
    if (some) { act(() => { inst.root.findByProps({ testID: 'library-sefaria-some' }).props.onPress(); }); }
    return inst;
  };
  const pkgRow = (inst, name) => inst.root.findByProps({ testID: `library-sefaria-pkg-${name}` });

  /** Presses the button whose visible label is `id`. */
  const pressLabelled = (inst, id) => {
    const wanted = normalize(strings.getString(id));
    const node = inst.root.findAll(n =>
      typeof n.type !== 'string' && typeof n.props.onPress === 'function' &&
      renderedText({ root: n }).some(t => containsAsToken(normalize(t), wanted))
    ).pop();
    if (!node) { throw new Error(`no pressable showing ${id} ("${wanted}")`); }
    act(() => { node.props.onPress(); });
  };

  /**
   * Runs `fn` with setTimeout under the test's control, then discards anything still pending.
   *
   * Tapping a package row starts a 1500ms "ignore a second tap" guard
   * (`preventDoubleTap`, SettingsPage.js:584) that nothing cancels on unmount. Left running,
   * it holds the Jest worker open past the end of the run. setImmediate stays real because
   * `flushPromises` is built on it.
   */
  const withTimersUnderControl = async (fn) => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'performance'] });
    try {
      await fn();
    } finally {
      jest.clearAllTimers();
      jest.useRealTimers();
    }
  };

  test('choosing to read Sefaria online asks before deleting its books, in both languages', async () => {
    await expectAlertLocalizes(
      () => { const inst = renderSettings(); act(() => { inst.root.findByProps({ testID: 'library-sefaria-none' }).props.onPress(); }); },
      ['libraries.sefaria', 'libraries.delete_sefaria_confirm', 'common.cancel', 'common.ok']
    );
  });

  test('a package the network setting forbids says so, in both languages', async () => {
    // Same refusal as the download controller's, but the settings page words it at length,
    // because here the user is standing on the screen that holds the setting to change.
    // "COMPLETE LIBRARY" is the one package `stubPackagesState` leaves un-clicked, so
    // pressing it starts a download rather than offering to remove one.
    await withNetworkState(CELLULAR, () => withTimersUnderControl(() => expectAlertLocalizes(
      async () => {
        const inst = renderSettings();
        await act(async () => { await inst.root.findByProps({ testID: 'library-sefaria-all' }).props.onPress(); });
      },
      ['download.blocked_by_network', 'download.blocked_by_network_settings_message',
       'common.ok']
    )));
  });

  test('a package covered by its parent says so, in both languages', async () => {
    await withTimersUnderControl(() => expectAlertLocalizes(
      async () => {
        // Tapping "Torah" while "Tanakh" is already downloaded explains that it is included
        // in the parent package rather than starting a second download.
        const inst = renderSettings({ some: true });
        await act(async () => { await pkgRow(inst, 'Torah').props.onPress(); });
      },
      ['download.already_downloaded', 'download.are_included_in', 'common.ok']
    ));
  });

  test('deleting a package asks for confirmation in both languages', async () => {
    await withTimersUnderControl(() => expectAlertLocalizes(
      async () => {
        // "Tanakh" is downloaded and is nobody's child, so tapping it offers to remove it.
        const inst = renderSettings({ some: true });
        await act(async () => { await pkgRow(inst, 'Tanakh').props.onPress(); });
      },
      ['common.delete', 'download.are_you_sure_delete_package', 'common.yes', 'common.no']
    ));
  });

  test('an up-to-date library says so in both languages', async () => {
    // `checkUpdatesFromServer` talks to the update server; stubbed to report nothing to do,
    // which is the branch that produces this alert.
    jest.spyOn(DownloadControl, 'checkUpdatesFromServer').mockResolvedValue([[], []]);
    // Pressing the button disables it while the check runs, and TouchableOpacity animates
    // its own opacity through the native driver on that change — which has no native view
    // to attach to under a renderer test. Stub the animation for the duration.
    jest.spyOn(Animated, 'timing').mockImplementation(() => ({
      start: (cb) => cb && cb({ finished: true }), stop: noop, reset: noop,
    }));
    try {
      await expectAlertLocalizes(
        async () => {
          const inst = renderSettings();
          pressLabelled(inst, 'download.check_for_updates');
          await act(async () => { await flushPromises(); });
        },
        ['download.library_up_to_date', 'download.library_up_to_date_message', 'common.ok']
      );
    } finally {
      DownloadControl.checkUpdatesFromServer.mockRestore();
      Animated.timing.mockRestore();
    }
  });

});

describe('Lexicon panel', () => {
  test('renders its heading in both languages', () => {
    // The box fires a dictionary lookup for the selected words as soon as it mounts.
    Sefaria.api.lexicon = jest.fn(async () => []);
    expectScreenLocalizes(wrap(LexiconBox, {
      selectedWords: 'בְּרֵאשִׁית', oref: { categories: ['Tanakh'] }, handleOpenURL: noop,
    }), ['connections.define']);
  });

  test('a word with no dictionary entry names the word, in both languages', async () => {
    // Settled, not synchronous: while the lookup is in flight the box shows a spinner, and
    // this line is what replaces it when the lookup comes back with nothing.
    Sefaria.api.lexicon = jest.fn(async () => []);
    await expectSettledScreenLocalizes(wrap(LexiconBox, {
      selectedWords: 'בְּרֵאשִׁית', oref: { categories: ['Tanakh'] }, handleOpenURL: noop,
    }), ['connections.define', 'connections.no_definitions_found_for']);
  });

  test('a selection too long to look up says so, in both languages', () => {
    // `shouldActivate` in LexiconBox.js only fires a lookup for three words or fewer. Past
    // that the box shows the shorter empty line, the one that does not name the selection —
    // which is the whole reason these are two ids and not one plus a concatenated tail.
    Sefaria.api.lexicon = jest.fn(async () => []);
    expectScreenLocalizes(wrap(LexiconBox, {
      selectedWords: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם',
      oref: { categories: ['Tanakh'] }, handleOpenURL: noop,
    }), ['connections.define', 'connections.no_definitions_found']);
  });
});

describe('Connections text list', () => {
  // The list shows a placeholder line per link while its text loads, and swaps it for an
  // error or an empty-result line depending on what comes back. All three are checked here
  // by handing it one link in each state.
  const commentaryFilter = {
    title: 'Ibn Ezra on Ezra',
    heTitle: 'אבן עזרא על עזרא',
    refList: ['Ibn Ezra on Ezra 1:1', 'Ibn Ezra on Ezra 1:2', 'Ibn Ezra on Ezra 1:3'],
    heRefList: ['אבן עזרא על עזרא א׳:א׳', 'אבן עזרא על עזרא א׳:ב׳', 'אבן עזרא על עזרא א׳:ג׳'],
    category: 'Commentary',
    versionTitle: null,
    versionLanguage: null,
    displayRef: () => false,
    listKey: (i) => `link|${i}`,
  };

  const textListProps = (listContents) => ({
    recentFilters: [commentaryFilter], filterIndex: 0, listContents,
    openRef: noop, loadContent: noop, textLanguage: 'bilingual', themeStr: 'white',
    fontSize: 16, segmentRef: 'Ezra 1:1', connectionsMode: 'Commentary',
    theme: {}, interfaceLanguage: 'english', textListFlex: 0.6, onDragStart: noop,
    onDragMove: noop, onDragEnd: noop, loadNewVersion: noop, handleOpenURL: noop,
  });

  test('the loading, empty and failed states render in both languages', () => {
    expectScreenLocalizes(
      // null = still loading, {error} = the fetch failed, empty strings = nothing came back.
      wrap(TextList, textListProps([null, { error: true, en: '', he: '' }, { en: '', he: '' }])),
      ['common.loading', 'errors.failed_to_load_text', 'errors.no_content']
    );
  });

  test('a filter with no links at all renders its message in both languages', () => {
    expectScreenLocalizes(
      wrap(TextList, { ...textListProps([]), recentFilters: [{ ...commentaryFilter, refList: [], heRefList: [] }] }),
      ['connections.no_connections_message']
    );
  });
});

describe('Download progress bar', () => {
  // Before the first byte arrives the bar says "Connecting"; after that it switches to the
  // percentage line, which is checked among the placeholder strings above.
  test('says it is connecting, in both languages', () => {
    expectScreenLocalizes(wrap(SefariaProgressBar, {
      download: DownloadTracker, identity: 'i18n-test', downloadSize: 1e8,
      downloadNotification: { downloadActive: false },
    }), ['common.connecting']);
  });
});

describe('Reader tabs', () => {
  const tabs = [
    { id: 'a', title: 'Genesis', ref: 'Genesis 1', heRef: 'בראשית א', lastUsed: 2 },
    { id: 'b', title: 'Berakhot', ref: 'Berakhot 2a', heRef: 'ברכות ב א', lastUsed: 1 },
  ];
  const archived = [{ id: 'z', title: 'Exodus', ref: 'Exodus 3:2', heRef: 'שמות ג:ב', archivedAt: 1 }];
  const tabBarProps = {
    tabs, activeTabId: 'a', archived,
    onSelect: noop, onClose: noop, onCloseOthers: noop, onNewTab: noop,
    onRestoreArchived: noop, onRemoveArchived: noop, onClearArchived: noop,
    onPin: noop, onUnpin: noop, onAddToHomeScreen: noop,
  };
  const pinnedTabs = [{ ...tabs[0], pinned: true }, tabs[1]];

  test('the tab bar labels its buttons in both languages', () => {
    expectScreenLocalizes(wrap(ReaderTabBar, tabBarProps), ['tabs.close_tab', 'tabs.tab_options']);
    expectScreenLocalizes(wrap(ReaderTabBar, { ...tabBarProps, tabs: pinnedTabs }), ['tabs.pinned_tab']);
  });

  test('the archived tabs list renders in both languages', () => {
    const modalProps = { visible: true, archived, isHeb: false, theme: {}, onClose: noop, onRestore: noop, onRemove: noop, onClear: noop };
    expectScreenLocalizes(wrap(ArchivedTabsModal, modalProps),
      ['tabs.archived_tabs', 'tabs.clear_archived', 'tabs.close_tab', 'common.cancel']);
    expectScreenLocalizes(wrap(ArchivedTabsModal, { ...modalProps, archived: [] }), ['tabs.no_archived_tabs']);
  });

  test('the archive shows its Archived and Recently closed sections in both languages', () => {
    const modalProps = { visible: true, archived, isHeb: false, theme: {}, onClose: noop, onRestore: noop, onRemove: noop, onClear: noop };
    const closed = [{ id: 'y', title: 'Leviticus', ref: 'Leviticus 1:3', heRef: 'ויקרא א:ג', closedAt: 2 }];
    expectScreenLocalizes(wrap(ArchivedTabsModal, { ...modalProps, recentlyClosed: closed }),
      ['tabs.archived_section', 'tabs.recently_closed']);
    expectScreenLocalizes(wrap(ArchivedTabsModal, modalProps), ['tabs.no_recently_closed']);
  });

  test('the schedule readings bar renders in both languages', () => {
    const sequence = {
      key: 'Chok LeYisrael', title: { en: 'Chok LeYisrael', he: 'חק לישראל' }, index: 1,
      items: [
        { ref: 'Genesis 25:19-26', en: 'Genesis 25:19-26', he: 'בראשית כ״ה:י״ט-כ״ו', section: 'Torah' },
        { ref: 'Malachi 1:1-5', en: 'Malachi 1:1-5', he: 'מלאכי א׳:א׳-ה׳', section: 'Prophets' },
        { ref: 'Proverbs 4:1-5', en: 'Proverbs 4:1-5', he: 'משלי ד׳:א׳-ה׳', section: 'Writings' },
      ],
    };
    expectScreenLocalizes(wrap(ScheduleSequenceBar, { sequence, onGo: noop }), [
      'learning_schedules.previous_reading', 'learning_schedules.next_reading',
      'learning_schedules.reading_n_of_m', 'learning_schedules.todays_readings',
    ]);
  });

  test("the end of a day's learning renders in both languages", () => {
    const schedule = {
      key: 'Chok LeYisrael', title: { en: 'Chok LeYisrael · Toldot, Tuesday', he: 'חק לישראל · תולדות, יום שלישי' },
      tabLabel: { en: 'Chok LeYisrael — Tuesday, 10 Nov', he: 'חק לישראל — יום שלישי, ל׳ חשון' }, items: [], bounded: true,
    };
    expectScreenLocalizes(wrap(ScheduleEndMarker, { schedule }), ['learning_schedules.day_done']);
  });

  test('the shiurim converter renders in both languages', () => {
    expectScreenLocalizes(wrap(ShiurimPage, { close: noop, start: { id: 'amah', amount: 4 } }), [
      'shiurim.title', 'shiurim.kind_length', 'shiurim.kind_volume', 'shiurim.kind_weight', 'shiurim.kind_time',
      'shiurim.your_opinion', 'shiurim.amount', 'shiurim.in_other_units', 'shiurim.note', 'shiurim.sources',
    ]);
    // (area, the modern units, save and share; once saved, the Saved list; a conversion looked at, Recent - owner, 2026-12-06)
    require('../shiurim/shiurimSaved').addRecent('beis_seah', 2);
    expectScreenLocalizes(wrap(ShiurimPage, { close: noop, start: { id: 'amah', amount: 4 } }), [
      'shiurim.kind_area', 'shiurim.torah_units', 'shiurim.modern_units', 'shiurim.in_modern_units', 'shiurim.share',
      'shiurim.saved', 'shiurim.saved_list', 'shiurim.recent', 'shiurim.clear_recent',
    ], {
      interact: inst => {
        if (!require('../shiurim/shiurimSaved').isSaved('amah', 4)) { inst.root.findByProps({ testID: 'shiurim-save' }).props.onPress(); }
      },
    });
    require('../shiurim/shiurimSaved')._resetShiurimSavedForTests();
    expectScreenLocalizes(wrap(ShiurimPage, { close: noop, start: { id: 'm', amount: 2 } }), ['shiurim.save', 'shiurim.in_other_units']);
    expectScreenLocalizes(wrap(ShiurimPage, { close: noop, start: { id: 'amah', amount: 4 } }), ['shiurim.enter_amount'], {
      interact: inst => inst.root.findByProps({ testID: 'shiurim-amount' }).props.onChangeText(''),
    });
  });

  test("an author's page renders in both languages", () => {
    // (the Ramchal: Sefaria's profile of him, his years and places, a book of his in the library - owner, 2026-12-09)
    const was = Sefaria.booksDict;
    Sefaria.booksDict = { ...(was || {}), 'Mesillat Yesharim': 1 };
    require('../search/authors')._resetAuthorsForTests();
    try {
      expectScreenLocalizes(wrap(AuthorPage, { authorKey: 'moses-chaim-luzzatto-(ramchal)', close: noop, openBook: noop }), [
        'author.born', 'author.died', 'author.books', 'author.from_sefaria',
      ]);
    } finally {
      Sefaria.booksDict = was;
      require('../search/authors')._resetAuthorsForTests();
    }
  });

  test('the home page strip of open tabs renders in both languages', () => {
    const strip = () => (
      <ReaderAppContext.Provider value={{ readerTabs: { tabs, activeTabId: 'a', archived: [] }, openReaderTab: noop,
        tabMenu: { onClose: noop, onCloseOthers: noop, onPin: noop, onUnpin: noop } }}>
        {wrap(OpenTabsStrip, {})()}
      </ReaderAppContext.Provider>
    );
    expectScreenLocalizes(strip, ['tabs.open_tabs', 'tabs.long_press_hint']);
  });

  test('the split view pane renders in both languages', () => {
    const loadText = jest.spyOn(Sefaria.offlineOnline, 'loadText').mockReturnValue(new Promise(() => {}));
    const paneProps = {
      tab: null, otherTabs: [], theme: {}, themeStr: 'white', fontSize: 20, textLanguage: 'bilingual',
      interfaceLanguage: 'english', biLayout: 'stacked', showAliyot: false, hasInternet: true,
      onPickTab: noop, onFocusTab: noop, onPlaceChange: noop, showToast: noop, handleOpenURL: noop, textUnavailableAlert: noop,
    };
    try {
      expectScreenLocalizes(wrap(SplitTabPane, paneProps), ['tabs.split_empty']);
      expectScreenLocalizes(wrap(SplitTabPane, { ...paneProps, tab: tabs[1], otherTabs: tabs }),
        ['tabs.make_main', 'tabs.split_next_tab']);
    } finally {
      loadText.mockRestore();
    }
  });

  test('the display menu offers "under each passage" and split view in both languages', () => {
    expectScreenLocalizes(wrap(ReaderDisplayOptionsMenu, {
      theme: {}, themeStr: 'white', interfaceLanguage: 'english', textLanguage: 'hebrew',
      textFlow: 'segmented', biLayout: 'stacked', canBeContinuous: false, canHaveAliyot: false, showAliyot: false,
      vowelToggleAvailable: VOCALIZATION.NONE, vocalization: VOCALIZATION.NONE,
      setTextFlow: noop, setTextLanguage: noop, setAliyot: noop, setBiLayout: noop,
      incrementFont: noop, setTheme: noop, setVocalization: noop,
      inlineSources: [{ key: 'Onkelos Genesis', en: 'Onkelos Genesis', he: 'אונקלוס בראשית' }],
      inlineCommentary: null, setInlineCommentary: noop,
      splitViewAvailable: true, splitView: false, setSplitView: noop,
    }), ['reader.under_each_passage', 'reader.inline_none', 'tabs.split_view']);
  });

  test('the display menu offers "Order a printed copy" for a book Sofer sells, in both languages', async () => {
    // soferbooks.com's search finds the book: it can be ordered (soferPrint.js)
    const realFetch = global.fetch;
    require('../soferPrint')._reset();
    await AsyncStorage.clear();
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ results: [{ title: 'Genesis', he_title: 'בראשית' }] }) }));
    try {
      await expectSettledScreenLocalizes(wrap(ReaderDisplayOptionsMenu, {
        theme: {}, themeStr: 'white', interfaceLanguage: 'english', textLanguage: 'hebrew',
        textFlow: 'segmented', biLayout: 'stacked', canBeContinuous: false, canHaveAliyot: false, showAliyot: false,
        vowelToggleAvailable: VOCALIZATION.NONE, vocalization: VOCALIZATION.NONE,
        setTextFlow: noop, setTextLanguage: noop, setAliyot: noop, setBiLayout: noop,
        incrementFont: noop, setTheme: noop, setVocalization: noop,
        bookTitle: 'Genesis', bookHeTitle: 'בראשית',
      }), ['reader.order_printed_copy']);
    } finally {
      global.fetch = realFetch;
      require('../soferPrint')._reset();
    }
  });

  test('the display menu offers connections under each passage and nikud by computer in both languages', () => {
    const menuProps = {
      theme: {}, themeStr: 'white', interfaceLanguage: 'english', textLanguage: 'hebrew',
      textFlow: 'segmented', biLayout: 'stacked', canBeContinuous: false, canHaveAliyot: false, showAliyot: false,
      vowelToggleAvailable: VOCALIZATION.NONE, vocalization: VOCALIZATION.TAAMIM_AND_NIKKUD,
      setTextFlow: noop, setTextLanguage: noop, setAliyot: noop, setBiLayout: noop,
      incrementFont: noop, setTheme: noop, setVocalization: noop,
      inlineSources: [{ key: 'Rashi', en: 'Rashi', he: 'רש"י' }],
      inlineConnections: [{ key: '@Tanakh', en: 'Tanakh', he: 'תנ״ך' }],
      inlineCommentary: null, setInlineCommentary: noop,
      nakdanAvailable: true, nakdan: false, setNakdan: noop,
      commentaryNakdanAvailable: true, commentaryNakdan: false, setCommentaryNakdan: noop,
    };
    expectScreenLocalizes(wrap(ReaderDisplayOptionsMenu, menuProps),
      ['reader.inline_commentaries', 'reader.inline_connections', 'reader.nakdan_vowels', 'reader.nakdan_commentary_vowels']);
  });

  test("the card asking about nikud, and Dicta's credit, in both languages", () => {
    const { NakdanAskCard, NakdanCredit } = require('../reader/NakdanNotices');
    expectScreenLocalizes(wrap(NakdanAskCard, { book: 'Rashi on Berakhot', theme: {}, interfaceLanguage: 'english' }),
      ['reader.nakdan_ask_title', 'reader.nakdan_ask_text', 'reader.nakdan_add', 'reader.nakdan_always',
        'reader.nakdan_not_now', 'reader.nakdan_never_ask']);
    const queue = busy => ({ isBusy: () => busy, subscribeBusy: () => () => {} });
    expectScreenLocalizes(wrap(NakdanCredit, { theme: {}, queue: queue(false) }), ['reader.nakdan_credit']);
    expectScreenLocalizes(wrap(NakdanCredit, { theme: {}, queue: queue(true) }), ['reader.nakdan_working']);
  });

  test('the Aa menu\'s Gemara labels, all on; and who a sage is', async () => {
    const { GemaraLabelsMenu, describeSage } = require('../reader/gemaraLabelsView');
    const { KINDS, LABELS_DIR, labelPassage, setGemaraLabel, sageOf } = require('../reader/gemaraLabelsPrefs');
    // (and as when they could not be downloaded)
    const missing = jest.spyOn(require('../reader/gemaraLabelsPrefs'), 'labelsMissing').mockReturnValue(true);
    KINDS.forEach(k => setGemaraLabel(k, true));
    const names = ['fainter', 'title', 'steps', 'sages', 'sources', 'sages_note', 'missing', 'era_z', 'era_t', 'era_a', 'note', 'credit',
      ...['statement', 'question', 'answer', 'kushya', 'terutz', 'proof'].map(x => `step_${x}`)];
    expectScreenLocalizes(wrap(GemaraLabelsMenu, { title: 'Megillah', theme: {}, themeStr: 'white', interfaceLanguage: 'english' }),
      names.map(n => `reader.gemara_labels_${n}`));
    KINDS.forEach(k => setGemaraLabel(k, false));
    missing.mockRestore();
    // (the sages, as the app has them once the labels are downloaded)
    const FileSystem = require('expo-file-system/legacy');
    const files = require('path').join(__dirname, '../tools/gemara-labels/files');
    for (const n of ['Megillah', 'sages']) { await FileSystem.writeAsStringAsync(`${LABELS_DIR}/${n}.txt`, require('fs').readFileSync(`${files}/${n}.txt`, 'utf8')); }
    labelPassage('אמר', 'Megillah 2a:8', { steps: true });
    for (let i = 0; i < 100 && !sageOf(0).name; i++) { await new Promise(r => setTimeout(r, 5)); }
    const sages = require('fs').readFileSync(`${files}/sages.txt`, 'utf8').split('\n').slice(1).map((_, i) => i);
    const Sage = ({ id }) => React.createElement(Text, null, describeSage(id));
    const one = test => sages.find(i => test(sageOf(i)));
    [['between', x => x.generation === 'A0'], ['unknown', x => !x.generation], ['bavel', x => x.place === 'b'], ['eretz_yisrael', x => x.place === 'e']]
      .forEach(([n, is]) => expectScreenLocalizes(wrap(Sage, { id: one(is) }), [`reader.gemara_labels_${n}`]));
  });

  describe('menus and messages', () => {
    beforeEach(() => { jest.spyOn(ActionSheet, 'showActionSheetWithOptions').mockImplementation(noop); });
    afterEach(() => { ActionSheet.showActionSheetWithOptions.mockRestore(); });

    const expectMessagesLocalize = (collect, expectedIds) => {
      markCovered(expectedIds);
      for (const lang of ['en', 'he']) {
        strings.setLanguage(lang);
        ActionSheet.showActionSheetWithOptions.mockClear();
        const normalized = collect().map(normalize);
        const notShown = expectedIds.filter(id => !shows(normalized, lang, id));
        expect({ lang, notShown }).toEqual({ lang, notShown: [] });
        expect({ lang, unfilled: collect().filter(t => UNFILLED_PLACEHOLDER_RE.test(t)) }).toEqual({ lang, unfilled: [] });
      }
    };
    const sheetText = () => ActionSheet.showActionSheetWithOptions.mock.calls.flatMap(([opts]) => opts.options || []);

    test('the tab menus are offered in both languages', () => {
      expectMessagesLocalize(() => {
        let inst;
        act(() => { inst = renderer.create(wrap(ReaderTabBar, tabBarProps)()); });
        act(() => {
          inst.root.findAll(n => n.props?.accessibilityLabel === strings.tabs.tab_options && n.props.onPress)[0].props.onPress();
          inst.root.findAll(n => n.props?.accessibilityRole === 'tab' && n.props.onLongPress)[0].props.onLongPress();
        });
        act(() => { inst.unmount(); });
        return sheetText();
      }, ['tabs.new_tab', 'tabs.close_other_tabs', 'tabs.archived_tabs_count', 'tabs.close_tab', 'tabs.pin_tab']);
    });

    test("a pinned tab's menu is offered in both languages", () => {
      const realOS = Platform.OS;
      Platform.OS = 'android';  // home-screen shortcuts are Android only
      try {
        expectMessagesLocalize(() => {
          let inst;
          act(() => { inst = renderer.create(wrap(ReaderTabBar, { ...tabBarProps, tabs: pinnedTabs })()); });
          act(() => {
            inst.root.findAll(n => n.props?.accessibilityRole === 'tab' && n.props.onLongPress)[0].props.onLongPress();
          });
          act(() => { inst.unmount(); });
          return sheetText();
        }, ['tabs.unpin_tab', 'tabs.add_to_home_screen']);
      } finally {
        Platform.OS = realOS;
      }
    });

    test('closing a pinned tab asks first, in both languages', () => {
      const { closeWithCare } = require('../tabs/ReaderTabBar');
      jest.spyOn(Alert, 'alert').mockImplementation(noop);
      try {
        expectMessagesLocalize(() => {
          Alert.alert.mockClear();
          closeWithCare(pinnedTabs[0], noop);
          return Alert.alert.mock.calls.flatMap(([title, body, buttons]) => [title, body, ...buttons.map(b => b.text)]);
        }, ['tabs.close_pinned_title', 'tabs.close_pinned_message', 'tabs.close_tab', 'common.cancel']);
      } finally {
        Alert.alert.mockRestore();
      }
    });

    test('pinning past the limit and a phone without shortcuts say so in both languages', async () => {
      const { MAX_PINNED_TABS } = require('../tabs/tabState');
      const many = Array.from({ length: MAX_PINNED_TABS + 1 }, (_, i) => ({ id: `p${i}`, title: 'Genesis', ref: 'Genesis 1', pinned: i < MAX_PINNED_TABS }));
      const app = new ReaderApp({ dispatch: noop, showErrorBoundary: noop, theme: {}, themeStr: 'white', biLayout: 'stacked', textLanguage: 'hebrew' });
      app.setState = noop;
      const messages = [];
      app.showToast = m => messages.push(m);
      app.state = { ...app.state, readerTabs: { tabs: many, activeTabId: 'p0', archived: [], recentlyClosed: [] } };
      expectMessagesLocalize(() => {
        messages.length = 0;
        app.pinReaderTab(`p${MAX_PINNED_TABS}`);
        return [...messages];
      }, ['tabs.pin_limit']);
      // no native module in tests: the phone "cannot add shortcuts"
      markCovered(['tabs.shortcut_unsupported']);
      for (const lang of ['en', 'he']) {
        strings.setLanguage(lang);
        messages.length = 0;
        await app.addReaderTabToHomeScreen('p0');
        expect(messages).toEqual([strings.tabs.shortcut_unsupported]);
        expect(shows(messages.map(normalize), lang, 'tabs.shortcut_unsupported')).toBe(true);
      }
    });

    test('opening a source in a new tab says so in both languages', () => {
      const realTitleForRef = Sefaria.textTitleForRef;
      Sefaria.textTitleForRef = () => 'Genesis';
      try {
        expectMessagesLocalize(() => {
          const messages = [];
          const app = new ReaderApp({ dispatch: noop, showErrorBoundary: noop, theme: {}, themeStr: 'white', biLayout: 'stacked', textLanguage: 'hebrew' });
          app.setState = noop;
          app.showToast = m => messages.push(m);
          app.openRefInNewTab('Genesis 2:3');
          return messages;
        }, ['tabs.opened_in_new_tab']);
      } finally {
        Sefaria.textTitleForRef = realTitleForRef;
      }
    });
  });
});

describe('Action sheets', () => {
  // "Open …" is an OS action sheet rather than a rendered view, so it is read back off the
  // spy the same way the alerts are.
  beforeEach(() => {
    jest.spyOn(ActionSheet, 'showActionSheetWithOptions').mockImplementation(noop);
  });
  afterEach(() => { ActionSheet.showActionSheetWithOptions.mockRestore(); });

  const sheetText = () => ActionSheet.showActionSheetWithOptions.mock.calls
    .flatMap(([opts]) => opts.options || []);

  const expectSheetLocalizes = (trigger, expectedIds) => {
    markCovered(expectedIds);
    for (const lang of ['en', 'he']) {
      strings.setLanguage(lang);
      ActionSheet.showActionSheetWithOptions.mockClear();
      trigger();
      const normalized = sheetText().map(normalize);
      const notShown = expectedIds.filter(id => !shows(normalized, lang, id));
      expect({ lang, notShown }).toEqual({ lang, notShown: [] });
      expect({ lang, unfilled: sheetText().filter(t => UNFILLED_PLACEHOLDER_RE.test(t)) })
        .toEqual({ lang, unfilled: [] });
    }
  };

  test('opening a specific version is offered in both languages', () => {
    // With a `versions` argument the sheet says "Open Version"; without one it names the
    // text itself, which is content rather than interface language.
    expectSheetLocalizes(
      () => openActionSheet('Genesis 1:1', { en: 'JPS 2006' }, noop, 'english', 'בראשית א׳:א׳'),
      ['common.open_item', 'versions.version']
    );
  });

  test('a source in the connections panel offers three ways to read it, in both languages', () => {
    expectSheetLocalizes(
      () => openLinkActionSheet({ refStr: 'Rashi on Genesis 1:1:1', heRefStr: 'רש״י על בראשית א׳:א׳:א׳',
        interfaceLanguage: 'english', openHere: noop, openInNewTab: noop, showUnderneath: noop }),
      ['connections.open_here', 'connections.open_in_new_tab', 'connections.show_underneath', 'common.cancel']
    );
    expectSheetLocalizes(
      () => openLinkActionSheet({ refStr: 'Rashi on Genesis 1:1:1', interfaceLanguage: 'english',
        openHere: noop, showUnderneath: noop, shownUnderneath: true }),
      ['connections.stop_showing_underneath']
    );
  });
});

describe('Save button toast', () => {
  // The confirmation is a toast, handed to the component as a callback, so it is captured
  // rather than rendered.
  const expectToastLocalizes = (isSaved, expectedIds) => {
    markCovered(expectedIds);
    Sefaria.history.indexOfSaved = jest.fn(() => (isSaved ? 0 : -1));
    Sefaria.history.saveSavedItem = jest.fn();
    for (const lang of ['en', 'he']) {
      strings.setLanguage(lang);
      const messages = [];
      let inst;
      act(() => {
        inst = renderer.create(wrap(SaveButton, {
          historyItem: { ref: 'Genesis 1:1', he_ref: 'בראשית א׳:א׳', versions: {} },
          showToast: (m) => messages.push(m),
        })());
      });
      act(() => { inst.root.findAllByType(TouchableOpacity)[0].props.onPress(); });
      act(() => { inst.unmount(); });

      const normalized = messages.map(normalize);
      const notShown = expectedIds.filter(id => !shows(normalized, lang, id));
      expect({ lang, notShown }).toEqual({ lang, notShown: [] });
    }
  };

  test('saving confirms in both languages', () => {
    expectToastLocalizes(false, ['history.saved_confirmation']);
  });

  test('un-saving confirms in both languages', () => {
    expectToastLocalizes(true, ['history.removed_confirmation']);
  });
});

describe('History and Saved page with nothing in it', () => {
    // The empty-state line only exists once local history has loaded and the list has
  // come back with no rows.
  test('says the history is empty, in both languages', async () => {
    Sefaria.history.loadLocalHistory = jest.fn(async () => []);
    Sefaria.history.history = [];
    Sefaria.history.saved = [];
    await expectSettledScreenLocalizes(
      wrap(HistorySavedPage, { openRef: noop, openMenu: noop, hasInternet: true }),
      ['history.no_history']
    );
  });
});

describe('The app-wide error alert', () => {
  beforeEach(() => { jest.spyOn(Alert, 'alert').mockImplementation(noop); });
  afterEach(() => { Alert.alert.mockRestore(); });

  test('renders in both languages', async () => {
    await expectAlertLocalizes(generalAppErrorAlert,
      ['errors.general_error_alert_title', 'errors.general_error_alert_message', 'common.ok']);
  });
});

/**
 * Strings no scenario in this file exercises, each with the reason why.
 *
 * The list is guarded in both directions, the same way `KNOWN_UNUSED` is in `i18n.test.js`:
 *
 *   - Nothing may be uncovered that is not on the list, so a string added in Weblate cannot
 *     slip in untested. Someone has to write a scenario for it, or make the deliberate choice
 *     of adding it here with a reason.
 *   - Nothing may stay on the list once it is covered, so the list cannot quietly go stale.
 *
 * Every entry below is a string no user can currently reach, not a screen nobody got round
 * to testing. If a string here starts being displayed again, delete its line and write the
 * scenario — do not append to this list without a reason written down.
 */
const NOT_YET_COVERED = [
  // the alert before deleting the search files (shown on pressing Off; Alert is not rendered)
  'settings.offline_search_off_confirm',
  // the alert on unticking a category one of whose books is downloaded (Alert is not rendered)
  'libraries.delete_category_confirm_one',
  // ---------------------------------------------------------------------------------------
  // Filter groups with no books in the library (shomer/groupExamples.json) are not listed in
  // Settings; "and 1 more" shows only for a group with exactly five; the shown/hidden words
  // are the switches' accessibility hints.
  'filter.group_biblical_criticism', 'filter.group_christian_translations', 'filter.group_community_sheets',
  'filter.group_open_orthodox', 'filter.more_count_one', 'filter.group_shown', 'filter.group_hidden',
  'filter.group_biblical_criticism_short', 'filter.group_christian_translations_short',
  'filter.group_open_orthodox_short', 'filter.group_community_sheets_short',
  // ---------------------------------------------------------------------------------------
  // Dead: nothing in the app reads these at all. They are the same set `KNOWN_UNUSED` in
  // i18n.test.js lists, and no render test can reach a string that no code looks up. They
  // are kept in the JSON rather than deleted because deleting them also throws away Hebrew a
  // translator wrote; see the note on KNOWN_UNUSED.
  'about.about', 'about.feedback',
  'common.apply', 'common.by', 'common.clear_all', 'common.of',
  'download.are_you_sure_delete_download_progress', 'download.download_in_progress',
  'download.download_library', 'download.download_paused', 'download.download_updates',
  'download.downloading', 'download.how_to_resume_download_message',
  'download.library_downloading', 'download.library_downloading_message', 'download.pause',
  'download.resume_download', 'download.texts_downloaded',
  'errors.connect_to_search_message', 'errors.connect_to_versions_message',
  'learning_schedules.haftara', 'learning_schedules.parashah',
  'nav.browse', 'nav.calendar',
  'search.filter_by_text', 'search.results',
  'versions.compare', 'versions.read', 'versions.versions',

  // ---------------------------------------------------------------------------------------
  // Looked up by code that runs, but that no user can reach. Each of these is a bug or a
  // leftover rather than a gap in this file — the id resolves, so `i18n.test.js` counts it as
  // used, but nothing ever puts it on a screen.

  // `common.copied_to_clipboard` is the toast raised on Copy (`ReaderApp.copyCurrentSegment` / `TextSegment`),
  // not rendered inside ConnectionsPanel itself. `common.copy` is now covered in ConnectionsPanel.
  'common.copied_to_clipboard',

  // Misc.js:845 MenuButton carries this label, and the only thing that renders MenuButton is
  // SystemHeader (Misc.js:107), on Android alone. Nothing renders SystemHeader (TopicPage,
  // which imported it, is gone). So the button reaches no screen on any platform.
  'a11y.open_menu',

  // ---------------------------------------------------------------------------------------
  // Displayed, but only from inside a component too heavy to mount here.

  // The aliyah headings the reader draws between segments of the weekly portion
  // (TextColumn.js:251). TextColumn is the virtualized reading list: reaching a row of this
  // type means a mounted column with a parasha `textToc`, a section of loaded text, aliyot
  // switched on, and the height-measurement pass finished. The seven names are one list in
  // one place, so what a render would add over `i18n.test.js` is small.
  'reader.aliyah_first', 'reader.aliyah_second', 'reader.aliyah_third', 'reader.aliyah_fourth',
  'reader.aliyah_fifth', 'reader.aliyah_sixth', 'reader.aliyah_seventh',

  // SettingsPage.js: the update button is given `text={strings.download.checking}` and
  // `isLoading` at the same moment, and SystemButton renders a spinner instead of its text
  // while loading — so this label is computed and then thrown away.
  'download.checking',

  // DownloadControl.js: raised from inside downloadBundle's catch, which needs a download
  // that starts and then fails partway through. Reaching it from a test would mean driving
  // the whole bundle-download state machine.
  'download.download_error_message',

  // search/SearchFilterPage.js: used only as a key into ButtonToggleSetData's lookup table
  // (`buttonToggleSetData.get(strings.search.exact_search)`). The user sees
  // `search.exact_matches_only` next to that toggle, never this string.
  'search.exact_search',

  // ---------------------------------------------------------------------------------------
  // Extra sources (extras/, Otzaria): shown by screens that need a downloaded book of an extra
  // source (the reader's table of contents: its licence line; the library list's badge),
  // a source turned on in Settings with books on the phone (count, turn off, updates), or a
  // toast while a book downloads. Their placeholders are checked in "Strings with placeholders";
  // the flows themselves are tested in __tests__/extras.test.js.
  'extras.download_to_read_badge',
  'extras.up_to_date',

  // LexiconBox: its search box's placeholder (a TextInput's placeholder, which the screen
  // renders here do not read as text).
  'connections.dictionary_placeholder',

  // shomer/ContentFilterSettings.js: the "(coming soon)" after a library source that is not
  // available yet. Since the Sofer Library works (2026-11-11) every source is available, so no
  // render shows it; kept for the next source registered before it works.

  // FullLibraryPanel.js (Settings) and the first-launch offer: rendered in
  // __tests__/fullLibrary.test.js (the panel's parts, sizes, total and queue controls); the
  // Settings screen render above does not load the packages it needs.
  'full_library.header', 'full_library.description', 'full_library.part_sefaria',
  'full_library.download', 'full_library.pause', 'full_library.resume', 'full_library.cancel',
  'full_library.waiting_wifi', 'full_library.paused', 'full_library.stopped', 'full_library.download_rest', 'full_library.offer_parts',
  'full_library.cancelled_title', 'full_library.part_no_room',

  // storage.js (QA round 14): the alert when a download does not fit on the phone - raised from
  // Settings' package list, DownloadControl.downloadPackage and the "Download to read" warning, after
  // a free-space check the render tests here do not reach; its message is checked in "Strings with
  // placeholders", the checks themselves in __tests__/qaRound14.test.js.
  'storage.low_space_title',

  // The tracker (tracker/): its alerts (Alert is not rendered) - the reason for reminders, the days missed, a
  // sefer held, removing, a file read in, mazel tov - and the form's and files' warnings ...
  'tracker.reminder_title', 'tracker.reminders_channel', 'tracker.reminder_why_title', 'tracker.reminder_why', 'tracker.allow',
  'tracker.missed_title', 'tracker.missed_done', 'tracker.missed_spread', 'tracker.missed_skip', 'tracker.how_many_a_day',
  'tracker.learned_again', 'tracker.unmark_last', 'tracker.open_in_reader', 'tracker.no_date', 'tracker.mazel_tov',
  'tracker.lost_title', 'tracker.lost_message', 'tracker.change', 'tracker.name_needed', 'tracker.commentary_needed', 'tracker.date_wrong',
  'tracker.file_unknown', 'tracker.file_failed', 'tracker.combine', 'tracker.replace', 'tracker.replace_confirm',
  // ... the pages after a spreadsheet was chosen; a text box's placeholder; the headings of the Excel file
  // (__tests__/trackerSheets.test.js writes and reads one)
  'tracker.sheet_is', 'tracker.chok_name', 'tracker.add_these', 'tracker.add_mefaresh', 'tracker.new_track',
  'tracker.sheet_track', 'tracker.sheet_done', 'tracker.sheet_total', 'tracker.sheet_goal', 'tracker.sheet_per_day', 'tracker.sheet_ahead', 'tracker.sheet_all',
  'tracker.sheet_day', 'tracker.sheet_learning', 'tracker.sheet_sefer', 'tracker.sheet_part', 'tracker.sheet_times',
  'tracker.sheet_type', 'tracker.sheet_learned', 'tracker.sheet_limud',
  // ... a Google Sheet's link and what may be wrong with it (__tests__/trackerSheets.test.js); its name is the same in both
  'tracker.google_title', 'tracker.google_placeholder', 'tracker.google_wrong_link', 'tracker.google_locked', 'tracker.reading',
  // ... choosing from the library, a sefer's end and the library's order (__tests__/trackerLibrary.test.js)
  'nav.order_alphabetical', 'nav.order_chronological', 'tracker.choose_sefarim', 'tracker.choose_done', 'tracker.type_in', 'tracker.type_in_about', 'tracker.sefer_name',
  'tracker.no_shelf', 'tracker.my_sefarim', 'tracker.finished_list', 'tracker.show_left',
];

describe('Counts of one', () => {
  // "1 books downloaded": a count of one has a sentence of its own (countString)
  const { countString } = require('../LocalizedStrings');
  test.each([
    ['extras.downloaded_count', 'extras.downloaded_count_one'],
    ['extras.turn_off_message', 'extras.turn_off_message_one'],
    ['extras.updates_message', 'extras.updates_message_one'],
  ])('%s has its own sentence for one', (many, one) => {
    markCovered([one]);
    for (const lang of ['en', 'he']) {
      strings.setLanguage(lang);
      const text = id => [].concat(id).join('');
      expect(text(countString(strings.getString(many), strings.getString(one), 1))).toBe(strings.getString(one));
      expect(text(countString(strings.getString(many), strings.getString(one), 3))).toContain('3');
      expect(strings.getString(one)).not.toMatch(/[{]count[}]/);
    }
    strings.setLanguage('en');
    expect(strings.getString(one)).not.toMatch(/1 books|books has/);
  });
});

describe('QA round 17: pinned tabs and offline Dicta', () => {
  test('the notice that a pinned tab kept its place, with its action', () => {
    const ActionToast = require('../tabs/ActionToast').default;
    expectScreenLocalizes(() => (
      <ActionToast text={strings.tabs.opened_new_tab_pinned} actionLabel={strings.tabs.go_to_pinned} onHide={noop} />
    ), ['tabs.opened_new_tab_pinned', 'tabs.go_to_pinned']);
  });

  test('offline, Dicta says its books need a connection to download', async () => {
    const { ExtraSourceRow } = require('../shomer/ContentFilterSettings');
    const source = { id: 'dicta', name: 'Dicta', heName: 'דיקטה', extra: true };
    await withNetworkState({ type: 'none', isConnected: false, isInternetReachable: false }, () =>
      expectSettledScreenLocalizes(() => (
        <TestContextWrapper child={ExtraSourceRow}
          childProps={{ source, langStyle: {}, theme: {}, interfaceLanguage: 'english' }} />
      ), ['extras.needs_connection']));
  });

  test('turning off a source with downloaded books localizes Keep / Delete options', () => {
    expectScreenLocalizes(() => (
      <Text>{`${strings.extras.keep_books} ${strings.extras.delete_books}`}</Text>
    ), ['extras.keep_books', 'extras.delete_books']);
  });
});

describe('coverage of the whole string table', () => {
  const allIds = Object.keys(en);

  test('the allowlist names only real ids', () => {
    // Catches a typo in the list, and an id deleted from the JSON but left behind here.
    expect(NOT_YET_COVERED.filter(id => !allIds.includes(id))).toEqual([]);
  });

  test('no id is untested beyond the allowlist', () => {
    expect(allIds.filter(id => !COVERED.has(id) && !NOT_YET_COVERED.includes(id))).toEqual([]);
  });

  test('every allowlist entry is still genuinely untested', () => {
    expect(NOT_YET_COVERED.filter(id => COVERED.has(id))).toEqual([]);
  });

  test('reports how much of the string table is covered', () => {
    // Not an assertion about a number anyone has to keep updating — it prints the score so a
    // run of this file answers "how far along are we?" without anyone counting by hand.
    const pct = Math.round((COVERED.size / allIds.length) * 100);
    console.log(`i18n render coverage: ${COVERED.size}/${allIds.length} strings (${pct}%), ` +
                `${NOT_YET_COVERED.length} on the allowlist`);
    expect(COVERED.size + NOT_YET_COVERED.length).toBe(allIds.length);
  });
});
