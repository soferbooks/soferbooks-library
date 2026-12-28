'use strict';

import PropTypes from 'prop-types';

import React from 'react';
import {
  Animated,
  Alert,
  LayoutAnimation,
  Dimensions,
  View,
  StatusBar,
  Platform,
  BackHandler,
  UIManager,
  Linking,
  Share,
  AppState,
} from 'react-native';
import NetInfo from "@react-native-community/netinfo";
import AsyncStorage from '@react-native-async-storage/async-storage';
import Clipboard from '@react-native-clipboard/clipboard';
//import --- from 'react-native-gesture-handler';
import { InAppBrowser } from 'react-native-inappbrowser-reborn';
import BootSplash from "react-native-bootsplash";
import nextFrame from 'next-frame';
import RNShake from 'react-native-shake';
import SoundPlayer from 'react-native-sound-player'
import { SearchState } from '@sefaria/search';
import { STATE_ACTIONS } from './StateManager';
import ReaderAppContext from './context';
import ReaderControls from './ReaderControls';
import styles from './Styles';
import strings, { isolate } from './LocalizedStrings';
import Sefaria from './sefaria';
import { LinkFilter, VersionFilter } from './Filter';
import ReaderDisplayOptionsMenu from './ReaderDisplayOptionsMenu';
import {TextsPage} from "./TextsPage";
import {LearningSchedulesPage} from "./learningSchedules/LearningSchedules";
import ReaderTextTableOfContents from './ReaderTextTableOfContents';
import SearchPage from './search/SearchPage';
import AutocompletePage from './search/AutocompletePage';
import TextColumn from './TextColumn';
import ConnectionsPanel from './ConnectionsPanel';
import SettingsPage from './SettingsPage';
import { registerSections as registerQuoteBase } from './reader/quoteBold';
import { isTanakhText } from './translationLanguage';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-root-toast';
import { TabHistory, TabMetadata } from './PageHistory';
import DeepLinkRouter from "./DeepLinkRouter.js";
import {HistorySavedPage, showInSaved} from "./HistorySavedPage";
import {AboutPage} from "./AboutPage";
import {
  Tracker as DownloadTracker,
} from "./DownloadControl.js"
import {
  LoadingView,
  CategoryColorLine,
  SefariaProgressBar,
  ConditionalProgressWrapper,
} from './Misc.js';
import {FooterTabBar} from "./FooterTabBar";
import {ReaderMark} from "./tracker/ReaderMark";
import {startReminders, onOpenTracker} from "./tracker/reminders";
import {getSafeViewStyleAndStatusBarBackground} from "./getSafeViewStyles";
import {correctionEmail, markupErrorEmail, versionOnScreen} from "./reportError";
import { labelsReport } from "./reader/gemaraLabelsPrefs";
import * as extras from "./extras";
import {ExtraDownloadModal} from "./ExtraDownloadProgress";
import {SOURCES} from "./sources";
import {partLines} from "./FullLibraryPanel";
import {downloadWholeLibrary} from "./libraryDownload";
import {startDownloadWatchdog} from "./downloadWatchdog";
import {startDownloadNotification} from "./downloadNotification";
import {fullLibraryParts, formatSize, knownBookSize, bookSizeText, downloadKB, OPEN_WITHOUT_ASKING_KB} from "./fullLibrary";
import {downloadNeedsConnection} from "./connectivity";
import ActionToast from "./tabs/ActionToast";
import { isLowMemoryAndroid } from './lowMemory';
import { prewarmSection, prewarmCommentary, prewarmLinkedCommentaries } from "./reader/prewarm";
import * as extrasQueue from "./extrasQueue";
import ReaderTabBar, { READER_TAB_BAR_HEIGHT } from "./tabs/ReaderTabBar";
import {
  emptyTabsState,
  openTab,
  switchTab,
  closeTab,
  closeOtherTabs,
  updateTabPlace,
  restoreArchivedTab,
  removeArchivedTab,
  clearArchivedTabs,
  restoreRecentlyClosedTab,
  removeRecentlyClosedTab,
  clearRecentlyClosedTabs,
  findTab,
  findTabForBook,
  findTabForSchedule,
  tabResumeRef,
  pinTab,
  unpinTab,
  canPinTab,
  isPinned,
  pinnedTabAction,
  mostRecentUnpinnedTabForBook,
  resolveTabShortcut,
  MAX_PINNED_TABS,
  getActiveTab,
} from "./tabs/tabState";
import { loadTabs, makeDebouncedTabSaver } from "./tabs/tabStorage";
import {
  addTabShortcut,
  loadShortcutPinnedIds,
  subscribeShortcutPinnedIds,
  selectAppIconShortcuts,
  syncAppIconShortcuts,
} from "./tabs/tabShortcuts";
import { updatePinnedTabsWidget } from "./widgets/pinnedTabsWidget";
import { aliyahStarts } from "./reader/aliyot";
import { launchAction, loadLastActive, saveLastActive } from "./reader/launchResume";
import SplitTabPane from "./reader/SplitTabPane";
import { makeScheduleSequence, sequenceAt, currentReading, hasSequence, isBounded, boundedNeighbours, readingIndexOf, isLastReading } from "./learningSchedules/scheduleSequence";
import { HE_TITLE as CHOK_HE_TITLE } from "./extras/chok";
import { ourPageOf } from "./extras/webReader";
import { chokSheetCalendarItem } from "./learningSchedules/chokSheet";
import { PARSHIOT_HE as CHOK_PARSHIOT_HE } from "./learningSchedules/chokDay";
import { isDiaspora } from "./learningSchedules/calendarLocation";
import { isChokSheetRef, chokItemRefs, keysOfChokRef, chokSheetRef, chokRows, chokTitles, WEEK_DAY_KEYS as CHOK_WEEK_DAY_KEYS, parseKey as parseChokKey } from "./learningSchedules/chokSheet";
import { SCHEDULE_TITLE as CHOK_SCHEDULE_TITLE, DAYS as CHOK_DAYS, THURSDAY_NIGHT as CHOK_THURSDAY_NIGHT } from "./learningSchedules/chokDay";
import { loadText as loadTextOfRef, loadRelated as loadRelatedOfRef } from "./offlineOnline";
import { pruneSearchFilesIfOff } from "./searchPrefs";
import ScheduleSequenceBar from "./learningSchedules/ScheduleSequenceBar";
import ChokContents from "./learningSchedules/ChokContents";
import { SHNAYIM_TITLE, isShnayimRef, parseShnayimRef, shnayimTitles, shnayimNav, shnayimRows, shnayimContents } from "./learningSchedules/shnayimMikra";
import {
  getInlineCommentary,
  effectiveInlineCommentary,
  inlineKeyForRef,
  isConnectionKey,
  linkSourceKey,
  clearSessionInlineCommentary,
  setInlineCommentary,
  loadInlineCommentaryPrefs,
  saveInlineCommentaryPrefs,
  availableInlineSources,
  oncePerLinks,
  availableInlineConnections,
} from "./reader/inlineCommentaryPrefs";
import { noteOffset, noteSourceOf, passageLabels, refOfMark } from "./reader/noteMarks";
import { getNoteNumbers, loadNoteNumbers, subscribeNoteNumbers } from "./reader/noteNumbersPrefs";
import {
  getNakdanPrefs,
  loadNakdanPrefs,
  subscribeNakdanPrefs,
  nakdanWanted,
  commentaryNakdanKey,
  shouldAskNakdan,
  sectionLacksNikud,
  setNakdanForBook,
} from "./reader/nakdanPrefs";
import { NakdanAskCard, NakdanCredit } from "./reader/NakdanNotices";
import { startKeepScreenOn, noteTouch } from "./reader/keepScreenOn";
import { matchNavigationBar } from "./reader/navigationBar";
import { readingEditions } from "./reader/editionNotes";
import { insideOnScreen, namedNow } from "./reader/rashiInside";
import { VOCALIZATION } from "./VocalizationEnum";
import {
  panelFlexForTouch,
  panelReleaseAction,
  loadPanelFlexPreference,
  savePanelFlexPreference,
  DEFAULT_PANEL_FLEX,
  displayMenuTop,
} from "./reader/panelLayout";
import { ERRORS } from "./errors";
import { findMeasures } from "./shiurim/shiurim";
import ShiurimPage from "./shiurim/ShiurimPage";
import AuthorPage from "./search/AuthorPage";

const ViewPort = Dimensions.get('window');
// Chok LeYisrael's page: Onkelos under each pasuk of the Torah, as the sefer prints it
const CHOK_TORAH = /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) \d/;
// (Nevi'im and Ketuvim with their targum too, as the printed Chok has them - owner, 2026-11-22:
//  Targum Jonathan on the Prophets, "Aramaic Targum to ..." / "Targum of ..." on the Writings)
const CHOK_NACH_TARGUMS = ['Targum Jonathan', 'Aramaic Targum', 'Targum of'];
/** The targum's sections for the day's verses, read into memory ahead (fire and forget) */
const prefetchChokTargums = (keys, torah, custom) => {
  const sections = new Set();
  for (const r of chokItemRefs(keys, { custom })) {
    if (CHOK_TORAH.test(r) !== torah) { continue; }  // (the Torah's Onkelos first, then the others')
    const title = Sefaria.textTitleForRef(r);
    const chapter = title && (r.slice(title.length).trim().match(/^(\d+)/) || [])[1];
    if (!chapter) { continue; }
    let cats = [];
    try { cats = Sefaria.categoriesForTitle(title) || []; } catch (e) { cats = []; }
    if (cats[0] !== 'Tanakh') { continue; }
    const book = CHOK_TORAH.test(r) ? `Onkelos ${title}`
      : cats.includes('Prophets') ? `Targum Jonathan on ${title}`
        : /Chronicles/.test(title) ? `Targum of ${title}` : `Aramaic Targum to ${title}`;
    sections.add(`${book} ${chapter}`);
  }
  for (const sec of sections) { loadTextOfRef(sec, false, null, true, true).catch(() => {}); }
};
/** A learning's page of its own (Chok LeYisrael's day, Shnayim Mikra's aliyah): its ref, and what its tab is called */
const isDayPageRef = ref => isChokSheetRef(ref) || isShnayimRef(ref);
const dayPageNames = ref => (isShnayimRef(ref)
  ? { schedule: SHNAYIM_TITLE, heTitle: SHNAYIM_TITLE.he, titles: shnayimTitles(ref) }
  : { schedule: CHOK_SCHEDULE_TITLE, heTitle: CHOK_HE_TITLE, titles: chokTitles(keysOfChokRef(ref)) });
/** The learning that reading this page finishes ("Mark as learned"): Shnayim Mikra's week with its last aliyah */
const dayPageDone = ref => (!isShnayimRef(ref) ? CHOK_SCHEDULE_TITLE.en
  : (parseShnayimRef(ref) || {}).aliyah === 7 ? SHNAYIM_TITLE.en : null);
const noInline = () => null;  // (Shnayim Mikra's rows have their Onkelos with them)
const chokInlineFor = content => {
  const ref = (content && content.sourceRef) || '';
  if (!ref) { return null; }
  return CHOK_TORAH.test(ref) ? ['Onkelos'] : CHOK_NACH_TARGUMS;
};
/**
 * The comments of the open filter (a category, or one sefer) on the passage now shown. A sefer can be
 * under two headings: the Mishnah Berurah on this se'if under Commentary, and a comment of it elsewhere
 * that quotes the se'if under Quoting Commentary. The heading it was opened from is kept (else the first
 * that has it) - the last one was taken, so its own comments disappeared when the panel was opened
 * again or moved to another se'if (found 2026-12-15).
 */
export const refsForFilter = (linkSummary, name, category) => {
  const asCategory = linkSummary.find(cat => cat.category == name);
  if (asCategory) { return { refList: asCategory.refList, heRefList: asCategory.heRefList, isCategoryFilter: true }; }
  const having = linkSummary.filter(cat => cat.books.some(book => book.title == name));
  const cat = having.find(c => c.category == category) || having[0];
  const book = cat && cat.books.find(b => b.title == name);
  return { refList: book ? book.refList : [], heRefList: book ? book.heRefList : [], isCategoryFilter: false };
};

/**
 * Is the tapped passage (section, segment) another one than the passage the connections panel
 * is open on? (state: the reader's segmentIndexRef, sectionIndexRef)
 */
export const isOtherPassage = (state, section, segment) =>
  segment !== state.segmentIndexRef || section !== state.sectionIndexRef;

/**
 * The connections panel's state as it should come back (Back, or switching to a tab kept in
 * memory). A page saved while the panel was closing has textListVisible still true but its height
 * already ~0: it came back as an "open" panel nobody could see, so a tap on a passage only "closed"
 * it and seemed to do nothing (once seen: 3 taps on passage 1 after switching tabs). Such a panel
 * comes back closed.
 */
/**
 * Is the connections panel to be seen? Open (textListVisible) and not squeezed to nothing: a panel
 * restored or left by an animation at ~0 height is closed for the reader, so a tap on a passage opens
 * it instead of "closing" it (QA round 16: after a restart the Berakhot tab's taps did nothing).
 */
export const PANEL_SHOWN_MIN_FLEX = 0.02;
export const panelIsShown = state => !!(state && state.textListVisible
  && !(typeof state.textListFlex === 'number' && state.textListFlex < PANEL_SHOWN_MIN_FLEX));

/** An animation of the panel that should have ended long ago (its timer lost): not one to wait for */
export const PANEL_ANIMATION_STALE_MS = 1500;
export const panelAnimationStuck = (animating, startedAt, now = Date.now()) =>
  !!animating && !!startedAt && now - startedAt > PANEL_ANIMATION_STALE_MS;

export const settledPanelState = state => {
  if (state && state.textListVisible && typeof state.textListFlex === 'number' && state.textListFlex < 0.001) {
    return { textListVisible: false, textListFlex: 0.0001 };
  }
  return {};
};

/**
 * Can the connections panel's open source list keep its loaded texts when its filter is worked out
 * again (updateLinkCat)? Only when it lists exactly the same sources and every one has its text.
 */
const inlineSourcesOf = oncePerLinks(links => availableInlineSources(links, t => Sefaria.index(t)?.heTitle));
const inlineConnectionsOf = oncePerLinks(availableInlineConnections);

/** The panel's open commentary with no sources (its passage's links not loaded yet); null when nothing is open */
export const emptiedLinkFilters = (filters, index) => {
  const f = Array.isArray(filters) && index != null ? filters[index] : null;
  if (!f || !f.refList?.length || typeof f.clone !== 'function') { return null; }
  const empty = f.clone();
  empty.refList = [];
  empty.heRefList = [];
  const out = [...filters];
  out[index] = empty;
  return out;
};

export const keepLoadedLinkContents = (prevFilter, nextFilter, linkContents) => {
  if (!prevFilter || !nextFilter || !Array.isArray(linkContents)) { return false; }
  const prevRefs = prevFilter.refList || [];
  const nextRefs = nextFilter.refList || [];
  if (!nextRefs.length || prevRefs.length !== nextRefs.length || linkContents.length !== nextRefs.length) { return false; }
  return nextRefs.every((ref, i) => ref === prevRefs[i]) && linkContents.every(c => c != null);
};

// Reader state kept per open tab in memory, so switching back to a tab is instant and keeps its
// exact place, open panel and filters. (Tabs that are not in memory reopen from their saved place.)
const TAB_SNAPSHOT_KEYS = [
  'offsetRef', 'segmentRef', 'segmentIndexRef', 'sectionIndexRef', 'textReference', 'textTitle', 'heTitle', 'heRef',
  'textFlow', 'data', 'sectionArray', 'sectionHeArray', 'next', 'prev', 'textToc', 'relatedBySectionRef', 'linksLoaded',
  'textListVisible', 'textListFlex', 'connectionsMode', 'filterIndex', 'linkSummary', 'linkContents',
  'linkRecentFilters', 'linkStaleRecentFilters', 'loadingLinks', 'versionRecentFilters', 'versionFilterIndex',
  'currVersionObjects', 'selectedVersions', 'readingEditions', 'versions', 'versionsApiError', 'versionStaleRecentFilters',
  'versionContents', 'dictLookup', 'highlightedWordID', 'highlightedWordSegmentRef', 'translations',
  'currentTranslations', 'segmentRefOnSheet',
];
// A change in any of these may move the active tab's place.
const TAB_PLACE_STATE_KEYS = ['menuOpen', 'loaded', 'textTitle', 'textReference', 'segmentRef', 'segmentIndexRef',
  'sectionIndexRef', 'sectionArray', 'textListVisible', 'connectionsMode', 'selectedVersions', 'offsetRef'];
// App-wide reader state that must never be rolled back by the back button (PageHistory snapshots).
// extraDownload: a book opened right after its download is saved for Back before React applies
// "the download is over", so the snapshot still has it; restoring it brought back a "Downloading"
// box with no download behind it (no progress, no Cancel, stuck).
const NON_HISTORY_STATE_KEYS = ['noteFocus', 'readerTabs', 'inlineCommentaryPrefs', 'nakdanPrefs', 'splitView', 'splitTabId', 'windowWidth',
  'textListFlexPreference', 'hasInternet', 'extraDownload', 'actionToast'];
const SPLIT_VIEW_STORAGE_KEY = 'readerSplitView';
const SPLIT_VIEW_MIN_WIDTH = 600;  // dp: tablets and large foldables


/** An http(s) address: the only links the app opens in a browser */
export const isWebUrl = uri => typeof uri === 'string' && /^https?:\/\//i.test(uri.trim());

class ReaderApp extends React.PureComponent {
  static whyDidYouRender = true;
  static propTypes = {
    theme:            PropTypes.object.isRequired,
    themeStr:         PropTypes.string.isRequired,
    biLayout:         PropTypes.string.isRequired,
    textLanguage:     PropTypes.string.isRequired,
    dispatch:         PropTypes.func.isRequired,
    showErrorBoundary:PropTypes.func.isRequired,
  };

  constructor(props, context) {
    super(props, context);
    this._initDeepLinkURL = null;  // if you init the app thru a deep link, need to make sure the URL is applied during componentDidMount()
    this.tabHistory = new TabHistory();
    this._tabSnapshots = {};  // tab id -> reader state (see TAB_SNAPSHOT_KEYS)
    this._saveTabs = makeDebouncedTabSaver();
    this._loadToken = 0;  // bumped by every text load / tab switch, so stale async loads are dropped
    this._loadingTail = false;
    this._loadingHead = false;
    this._tocFromReader = false;
    this._newTabRouteUntil = 0;
    if (Platform.OS === 'android') {
      UIManager.setLayoutAnimationEnabledExperimental && UIManager.setLayoutAnimationEnabledExperimental(true);
      if (strings.getInterfaceLanguage() === 'iw-IL') {
        // there seems to be a discrepancy b/w interfaceLanguage and language for LocalizedStrings
        strings.setLanguage('he');
      }
    }
    this.state = {
        _completedInit: false,
        offsetRef: null, /* used to jump to specific ref when opening a link*/
        offsetPlace: null, /* {ref, inset}: offsetRef's place on screen, to reopen a tab or page exactly there (TextColumn) */
        segmentRef: "",
        segmentIndexRef: -1,
        sectionIndexRef: 0,
        textReference: "",
        textTitle: "",
        loaded: false,
        menuOpen: "navigation",
        textFlow: "segmented",
        subMenuOpen: null, // currently only used to define subpages in search
        navigationCategories: [],
        footerTab: TabMetadata.initialTabName(),
        loadingTextTail: false,
        loadingTextHead: false,
        textListVisible: false,
        textListFlex: 0.0001,
        textListFlexPreference: DEFAULT_PANEL_FLEX,
        textListAnimating: false,
        data: null,
        linksLoaded: [],  // bool arrary corresponding to data indicating if links have been loaded, which occurs async with API
        connectionsMode: null, // null means connections summary
        filterIndex: null, /* index of filters in recentFilters */
        linkSummary: [],
        linkContents: [],
        linkRecentFilters: [],
        linkStaleRecentFilters: [], /*bool array indicating whether the corresponding filter in recentFilters is no longer synced up with the current segment*/
        loadingLinks: false,
        versionRecentFilters: [],
        versionFilterIndex: null,
        currVersionObjects: {en: null, he: null}, /* actual current versions you're reading. Full version objects. */
        readingEditions: null,  /* {en, he}: the editions being read (reader/editionNotes.js) */
        selectedVersions: {en: null, he: null}, /* custom versions you've selected. not necessarily available for the current section. Just version title. */
        versions: [],
        versionsApiError: false,
        versionStaleRecentFilters: [],
        versionContents: [],
        textSearchState: new SearchState({
          type: 'text'
        }),
        searchType: 'text',
        searchQuery: '',
        sheet: null,
        sheetMeta: null,
        activeSheetNode: null,
        isNewSearch: false,
        ReaderDisplayOptionsMenuVisible: false,
        dictLookup: null,
        highlightedWordID: null,
        highlightedWordSegmentRef: null,
        translations: [],
        currentTranslations: [],
        readerTabs: emptyTabsState(),
        inlineCommentaryPrefs: {},
        noteFocus: null,   // {ref, part, at}: the note the panel is to go to (a number tapped in the text)
        nakdanPrefs: getNakdanPrefs(),
        scheduleBarHeight: 0,
        splitView: false,
        splitTabId: null,
        windowWidth: ViewPort.width,
      };
    this.NetInfoEventListener = () => {};  // calling the event listener unsubcribes, initialize to a null method

  }

  componentDidMount() {
    startKeepScreenOn();   // (the screen kept on while reading, as chosen in Settings)
    matchNavigationBar(this.props.themeStr);   // (Android's button bar in the theme's background)
    this.offNoteNumbers = subscribeNoteNumbers(() => this.forceUpdate());   // (Settings' "Note numbers in the text")
    loadNoteNumbers();
    // add handleOpenURL listener before running initFiles so that _initDeepLinkURL will be set in time
    // the link that started the app (a sefaria.org link tapped elsewhere) counts as from outside
    Linking.getInitialURL().then(url => { this.handleOpenURLNamedParam({ url, fromOutside: true }); }).catch(err => {
        console.warn('An error occurred', err);
    });
    this.linkingSubscription = Linking.addEventListener('url', this.handleOpenURLNamedParam);
    this.initFiles();
    this.NetInfoEventListener = NetInfo.addEventListener(
      this.networkChangeListener
    );
    this.backHandlerListener = BackHandler.addEventListener('hardwareBackPress', this.onHardwareBack);
    // the learning reminders, and the tracker when one is tapped (tracker/reminders.js)
    startReminders();
    this.offOpenTracker = onOpenTracker(() => { showInSaved('tracker'); if (this.state.menuOpen !== 'history') { this.setFooterTab('Saved'); } });
    this.dimensionsSubscription = Dimensions.addEventListener('change', ({ window }) => {
      this.setState({ windowWidth: window.width });
    });
    this._extrasSubscription = extras.subscribe(this._onExtrasChanged);
    this._extraLinksSubscription = extras.onExtraLinksReady(this._onExtraLinksReady);
    // offline search off (the default; Settings): search files still on the phone are deleted
    setTimeout(() => { pruneSearchFilesIfOff().catch(() => {}); }, 20000);
    // the Sofer Library on once (SoferBooks' Sephardi siddur in place of Sefaria's)
    setTimeout(() => { extras.applyDefaultSources().catch(() => {}); }, 15000);
    // leaving the app: write the tabs' places now (the debounced save may never run if Android
    // then stops the app), so every tab - pinned ones above all - reopens at its latest place
    this._appStateSubscription = AppState.addEventListener?.('change', next => {
      if (next !== 'active') {
        this._saveTabs.flush();
        // (when it was left: an icon tap soon after comes back here - reader/launchResume.js)
        this._lastActiveAt = Date.now();
        this._coldLaunch = false;
        saveLastActive(this._lastActiveAt);
      }
    });
    loadLastActive().then(t => { if (!this._lastActiveAt) { this._lastActiveAt = t; } });
    // nikud by computer (Dicta): its settings, shared with the Settings page
    this._nakdanSubscription = subscribeNakdanPrefs(nakdanPrefs => this.setState({ nakdanPrefs }));
    loadNakdanPrefs().catch(() => {});
    this._shortcutPinnedIds = [];
    this._shortcutPinnedSubscription = subscribeShortcutPinnedIds(ids => {
      this._shortcutPinnedIds = ids;
      this._syncAppIconShortcuts();
    });
    loadShortcutPinnedIds().catch(() => {});
    this.RNShakeSubscription = RNShake.addListener(() => {
      if (this.props.groggerActive === 'on' && Sefaria.isGettinToBePurimTime()) {
        SoundPlayer.playSoundFile('grogger', 'mp3');
        SoundPlayer.setVolume(10);
      }
    });
  }

  networkChangeListener = netState => {
    this.setState({hasInternet: netState.isConnected});
  };
  setSearchTypeState = type => {
    this.setState({searchType: type});
  };

  componentWillUnmount() {
    this.backHandlerListener.remove();
    if (this.offOpenTracker) { this.offOpenTracker(); }
    if (this.offNoteNumbers) { this.offNoteNumbers(); }
    this.NetInfoEventListener();  // calling the event listener unsubcribes
    this.linkingSubscription.remove();
    this.RNShakeSubscription.remove();
    DownloadTracker.unsubscribe('ReaderApp')
    this._extrasSubscription && this._extrasSubscription();
    this._extraLinksSubscription && this._extraLinksSubscription();
    this._nakdanSubscription && this._nakdanSubscription();
    this._shortcutPinnedSubscription && this._shortcutPinnedSubscription();
    this.dimensionsSubscription && this.dimensionsSubscription.remove();
    this._appStateSubscription && this._appStateSubscription.remove && this._appStateSubscription.remove();
    this._saveTabs.flush();
  }

  componentDidUpdate(prevProps, prevState) {
    if (prevProps.themeStr !== this.props.themeStr) {
      matchNavigationBar(this.props.themeStr);
      this._updateWidget();
    } else if (prevProps.savedTextLanguage !== this.props.savedTextLanguage) {
      this._updateWidget();
    }
    // The menus and the home page in the reader's own language (its setting), a tab in its own:
    // however the app moves between them (a menu, Back, a tab) - an English search result's tab
    // had left the whole app English (2026-11-22)
    if (!!this.state.menuOpen !== !!prevState.menuOpen) {
      const tab = !this.state.menuOpen && this.state.readerTabs ? getActiveTab(this.state.readerTabs) : null;
      const want = this.state.menuOpen ? this.props.savedTextLanguage : (tab && tab.textLanguage);
      if (want && want !== this.props.textLanguage) {
        this.props.dispatch({ type: STATE_ACTIONS.setTextLanguage, value: want, fromTab: true });
      }
    }
    // (the haftarah's custom changed in Settings: the Chok's page open behind them follows it)
    if (prevProps.preferredCustom !== this.props.preferredCustom && this.state.sheet && this.state.sheet.id === 'chok' && isChokSheetRef(this.state.textReference)) {
      this.loadChokSheet(this.state.textReference);
    }
    if (this._libraryPromptPending && prevProps.contentFilter == null && this.props.contentFilter != null) {
      this.promptLibraryDownload();  // the content-filter setting has just loaded
    }
    if (this.state.readerTabs !== prevState.readerTabs) {
      this._saveTabs(this.state.readerTabs);
      this._syncAppIconShortcuts();
    } else if (this.props.interfaceLanguage !== prevProps.interfaceLanguage) {
      this._syncAppIconShortcuts();
    }
    if (!this.state.menuOpen && this.state.loaded && !this.state.sheet &&
        (TAB_PLACE_STATE_KEYS.some(k => this.state[k] !== prevState[k]) || this.props.textLanguage !== prevProps.textLanguage)) {
      this._syncActiveTabPlace();
    }
  }

  /**
   * Saved reader preferences: open/archived tabs, "show under each passage" choices, the
   * connections panel height and split view. Never rejects.
   */
  loadReaderPrefs = async () => {
    try {
      const [readerTabs, inlineCommentaryPrefs, textListFlexPreference, splitView] = await Promise.all([
        loadTabs(),
        loadInlineCommentaryPrefs(),
        loadPanelFlexPreference(),
        AsyncStorage.getItem(SPLIT_VIEW_STORAGE_KEY).catch(() => null),
      ]);
      this.setState(prev => ({
        readerTabs: prev.readerTabs.tabs.length ? prev.readerTabs : readerTabs,
        inlineCommentaryPrefs,
        textListFlexPreference,
        splitView: splitView === 'true',
      }));
    } catch (e) {
      console.warn('Could not load reader preferences', e);
    }
  };

  _syncAppIconShortcuts = () => {
    const items = selectAppIconShortcuts(
      this.state.readerTabs.tabs,
      this._shortcutPinnedIds || [],
      this.props.interfaceLanguage
    );
    syncAppIconShortcuts(items);
    this._updateWidget();
  };

  /** The home-screen widget of the pinned tabs, in the language of the home page's Open Tabs (widgets/) */
  _updateWidget = () => {
    const lang = Sefaria.util.get_menu_language(this.props.interfaceLanguage, this.props.savedTextLanguage || this.props.textLanguage);
    updatePinnedTabsWidget(this.state.readerTabs.tabs, lang, this.props.themeStr);
  };

  promptLibraryDownload() {
    // Wait for the content-filter setting to load (undefined until then; with nothing saved it is
    // the default preset, no chooser - owner, 2026-11-11); componentDidUpdate asks again.
    if (this.props.contentFilter == null) {
      this._libraryPromptPending = true;
      return Promise.resolve();
    }
    this._libraryPromptPending = false;
    if (this._libraryPromptStarted) { return Promise.resolve(); }
    this._libraryPromptStarted = true;
    return AsyncStorage.getItem("libraryDownloadPrompted").
    then(async (prompted) => {
      prompted = JSON.parse(prompted); // todo: if (prompted) return and move the Asynctorage down
      await AsyncStorage.setItem("libraryDownloadPrompted", "true");
      if (!prompted) {
        const onDownload = () => {


          this.openMenu("settings")
        };
        // One prompt only (QA): it already says how to download later, so "Not now" just
        // closes it instead of opening a second "Using Online Library" alert.
        // (A reader who stays online reads Sefaria's books online; a book of an extra source -
        //  Otzaria ... - offers its own download when opened: extraBookAlert.)
        const showWelcomeAlert = () => {
          // (the full library's parts and what each costs - Settings has them as tick boxes, all ticked)
          let parts = '';
          try {
            const {lines, totalLine} = partLines(fullLibraryParts(), this.props.interfaceLanguage === 'hebrew');
            parts = `\n\n${strings.full_library.offer_parts}\n${lines.join('\n')}\n${totalLine}`;
          } catch (e) { console.log('full library sizes', e); }
          Alert.alert(
            strings.common.welcome,
            // (no last line on finding it in Settings: the message says so, and the dialog was too tall
            //  for three buttons - "Download all" was cut off on a phone)
            `${strings.download.download_library_recommended_message}${parts}`,
            // (owner, 2026-12-08: "an option to just download all instead of open settings": Sefaria's
            //  complete library and every other library's books, as Settings' All books - libraryDownload.js.
            //  Last, so Android shows it first)
            [
              {text: strings.common.not_now, style: 'cancel'},
              {text: strings.download.open_settings, onPress: onDownload},
              {text: strings.download.download_all, onPress: () => {
                downloadWholeLibrary(this.props.downloadNetworkSetting).catch(e => console.log('download all', e));
              }},
            ]
          );
        };
        showWelcomeAlert();
      }
    });
  }

  /**
   * Return initial promise on app startup
    * @returns {Promise<unknown>|*}
   */
  getInitialPromise = () => {
    // SoferBooks opens on the home page; the open tabs (and Continue Reading) are one tap away there.
    return Promise.resolve(this.openNav(false));
  }

  initFiles = () => {
    const t0 = Date.now();
    Promise.all([Sefaria.util.deleteUnzippedFiles(), this.loadReaderPrefs()])
    .then(() => Sefaria.init(this.props.dispatch)).then(() => {
        console.log('startup: ready in', Date.now() - t0, 'ms');   // (the device log: how long the splash stays)
        // (the splash goes once the home page has been drawn, not a fixed 0.7 seconds later)
        this.setState({
          loaded: true,
        }, () => { requestAnimationFrame(() => setTimeout(BootSplash.hide, 50)); });
        // (the full library's books of the other libraries: go on downloading after a restart)
        extrasQueue.resumeIfRunning().catch(e => console.log('full library: resume', e));
        // (a download that stalls or stops goes on by itself: downloadWatchdog.js)
        startDownloadWatchdog(() => this.props.downloadNetworkSetting);
        startDownloadNotification();   // (Android: the download goes on off screen, with a notification)
        // (the downloaded books' descriptions, for the library's lists: extras.descriptionOf)
        extras.findLostNotes();
        extras.fillDescriptions();
        if (!this._initDeepLinkURL) {

          this.getInitialPromise()
          .then(Sefaria.postInitSearch)
          .then(() => {
            this.setState({_completedInit: true}, () => {
              if (this._initDeepLinkURL) {
                const lateUrl = this._initDeepLinkURL;
                this._initDeepLinkURL = null;
                this._deepLinkRouterRef.route(lateUrl, this._initDeepLinkFromOutside);
              }
            });
          })  // setting this true before end of postInit. postInit takes a surprisingly long time due to download update check.
          .then(() => Sefaria.postInit(this.props.downloadNetworkSetting))
          .then(this.promptLibraryDownload.bind(this));
        } else {
          // apply deep link here to make sure it applies correctly
          // load search files before deep link incase deep link is to search
          const initUrl = this._initDeepLinkURL;
          const initFromOutside = this._initDeepLinkFromOutside;
          this._initDeepLinkURL = null;
          Sefaria.postInitSearch()
          .then(() => {
            this._deepLinkRouterRef.route(initUrl, initFromOutside);
          })
          .then(() => { this.setState({_completedInit: true}); })
          .then(() => Sefaria.postInit(this.props.downloadNetworkSetting))
          .then(this.promptLibraryDownload.bind(this));
        }
    })
    .catch(error => {
      console.error("error with app init", error);
      this.props.showErrorBoundary(error);
    });
  }

  manageBackMain = () => {
    return this.manageBack("main");
  };

  /**
   * The reader header's Home button. It never moves the reader's place (the old Back button there
   * stepped back through the reading history and lost the owner's place, 2026-11-12): the home
   * page opens and the tab stays exactly where it was (openNav keeps its in-memory state), to be
   * reopened there from Open Tabs or the tab bar. Android's Back still goes back through history.
   */
  goHomeFromReader = () => {
    this.openNav();
  };

  modifyHistory = ({ dir, ...args }) => {
    /**
     * dir is either "back" or "forward"
     * ...args are either the arguments for TabHistory.back() or TabHistory.forward(), depending on the value of `dir`
     */
    const func = this.tabHistory[dir];
    if (dir === 'forward' && args.state === this.state && !this.state.menuOpen) {
      // leaving a page of the reader: Back returns to it where it was on screen, to the pixel
      args = { ...args, state: { ...this.state, scrollPlace: this._currentScrollPlace() } };
    }
    return func({ tab: this.state.footerTab, ...args });
  };

  /**
   * Android's Back button: it closes the topmost overlay first, and only then goes back a page.
   * (The open-choice and tab menus are native dialogs and the tab archive a Modal: Android closes
   *  those itself. The "Aa" display menu is a view over the reader, so it is closed here - Back
   *  used to leave the reader with the menu still open. QA 2026-11-11)
   */
  onHardwareBack = () => {
    if (this.state.ReaderDisplayOptionsMenuVisible) {
      this.closeReaderDisplayOptionsMenu();
      return true;
    }
    return this.manageBack();
  };

  manageBack = type => {
    const oldState = this.modifyHistory({dir: "back", type});
    if (!!oldState) {
      const toTab = this._backToTabAtItsPlace(oldState);
      if (toTab === 'skip') { return this.manageBack(type); }  // a page of a tab since closed
      if (toTab) { return true; }
      this._applyPreviousState(oldState);
      return true;
    } else if (!this.state.menuOpen) {
      // reader with nothing behind it (e.g. after switching tabs): go home rather than closing the app
      this.openNav(false);
      return true;
    } else {
      // close app
      return false;
    }
  };

  /**
   * Back to a reader page of a tab, from outside that tab (a page such as home, or another tab):
   * the tab is shown where it is now, not where it was when that page was left - it may have been
   * read on since (home -> the tab -> read on -> home -> Back put it back at the old place).
   * Back inside a tab (after "Open here", say) still goes to the previous text, at its place, and
   * an earlier text of another tab is shown in that tab, never in the one showing now.
   * Returns true when it took over, 'skip' for a page of a tab that has since been closed.
   */
  _backToTabAtItsPlace = oldState => {
    if (oldState.menuOpen || oldState.sheet || !oldState.readerTabs) { return false; }
    const id = oldState.readerTabs.activeTabId;
    if (!id) { return false; }
    const activeId = this.state.readerTabs.activeTabId;
    if (!this.state.menuOpen && activeId === id) { return false; }  // back within the tab
    const tab = findTab(this.state.readerTabs, id);
    if (!tab) { return id === activeId ? false : 'skip'; }
    if (tab.title === oldState.textTitle) {
      this.switchToTab(id, null, { keepHistory: true });  // the tab, where it is now
      return true;
    }
    if (id !== activeId) {
      // an earlier text of that tab (before a link was followed in it): back in that tab
      if (!this.state.menuOpen) { this._saveSnapshotForActiveTab(); }
      delete this._tabSnapshots[id];
      this._applyPreviousState(oldState, switchTab(this.state.readerTabs, id));
      return true;
    }
    return false;
  };

  _applyPreviousState = (oldState, readerTabs = null) => {
    oldState._completedInit = this.state._completedInit || oldState._completedInit;  // dont go back to false for this variable. can't undo completedInit!
    for (const k of NON_HISTORY_STATE_KEYS) { delete oldState[k]; }  // tabs and reader preferences are not part of "back"
    if (readerTabs) { oldState.readerTabs = readerTabs; }  // (the page's own tab, made active)
    // passing UI state is not part of "back" either: a page saved while the panel was animating, or
    // with the display menu open, came back with taps on the text and the panel's divider swallowed
    // (Back to Niddah after "Open here": 2-3 taps to open the panel - QA 2026-11-11)
    oldState.textListAnimating = false;
    oldState.ReaderDisplayOptionsMenuVisible = false;
    Object.assign(oldState, settledPanelState(oldState));
    this._loadToken++;
    const isTextColumn = !oldState.menuOpen;
    if (isTextColumn) {
      // you're going back to textcolumn. make sure to jump
      oldState.textColumnKey = oldState.segmentRef;  // manually add a key to TextColumn to make sure it gets regenerated
      oldState.offsetRef = oldState.segmentRef;
      oldState.offsetPlace = oldState.scrollPlace || null;  // where it was on screen (modifyHistory)
      if (!!oldState.linksLoaded) {
        oldState.linksLoaded = oldState.linksLoaded.map(() => false);  // manually set linksLoaded to false because links are not stored in oldState
      }
    } else if (oldState.menuOpen === 'search') {
      this.onQueryChange('text', oldState.searchQuery, true, true, true);
    }
    delete oldState.scrollPlace;
    this.setState(oldState, () => {
      if (isTextColumn && (!!oldState.sectionArray || !!oldState.sheet)) {
        Sefaria.history.saveHistoryItem(this.getHistoryObject, true);
        if (!oldState.sheet) {
          for (let sectionRef of oldState.sectionArray) {
            this.loadRelated(sectionRef);
          }
        }
        else { this.loadRelatedSheet(oldState.sheet); }
      }
    });
  };

  handleOpenURLNamedParam = ({ url, fromOutside=true } = {}) => {
    // needs to be named param to be compatible with Linking API
    if (url) {
      url = url.replace(/^about:\/\/\//, Sefaria.api._baseHost);
      if (this.state._completedInit) {
        this._deepLinkRouterRef.route(url, fromOutside);
      } else {
        // save URL. it will be applied when componentDidMount finishes
        this._initDeepLinkURL = url;
        this._initDeepLinkFromOutside = fromOutside;
      }
    }
  };

  handleOpenURL = (url) => {
    // unnamed parameter.
    // func used for internal routing (e.g. HTMLView and Markdown)
    this.handleOpenURLNamedParam({ url, fromOutside: false });
  };

  /** Long-press on an in-text link: route it as usual, but open the text it leads to in a new tab. */
  openURLInNewTab = (url) => {
    this._newTabRouteUntil = Date.now() + 3000;  // consumed by openRef (the router may resolve the ref asynchronously)
    this.handleOpenURL(url);
  };

  onDownloaderChange = (openSettings) => {
    if (openSettings) {
      this.openMenu("settings");
    }
    this.forceUpdate();
  };

  pendingIncrement = 1;

  showToast = (text, duration, onHidden) => {
    Toast.show(text, {duration, onHidden});
  }

  openReaderDisplayOptionsMenu = () => {
    this.setState({ReaderDisplayOptionsMenuVisible:  true}, () => {
      // wait for ref to be defined
      this._readerDisplayOptionsMenuRef && this._readerDisplayOptionsMenuRef.show();
    });
  }

  closeReaderDisplayOptionsMenu = () => {
    const hidden = () => this.setState({ReaderDisplayOptionsMenuVisible:  false});
    if (this._readerDisplayOptionsMenuRef && this._readerDisplayOptionsMenuRef.hide) {
      this._readerDisplayOptionsMenuRef.hide(hidden);
    } else {
      hidden();  // (no menu mounted to animate: just mark it closed, so it can never stay "open")
    }
  }

  toggleReaderDisplayOptionsMenu = () => {
    if (this.state.ReaderDisplayOptionsMenuVisible == false) {
      this.openReaderDisplayOptionsMenu();
    } else {
      this.closeReaderDisplayOptionsMenu();
    }
  };

  setTextFlow = textFlow => {
    this.setState({ textFlow });
    if (textFlow == "continuous" && this.props.textLanguage == "bilingual") {
      this.setTextLanguage("hebrew");
    }
    this.closeReaderDisplayOptionsMenu();
  };

  setBiLayout = layout => {
    this.props.dispatch({
      type: STATE_ACTIONS.setBiLayout,
      value: layout,
    });
    this.closeReaderDisplayOptionsMenu();
  };

  setTextLanguage = (textLanguage, textFlow, fromTab = false) => {
    // try to be less dependent on state in this func because it is called in componentWillUpdate
    textFlow = textFlow || this.state.textFlow;
    
    this.props.dispatch({
      type: STATE_ACTIONS.setTextLanguage,
      value: textLanguage,
      fromTab,       // (the app choosing it for a tab: not the reader's setting - StateManager)
    });
    
    if (textLanguage === "bilingual" && textFlow === "continuous") {
      this.setTextFlow("segmented");
    }
    
    this.closeReaderDisplayOptionsMenu();
  };

  setTheme = themeStr => {
    this.props.dispatch({
      type: STATE_ACTIONS.setTheme,
      value: themeStr,
    });
    this.closeReaderDisplayOptionsMenu();
  };

  setAliyot = show => {
    this.props.dispatch({
      type: STATE_ACTIONS.setAliyot,
      value: show,
    })
    this.closeReaderDisplayOptionsMenu();
  }

  setVocalization = value => {
    this.props.dispatch({
      type: STATE_ACTIONS.setVocalization,
      value,
    })
    this.closeReaderDisplayOptionsMenu();
  }

  incrementFont = (increment) => {
    let x;
    if (increment == "larger") {
      x = 1.1;
    } else if (increment == "smaller") {
      x = .9;
    } else {
      x = increment;
    }
    let newFontSize = this.props.fontSize;
    newFontSize *= x;
    newFontSize = newFontSize > 60 ? 60 : newFontSize; // Max size
    newFontSize = newFontSize < 18 ? 18 : newFontSize; // Min size
    newFontSize = parseFloat(newFontSize.toFixed(2));
    this.props.dispatch({
      type: STATE_ACTIONS.setFontSize,
      value: newFontSize,
    });
  };

  // the commentary's own text size (the connections panel, "Under each passage"): Aa menu
  incrementCommentaryFont = (increment) => {
    const x = increment === "larger" ? 1.1 : increment === "smaller" ? 0.9 : increment;
    const scale = (typeof this.props.commentaryFontScale === 'number' ? this.props.commentaryFontScale : 1) * x;
    this.props.dispatch({
      type: STATE_ACTIONS.setCommentaryFontScale,
      value: scale,
    });
  };

  setHebrewFont = (font) => {
    this.props.dispatch({
      type: STATE_ACTIONS.setHebrewFont,
      value: font,
    });
  };

  setCommentaryFont = (font) => {
    this.props.dispatch({
      type: STATE_ACTIONS.setCommentaryFont,
      value: font,
    });
  };

  getHistoryObject = () => {
    // get ref to send to /api/profile/user_history
    try {
      const {
        sheet,
        activeSheetNode,
        segmentRef,
        segmentIndexRef,
        offsetRef,
        sectionIndexRef,
        sectionArray,
        sectionHeArray,
        selectedVersions,
        textListVisible,
      } = this.state;
      const { textLanguage, readingHistory } = this.props;
      if (!readingHistory) { return {}; }
      if (sheet && sheet.dayPage) { return {}; }  // (the Chok LeYisrael day page, Shnayim Mikra: its tab keeps it, not Continue Reading)
      let ref, he_ref, section_ref, sheet_owner, sheet_title;
      if (!!sheet) {
        ref = `Sheet ${sheet.id}${activeSheetNode && textListVisible ? `:${activeSheetNode}`: ''}`;
        sheet_owner = sheet.ownerName;
        sheet_title = sheet.title;
      } else {
        // (as Sefaria's app since 6.8.9.) The segment at the reading line, which TextColumn tracks whether or not
        // the text list is open (updateHighlightedSegment, on every scroll), with its own section: updateTitle can
        // point sectionIndexRef at the section filling most of the screen. loadNewText resets segmentIndexRef but not
        // segmentRef, so until the reader scrolls, it's the segment the text was opened at (offsetRef: Shulchan
        // Arukh OC 447:11, not just 447), if any, and otherwise the section.
        const readingSegment = segmentIndexRef !== -1 ? segmentRef : offsetRef;
        const segmentSection = typeof readingSegment === 'string'
          ? this._getSectionIndex(readingSegment.slice(0, readingSegment.lastIndexOf(':')))
          : -1;
        if (segmentSection !== -1) {
          ref = readingSegment;
          he_ref = Sefaria.toHeSegmentRef(sectionHeArray[segmentSection], readingSegment);
          section_ref = sectionArray[segmentSection];
        } else {
          ref = sectionArray[sectionIndexRef];
          he_ref = sectionHeArray[sectionIndexRef];
          section_ref = ref;
        }
      }
      if (!ref) {
        console.warn(new Error(`Ref is null. textListVisible: '${String(textListVisible)}'. segmentRef: '${String(segmentRef)}. sectionArray: '${String(sectionArray)}'. sectionIndexRef: '${String(sectionIndexRef)}'`));
      }
      const versions = this.removeDefaultVersions(ref, selectedVersions);
      return {
        ref,
        he_ref,
        section_ref,   // (not kept: history.js saveHistoryItem)
        versions,
        book: Sefaria.textTitleForRef(ref),
        language: textLanguage,
        sheet_owner,
        sheet_title,
        is_sheet: !!sheet,
      };
    } catch (e) {
      return {};
    }
  };

  textSegmentPressed = (section, segment, segmentRef, shouldToggle, onlyOpen) => {
    const isSheet = !!this.state.sheet;
    // (an animation whose end never came - its timer lost on a restart or a tab switch - does not
    //  keep every tap waiting for it)
    let animating = this.state.textListAnimating;
    // (an animation this app did not see start - state restored with it - is timed from now)
    if (animating && !this._panelAnimationStartedAt) { this._panelAnimationStartedAt = Date.now(); }
    if (panelAnimationStuck(animating, this._panelAnimationStartedAt)) {
      animating = false;
      this.setState({textListAnimating: false});
    }
    // a panel open but not to be seen (~0 high: restored so, or left so by an animation) is closed:
    // a tap on a passage opens it - also on the passage it was open on (that used to "close" it,
    // so it took two taps, or seemed to do nothing - QA round 16)
    let visible = this.state.textListVisible;
    if (shouldToggle && visible && !animating && !panelIsShown(this.state)) {
      visible = false;
      this.setState({textListVisible: false, textListFlex: 0.0001});
    }
    if (shouldToggle && visible) {
      if (!onlyOpen && !isOtherPassage(this.state, section, segment)) {
        // (a second tap while it is already closing would close it again and drop a Back step)
        if (animating) { return; }
        this.animateTextList(this.state.textListFlex, 0.0001, 200);
        this.modifyHistory({dir: "back", type: "secondary"});
        return; // Don't bother with other changes if we are simply closing the TextList
      }
      if (onlyOpen) { return; }
      // another passage tapped while the panel is open (e.g. the panel came back with the page on
      // Back): the panel moves to it in one tap, as scrolling does, instead of closing - closing
      // first made it take 2-3 taps (QA 2026-11-11). A tap on the passage it is open on closes it.
      shouldToggle = false;
    }
    if ((isSheet && !this.state.sheet) || (!isSheet && (!this.state.data || !this.state.data[section] || !this.state.data[section][segment]))) {
      return;
    }
    
    const justOpened = shouldToggle && !visible;
    const justScrolling = !shouldToggle && !visible; // true when called while scrolling with text list closed
    const needsSummaryUpdate = ((segment !== this.state.segmentIndexRef || section !== this.state.sectionIndexRef) && !justScrolling) || justOpened;
    // (also after a failed load - 'error' - which used to leave the panel on the passage before for good)
    const needsRelatedLoad = needsSummaryUpdate && this.state.linksLoaded[section] !== true && !!this.state.sectionArray?.[section] && !isSheet;

    this.setState(prevState => {
      let stateObj = {
        segmentRef,
        segmentIndexRef: segment,
        sectionIndexRef: section,
        linkStaleRecentFilters: prevState.linkRecentFilters.map(()=>true),
        versionStaleRecentFilters: prevState.versionRecentFilters.map(()=>true),
        currentTranslations: this._getTranslationForSegment(section, segment),
      };

      if (needsRelatedLoad) {
        stateObj.loadingLinks = true;
        stateObj.linkSummary = [];
        // the open commentary is emptied until this passage's links arrive: it showed the passage
        // before's comments meanwhile (owner, 2026-12-07: "sometimes showing commentary from the
        // previous segment instead of updating to the new one")
        const emptied = emptiedLinkFilters(prevState.linkRecentFilters, prevState.filterIndex);
        if (emptied) {
          stateObj.linkRecentFilters = emptied;
          stateObj.linkContents = [];
        }
      }

      if (isSheet) {
        // sometimes the quoted segment ref is the data we care about (e.g. for lexicon lookup)
        stateObj.segmentRefOnSheet = this.state.data[section][segment].sourceRef;
      }
      
      if (shouldToggle) {
        // (only ever opening here: a tap that closes the panel returned above)
        this.modifyHistory({ dir: "forward", state: {textListVisible: false}, type: "secondary" });
        stateObj.textListVisible = true;
        stateObj.offsetRef = null; //offsetRef is used to highlight. once you open textlist, you should remove the highlight
      }
      
      return stateObj;
    }, () => {
      if (needsSummaryUpdate) {
        if (this.state.linksLoaded[section] === true) {
          this.updateLinkSummary(section, segment);
        } else if (this.state.sectionArray?.[section] && !isSheet) {
          this.loadRelated(this.state.sectionArray[section], false);
        }
        this.updateVersionCat(null, segmentRef);
      }
      if (shouldToggle) {
        // make sure textlist renders once before using layoutanimations
        nextFrame().then(() => {
          this.animateTextList(0.0001, this.state.textListFlexPreference, 200);
        });
      }
      Sefaria.history.saveHistoryItem(this.getHistoryObject, true);
    });
  };
  /*
    isLoadingVersion - true when you are replacing an already loaded text with a specific version
  */
  loadNewText = ({ ref, versions, isLoadingVersion = false, numTries = 0 }) => {
    // Open ranged refs to their first segment (not ideal behavior, but good enough for now)
    ref = ref.indexOf("-") !== -1 ? ref.split("-")[0] : ref;
    versions = namedNow(versions);

    // Clear the current state, load ref, then load text into the state.
    const loadToken = ++this._loadToken;
    this._loadingTail = false;
    this._loadingHead = false;
    return new Promise((resolve, reject) => {
      this.setState({
          loadingTextTail: false,
          loadingTextHead: false,
          loaded: false,
          data: [],
          relatedBySectionRef: {},
          textReference: ref,
          textTitle: Sefaria.textTitleForRef(ref),
          heTitle: "",
          heRef: "",
          segmentIndexRef: -1,
          sectionIndexRef: 0,
          selectedVersions: versions,
          currVersionObjects: {en: null, he: null},
          textToc: null,
          readingEditions: null,
      },
      () => {

        Sefaria.offlineOnline.loadText(ref, true, versions, !this.state.hasInternet, true).then(({textContent, links}) => { // Silencing the popup on failed Sefaria.api _requests and creating a new pop up if an error arises
            if (loadToken !== this._loadToken) { resolve(); return; }  // another text or tab replaced this load
            // if specific versions were requested, but no content exists for those versions, try again with default versions
            if (Sefaria.util.objectHasNonNullValues(textContent.nonExistantVersions) ||
                (textContent.content.length === 0 && !!versions)) {
              if (numTries >= 4) { //Unclear why 4 times. Maybe for low connectivity.
                console.error(`Can't find text for ref: ${ref} dispite reverting to default version. Throwing 'Return to Nav'`)
                throw "Return to Nav";
              } 
              console.info(`ReaderApp.loadNewText: Recursive call without versions (fallback to default version), nonExistantVersions: ${JSON.stringify(textContent.nonExistantVersions)}`);
              this.loadNewText({ ref, isLoadingVersion, numTries: numTries + 1 }).then(resolve);
              return;
            }
            // (a section whose file did not name its book or section - QA round 14: "Could not load
            //  the index of undefined", then the contents page crashed - is named from its ref)
            if (!textContent.sectionRef) { textContent.sectionRef = textContent.ref || ref; }
            // (a tab in English on a text with no English - the siddur, a tab left English: it showed
            //  only a spinner - is shown in Hebrew, as Sefaria's site does; the setting is not changed)
            if (this.props.textLanguage === 'english' && Array.isArray(textContent.content) && textContent.content.length &&
                !textContent.content.some(seg => seg && seg.text) && textContent.content.some(seg => seg && seg.he)) {
              this.setTextLanguage('hebrew', null, true);
            }
            if (!textContent.indexTitle) { textContent.indexTitle = Sefaria.textTitleForRef(textContent.sectionRef) || Sefaria.textTitleForRef(ref); }
            // (a day read as one unit - Chok LeYisrael - goes from one of its readings to the next, and ends)
            const around = this._readingNeighbours(textContent.sectionRef, textContent);
            let nextState = {
              data:              [textContent.content],
              relatedBySectionRef: {[textContent.sectionRef]: {links}},
              textTitle:         textContent.indexTitle,
              next:              around.next,
              prev:              around.prev,
              heTitle:           textContent.heTitle,
              heRef:             textContent.heSectionRef || textContent.heRef,
              sectionArray:      [textContent.sectionRef],
              sectionHeArray:    [textContent.heSectionRef || textContent.heRef], // backwards compatible because offline files are missing `heSectionRef`. we specifically want heSectionRef in case you load a segment ref with context
              loaded:            true,
              offsetRef:         !textContent.isSectionLevel ? textContent.requestedRef : null,
              offsetPlace:       null,
              // the editions chosen, so a section not in a chosen edition says so (reader/editionNotes.js)
              readingEditions:   readingEditions({sectionRef: textContent.sectionRef, selected: versions}),
            };
            if (!isLoadingVersion) {
              // also overwrite sidebar state
              nextState = {
                ...nextState,
                linksLoaded:       [false],
                connectionsMode:   null, //Reset link state
                filterIndex:       null,
                linkRecentFilters: [],
                versionFilterIndex: null,
                versionRecentFilters: [],
                linkSummary:       [],
                linkContents:      [],
                loadingLinks:      false,
                textListVisible:   false,
                dictLookup:        null,
              };
              Sefaria.links.reset();
            }
            this.setState(nextState, ()=>{
              // Load related links immediately in parallel with textToc (do not wait for TOC)
              if (!isLoadingVersion) {
                this.loadRelated(textContent.sectionRef);
              }
              // Preload Text TOC data into memory
              this.loadTextToc(textContent.indexTitle, textContent.sectionRef).then(() => {
                // dependent on versions cached from offline textToc
                this.loadTranslations(textContent.sectionRef);
                this.loadVersions(textContent.sectionRef);
                prewarmSection(textContent.sectionRef, around.next);
                // dependent on nextState and currVersionObjects
                Sefaria.history.saveHistoryItem(this.getHistoryObject);
              });
            });


            resolve();
        }).catch(error => {
          console.log(`Dealing with error: ${error}. Ref: ${ref}`);
          if (error == "Return to Nav") {
            this._handleNavError(ref, versions, isLoadingVersion, numTries, resolve);
            return;
          }
          console.error('Error caught from ReaderApp.loadNewText', error);
          // (a text that cannot be read must not leave the reader loading forever - QA round 14:
          //  a Sofer Library book just downloaded spun on "Extra book not downloaded"): try the
          //  ref above it, then say it is unavailable
          if (loadToken === this._loadToken && numTries < 4) {
            this._handleNavError(ref, versions, isLoadingVersion, numTries, resolve);
            return;
          }
          reject();
        });
      });
    });
  };

  loadTextToc = (title, sectionRef) => {
    return new Promise((resolve, reject) => {
      this.setState({textToc: null}, () => {
        Sefaria.offlineOnline.textToc(title).then(textToc => {
          this.setState({textToc}, () => {
            // at this point, both book and section level version info is available
            this.setCurrVersionObjects(sectionRef);
            resolve();
          });
        }).catch(error => {
          // no index anywhere (offline and not readable): still load the section's
          // translations and related texts rather than leaving them empty
          console.warn(`Could not load the index of ${title}`, error);
          resolve();
        });
      });
    });
  }

  removeDefaultVersions = (ref, versions) => {
    if (!versions) return versions;
    const cachedVersionList = Sefaria.api.getCachedVersions(ref);
    if (!cachedVersionList) return versions;
    const newVersions = {};
    for (let [lang, versionTitle] of Object.entries(versions)) {
      const versionObject = cachedVersionList.find(v => v.versionTitle === versionTitle && v.language === lang);
      if (!!versionObject && !versionObject.default) {
        newVersions[lang] = versionTitle;
      } // else you're switching to a default version. dont list this in `versions` so that it can be loaded offline (assuming you have it downloaded)
    }
    return newVersions;
  };

  setCurrVersionObjects = (sectionRef) => {
      const { data, sectionArray, selectedVersions } = this.state;
      const inside = insideOnScreen((data || [])[(sectionArray || []).indexOf(sectionRef)], selectedVersions);
      this.setState({ currVersionObjects: {
        en: Sefaria.getCurrVersionObjectBySection(sectionRef, 'en'),
        he: inside || Sefaria.getCurrVersionObjectBySection(sectionRef, 'he'),
      } });
  };

  loadSecondaryData = (ref) => {
    //loads secondary data every time a section is loaded
    //this data is not required for initial renderring of the section
    this.loadTranslations(ref);
    this.loadRelated(ref);
    this.loadVersions(ref);
  };
  loadTranslations = async (ref) => {
    try {
      // Careful with `hasInternet` here: it is `undefined` until NetInfo's listener first fires
      // in componentDidMount, and passing it while unset does NOT mean "offline". loadTranslations
      // declares `online=true` as a default parameter, and a default parameter applies whenever
      // the argument is `undefined` -- so an unset hasInternet reads as "online" and skips the
      // offline guard entirely. Not reachable today (NetInfo reports long before Sefaria.init
      // finishes, let alone before a section loads and prefetches its translations), but worth
      // knowing before moving this call anywhere earlier in startup.
      Sefaria.offlineOnline.loadTranslations(ref, this.state.hasInternet).then(response => {
        const sectionIndex = this._getSectionIndex(ref);
        const translations = [...this.state.translations];
        translations[sectionIndex] = response;
        this.setState({translations: translations});
      });
    } catch (error) {
      console.warn(new Error(`Translations load error: Message: ${error}`));
    }
  }
  loadRelated = (ref, isSheet) => {
    const key = `${ref}|${isSheet ? 1 : 0}`;
    if (!this._relatedLoadingByRef) { this._relatedLoadingByRef = {}; }
    if (this._relatedLoadingByRef[key]) {
      return this._relatedLoadingByRef[key];
    }
    const run = (async () => {
      let hadSuccess = false;
      for (let isOnline of [false, true]) {
        try {
          await this._loadRelatedOnlineAndOffline(ref, isSheet, isOnline);
          hadSuccess = true;
          break;
        } catch (error) {
          if (!isOnline && error === ERRORS.MISSING_OFFLINE_DATA) {
            // expected: the book's links are not downloaded, so they are read online next (not an error)
            console.log(`Related: ${ref} not downloaded, reading its links online`);
          } else {
            console.warn(new Error(`Related load error: Message: ${error}`));
          }
        }
      }
      if (!hadSuccess) {
        // make sure links get marked as error no matter what
        this.setState(prevState => {
          const curSec = isSheet ? 0 : prevState.sectionArray.findIndex(secRef => secRef === ref);
          if (curSec === -1) { return null; }
          let tempLinksLoaded = prevState.linksLoaded.slice(0);
          tempLinksLoaded[curSec] = 'error';
          const out = {linksLoaded: tempLinksLoaded};
          if (curSec === prevState.sectionIndexRef) {
            out.loadingLinks = false;
          }
          return out;
        });
      }
    })();
    this._relatedLoadingByRef[key] = run;
    return run.finally(() => {
      if (this._relatedLoadingByRef && this._relatedLoadingByRef[key] === run) {
        delete this._relatedLoadingByRef[key];
      }
    });
  };

  loadRelatedSheet = (sheet) => {
    // (Chok LeYisrael's day page is a sheet of the app's own, with no sources: going back to it crashed the
    //  app - "Cannot read property 'filter' of undefined"; its passages' connections as when it was opened)
    if (sheet && sheet.dayPage) {
      const rows = Array.isArray(this.state.data) && Array.isArray(this.state.data[0]) ? this.state.data[0] : null;
      if (rows && isDayPageRef(this.state.textReference)) {
        this._loadChokRelated(this.state.textReference, rows, this._loadToken).catch(e => console.log('Chok LeYisrael: links', e));
      }
      return;
    }
    if (!sheet || !Array.isArray(sheet.sources)) { return; }
    const sourceRefs = sheet.sources.filter(source => 'ref' in source).map(source => source.ref);
    Sefaria.util.procedural_promise_on_array(sourceRefs, async (ref, isSheet) => {
      if (!this.state.sheet || this.state.sheet.id !== sheet.id || !!this.state.menuOpen) {
        // stop loading related API for this sheet since it's no longer being viewed
        throw Sefaria.util.PROCEDURAL_PROMISE_INTERRUPT;
      }
      await this.loadRelated(ref, isSheet);
    }, [true]);
  };

  _loadRelatedOnlineAndOffline = (ref, isSheet, online=true) => {
    // isSheet is true when loading links for individual refs on a sheet
    // Ensures that links have been loaded for `ref` and stores result in `this.state.linksLoaded` array.
    // Links are not loaded yet in case you're in API mode, or you are reading a non-default version
    if (this._getSectionIndex(ref, isSheet) === -1) { console.log("could not find section ref in sectionArray", ref); return; }
    return Sefaria.offlineOnline.loadRelated(ref, online)
      .then(response => {
        // Re-locate `ref` in sectionArray because updateDataPrev may have shifted indices while links were in flight
        const curSec = this._getSectionIndex(ref, isSheet);
        if (curSec === -1 || !this.state.data || curSec >= this.state.data.length) {
          // this async call to load links is for a section that is no longer being viewed
          return;
        }
        const currSectionRef = isSheet ? this.state.sectionArray[0] : ref;
        // (the summary is worked out from the links just stored, not the ones before them: an extra
        // book's commentary, added to Sefaria's links, was missing from the panel until reopened;
        // only refresh if the currently viewed segment is in this section)
        const refreshSummary = () => {
          if (this.state.segmentIndexRef !== -1 && this.state.sectionIndexRef !== -1 &&
              (isSheet || this.state.sectionArray?.[this.state.sectionIndexRef] === currSectionRef)) {
            this.updateLinkSummary(this.state.sectionIndexRef, this.state.segmentIndexRef);
          }
        };
        this.setState(prevState => {
          const idx = isSheet ? 0 : prevState.sectionArray.findIndex(secRef => secRef === ref);
          if (idx === -1 || !prevState.data || idx >= prevState.data.length) {
            return null;
          }
          const currSection = prevState.data[idx];
          if (!currSection || currSection.length === 0) {
            // Some books start with an empty section (e.g. Berakhot 2a in
            // Sefaria's data); there is nothing to attach links to.
            return null;
          }
          const sectionRefForState = isSheet ? prevState.sectionArray[0] : ref;
          const offset = parseInt(currSection[0]['segmentNumber']) - 1;

          let relatedObj;
          if (isSheet) {
            const sheetSegIndexes = currSection.flatMap((seg, i) =>
              seg.sourceRef === ref ? [i] : []
            );
            const partialRelatedObj = Sefaria.links.makeRelatedByIndexForSheet(response, sheetSegIndexes);
            relatedObj = {...(prevState.relatedBySectionRef[sectionRefForState] || {}), ...partialRelatedObj};
          } else {
            relatedObj = Sefaria.links.postProcessRelatedResponse(response, offset, currSection.length);
          }
          Sefaria.cacheCommentatorListBySection(ref, relatedObj);
          if (!isSheet && !isLowMemoryAndroid) {
            // Optional linked-commentary prewarming can fan out to five commentaries and
            // several sections each. On low-memory Android devices, that competes with the
            // Resources panel's link data. Rashi and (for Gemara) Steinsaltz still use the
            // separate book-level prewarming in prewarmSection; selected resources still
            // load normally when opened. Tabs and saved places are unaffected.
            prewarmLinkedCommentaries(sectionRefForState, prevState.next, relatedObj);
          }

          // Update linksLoaded immutably using prevState so concurrent section loads don't clobber each other
          let newLinksLoaded = prevState.linksLoaded;
          if (!newLinksLoaded[idx]) {
            newLinksLoaded = [...newLinksLoaded];
            newLinksLoaded[idx] = true;
          }

          return {
            relatedBySectionRef: {...prevState.relatedBySectionRef, [sectionRefForState]: relatedObj},
            linksLoaded: newLinksLoaded
          };
        }, refreshSummary);
      });
  };

  _getSectionIndex = (ref, isSheet) => {
    return isSheet ? 0 : this.state.sectionArray.findIndex(secRef => secRef === ref);
  };

  loadVersions = async (ref) => {
    let versionsApiError = false;
    let versions = [];
    try {
      versions = await Sefaria.offlineOnline.loadVersions(ref);
    } catch(error) {
      versionsApiError = true;
    }
    this.setState({versions, versionsApiError});
  };

  updateData = (direction) => {
      // direction: either "next" or "prev"
      // shouldCull: bool, if True, remove either first or last section (depending on `direction`)
      if (direction === "next" && this.state.next) {
          this.updateDataNext();
      } else if (direction == "prev" && this.state.prev) {
          this.updateDataPrev();
      }
  };

  updateDataPrev = () => {
    if (this._loadingHead || !this.state.prev || this.state.sectionArray.includes(this.state.prev)) {
      return;
    }
    this._loadingHead = true;
    const loadToken = this._loadToken;
    this.setState({ loadingTextHead: true }, () => {
      Sefaria.offlineOnline.loadText(this.state.prev, true, this.state.selectedVersions, !this.state.hasInternet)
        .then(({textContent}) => {
          if (loadToken !== this._loadToken) { return; }  // switched tab/text meanwhile
          this._loadingHead = false;
          this.setState(prevState => {
            if (prevState.sectionArray.includes(textContent.sectionRef)) {
              return { loadingTextHead: false };
            }
            const updatedData = [textContent.content, ...prevState.data];
            const newSectionArray = [textContent.sectionRef, ...prevState.sectionArray];
            const newSectionHeArray = [textContent.heRef, ...prevState.sectionHeArray];
            const newLinksLoaded = [false, ...prevState.linksLoaded];
            const newTranslations = [{versions: []}, ...prevState.translations];

            return {
              data: updatedData,
              prev: this._readingNeighbours(textContent.sectionRef, textContent).prev,
              next: prevState.next,
              sectionArray: newSectionArray,
              sectionHeArray: newSectionHeArray,
              sectionIndexRef: prevState.sectionIndexRef + 1,  // needs to be shifted
              linksLoaded: newLinksLoaded,
              translations: newTranslations,
              loaded: true,
              loadingTextHead: false,
            };
          }, () => {
            this.loadTranslations(textContent.sectionRef);
            this.loadRelated(textContent.sectionRef);
            if (!this.state.versions || this.state.versions.length === 0) {
              this.loadVersions(textContent.sectionRef);
            }
            this.setCurrVersionObjects(textContent.sectionRef);
          });
        })
        .catch(error => {
          if (loadToken === this._loadToken) {
            this._loadingHead = false;
            this.setState({ loadingTextHead: false });
          }
          console.log('Error caught from ReaderApp.updateDataPrev', error);
        });
    });
  };

  updateDataNext = () => {
    if (this._loadingTail || !this.state.next || this.state.sectionArray.includes(this.state.next)) {
      return;
    }
    this._loadingTail = true;
    const loadToken = this._loadToken;
    this.setState({ loadingTextTail: true }, () => {
      Sefaria.offlineOnline.loadText(this.state.next, true, this.state.selectedVersions, !this.state.hasInternet)
          .then(({textContent}) => {
            if (loadToken !== this._loadToken) { return; }  // switched tab/text meanwhile
            this._loadingTail = false;
            this.setState(prevState => {
              if (prevState.sectionArray.includes(textContent.sectionRef)) {
                return { loadingTextTail: false };
              }
              const updatedData = [...prevState.data, textContent.content];
              const newSectionArray = [...prevState.sectionArray, textContent.sectionRef];
              const newSectionHeArray = [...prevState.sectionHeArray, textContent.heRef];
              const newLinksLoaded = [...prevState.linksLoaded, false];

              return {
                data: updatedData,
                prev: prevState.prev,
                next: this._readingNeighbours(textContent.sectionRef, textContent).next,
                sectionArray: newSectionArray,
                sectionHeArray: newSectionHeArray,
                linksLoaded: newLinksLoaded,
                loaded: true,
                loadingTextTail: false
              };
            }, () => {
              this.loadTranslations(textContent.sectionRef);
              this.loadRelated(textContent.sectionRef);
              if (!this.state.versions || this.state.versions.length === 0) {
                this.loadVersions(textContent.sectionRef);
              }
              prewarmSection(textContent.sectionRef, this.state.next);
              this.setCurrVersionObjects(textContent.sectionRef);
            });
          })
          .catch(error => {
            if (loadToken === this._loadToken) {
              this._loadingTail = false;
              this.setState({ loadingTextTail: false });
            }
            console.log('Error caught from ReaderApp.updateDataNext', error);
          });
    });
  };

  updateTitle = (ref, heRef, sectionIndexRef) => {
    if (this.state.menuOpen) { return; }  // (nor saved to the history from there)
    this.setState(prev => {
      // (the reader's place is not taken while a page is open over it: e.g. another book's contents)
      if (prev.menuOpen) { return null; }
      const next = { textReference: ref, heRef, sectionIndexRef };
      // a day read as one unit: its bar follows the reading on the screen
      const tab = findTab(prev.readerTabs, prev.readerTabs.activeTabId);
      const i = tab && isBounded(tab.schedule) ? readingIndexOf(tab.schedule, ref) : -1;
      if (i >= 0 && i !== tab.schedule.index) {
        next.readerTabs = updateTabPlace(prev.readerTabs, tab.id, { schedule: sequenceAt(tab.schedule, i) });
      }
      return next;
    }, () => {
      if (!this.state.textListVisible) {
        // otherwise saveHistoryItem is called in textListPressed
        Sefaria.history.saveHistoryItem(this.getHistoryObject, true);
      }
    });
  };

  openRefSearch = (ref, ...args) => {
    this.openRef(ref, "search", ...args);
  };

  openRefTOC = (ref, enableAliyot) => {
    this.openRef(ref, "text toc", null, false, enableAliyot);
  };

  openRefConnectionsPanel = (ref, versions, loadNewVersions=false) => {
    if (loadNewVersions && Sefaria.textTitleForRef(ref) === this.state.textTitle) {
      // choosing another translation/version of the text being read stays in this tab
      return this.openRef(ref,"text list", versions, undefined, undefined, loadNewVersions);
    }
    // a source from the panel (Gemara, a commentary's full text, ...) opens in a new tab; this tab keeps its place
    return this.openRefInNewTab(ref, versions);
  };

  // A source tapped in the connections panel: "Open here" (this tab, Back returns), "Open in new
  // tab" (as before), "Show underneath" (the source under each passage: setInlineCommentaryForBook)
  openRefHereFromPanel = (ref, versions) => this.openRef(ref, "text list", versions);

  /** The commentary whose numbers are drawn in the text (reader/noteMarks.js): the one open in the panel,
   *  else the one shown under each passage. {source, inline} */
  openNoteSource = inlineCommentary => {
    if (!getNoteNumbers() || this.state.sheet) { return { source: null, inline: false }; }
    const filter = this.state.textListVisible && this.state.connectionsMode === 'filter' && this.state.linkRecentFilters[this.state.filterIndex];
    if (filter && filter.name) {
      return { source: noteSourceOf(filter.collectiveTitle || null, filter.name, filter.heCollectiveTitle || filter.heName || null), inline: false };
    }
    if (!inlineCommentary || isConnectionKey(inlineCommentary)) { return { source: null, inline: false }; }
    return { source: noteSourceOf(inlineCommentary, null, this._inlineHeName(inlineCommentary)), inline: true };
  };

  // (an edition's notes are known by their Hebrew name: "הערות ...")
  _inlineHeName = key => {
    const section = (this.state.relatedBySectionRef || {})[this.state.sectionArray && this.state.sectionArray[this.state.sectionIndexRef]];
    for (const seg of (Array.isArray(section) ? section : [])) {
      const link = ((seg && seg.links) || []).find(l => l && linkSourceKey(l) === key);
      if (link) { return link.heCollectiveTitle || null; }
    }
    return null;
  };

  _notePassage = (section, segment, segmentRef, source) => {
    const sectionRef = this.state.sectionArray && this.state.sectionArray[section];
    const data = this.state.data && this.state.data[section];
    const related = this.state.relatedBySectionRef && this.state.relatedBySectionRef[sectionRef];
    return {
      row: data && data[segment], links: related && related[segment] && related[segment].links,
      source, offset: noteOffset(data, source, segment), passageRef: segmentRef,
    };
  };

  /** The numbers of the panel's comments, as drawn in the passage they are on: {ref: number} */
  panelNoteLabels = source => {
    if (!source) { return null; }
    const passage = this._notePassage(this.state.sectionIndexRef, this.state.segmentIndexRef, this.state.segmentRef, source);
    const had = this._noteLabels;
    const hebrew = this.props.textLanguage !== 'english';
    if (had && had.row === passage.row && had.links === passage.links && had.source === source && had.hebrew === hebrew) { return had.labels; }
    this._noteLabels = { ...passage, hebrew, labels: passageLabels({ ...passage, hebrew }) };
    return this._noteLabels.labels;
  };

  /** A number in the text tapped: the panel goes to that note (on another passage, it moves there first) */
  onNotePress = (section, segment, segmentRef, mark) => {
    const { source, inline } = this.openNoteSource(this._inlineCommentaryShown);
    if (inline || !source) { this.textSegmentPressed(section, segment, segmentRef, true); return; }
    const ref = refOfMark(this._notePassage(section, segment, segmentRef, source), mark);
    if (isOtherPassage(this.state, section, segment)) { this.textSegmentPressed(section, segment, segmentRef, true); }
    if (ref) { this.setState({ noteFocus: { ref, part: mark.note || 0, at: Date.now() } }); }
  };

  inlineKeyForRef = ref => inlineKeyForRef(this.state.relatedBySectionRef, ref, r => Sefaria.textTitleForRef(r),
    t => (Sefaria.primaryCategoryForTitle(t) === 'Commentary' && Sefaria.collectiveTitlesDict[t]
      ? Sefaria.collectiveTitlesDict[t].en : null));

  // (shown already: a second tap takes it away)
  showInlineFromPanel = ref => {
    const key = this.inlineKeyForRef(ref);
    if (!key) { return; }
    const current = effectiveInlineCommentary(this.state.inlineCommentaryPrefs, this.state.textTitle);
    this.setInlineCommentaryForBook(current === key ? null : key);
  };

  /**
   * A book of an extra source (Otzaria ...) that is not downloaded: it has no online reader
   * (its source has no server sending a chapter at a time, as Sefaria's does), so it is
   * downloaded (from the source's own server; it is converted on the phone), then opened.
   * Online, a book under OPEN_WITHOUT_ASKING_KB is just downloaded and opened, as a Sefaria book
   * is just read (owner, 2026-12-11: "Why don't our books work like sefaria and online without
   * the download?"); a bigger one, or one the reader deleted (ask), first says so and asks.
   * Returns a promise: true when the book was opened.
   */
  extraBookAlert = (title, open, {ask = false} = {}) => {
    const book = extras.extraBook(title);
    const sourceId = book?.via || book?.source;     // (via: Chok LeYisrael's book comes from Otzaria)
    const sourceName = (SOURCES.find(s => s.id === sourceId) || {}).name || sourceId || '';
    const heSourceName = (SOURCES.find(s => s.id === sourceId) || {}).heName || sourceName;
    const isHe = this.props.interfaceLanguage === 'hebrew';
    return new Promise(resolve => {
      const download = async () => {
        // (how far it is, and Cancel, over the reader while it downloads: ExtraDownloadModal)
        this.setState({extraDownload: {title, name: (isHe ? book?.heTitle : ((extras.englishTitleOf && extras.englishTitleOf(title)) || book?.title)) || title}});
        const downloading = extras.downloadBook(title);
        const unsubscribe = extras.subscribe ? extras.subscribe(() => {
          if (!extras.downloadProgress(title)) {
            this.setState(prev => (prev.extraDownload && prev.extraDownload.title === title ? {extraDownload: null} : null));
          }
        }) : () => {};
        try {
          const firstSection = await downloading;
          unsubscribe();
          this.setState({extraDownload: null});
          if (open) { await open(firstSection); }
          resolve(true);
        } catch (e) {
          this.setState({extraDownload: null});
          if (e instanceof extras.DownloadCancelledError) { resolve(false); return; }   // (the reader cancelled)
          // (what went wrong, for the log: the alert only says to check the connection - QA round 16
          //  found the Zelicha Megillat Antiochus failing with nothing in logcat)
          console.log('extras: the download of', title, 'failed:', String((e && (e.stack || e.message)) || e));
          if (e && e.name === 'LowSpaceError') {        // (storage.js: no room on the phone)
            await this._alertWithOurPage(title, strings.storage.low_space_title, strings.formatString(strings.storage.low_space_message,
              {needed: formatSize(e.needed / 1024), free: formatSize(e.free / 1024)}));
            resolve(false);
            return;
          }
          if (e instanceof extras.RestrictedBookError) {
            Alert.alert(strings.extras.not_offered_title, strings.extras.not_offered_message, [{text: strings.common.ok}]);
          } else {
            await this._alertWithOurPage(title, strings.download.download_error, strings.extras.download_failed_message);
          }
          resolve(false);
        } finally {
          unsubscribe();
        }
      };
      // (how big it is, when its source says - Chok LeYisrael - or its size is known: the Sofer
      //  Library's catalogue, fullLibrarySizes.json)
      // (Dicta's books are made from its server's pages: offline, no download is offered, and the
      //  warning says why - owner, 2026-11-12)
      if (downloadNeedsConnection(sourceId) && this.state.hasInternet === false) {
        Alert.alert(strings.extras.not_downloaded_title,
          strings.formatString(strings.extras.not_downloaded_message,
            {title: isolate((!isHe && extras.englishTitleOf && extras.englishTitleOf(title)) || book?.heTitle || title),
              source: isHe ? heSourceName : sourceName}) + `\n\n${strings.extras.needs_connection}`,
          [{text: strings.common.ok, onPress: () => resolve(false)}],
          {cancelable: true, onDismiss: () => resolve(false)});
        return;
      }
      const known = extras.approxSizeOf(title) || knownBookSize(book);
      if (!ask && !(downloadKB(known) > OPEN_WITHOUT_ASKING_KB)) { download(); return; }
      const size = bookSizeText(known);
      const sizeLine = size ? `

${strings.formatString(strings.extras.download_size, size)}` : '';
      Alert.alert(
        strings.extras.not_downloaded_title,
        strings.formatString(strings.extras.not_downloaded_message,
          {title: isolate((!isHe && extras.englishTitleOf && extras.englishTitleOf(title)) || book?.heTitle || title),
            source: isHe ? heSourceName : sourceName}) + sizeLine,
        [
          {text: strings.common.cancel, style: 'cancel', onPress: () => resolve(false)},
          {text: strings.download.download, onPress: download},
        ],
        {cancelable: true, onDismiss: () => resolve(false)},
      );
    });
  };

  /**
   * An extra book was deleted (from its contents page, or with its source turned off): its tabs
   * must not keep showing it from memory. Their saved screens are dropped, and when the reader is
   * showing it, the "download to read" warning of its source comes up (Cancel leaves the reader).
   */
  /** The downloaded extra books' links are read (offlineOnline.loadRelated gave Sefaria's alone meanwhile): add them */
  _onExtraLinksReady = () => {
    if (this.state.menuOpen || !this.state.loaded) { return; }
    if (this.state.sheet && this.state.sheet.dayPage && Array.isArray(this.state.data[0])) {
      this._loadChokRelated(this.state.textReference, this.state.data[0], this._loadToken).catch(() => {});
      return;
    }
    (this.state.sectionArray || []).forEach(secRef => { if (secRef) { this.loadRelated(secRef); } });
  };

  _onExtrasChanged = () => {
    const gone = t => !!t && extras.needsDownload(t);
    for (const tab of this.state.readerTabs.tabs) {
      if (gone(tab.title)) { delete this._tabSnapshots[tab.id]; }
    }
    const title = this.state.textTitle;
    if (this.state.menuOpen || this.state.sheet || !gone(title)) {
      if (!gone(title)) { this._deletedExtraAlerted = null; }
      return;
    }
    if (this._deletedExtraAlerted === title) { return; }
    this._deletedExtraAlerted = title;
    const ref = this.state.segmentRef || this.state.sectionArray?.[this.state.sectionIndexRef] || title;
    this.extraBookAlert(title, first => this.openRef(Sefaria.textTitleForRef(ref) === title && ref !== title ? ref : first, 'tab', undefined, false), {ask: true})
      .then(opened => {
        this._deletedExtraAlerted = null;
        if (!opened && gone(this.state.textTitle) && !this.state.menuOpen) { this.openNav(false); }
      });
  };

  /** The sefer's page in SoferBooks' own book engine, or null (extras/webReader.js) */
  _ourPage = async title => {
    if (!title) { return null; }
    const book = extras.extraBook(title);
    return ourPageOf([title, book && extras.englishTitleOf(title), book ? book.heTitle : Sefaria.index(title)?.heTitle]);
  };

  /** An alert that a sefer cannot be opened here, with our own page of it to read instead when there is one */
  _alertWithOurPage = async (title, heading, message) => {
    const page = await this._ourPage(title);
    if (!page) { Alert.alert(heading, message, [{text: strings.common.ok}]); return; }
    Alert.alert(heading, `${message}\n\n${strings.errors.prompt_open_our_page_message}`, [
      {text: strings.common.cancel, style: 'cancel'},
      {text: strings.common.open, onPress: () => this.openUri(page)},
    ]);
  };

  textUnavailableAlert = async ref => {
    const extraTitle = Sefaria.textTitleForRef(ref);
    if (extras.needsDownload(extraTitle)) {
      this.extraBookAlert(extraTitle, first => this.openRef(ref === extraTitle ? first : ref, 'navigation'));
      return;
    }
    const hidden = Sefaria.shomer?.hiddenBookForRef(ref);  // content filter
    if (hidden) {
      Alert.alert(strings.filter.hidden_title,
        strings.formatString(strings.filter.hidden_message, {title: hidden.title, reason: hidden.reason}),
        [{text: strings.common.ok}]);
      return;
    }
    // (Sefaria's site is offered only for Sefaria's own books, and ours first where it has the sefer)
    if (extras.isExtraTitle(extraTitle) || await this._ourPage(extraTitle)) {
      return this._alertWithOurPage(extraTitle, strings.errors.text_unavailable, strings.errors.text_unavailable_message);
    }
    Alert.alert(
      strings.errors.text_unavailable,
      strings.errors.prompt_open_on_web_message,
      [
        {text: strings.common.cancel, style: 'cancel'},
        {text: strings.common.open, onPress: () => {
          this.openUri(Sefaria.refToFullUrl(ref));
        }}
      ]
    );
  };

  /*
  calledFrom parameter used for analytics and for back button
  prevScrollPos parameter used for back button
  enableAliyot - true when you click on an aliya form ReaderTextTableOfContents
  */
  openRef = (ref, calledFrom, versions, addToBackStack=true, enableAliyot=false, loadNewVersions=false) => {
    if (isDayPageRef(ref)) { return this._openChokRef(ref, calledFrom, addToBackStack); }
    // Sefaria's copy of a book a preferred extra book is used instead of (a link, a saved place):
    // the preferred book, from its start (extras.redirectRef)
    ref = extras.redirectRef(ref) || ref;
    // a book of an extra source (Otzaria ...): read only once downloaded
    const extraTitle = Sefaria.textTitleForRef(ref);
    if (extras.isExtraTitle(extraTitle)) {
      if (extras.needsDownload(extraTitle)) {
        return this.extraBookAlert(extraTitle, first => this.openRef(ref === extraTitle ? first : ref,
          calledFrom, versions, addToBackStack, enableAliyot, loadNewVersions)).then(() => {});
      }
      if (ref === extraTitle && extras.firstSectionOf(extraTitle)) {
        ref = extras.firstSectionOf(extraTitle);  // (the toc names such a book by its title)
      }
    }
    if (calledFrom === 'deep link' && Date.now() < this._newTabRouteUntil) {
      this._newTabRouteUntil = 0;
      return this.openRefInNewTab(ref, versions);
    }
    if (calledFrom !== 'tab' && this._isOutsideReader()) {
      const routed = this._openRefFromOutside(ref, calledFrom, versions, addToBackStack, enableAliyot, loadNewVersions);
      if (routed) { return routed; }
    } else if (calledFrom !== 'tab' && !this.state.menuOpen) {
      // the tab being read is pinned: "Open here", a link in the text ... open a new tab, and the
      // pinned one keeps its place (owner, 2026-11-12)
      const active = findTab(this.state.readerTabs, this.state.readerTabs.activeTabId);
      const action = active && active.title === this.state.textTitle ? pinnedTabAction({pinned: active, calledFrom,
        insideReader: true, sameBook: Sefaria.textTitleForRef(ref) === this.state.textTitle, loadNewVersions}) : 'here';
      if (action === 'new-tab') { return this._openKeepingPinned(ref, versions, active.id); }
    }
    return new Promise((resolve, reject) => {
      if (enableAliyot) {
        this.setAliyot(true);
      }
      const title = Sefaria.textTitleForRef(ref);
      const overwriteVersions = calledFrom !== 'search' || calledFrom !== 'deep link' ; // if called from search or deeplink, use version specified by search (or default if none specified)
      if (!title) {
        if (ref.startsWith("Sheet")) { //TODO: Load Sheet data via sheet ref
            resolve();
            return;
        }
        this.textUnavailableAlert(ref);
        resolve();
        return;
      }
      if (!versions && overwriteVersions) {
        //pull up default versions
        const historyItem = Sefaria.history.getHistoryRefForTitle(title);
        if (!!historyItem) { versions = historyItem.versions; }
      }

      // only consider selectedVersions when opening same book (so that you can open 2 non-default versions)
      const sameBook = title === this.state.textTitle;
      const selectedVersions = (sameBook && !!this.state.selectedVersions) ? this.state.selectedVersions : {};
      const newVersions = !!versions && {
        ...selectedVersions,
        ...versions,
      };

      // make sure loaded text will show the versions you selected
      let newTextLang = this.props.textLanguage;
      if (newTextLang !== 'bilingual' && loadNewVersions) {
        // if you're in bilingual, assume you want to stay in that
        if (!!newVersions['en'] && !!newVersions['he']) { newTextLang = "bilingual"; }
        else if (!!newVersions['en']) { newTextLang = "english"; }
        else if (!!newVersions['he']){ newTextLang = "hebrew"; }
        this.setTextLanguage(newTextLang, null, true);
      }

      if (addToBackStack) {
        if (calledFrom === 'search') {
          // only pass small state variables to forward() (eg avoid passing `results`) because cloning large variables takes too long.
          let { appliedFilters, appliedFilterAggTypes, currPage, initScrollPos } = this.state.textSearchState;
          this.state.textSearchState = new SearchState({type: 'text', appliedFilters, appliedFilterAggTypes});
        }
        this.modifyHistory({ dir: "forward", state: this.state, calledFrom });
      }

      this.setState({
        loaded: false,
        textListVisible: false,
        textReference: ref,
        sheet: null,
        sheetMeta: null,
        connectionsMode: null,
      }, () => {
          this.closeMenu(); // Don't close until these values are in state, so we know if we need to load defualt text
          this.loadNewText({ ref, versions: newVersions }).then(resolve);
      });
    })
  };

  openMenu = (menu, via, pushHistory=true) => {
    if (!!menu && !this.state.menuOpen) {
      this._saveSnapshotForActiveTab();  // leaving the reader: keep this tab's exact state for when it is reopened
    }
    if (!!menu && pushHistory) {
      if (!this.state.menuOpen && !!this.state.data) {
        // text column. remove related data
        this.state.relatedBySectionRef = {};
      }
      this.modifyHistory({ dir: "forward", state: this.state });
    }
    this.setState({menuOpen: menu});
  };

  openSubMenu = (subMenu, isBack) => {
    if (isBack) {
      this.manageBackMain();
    } else {
      this.modifyHistory({ dir: "forward", state: this.state });
      this.setState({subMenuOpen: subMenu});
    }
  };

  closeMenu = () => {
      this.clearMenuState();
      this.openMenu(null);
      if (!this.state.textReference && !this.state.sheet) {
          this.openDefaultText();
      }
  };

  openNav = (pushHistory = true) => {
      this._saveSnapshotForActiveTab();
      this.clearAllSearchFilters('text');
      this.setState({
        loaded: true,
        searchQuery: "",
        navigationCategories: [],
        textSearchState: new SearchState({type: 'text'}),
        textListVisible: false,
        connectionsMode: null,
        dictLookup: null,
      });
      this.openMenu("navigation", null, pushHistory !== false);
  };

  /**
   * The app's icon tapped (DeepLinkRouter): the Home page, unless the app was left only a little while ago -
   * then where the reader was (still open: as it is; opened afresh: the tab being read). reader/launchResume.js
   */
  onAppIconLaunch = () => {
    const cold = this._coldLaunch !== false;
    this._coldLaunch = false;
    const active = getActiveTab(this.state.readerTabs);
    const action = launchAction({ lastActiveAt: this._lastActiveAt || 0, cold, hasTab: !!active });
    if (action === 'stay') { return; }
    if (action === 'tab') { this.switchToTab(active.id); return; }
    this.openNav(false);
  };

  openUri = uri => {
    // (only web pages: a link in a book's text never opens another app - the security review, 2026-12-06)
    if (typeof uri === 'string' && !/^[a-z][a-z0-9+.-]*:/i.test(uri.trim())) { uri = `https://${uri.trim().replace(/^\/\//, '')}`; }   // (a site written without https://)
    if (!isWebUrl(uri)) { return; }
    uri = encodeURI(uri);
    InAppBrowser.open(uri, {
      android: {
        toolbarColor: Sefaria.palette.colors.system,
        showTitle: true,
        addDefaultShareMenu: true,
      },
      ios: {
        preferredBarTintColor: Sefaria.palette.colors.system,
        preferredControlTintColor: Sefaria.palette.colors.system,
      }
    }).catch(error => { this.openInDefaultBrowser(uri); });
  };

  openInDefaultBrowser = uri => {
    if (!isWebUrl(uri)) { return; }
    Linking.openURL(uri).catch(error => {
      Alert.alert(
        "Failed to open URL",
        `Failed to open ${uri}. If your browser is updating, wait for it to finish and try again. Otherwise, your device might not have a browser installed. For help, visit soferbooks.com.`,
        [
          {text: strings.common.ok}
        ]
      );
    });
  }

  setNavigationCategories = (categories) => {
    if (categories.length) {
      this.modifyHistory({ dir: "forward", state: this.state, calledFrom: "toc" });
    } else {
      // you're navigating home, make sure to delete previous toc entries in the backStack
      this.modifyHistory({ dir: "back", calledFrom: "toc" });
    }
    this.setState({navigationCategories: categories});
  };

  setInitSearchScrollPos = (type, initScrollPos) => {
    const searchState = this._getSearchState(type);
    const searchStateName = this._getSearchStateName(type);
    this.setState({
      [searchStateName]:
        searchState.update({
          initScrollPos,
        })
    });
  };

  setHighlightedWord = (wordID, segmentRef) => {
    this.setState({ highlightedWordID: wordID, highlightedWordSegmentRef: segmentRef });
  };

  openTextTocDirectly = (title) => {
    title = extras.redirectRef(title) || title;  // (Sefaria's copy of a preferred extra book: ours)

    // used to open text toc witout going throught the reader
    if (extras.needsDownload(title)) {
      this.extraBookAlert(title, () => this.openTextTocDirectly(title));
      return;
    }
    if (!Sefaria.booksDict[title]) {
      this.textUnavailableAlert(title);
      return;
    }
    this._tocFromReader = false;  // choosing a chapter here opens the book in a tab, not in the current one
    this._loadToken++;  // a text still loading for the reader must not take the title back
    // The menu opens first, in the same update as the new title: Back returns to the reader as it
    // was, and the reader is never shown with the reset place - its TextColumn would put its own
    // section back as textReference, shown under the new book's title on this page (QA round 9:
    // Tosafot's "שבת ב׳ א:א׳" on a Wikisource book's contents just after downloading it).
    this.openMenu("text toc");
    this.loadTextToc(title);
    this.setState({
      textTitle: title,
      textReference: '',
      heRef: '',
    });
  };

  openTextToc = () => {
      this._tocFromReader = !this.state.menuOpen;
      this.openMenu("text toc");
  };

  openSearch = (type, query) => {
    this.onQueryChange(type, query,true,false,true);
    this.openMenu("search");
  };

  openAutocomplete = () => {
    this.openMenu("autocomplete");
  }

  clearMenuState = () => {
      this.setState({
          navigationCategories: [],
      });
  };

  openDefaultText = () => {
      this.openRef("Genesis 1");
  };

  setConnectionsMode = (cat) => {
    this.setState({ connectionsMode: cat });
  };

  openFilter = (filter, type) => {
      // type is either "link" or "version"
      let recentFilters, staleRecentFilters;
      switch (type) {
        case "link":
          recentFilters = this.state.linkRecentFilters;
          staleRecentFilters = this.state.linkStaleRecentFilters;
          break;
        case "version":
          recentFilters = this.state.versionRecentFilters;
          staleRecentFilters = this.state.versionStaleRecentFilters;
      }
      // copy before editing: the assignments above point at the arrays held in
      // state, so mutating them directly would be mutating state in place
      recentFilters = [...recentFilters];
      staleRecentFilters = [...staleRecentFilters];

      let filterIndex = null;
      //check if filter is already in recentFilters
      for (let i = 0; i < recentFilters.length; i++) {
          let tempFilter = recentFilters[i];
          if (tempFilter.equals(filter)) {
            filterIndex = i;
            if (staleRecentFilters[i]) {
              recentFilters[i] = filter;
              staleRecentFilters[i] = false;
            }
            break;
          }
      }

      //if it's not in recentFilters, add it
      if (filterIndex == null) {
          recentFilters.unshift(filter);
          if (recentFilters.length > 5)
            recentFilters.pop();
          filterIndex = 0;
      }

      let newState;
      switch (type) {
        case "link":
          const linkContents = filter.refList.map(ref=>null);
          Sefaria.links.reset();
          newState = {
            connectionsMode: "filter",
            filterIndex: filterIndex,
            linkRecentFilters: recentFilters,
            linkStaleRecentFilters: staleRecentFilters,
            linkContents: linkContents,
          };
          break;
        case "version":
          const versionContents = [null]; //hard-coded to one segment for now
          newState = {
            connectionsMode: "version open",
            versionFilterIndex: filterIndex,
            versionRecentFilters: recentFilters,
            versionStaleRecentFilters: staleRecentFilters,
            versionContents: versionContents,
          }
          break;
      }

      this.setState(newState);
  };

  closeLinkCat = () => {
    this.setState({connectionsMode: null, highlightedWordID: null, highlightedWordSegmentRef: null});
  };

  updateLinkSummary = (section, segment) => {
    const menuLanguage = Sefaria.util.get_menu_language(this.props.interfaceLanguage, this.props.textLanguage);
    try {
      const sectionRef = (this.state.sectionArray && this.state.sectionArray[section]) || this.state.textReference;
      const links = this.state.relatedBySectionRef[sectionRef][segment]?.links;
      const linkSummary = Sefaria.links.linkSummary(sectionRef, links, menuLanguage);
      this.setState({linkSummary, loadingLinks: false});
      this.updateLinkCat(null, linkSummary); // Set up `linkContents` in their initial state as an array of nulls
    } catch (error) {
      console.warn(new Error(`Link summary error: Message: ${error}`));
      this.setState({linkSummary: [], loadingLinks: false});
      this.updateLinkCat(null, []); // Set up `linkContents` in their initial state as an array of nulls
    }
  };
  updateLinkCat = (filterIndex, linkSummary) => {
      //search for the current filter in the the links object
      if (this.state.filterIndex === filterIndex) return;
      if (this.state.filterIndex == null) return;
      if (linkSummary == null) linkSummary = this.state.linkSummary;
      if (filterIndex == null) filterIndex = this.state.filterIndex;
      const { name, heName, category, collectiveTitle, heCollectiveTitle } = this.state.linkRecentFilters[filterIndex];
      const { refList: nextRefList, heRefList: nextHeRefList, isCategoryFilter } = refsForFilter(linkSummary, name, category);
      if (!isCategoryFilter && nextRefList.length > 0 && Sefaria.textTitleForRef) {
        const commTitle = Sefaria.textTitleForRef(nextRefList[0]);
        const curSection = (this.state.sectionArray && this.state.sectionArray[this.state.sectionIndexRef]) || this.state.textReference;
        if (commTitle && curSection) {
          prewarmCommentary(commTitle, curSection, this.state.next);
        }
      }
      const nextFilter = new LinkFilter(name, heName, collectiveTitle, heCollectiveTitle, nextRefList, nextHeRefList, category);

      // The same sources, all already loaded (e.g. the panel's links arriving again after Back
      // restored it): keep their texts rather than emptying the list to "Loading..."
      const prevFilter = this.state.linkRecentFilters[filterIndex];
      if (keepLoadedLinkContents(prevFilter, nextFilter, this.state.linkContents)) {
        this.setState(prevState => {
          const newLinkRecentFilters = [...prevState.linkRecentFilters];
          newLinkRecentFilters[filterIndex] = nextFilter;
          return { filterIndex, linkRecentFilters: newLinkRecentFilters };
        });
        return;
      }
      Sefaria.links.reset();
      this.setState(prevState => {
        const newLinkRecentFilters = [...prevState.linkRecentFilters];
        newLinkRecentFilters[filterIndex] = nextFilter;
        const linkContents = nextFilter.refList.map((ref)=>null);

        return {
          filterIndex,
          linkRecentFilters: newLinkRecentFilters,
          linkContents,
        };
      });
  };

  loadLinkContent = (ref, pos) => {
    // Loads link content for `ref` then inserts it into `this.state.linkContents[pos]`
    let isLinkCurrent = function(ref, pos) {
      // check that we haven't loaded a different link set in the mean time
      if (typeof this.state.linkRecentFilters[this.state.filterIndex] === "undefined") { return false;}
      const refList = this.state.linkRecentFilters[this.state.filterIndex].refList;
      if (pos > refList.length) { return false; }
      return (refList[pos] === ref);
    }.bind(this);
    let resolve = (data) => {
      if (isLinkCurrent(ref, pos)) {
          this.onLinkLoad(pos, data);
      }
    };
    let reject = (error) => {
      if (error != 'inQueue') {
        if (isLinkCurrent(ref, pos)) {
            this.onLinkLoad(pos, {error: true, en: "", he: "", sectionRef: ""});
        }
      }
    };

    let resolveClosure = function(ref, pos, data) {
      resolve(data);
    }.bind(this, ref, pos);

    let rejectClosure = function(ref, pos, data) {
      reject(data);
    }.bind(this, ref, pos);

    Sefaria.links.loadLinkData(ref, pos, resolveClosure, rejectClosure).then(resolveClosure).catch(rejectClosure);
  };

  onLinkLoad = (pos, data) => {
    // truncate data if it's crazy long (e.g. Smag)
    const cutoffLen = 3500;
    if (data.en.length > cutoffLen || data.he.length > cutoffLen) {
      // (its "Tap to read more" tapped: the whole comment shown in its place - owner, 2026-12-18: "when the app
      //  says Press here in a long commentary, it should actually open there")
      const full = { ...data };
      data.readMore = () => this.setState(prevState => {
        if (prevState.linkContents[pos] !== data) { return null; }
        const newLinkContents = [...prevState.linkContents];
        newLinkContents[pos] = full;
        return { linkContents: newLinkContents };
      });
    }
    if (data.en.length > cutoffLen) {
      let spaceInd = data.en.indexOf(' ', cutoffLen);
      if (spaceInd === -1) { spaceInd = cutoffLen; }
      data.en = data.en.slice(0, spaceInd) + `... <b>${strings.getString('connections.tap_to_read_more', 'en')}</b>`;
    }
    if (data.he.length > cutoffLen) {
      let spaceInd = data.he.indexOf(' ', cutoffLen);
      if (spaceInd === -1) { spaceInd = cutoffLen; }
      data.he = data.he.slice(0, spaceInd) + `... <b>${strings.getString('connections.tap_to_read_more', 'he')}</b>`;
    }
    
    this.setState(prevState => {
      const newLinkContents = [...prevState.linkContents];
      newLinkContents[pos] = data;
      return { linkContents: newLinkContents };
    });
  };

  updateVersionCat = (filterIndex, segmentRef) => {
    if (this.state.versionFilterIndex === filterIndex) return;
    if (!filterIndex && filterIndex !== 0) {
      if (this.state.versionFilterIndex == null) return;
      filterIndex = this.state.versionFilterIndex;
    }
    if (!segmentRef) { segmentRef = this.state.segmentRef; }
    
    this.setState(prevState => {
      const newVersionRecentFilters = [...prevState.versionRecentFilters];
      const prevFilter = newVersionRecentFilters[filterIndex];
      // build a new VersionFilter rather than spreading `prevFilter` into an object
      // literal, which would drop the class methods (listKey(), toString(), equals())
      newVersionRecentFilters[filterIndex] = new VersionFilter(
        prevFilter.versionTitle,
        prevFilter.versionTitleInHebrew,
        prevFilter.versionLanguage,
        segmentRef
      );
      const versionContents = [null];

      return {
        versionFilterIndex: filterIndex,
        versionRecentFilters: newVersionRecentFilters,
        versionContents,
      };
    });
  };

  loadVersionContent = (ref, pos, versionTitle, versionLanguage) => {
    Sefaria.offlineOnline.loadText(ref, false, {[versionLanguage]: versionTitle }, false).then(({result}) => {
      // only want to show versionLanguage in results
      const removeLang = versionLanguage === "he" ? "en" : "he";
      result[removeLang] = "";
      
      this.setState(prevState => {
        const newVersionContents = [...prevState.versionContents];
        newVersionContents[pos] = result;
        return { versionContents: newVersionContents };
      });
    });
  };

  clearOffsetRef = () => {
    /* used after TextList has used the offsetRef to render initially*/
    this.setState({offsetRef:null});
  };

  _getReaderBodyRef = ref => { this._readerBodyRef = ref; };

  _measureReaderBody = () => {
    // page position and height of the area shared by the text and the connections panel
    this._readerBodyRef && this._readerBodyRef.measure && this._readerBodyRef.measure((x, y, width, height, pageX, pageY) => {
      if (height > 0) { this._readerBodyLayout = { top: pageY, height }; }
    });
  };

  _panelFlexForTouch = (pageY, grabOffset = 0) => {
    const layout = this._readerBodyLayout || { top: 75, height: ViewPort.height - 75 };
    return panelFlexForTouch(pageY, layout.top, layout.height, grabOffset);
  };

  onTextListDragStart = (evt) => {
    this._measureReaderBody();
    const flex = this._panelFlexForTouch(evt.nativeEvent.pageY);
    // Save an offset which represent how high inside the header the click started
    this._textListDragOffset = this.state.textListFlex - flex;
    return !this.state.textListAnimating;
  };

  onTextListDragMove = (evt) => {
    if (this.state.textListAnimating) return;
    this.setState({ textListFlex: this._panelFlexForTouch(evt.nativeEvent.pageY, this._textListDragOffset) });
  };

  onTextListAnimateFinish = () => {
    this._panelAnimationStartedAt = null;
    const { textListFlex } = this.state;
    const tempState = { textListAnimating: false };
    if (textListFlex < 0.001) {
      tempState.textListFlex = 0.0001;
      tempState.textListVisible = false;
    }
    this.setState(tempState);
  };

  animateTextList = (fromValue, toValue, duration) => {
    this._panelAnimationStartedAt = Date.now();
    this.setState({ textListAnimating: true, textListFlex: fromValue}, () => {
      const CustomLayoutLinear = {
        duration,
        create: {
          type: LayoutAnimation.Types.linear,
          property: LayoutAnimation.Properties.opacity,
        },
        update: {
          type: LayoutAnimation.Types.linear,
        }
      }
      const isIOS = Platform.OS === 'ios';
      LayoutAnimation.configureNext(CustomLayoutLinear, isIOS ? this.onTextListAnimateFinish : undefined);
      this.setState({ textListFlex: toValue });
      if (!isIOS) {
        setTimeout(this.onTextListAnimateFinish, duration + 100);
      }
    })
  };

  onTextListDragEnd = evt => {
    if (this.state.textListAnimating) return;
    const pageY = evt && evt.nativeEvent && evt.nativeEvent.pageY;
    const flex = typeof pageY === 'number' ? this._panelFlexForTouch(pageY, this._textListDragOffset || 0) : this.state.textListFlex;
    const action = panelReleaseAction(flex);
    if (action === 'full') {
      this.animateTextList(flex, 0.9999, 200);
    } else if (action === 'close') {
      this.animateTextList(flex, 0.0001, 200);
    } else {
      // remembered (also across restarts) as the height the panel opens at
      this.setState({ textListFlexPreference: flex });
      savePanelFlexPreference(flex);
    }
  };
  _getSearchStateName = type => ( `${type}SearchState` );
  _getSearchState = type => ( this.state[this._getSearchStateName(type)] );
  _getTranslationForSegment(section, segment) {
    // (a section's translations may have no list - offline, or not loaded: Hadar Zekenim crashed on
    //  scrolling with the tablet offline, 2026-11-22)
    const translations = Sefaria.util.clone(this.state.translations[section]) || {versions: []};
    if (!Array.isArray(translations.versions)) { translations.versions = []; }
    translations.versions.forEach((version) => {
      version.text = Array.isArray(version.text) ? version.text[segment] : version.text;
    });
    return translations;
  }
  convertSearchHit = (searchType, hit, field) => {
    const source = hit._source;
    const duplicates = hit.duplicates || [];
    return ({
        title: searchType === "sheet" ? source.title : source.ref,
        heTitle: searchType === "sheet" ? source.title : source.heRef,
        text: hit.highlight[field].join(" ... "),
        id: hit._id,
        duplicates: duplicates.map(subhit => this.convertSearchHit(searchType, subhit, field)),
        textType: hit._id.includes("[he]") ? "hebrew" : "english",
        version: source.version,
        metadata: searchType === "sheet" ? {
          ownerImageUrl: source.owner_image,
          ownerName: source.owner_name,
          views: source.views,
          tags: source.tags,
        } : null
    });
  };
  _updateAggregations = (data, type) => {
    let availableFilters = [];
    let registry = {};
    let orphans = [];
    const { appliedFilters, appliedFilterAggTypes } = this._getSearchState(type);
    const { aggregation_field_array, build_and_apply_filters } = SearchState.metadataByType[type];
    for (let aggregation of aggregation_field_array) {
      if (!!data.aggregations[aggregation]) {
        const { buckets } = data.aggregations[aggregation];
        const { availableFilters: tempAvailable, registry: tempRegistry, orphans: tempOrphans } = Sefaria.search[build_and_apply_filters](buckets, appliedFilters, appliedFilterAggTypes, aggregation, Sefaria);
        availableFilters.push(...tempAvailable);  // array concat
        registry = {...registry, ...tempRegistry};
        orphans.push(...tempOrphans);
        this.setAvailableSearchFilters(type, availableFilters, orphans);
      }
    }
  }
  onQueryChange = (type, query, resetQuery, fromBackButton, getFilters) => {
    // getFilters should be true if the query has changed or the exactType has changed
    const searchState = this._getSearchState(type);
    const searchStateName = this._getSearchStateName(type);
    const { field, fieldExact, sortType, filtersValid, appliedFilters, appliedFilterAggTypes } = searchState;
    const { aggregation_field_array, build_and_apply_filters } = SearchState.metadataByType[type];
    let newSearchPage = 0;
    let start = 0;
    let size = 20;
    if (resetQuery && !fromBackButton) {
      this.setInitSearchScrollPos(type, 0);
      Sefaria.saveRecentQuery(query, "query");
    }
    if (!resetQuery) {
      newSearchPage = searchState.currPage + 1;
      start = 20 * newSearchPage;
    }
    if (fromBackButton) {
      size = 20 * (searchState.currPage + 1);
      newSearchPage = size/20;
    }

    const justUnapplied = false; //TODO: placeholder
    const getAggregationsToUpdate = () => aggregation_field_array.filter( a => justUnapplied || a !== 'this.lastAppliedAggType[type]');
    const aggregationsToUpdate = ((filtersValid && aggregation_field_array.length === 1) || fromBackButton) ? [] : getAggregationsToUpdate(); //TODO: placeholder
    let queryProps = {
      query,
      size,
      start,
      type,
      field,
      exact: fieldExact === field,
      applied_filters: appliedFilters,
      appliedFilterAggTypes,
      aggregationsToUpdate,
      sort_type: sortType,
    };
    this.setState({
      searchQuery:query,
      [searchStateName]: searchState.update({
        currPage: newSearchPage,
        isLoading: true,
        filtersValid: !getFilters,
      }),
    }, () => {
      // for some reason `searchState` pointed to out of date object here so reset it
      const searchState = this._getSearchState(type);
      const searchStateName = this._getSearchStateName(type);
      Sefaria.search.execute_query(queryProps)
      .then(data => {
        const newResultsArray = (
            type === "sheet" ?
                data.hits.hits :
                Sefaria.search.process_text_hits(data.hits.hits)).map(hit => this.convertSearchHit(type, hit, field)
        );
        const results = resetQuery ? newResultsArray :
          searchState.results.concat(newResultsArray);
        let numResults = data.hits.total;
        this.setState({
          [searchStateName]: searchState.update({
            isLoadingTail: false,
            isLoading: false,
            results,
            numResults,
          }),
        }, () => {
          if (data.aggregations) {
            this._updateAggregations(data, type);
          } else if (getFilters) {
            [queryProps.appliedFilterAggTypes, queryProps.applied_filters, queryProps.aggregationsToUpdate] = [[], [], getAggregationsToUpdate()];
            Sefaria.search.execute_query(queryProps).then(data => {
              this._updateAggregations(data, type);
            })
          }
        });
      })
      .catch((error) => {
        //TODO: add hasError boolean to state
        console.log(error);
        this.setState({
          [searchStateName]: searchState.update({
            isLoadingTail: false,
            isLoading: false,
            filtersValid: false,
            results: [],
            numResults: 0,
            initScrollPos: 0,
          }),
        });
      });
    });
  };

  setLoadQueryTail = (type, isLoading) => {
    const searchState = this._getSearchState(type);
    const searchStateName = this._getSearchStateName(type);
    this.setState({
      [searchStateName]:
        searchState.update({
          isLoading,
        }),
    });
    if (isLoading) {
      this.onQueryChange(type, this.state.searchQuery, false);
    }
  };

  setIsNewSearch = (isNewSearch) => {
    this.setState({isNewSearch: isNewSearch});
  };

  setAvailableSearchFilters = (type, availableFilters, orphanFilters) => {
    const searchState = this._getSearchState(type);
    const searchStateName = this._getSearchStateName(type);
    this.setState({
      [searchStateName]:
        searchState.update({
          availableFilters,
          orphanFilters,
          filtersValid: true,
          //aggregationsToUpdate, TODO: placeholder
        })
    });
  };

  toggleSearchFilter = (type, filterNode) => {
    if (!filterNode) {
      return;
    }
    if (filterNode.isUnselected()) {
      filterNode.setSelected(true);
    } else {
      filterNode.setUnselected(true);
    }
    this.reapplySearchFilters(type);
  };

  clearAllSearchFilters = type => {
    const searchState = this._getSearchState(type);
    for (let filterNode of searchState.availableFilters) {
      filterNode.setUnselected(true);
    }
    this.reapplySearchFilters(type);
  };

  reapplySearchFilters = type => {
    const searchState = this._getSearchState(type);
    const searchStateName = this._getSearchStateName(type);
    this.setState({
      [searchStateName]: searchState.update(
        Sefaria.search.getAppliedSearchFilters(searchState.availableFilters)
      )
    });
  }

  setSearchOptions = (type, sortType, field, cb) => {
    const searchState = this._getSearchState(type);
    const searchStateName = this._getSearchStateName(type);
    const metaState = SearchState.metadataByType[type];
    if (!field) { field = metaState.field; }
    const filtersValid = field === searchState.field;
    this.setState({
      [searchStateName]: searchState.update({
        sortType,
        field,
        filtersValid,
      })
    }, cb);
  };

  onChangeSearchQuery = query => {
    this.setState({searchQuery: query});
  }

  setDictionaryLookup = ({ dictLookup }) => {
    this.setState({ dictLookup });
    this.setConnectionsMode('dictionary');
  }

  /**
   * The measures written in the passage the panel is open on (its Hebrew), for the panel's
   * Measurements and the card above the dictionary (shiurim/shiurim.js). Worked out once per passage.
   */
  _measurementsOnScreen = () => {
    const { sectionIndexRef, segmentIndexRef, data, segmentRef } = this.state;
    if (this._measuresFor && this._measuresFor.ref === segmentRef && this._measuresFor.data === data) { return this._measuresFor.found; }
    let found = [];
    try {
      const seg = data && data[sectionIndexRef] && data[sectionIndexRef][segmentIndexRef];
      if (seg && !this.state.sheet) { found = findMeasures(typeof seg.he === 'string' ? seg.he : ''); }
    } catch (e) { found = []; }
    this._measuresFor = { ref: segmentRef, data, found };
    return found;
  };

  /** The shiurim converter, on a measure when one is given (from the text, Search, Settings, home) */
  openShiurim = (id, amount) => {
    this.setState({ shiurimStart: id ? { id, amount: amount || 1 } : null });
    this.openMenu('shiurim');
  };

  /** An author's page: his life and his books (from the search box, owner 2026-12-09) */
  openAuthor = key => {
    this.setState({ authorKey: key });
    this.openMenu('author');
  };

  getDisplayedText = (withUrl, sectionIndex, segmentIndex, segmentRef) => {
    // need to be careful because sectionIndex and segmentIndex can be 0
    if (typeof sectionIndex == 'undefined') { sectionIndex = this.state.sectionIndexRef; }
    if (typeof segmentIndex == 'undefined') { segmentIndex = this.state.segmentIndexRef; }
    if (typeof segmentRef == 'undefined')   { segmentRef = this.state.segmentRef; }
    const {text, he} = this.state.data[sectionIndex][segmentIndex];
    const enText = Sefaria.util.htmlToTextCanonical(typeof text === "string" ? text : "") || "";
    const heText = Sefaria.util.applyVocalizationSettings(Sefaria.util.htmlToTextCanonical(typeof he === "string" ? he : ""), this.props.vocalization) || "";
    const isHeb = this.props.textLanguage !== "english";
    const isEng = this.props.textLanguage !== "hebrew";
    const fullText = (heText && isHeb ? heText + (enText && isEng ? "\n" : "") : "") + ((enText && isEng) ? enText : "");
    if (withUrl) {
      return `${fullText}\n\n${Sefaria.refToFullUrl(segmentRef)}`;
    }
    return fullText;
  }

  reportError = () => {
    this.reportErrorFor({
      ref: this.state.segmentRef,
      text: this.getDisplayedText(false),
      version: versionOnScreen(this.state.currVersionObjects, this.props.textLanguage),
    });
  };

  /**
   * "Report an error" on a commentary - tapped in the connections panel, or shown under the passage
   * (owner, 2026-11-27: "a button when clicking on the commentary to report error on commentary ...
   * also when someone has commentary showing inline"): its own ref and text, to its own library.
   */
  reportCommentaryError = (ref, text) => {
    const title = Sefaria.textTitleForRef(ref);
    const section = ref && ref.includes(':') ? ref.slice(0, ref.lastIndexOf(':')) : ref;
    const book = title ? extras.extraBook(title) : null;
    const version = Sefaria.getCurrVersionObjectBySection(section, 'he')
      || Sefaria.getCurrVersionObjectBySection(section, 'en')
      || (book && book.source ? { librarySource: book.source } : null);
    this.reportErrorFor({ ref, text, version });
  };

  reportErrorFor = ({ ref, text, version }) => {
    // Sent to the corrections address of the library the text came from (reportError.js)
    const { to, subject, body } = correctionEmail({
      ref,
      text,
      url: Sefaria.refToFullUrl(ref),
      version,
      platform: Platform.OS,
    });
    this.sendReport({ to, subject, body });
  };

  /** "Report Error in Markup": the Gemara's labels on the passage selected (reader/gemaraLabels.js) */
  reportMarkupError = () => {
    const { segmentRef, sectionIndexRef, segmentIndexRef, data } = this.state;
    const he = data?.[sectionIndexRef]?.[segmentIndexRef]?.he;
    this.sendReport(markupErrorEmail({ ref: segmentRef, labels: labelsReport(he, segmentRef), platform: Platform.OS }));
  };

  sendReport = ({ to, subject, body }) => {
    // (owner, 2026-11-22: "Report error button not working" - a phone that said it had nothing to
    //  open a mailto: link with, or a link too long for it, did nothing at all: the report is then
    //  offered to share or copy, with the address to send it to)
    const offer = () => Alert.alert(strings.connections.report_error,
      strings.formatString(strings.connections.report_error_no_email, {email: to}), [
        {text: strings.common.share, onPress: () => Share.share({message: [to, body].join('\n\n'), title: subject}).catch(() => {})},
        {text: strings.common.copy, onPress: () => { Clipboard.setString([to, subject, body].join('\n\n')); this.showToast(strings.common.copied_to_clipboard); }},
        {text: strings.common.cancel, style: 'cancel'},
      ]);
    Sefaria.util.openComposedEmail(to, subject, body).catch(offer);
  };

  copyCurrentSegment = (sectionIndex, segmentIndex, segmentRef) => {
    Clipboard.setString(this.getDisplayedText(false, sectionIndex, segmentIndex, segmentRef));
    this.showToast(strings.common.copied_to_clipboard);
  }

  shareCurrentSegment = (sectionIndex, segmentIndex, segmentRef) => {
    segmentRef = segmentRef || this.state.segmentRef;
    Share.share({
      message: this.getDisplayedText(Platform.OS === 'android', sectionIndex, segmentIndex, segmentRef),  // android for some reason doesn't share text with a url attached at the bottom
      title: segmentRef,
      url: Sefaria.refToFullUrl(segmentRef)
    });
  }

  viewOnSite = () => {
    const uri = this.state.sheet ? Sefaria.sheetIdToUrl(this.state.sheet.id) : Sefaria.refToFullUrl(this.state.segmentRef);
    this.openUri(uri);
  }

  setFooterTab = tab => {
    const alreadyOnTab = tab === this.state.footerTab;
    this.tabHistory.saveCurrentState({ tab: this.state.footerTab, state: this.state });
    const newState = this.tabHistory.getCurrentState({ tab });
    if (!newState || alreadyOnTab) {
      this._openTabForFirstTime(tab);
      if (alreadyOnTab) {
        this.tabHistory.clear({ tab });
      }
    } else {
      this._applyPreviousState(newState);
    }
    this.setState({footerTab: tab});
  };

  _openTabForFirstTime = tab => {
    const newMenu = TabMetadata.menuByName(tab);
    const specialCases = {navigation: this.openNav};
    if (specialCases.hasOwnProperty(newMenu)) {
      specialCases[newMenu](false);
    } else {
      this.openMenu(newMenu, null, false);
    }
  };

  _getReaderDisplayOptionsMenuRef = ref => {
    this._readerDisplayOptionsMenuRef = ref;
  };

  _getDeepLinkRouterRef = ref => {
    this._deepLinkRouterRef = ref;
  };

  _onStartShouldSetResponderCapture = () => {
    if (this.state.ReaderDisplayOptionsMenuVisible === true) {
       this.toggleReaderDisplayOptionsMenu();
       return true;
    }
  };

  shouldShowFooter = menuOpen => {
    const menuBlacklist = [null, 'text toc'];
    return menuBlacklist.indexOf(menuOpen) === -1;
  };

  /* ======================= Reader tabs ======================= */

  _isOutsideReader = () => !!this.state.menuOpen && !(this.state.menuOpen === 'text toc' && this._tocFromReader);

  /** Keep the in-memory reader state of the active tab (see TAB_SNAPSHOT_KEYS). */
  _saveSnapshotForActiveTab = () => {
    const id = this.state.readerTabs.activeTabId;
    if (!id || this.state.menuOpen || !this.state.loaded || !this.state.data || this.state.sheet) { return; }
    const tab = findTab(this.state.readerTabs, id);
    if (!tab || tab.title !== this.state.textTitle) { return; }
    const snapshot = {};
    for (const k of TAB_SNAPSHOT_KEYS) { snapshot[k] = this.state[k]; }
    snapshot.scrollPlace = this._currentScrollPlace();  // where the passage was on screen
    this._tabSnapshots[id] = snapshot;
  };

  _getTextColumnRef = ref => { this._textColumnRef = ref; };

  /** {ref, inset} of the reader's passage on screen (TextColumn.getScrollPlace), or null. */
  _currentScrollPlace = () => {
    const column = this._textColumnRef;
    if (this.state.menuOpen || !column || !column.getScrollPlace) { return null; }
    try {
      const place = column.getScrollPlace();
      return place && place.ref === this.state.segmentRef ? place : null;
    } catch (e) {
      return null;
    }
  };

  /** Drop in-memory state of tabs that were closed or archived (archived tabs keep only book + place). */
  _pruneSnapshots = readerTabs => {
    const open = new Set(readerTabs.tabs.map(t => t.id));
    for (const id of Object.keys(this._tabSnapshots)) {
      if (!open.has(id)) { delete this._tabSnapshots[id]; }
    }
  };

  /** Where the reader is now, in the shape stored on a tab. */
  _currentTabPlace = () => {
    const s = this.state;
    if (!s.textTitle || !s.sectionArray || !s.sectionArray.length) { return null; }
    const sectionRef = s.sectionArray[s.sectionIndexRef] || s.textReference;
    if (!sectionRef) { return null; }
    const inThisBook = r => !!r && Sefaria.textTitleForRef(r) === s.textTitle;
    let segmentRef = null;
    if (s.segmentIndexRef !== -1 && inThisBook(s.segmentRef)) {
      segmentRef = s.segmentRef;  // top segment on screen (or the one the panel is open on)
    } else if (inThisBook(s.offsetRef)) {
      segmentRef = s.offsetRef;   // segment the text was opened at, before any scrolling
    }
    return {
      title: s.textTitle,
      heTitle: s.heTitle || null,
      ref: sectionRef,
      heRef: (s.sectionHeArray && s.sectionHeArray[s.sectionIndexRef]) || s.heRef || null,
      segmentRef,
      versions: this.removeDefaultVersions(sectionRef, s.selectedVersions) || null,
      textLanguage: this.props.textLanguage,
      textListVisible: !!s.textListVisible,
      connectionsMode: s.connectionsMode || null,
    };
  };

  /** Record the reader's place on the active tab (opening a tab first if the reader shows a text without one). */
  _syncActiveTabPlace = () => {
    const place = this._currentTabPlace();
    if (!place) { return; }
    const readerTabs = this.state.readerTabs;
    const next = readerTabs.activeTabId ? updateTabPlace(readerTabs, readerTabs.activeTabId, place) : openTab(readerTabs, place);
    if (next !== readerTabs) {
      this._pruneSnapshots(next);
      this.setState({ readerTabs: next });
    }
  };

  /**
   * Show tab `id` in the reader. With `target` ({ref, versions, loadNewVersions}) the tab is
   * navigated there; otherwise it reopens exactly where it was.
   * opts.keepHistory: keep the back stack (used when coming from a page such as home);
   * opts.baseTabs: tabs state to start from (e.g. after closing a tab); opts.skipSnapshot.
   */
  switchToTab = (id, target = null, { keepHistory = false, baseTabs = null, skipSnapshot = false } = {}) => {
    const base = baseTabs || this.state.readerTabs;
    const tab = findTab(base, id);
    if (!tab) { return Promise.resolve(); }
    const inReader = !this.state.menuOpen;
    if (inReader && !baseTabs && id === base.activeTabId && !target) { return Promise.resolve(); }  // already showing
    if (inReader && !skipSnapshot) { this._saveSnapshotForActiveTab(); }
    if (!keepHistory) { this.tabHistory.clear({ tab: this.state.footerTab }); }  // back history belonged to the other tab
    const readerTabs = switchTab(base, id);
    this._pruneSnapshots(readerTabs);
    // each tab keeps its language; applied once the tab is showing, so it is recorded on the right tab
    const applyTabLanguage = () => {
      if (tab.textLanguage && tab.textLanguage !== this.props.textLanguage) {
        this.props.dispatch({ type: STATE_ACTIONS.setTextLanguage, value: tab.textLanguage, fromTab: true });
      }
    };
    this._loadToken++;  // ignore anything still loading for the previous tab
    // (a deleted extra book is not shown from memory: openRef below asks to download it)
    const snapshot = extras.needsDownload(tab.title) ? null : this._tabSnapshots[id];
    if (snapshot && !target) {
      Sefaria.links.reset();
      return new Promise(resolve => this.setState({
        ...snapshot,
        // (a tab kept in memory is never a sheet - _saveSnapshotForActiveTab: the Chok's page, open
        //  before, is not left on top of it - owner, 2026-11-22: "switched to chok and back to shabbat,
        //  it still showed me chok")
        sheet: null,
        sheetMeta: null,
        readerTabs,
        menuOpen: null,
        loaded: true,
        loadingTextTail: false,
        loadingTextHead: false,
        textListAnimating: false,
        ReaderDisplayOptionsMenuVisible: false,
        ...settledPanelState(snapshot),
        // TextColumn jumps to offsetRef when (re)mounted: put the tab back at its top segment,
        // where it was on screen
        offsetRef: (snapshot.segmentIndexRef !== -1 && snapshot.segmentRef) ? snapshot.segmentRef : snapshot.offsetRef,
        offsetPlace: snapshot.scrollPlace || null,
        textColumnKey: `${id}|${Date.now()}`,
      }, () => {
        applyTabLanguage();
        if (!snapshot.sheet && Array.isArray(snapshot.sectionArray)) {
          snapshot.sectionArray.forEach((secRef, i) => {
            if (secRef && !snapshot.linksLoaded?.[i]) {
              this.loadRelated(secRef);
            }
          });
        }
        resolve();
      }));
    }
    delete this._tabSnapshots[id];
    const ref = target ? target.ref : tabResumeRef(tab);
    const versions = (target ? target.versions : tab.versions) || undefined;
    // loaded: false until the tab's text arrives, so the previous tab's text is never recorded as this tab's place
    return new Promise(resolve => this.setState({ readerTabs, loaded: false, ReaderDisplayOptionsMenuVisible: false }, () => {
      applyTabLanguage();
      this.openRef(ref, 'tab', versions, false, false, !!(target && target.loadNewVersions)).then(() => {
        if (!Sefaria.textTitleForRef(ref) && !isDayPageRef(ref)) {
          // the book is no longer available (e.g. hidden by the content filter): drop the tab
          // (not offered under "Recently closed": it could not be reopened)
          this.setState(prev => ({ readerTabs: removeRecentlyClosedTab(closeTab(prev.readerTabs, id), id) }));
          this.openNav(false);
        }
        resolve();
      }, resolve);
    }));
  };

  /**
   * openRef from a page outside the reader (home, library, search, history, calendars...):
   * a book that is already open in a tab is shown in that tab (at its place when `ref` is just the
   * book's resume point); otherwise a new tab is opened (or the book's archived tab is reopened).
   * Returns a promise when it took over, or null to let openRef continue in the (new) active tab.
   */
  _openRefFromOutside = (ref, calledFrom, versions, addToBackStack, enableAliyot, loadNewVersions) => {
    const title = Sefaria.textTitleForRef(ref);
    if (!title) { return null; }  // openRef shows the "text unavailable" alert
    let readerTabs = this.state.readerTabs;
    let existing = findTabForBook(readerTabs, title);
    if (existing && isPinned(existing)) {
      // a pinned tab keeps its place: the book opened as a book goes to it; a particular place of it
      // goes to an unpinned tab of the book, else a new one (owner, 2026-11-12)
      const historyItem = Sefaria.history.getHistoryRefForTitle(title);
      const isResume = ref === existing.ref || ref === tabResumeRef(existing) || (!!historyItem && historyItem.ref === ref);
      const action = pinnedTabAction({pinned: existing, calledFrom, isResume});
      if (action === 'switch') {
        if (addToBackStack) { this.modifyHistory({ dir: "forward", state: this.state, calledFrom }); }
        return this.switchToTab(existing.id, null, { keepHistory: true });
      }
      const unpinned = mostRecentUnpinnedTabForBook(readerTabs, title);
      if (!unpinned) { return this._openKeepingPinned(ref, versions, existing.id); }
      existing = unpinned;
    }
    if (existing) {
      const historyItem = Sefaria.history.getHistoryRefForTitle(title);
      const isResume = ref === existing.ref || ref === tabResumeRef(existing) || (!!historyItem && historyItem.ref === ref);
      if (addToBackStack) {
        if (calledFrom === 'search') {
          // as in openRef: don't clone the (large) search results into the back stack
          const { appliedFilters, appliedFilterAggTypes } = this.state.textSearchState;
          this.state.textSearchState = new SearchState({type: 'text', appliedFilters, appliedFilterAggTypes});
        }
        this.modifyHistory({ dir: "forward", state: this.state, calledFrom });
      }
      if (enableAliyot) { this.setAliyot(true); }
      return this.switchToTab(existing.id, isResume && !loadNewVersions ? null : { ref, versions, loadNewVersions }, { keepHistory: true });
    }
    const archived = readerTabs.archived.find(a => a.title === title);
    readerTabs = archived ?
      restoreArchivedTab(readerTabs, archived.id) :
      openTab(readerTabs, { title, heTitle: Sefaria.index(title)?.heTitle || null, ref, versions: versions || null });
    this._pruneSnapshots(readerTabs);
    this.setState({ readerTabs });
    return null;
  };

  /**
   * `ref` in a new unpinned tab, because pinned tab `pinnedId` keeps its place: a notice says so,
   * with "Go to pinned tab" (owner, 2026-11-12)
   */
  _openKeepingPinned = (ref, versions, pinnedId) => {
    const opened = this.openRefInNewTab(ref, versions, {quiet: true});
    this.setState({ actionToast: {
      text: strings.tabs.opened_new_tab_pinned,
      actionLabel: strings.tabs.go_to_pinned,
      onAction: () => { if (findTab(this.state.readerTabs, pinnedId)) { this.switchToTab(pinnedId); } },
      key: Date.now(),
    } });
    return opened;
  };

  hideActionToast = () => this.setState({ actionToast: null });

  /** Open `ref` in a new tab; the current tab stays exactly where it is. */
  openRefInNewTab = (ref, versions, {quiet = false} = {}) => {
    ref = extras.redirectRef(ref) || ref;  // (Sefaria's copy of a preferred extra book: ours)
    const title = Sefaria.textTitleForRef(ref);
    if (!title) {
      this.textUnavailableAlert(ref);
      return Promise.resolve();
    }
    if (!this.state.menuOpen) { this._saveSnapshotForActiveTab(); }
    const readerTabs = openTab(this.state.readerTabs, { title, heTitle: Sefaria.index(title)?.heTitle || null, ref, versions: versions || null });
    this._pruneSnapshots(readerTabs);
    this.tabHistory.clear({ tab: this.state.footerTab });
    if (!quiet) { this.showToast(strings.tabs.opened_in_new_tab, Toast.durations.SHORT); }
    return new Promise(resolve => this.setState({ readerTabs, loaded: false, ReaderDisplayOptionsMenuVisible: false }, () => {
      this.openRef(ref, 'tab', versions || undefined, false).then(resolve, resolve);
    }));
  };

  /**
   * Open reading `n` of a learning schedule item (home page "Today's learning", the schedules page)
   * in the schedule's own tab (learningSchedules/scheduleSequence.js). A tab the reader opened for
   * the same book keeps its place: Chok's Genesis 25:29 no longer takes over a Genesis 1 tab. The
   * schedule's tab is reused for it (and moves to the new reading); a day with several readings
   * shows them in a bar above the text.
   */
  openScheduleItem = (calendarItem, n = 0) => (calendarItem && (calendarItem.chok || calendarItem.shnayim)
    ? this.openChokDay(calendarItem)
    : this._openScheduleSequence(makeScheduleSequence(calendarItem, n)));

  /**
   * Today's Chok LeYisrael (learningSchedules/chokSheet.js): the day as Sefaria's sheet lays it
   * out, on one page, in the schedule's own tab (one tab for Chok LeYisrael: a day opened later
   * takes it over). A passage of a book is shown from the book itself, so tapping it opens its
   * commentaries; the text the sheet writes out itself is shown as it is.
   */
  openChokDay = calendarItem => this.openChokSheet(calendarItem && calendarItem.refs && calendarItem.refs[0]);

  openChokSheet = ref => {
    if (!isDayPageRef(ref)) { return Promise.resolve(); }
    const { schedule: name, heTitle, titles } = dayPageNames(ref);
    const schedule = { key: name.en, title: name, items: [], chokSheet: true,
      tabLabel: { en: titles.tabEn, he: titles.tabHe } };
    const place = { title: name.en, heTitle, ref, heRef: titles.he, segmentRef: null, schedule };
    const inReader = !this.state.menuOpen;
    if (!inReader) { this.modifyHistory({ dir: "forward", state: this.state }); }  // back returns to the page it came from
    const existing = findTabForSchedule(this.state.readerTabs, schedule.key);
    if (existing) {
      const baseTabs = updateTabPlace(this.state.readerTabs, existing.id, place);
      return this.switchToTab(existing.id, { ref }, { keepHistory: true, baseTabs });
    }
    if (inReader) { this._saveSnapshotForActiveTab(); }
    const readerTabs = openTab(this.state.readerTabs, place);
    this._pruneSnapshots(readerTabs);
    return new Promise(resolve => this.setState({ readerTabs, loaded: false, ReaderDisplayOptionsMenuVisible: false }, () => {
      this.openRef(ref, 'tab', undefined, false).then(resolve, resolve);
    }));
  };

  _openChokRef = (ref, calledFrom, addToBackStack) => {
    if (calledFrom !== 'tab') { return this.openChokSheet(ref); }
    // (data: [] - the reader is drawn, loading, as soon as the menu closes: on a first opening
    //  from Home nothing was read yet, and data was still null)
    return new Promise(resolve => this.setState({
      loaded: false,
      data: [],
      textListVisible: false,
      textReference: ref,
      connectionsMode: null,
    }, () => {
      this.closeMenu();
      this.loadChokSheet(ref).then(resolve, resolve);
    }));
  };

  /** Another day of the week from the day page's picker: the same tab */
  openChokDayFromPicker = ref => {
    const id = this.state.readerTabs.activeTabId;
    const { titles } = dayPageNames(ref);
    const tab = findTab(this.state.readerTabs, id);
    if (!tab) { return this.openChokSheet(ref); }
    const schedule = { ...(tab.schedule || {}), tabLabel: { en: titles.tabEn, he: titles.tabHe } };
    const readerTabs = updateTabPlace(this.state.readerTabs, id, { ref, heRef: titles.he, segmentRef: null, schedule });
    return new Promise(resolve => this.setState({ readerTabs }, () => {
      this._openChokRef(ref, 'tab', false).then(resolve, resolve);
    }));
  };

  /** The day's page: its rows (learningSchedules/chokSheet.js chokRows) in the reader's sheet mode */
  loadChokSheet = async ref => {
    if (isShnayimRef(ref)) { return this.loadShnayimPage(ref); }
    const loadToken = ++this._loadToken;
    const keys = keysOfChokRef(ref);
    const titles = chokTitles(keys);
    const loadSection = r => loadTextOfRef(r, true, undefined, true, true).then(x => x && x.textContent);
    // (the targum's chapters read meanwhile, so it shows with the text, not some seconds after:
    //  the Torah's first, the others' once the Torah is shown)
    const custom = this.props.preferredCustom;
    prefetchChokTargums(keys, true, custom);
    // the Torah shown as soon as it is read, the rest of the day added below it once read
    // (owner, 2026-11-22: "so someone reading it will get what they need first")
    let shown = null;
    const onFirstPart = partRows => {
      if (loadToken !== this._loadToken || shown) { return; }
      shown = partRows.length;
      this._showChokRows(ref, keys, titles, partRows, loadToken, null);
      prefetchChokTargums(keys, false, custom);
    };
    // (the aliyot of the day's Chumash, marked as in the Chumash: its books' Parasha tables - reader/aliyot.js)
    const aliyahAt = await this._chokAliyahAt(keys);
    let rows = null;
    try {
      rows = await chokRows(keys, { loadSection, titleOf: r => Sefaria.textTitleForRef(r), aliyahAt, custom,
        // (more at once where the phone has the memory for it: 3 on a 32-bit Android)
        readAtOnce: isLowMemoryAndroid ? 3 : 6, onFirstPart });
    } catch (e) {
      console.log('Chok LeYisrael: the day could not be read', e);
    }
    if (loadToken !== this._loadToken) { return; }  // another text or tab replaced this load
    if (!rows) {
      if (shown) { return; }  // (the Torah is shown: the rest could not be read)
      this.setState({ loaded: true });
      this.textUnavailableAlert(ref);
      return;
    }
    if (shown) {
      // (the rest of the day below the Torah: the page itself stays as it is, scrolled where it is)
      this.setState(prev => (prev.textReference === ref ? { data: [rows] } : null),
        () => this._loadChokRelated(ref, rows, loadToken, shown).catch(e => console.log('Chok LeYisrael: links', e)));
      return;
    }
    prefetchChokTargums(keys, false, custom);
    this._showChokRows(ref, keys, titles, rows, loadToken, null);
  };

  /** Shnayim Mikra's page: one aliyah, each pasuk twice and Onkelos once (learningSchedules/shnayimMikra.js) */
  loadShnayimPage = async ref => {
    const loadToken = ++this._loadToken;
    const read = r => loadTextOfRef(r, true, undefined, true, true).then(x => x && x.textContent);
    // (the Onkelos read meanwhile, so it shows with the text)
    const loadSection = r => {
      const chapter = (/^(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy) \d+/.exec(r) || [])[0];
      if (chapter) { loadTextOfRef(`Onkelos ${chapter}`, false, null, true, true).catch(() => {}); }
      return read(r);
    };
    let rows = null;
    try {
      rows = await shnayimRows(ref, { loadSection, titleOf: r => Sefaria.textTitleForRef(r) });
    } catch (e) {
      console.log('Shnayim Mikra: the aliyah could not be read', e);
    }
    if (loadToken !== this._loadToken) { return; }  // another text or tab replaced this load
    if (!rows) {
      this.setState({ loaded: true });
      this.textUnavailableAlert(ref);
      return;
    }
    const { days, nav, following } = shnayimNav(ref, new Date(), { israel: !isDiaspora(this.props.calendarLocation) });
    this._showDayPage(ref, 'shnayim', { ownerName: '', days, nav, following }, rows, loadToken, null);
  };

  /** ref => the aliyah starting at that verse ({he, en}) in the days' Chumash books, or null. Never rejects. */
  _chokAliyahAt = async keys => {
    const titles = [...new Set(chokItemRefs(keys).map(r => Sefaria.textTitleForRef(r)).filter(t => t && Sefaria.canHaveAliyot(t)))];
    const starts = new Map();
    await Promise.all(titles.map(t => Sefaria.offlineOnline.textToc(t)
      .then(toc => { aliyahStarts(toc && toc.alts && toc.alts.Parasha && toc.alts.Parasha.nodes).forEach((v, k) => starts.set(k, v)); })
      .catch(() => {})));
    return starts.size ? ref => starts.get(ref) || null : null;
  };

  /** The page's way to the week before, the week after and today: {prev, next, today} (refs; null where there is none) */
  _chokNav = (keys, first) => {
    const parshiot = keys.map(k => parseChokKey(k)).filter(Boolean).map(k => k.parshaHe);
    const at = (p, by) => { const i = CHOK_PARSHIOT_HE.indexOf(p); return i < 0 ? null : CHOK_PARSHIOT_HE[i + by] || null; };
    const before = at(parshiot[0], -1);
    const after = at(parshiot[parshiot.length - 1], 1);
    let today = null;
    try {
      const item = chokSheetCalendarItem(new Date(), { israel: !isDiaspora(this.props.calendarLocation) });
      today = item && item.refs[0] !== chokSheetRef(keys) ? item.refs[0] : null;
    } catch (e) { today = null; }
    return {
      prev: before ? chokSheetRef(`${before}|${first.dayKey}`) : null,
      next: after ? chokSheetRef(`${after}|${first.dayKey}`) : null,
      today,
    };
  };

  /** The day's page shown with `rows` (all the day's, or its first part while the rest is read) */
  _showChokRows = (ref, keys, titles, rows, loadToken, skipRows) => {
    // the week's days, to pick another (Thursday night - ליל שישי - among them)
    const first = parseChokKey(keys[0]);
    const dayOf = k => (k === CHOK_THURSDAY_NIGHT.key ? CHOK_THURSDAY_NIGHT : CHOK_DAYS.find(d => d.key === k));
    const week = first ? CHOK_WEEK_DAY_KEYS.map(k => ({
      key: k, he: dayOf(k).he, en: dayOf(k).en,
      ref: chokSheetRef(keys.map(x => `${parseChokKey(x).parshaHe}|${k}`)),
      active: k === first.dayKey,
    })) : [];
    // (and the week before, the week after and today's day, one tap each - owner, 2026-12-18: "Easily switch weeks
    //  in chok on app. I had last Fridays eve opened, I wanted to one click today")
    const nav = first ? this._chokNav(keys, first) : null;
    this._showDayPage(ref, 'chok', { ownerName: 'Sefaria · חק לישראל', days: week, nav }, rows, loadToken, skipRows);
  };

  /** A learning's page of its own in the reader's sheet mode: `id` 'chok' or 'shnayim'; `meta` its buttons on top */
  _showDayPage = (ref, id, meta, rows, loadToken, skipRows) => {
    const { heTitle, titles } = dayPageNames(ref);
    Sefaria.links.reset();
    this.setState({
      sheet: { id, dayPage: true, title: titles.he, ownerName: '' },
      sheetMeta: { sheetID: id, title: titles.he, ...meta },
      data: [rows],
      relatedBySectionRef: { [ref]: {} },
      textReference: ref,
      textTitle: null,
      heTitle,
      heRef: titles.he,
      sectionArray: [ref],
      sectionHeArray: [titles.he],
      segmentIndexRef: -1,
      sectionIndexRef: 0,
      segmentRef: null,
      segmentRefOnSheet: null,
      offsetRef: null,
      offsetPlace: null,
      next: null,
      prev: null,
      textToc: null,
      readingEditions: null,
      selectedVersions: undefined,
      currVersionObjects: { en: null, he: null },
      loaded: true,
      loadingTextTail: false,
      loadingTextHead: false,
      // (the passages' links come in as each book's are read: the panel shows what has come)
      linksLoaded: [true],
      connectionsMode: null,
      filterIndex: null,
      linkRecentFilters: [],
      versionFilterIndex: null,
      versionRecentFilters: [],
      linkSummary: [],
      linkContents: [],
      loadingLinks: false,
      textListVisible: false,
      dictLookup: null,
      textColumnKey: `${id}|${ref}|${Date.now()}`,
    }, () => this._loadChokRelated(ref, rows, loadToken, skipRows).catch(e => console.log('Chok LeYisrael: links', e)));
  };

  /**
   * The links of each passage on the day's page: each book section's links (offline, else
   * online), one section at a time, given to the rows of that section.
   */
  _loadChokRelated = async (ref, rows, loadToken, skipRows = null) => {
    const bySection = new Map();
    rows.forEach((row, i) => {
      if (!row.sectionRef) { return; }  // (a passage of a book, or the sheet's own text found in one)
      if (skipRows && i < skipRows) { return; }  // (read with the day's first part; a perek may go on in the next: Exodus 38, Vayakhel and Pekudei)
      if (!bySection.has(row.sectionRef)) { bySection.set(row.sectionRef, []); }
      bySection.get(row.sectionRef).push(i);
    });
    // (what opens with a tap last: the page shown needs its own first)
    const shownFirst = [...bySection].sort((a, b) => (rows[a[1][0]].under ? 1 : 0) - (rows[b[1][0]].under ? 1 : 0));
    for (const [sectionRef, rowIndexes] of shownFirst) {
      if (loadToken !== this._loadToken || this.state.textReference !== ref) { return; }
      let response = null;
      for (const online of [false, true]) {
        try { response = await loadRelatedOfRef(sectionRef, online); break; } catch (e) { response = null; }
      }
      if (!response || loadToken !== this._loadToken) { continue; }
      const firstRow = rows[rowIndexes[0]];
      const offset = Math.max(0, (parseInt(firstRow.segmentNumber, 10) - 1 - firstRow.segmentIndex) || 0);
      const size = Math.max(...rowIndexes.map(i => rows[i].segmentIndex)) + 1;
      let list = [];
      try { list = Sefaria.links.postProcessRelatedResponse(response, offset, size); } catch (e) { list = []; }
      this.setState(prev => {
        if (prev.textReference !== ref) { return null; }
        const current = { ...(prev.relatedBySectionRef[ref] || {}) };
        for (const i of rowIndexes) { current[i] = list[rows[i].segmentIndex] || { links: [], relatedWOLinks: {} }; }
        return { relatedBySectionRef: { ...prev.relatedBySectionRef, [ref]: current } };
      }, () => {
        if (this.state.textListVisible && rowIndexes.includes(this.state.segmentIndexRef)) {
          this.updateLinkSummary(0, this.state.segmentIndexRef);
        }
      });
    }
  };

  /** The sections before and after `sectionRef` here: a day read as one unit keeps to its own readings */
  _readingNeighbours = (sectionRef, book) => {
    const tab = this.state.sheet ? null : findTab(this.state.readerTabs, this.state.readerTabs.activeTabId);
    return boundedNeighbours(tab && tab.schedule, sectionRef, { prev: book.prev || null, next: book.next || null });
  };

  _openScheduleSequence = seq => {
    const reading = currentReading(seq);
    if (!reading) { return Promise.resolve(); }
    const ref = reading.ref;
    const title = Sefaria.textTitleForRef(ref);
    if (!title) {
      this.textUnavailableAlert(ref);
      return Promise.resolve();
    }
    const inReader = !this.state.menuOpen;
    if (!inReader) { this.modifyHistory({ dir: "forward", state: this.state }); }  // back returns to the page it came from
    const existing = findTabForSchedule(this.state.readerTabs, seq.key);
    if (existing) {
      const baseTabs = updateTabPlace(this.state.readerTabs, existing.id, { schedule: seq });
      return this.switchToTab(existing.id, { ref }, { keepHistory: true, baseTabs });
    }
    if (inReader) { this._saveSnapshotForActiveTab(); }
    const readerTabs = openTab(this.state.readerTabs, { title, heTitle: Sefaria.index(title)?.heTitle || null, ref, schedule: seq });
    this._pruneSnapshots(readerTabs);
    return new Promise(resolve => this.setState({ readerTabs, loaded: false, ReaderDisplayOptionsMenuVisible: false }, () => {
      this.openRef(ref, 'tab', undefined, false).then(resolve, resolve);
    }));
  };

  // the display (Aa) menu opens below the schedule bar, so the bar stays in view while it is open
  _onScheduleBarLayout = e => {
    const h = Math.round(e.nativeEvent.layout.height);
    if (h !== this.state.scheduleBarHeight) { this.setState({ scheduleBarHeight: h }); }
  };

  /** The schedule sequence bar: go to reading `index` of the active tab's schedule. */
  goToScheduleReading = index => {
    const tab = findTab(this.state.readerTabs, this.state.readerTabs.activeTabId);
    const seq = tab && sequenceAt(tab.schedule, index);
    if (seq) { this._openScheduleSequence(seq); }
  };

  /** Home page strip: open a tab, with "back" returning to the home page. */
  openReaderTabFromHome = id => {
    this.modifyHistory({ dir: "forward", state: this.state });
    this.switchToTab(id, null, { keepHistory: true });
  };

  closeReaderTab = id => {
    const readerTabs = this.state.readerTabs;
    const wasActive = readerTabs.activeTabId === id;
    const next = closeTab(readerTabs, id);
    delete this._tabSnapshots[id];
    if (wasActive && !this.state.menuOpen) {
      if (next.activeTabId) {
        this.switchToTab(next.activeTabId, null, { baseTabs: next, skipSnapshot: true });
      } else {
        this.setState({ readerTabs: next });
        this.openNav(false);
      }
      return;
    }
    this.setState({ readerTabs: next });
  };

  closeOtherReaderTabs = id => {
    const next = closeOtherTabs(this.state.readerTabs, id);
    if (!this.state.menuOpen && this.state.readerTabs.activeTabId !== id) {
      this.switchToTab(id, null, { baseTabs: next });
    } else {
      this._pruneSnapshots(next);
      this.setState({ readerTabs: next });
    }
  };

  restoreArchivedReaderTab = archivedId => {
    if (!this.state.menuOpen) { this._saveSnapshotForActiveTab(); }
    const next = restoreArchivedTab(this.state.readerTabs, archivedId);
    if (next === this.state.readerTabs) { return; }
    this.switchToTab(next.activeTabId, null, { baseTabs: next, skipSnapshot: true, keepHistory: !!this.state.menuOpen });
  };

  removeArchivedReaderTab = archivedId => {
    this.setState(prev => ({ readerTabs: removeArchivedTab(prev.readerTabs, archivedId) }));
  };

  clearArchivedReaderTabs = () => {
    this.setState(prev => ({ readerTabs: clearArchivedTabs(prev.readerTabs) }));
  };

  /** Reopen a tab from "Recently closed", at the place it was closed. */
  restoreRecentlyClosedReaderTab = closedId => {
    if (!this.state.menuOpen) { this._saveSnapshotForActiveTab(); }
    const next = restoreRecentlyClosedTab(this.state.readerTabs, closedId);
    if (next === this.state.readerTabs) { return; }
    this.switchToTab(next.activeTabId, null, { baseTabs: next, skipSnapshot: true, keepHistory: !!this.state.menuOpen });
  };

  removeRecentlyClosedReaderTab = closedId => {
    this.setState(prev => ({ readerTabs: removeRecentlyClosedTab(prev.readerTabs, closedId) }));
  };

  clearRecentlyClosedReaderTabs = () => {
    this.setState(prev => ({ readerTabs: clearRecentlyClosedTabs(prev.readerTabs) }));
  };

  /* ---------- pinned tabs and their home-screen shortcuts ---------- */

  /** Pin tab `id` (tabs/tabState.js pinTab). Returns false when it could not be pinned. */
  pinReaderTab = id => {
    const tab = findTab(this.state.readerTabs, id);
    if (!tab) { return false; }
    if (isPinned(tab)) { return true; }
    if (!canPinTab(this.state.readerTabs)) {
      this.showToast(strings.formatString(strings.tabs.pin_limit, { count: MAX_PINNED_TABS }), Toast.durations.LONG);
      return false;
    }
    this.setState(prev => ({ readerTabs: pinTab(prev.readerTabs, id) }));
    return true;
  };

  unpinReaderTab = id => {
    const next = unpinTab(this.state.readerTabs, id);
    if (next === this.state.readerTabs) { return; }
    this._pruneSnapshots(next);
    this.setState({ readerTabs: next });
  };

  /**
   * "Add to home screen": pins the tab (if it is not yet) and asks the launcher for a shortcut
   * named after the book. The shortcut opens this tab at the latest place read in it.
   */
  addReaderTabToHomeScreen = async id => {
    const tab = findTab(this.state.readerTabs, id);
    if (!tab || !this.pinReaderTab(id)) { return false; }
    const heTitle = tab.heTitle || Sefaria.index(tab.title)?.heTitle;
    const label = (this.props.interfaceLanguage === 'hebrew' && heTitle) ? heTitle : tab.title;
    const asked = await addTabShortcut(tab, label);
    if (!asked) { this.showToast(strings.tabs.shortcut_unsupported, Toast.durations.LONG); }
    return asked;
  };

  /**
   * A pinned tab's home-screen shortcut was tapped (DeepLinkRouter, soferbooks://tab/<id>):
   * open that tab at its latest place; if it was closed since, the book's last-read place,
   * else the book's contents page (tabs/tabState.js resolveTabShortcut).
   */
  openTabShortcut = ({ tabId, title } = {}) => {
    const target = resolveTabShortcut(this.state.readerTabs, tabId, title,
      book => Sefaria.history.getHistoryRefForTitle(book)?.ref);
    switch (target.kind) {
      case 'tab':
        return this.switchToTab(target.id);
      case 'archived':
        return this.restoreArchivedReaderTab(target.id);
      case 'ref': {
        const existing = findTabForBook(this.state.readerTabs, target.title);
        return existing ? this.switchToTab(existing.id, { ref: target.ref }) : this.openRefInNewTab(target.ref);
      }
      case 'book':
        return this.openTextTocDirectly(target.title);
      default:
        return this.openNav(false);
    }
  };

  /* ---------- tablet split view ---------- */

  _isSplitViewAvailable = () => this.state.windowWidth >= SPLIT_VIEW_MIN_WIDTH;

  _otherTabs = () => this.state.readerTabs.tabs.filter(t => t.id !== this.state.readerTabs.activeTabId);

  _getSplitTab = () => {
    const others = this._otherTabs();
    return others.find(t => t.id === this.state.splitTabId) ||
      others.reduce((best, t) => (!best || (t.lastUsed || 0) > (best.lastUsed || 0) ? t : best), null);
  };

  setSplitView = on => {
    this.setState({ splitView: !!on });
    AsyncStorage.setItem(SPLIT_VIEW_STORAGE_KEY, on ? 'true' : 'false').catch(() => {});
    this.closeReaderDisplayOptionsMenu();
  };

  /** Show another tab in the split pane (null: the next one). */
  pickSplitTab = id => {
    if (id) { this.setState({ splitTabId: id }); return; }
    const others = this._otherTabs();
    const current = this._getSplitTab();
    const i = others.findIndex(t => current && t.id === current.id);
    const next = others[(i + 1) % others.length];
    if (next) { this.setState({ splitTabId: next.id }); }
  };

  /** Make the split pane's tab the main one (the main one moves to the split pane). */
  focusSplitTab = (id, segmentRef) => {
    let base = this.state.readerTabs;
    if (segmentRef) { base = updateTabPlace(base, id, { segmentRef }); }
    delete this._tabSnapshots[id];
    this.setState({ splitTabId: this.state.readerTabs.activeTabId });
    this.switchToTab(id, null, { baseTabs: base });
  };

  onSplitTabPlaceChange = (id, place) => {
    delete this._tabSnapshots[id];  // its saved place is now newer than any in-memory state
    this.setState(prev => ({ readerTabs: updateTabPlace(prev.readerTabs, id, place) }));
  };

  /* ---------- nikud by computer (Dicta): the sefer's own switch, in the Aa menu ---------- */

  setNakdanForThisBook = on => {
    setNakdanForBook(this.state.textTitle, on);
    this.closeReaderDisplayOptionsMenu();
  };

  setCommentaryNakdanForThisBook = on => {
    setNakdanForBook(commentaryNakdanKey(this.state.textTitle), on);
    this.closeReaderDisplayOptionsMenu();
  };

  /* ---------- "show under each passage" ---------- */

  setInlineCommentaryForBook = key => {
    clearSessionInlineCommentary(this.state.textTitle);  // the reader's own pick replaces a schedule's
    const inlineCommentaryPrefs = setInlineCommentary(this.state.inlineCommentaryPrefs, this.state.textTitle, key);
    this.setState({ inlineCommentaryPrefs });
    saveInlineCommentaryPrefs(inlineCommentaryPrefs);
    this.closeReaderDisplayOptionsMenu();
    if (key && !key.startsWith('@') && this.state.textTitle) {
      const curSection = (this.state.sectionArray && this.state.sectionArray[this.state.sectionIndexRef]) || this.state.textReference;
      let commTitle = null;
      const related = curSection && this.state.relatedBySectionRef && this.state.relatedBySectionRef[curSection];
      if (Array.isArray(related)) {
        for (const seg of related) {
          const hit = (seg && seg.links || []).find(l => l && (l.collectiveTitle || l.textTitle) === key);
          if (hit) { commTitle = hit.textTitle || (hit.sourceRef && Sefaria.textTitleForRef(hit.sourceRef)); break; }
        }
      }
      if (!commTitle) { commTitle = `${key} on ${this.state.textTitle}`; }
      if (curSection) { prewarmCommentary(commTitle, curSection, this.state.next); }
    }
  };

  _getContextValue = () => {
    // memoized so context consumers only re-render when the tabs change
    if (!this._contextValue || this._contextValue.readerTabs !== this.state.readerTabs) {
      this._contextValue = {
        handleOpenURL: this.handleOpenURL,
        openURLInNewTab: this.openURLInNewTab,
        readerTabs: this.state.readerTabs,
        openReaderTab: this.openReaderTabFromHome,
        openScheduleItem: this.openScheduleItem,
        // the home page's Open Tabs cards: long-press gives the tab bar's menu (pin, home screen, close)
        tabMenu: {
          onClose: this.closeReaderTab, onCloseOthers: this.closeOtherReaderTabs,
          onPin: this.pinReaderTab, onUnpin: this.unpinReaderTab, onAddToHomeScreen: this.addReaderTabToHomeScreen,
        },
      };
    }
    return this._contextValue;
  };

  renderContent() {
    const loading = !this.state.loaded;
    switch(this.state.menuOpen) {
      case (null):
        break;
      case ("navigation"):
        return (
          loading ?
          <LoadingView /> :
          (<TextsPage
              categories={this.state.navigationCategories}
              setCategories={this.setNavigationCategories}
              openRef={(ref, versions)=>this.openRef(ref,"navigation", versions)}
              onBack={this.manageBackMain}
              openLearningSchedules={this.openMenu.bind(null, "learning schedules")}
              openAbout={this.openMenu.bind(null, "about")}
              openShiurim={this.openShiurim}
              openHistory={this.openMenu.bind(null, "history")}
              openUri={this.openUri}
            />)
        );
      case ("learning schedules"):
        return (
           <LearningSchedulesPage openRef={this.openRef} openUri={this.openUri} onBack={this.manageBackMain}/>
        );
      case ("text toc"):
        // (Chok LeYisrael's day page: its own contents - every parsha and day - learningSchedules/ChokContents.js)
        if (this.state.sheet && this.state.sheet.dayPage) {
          return (
            <ChokContents
              currentRef={this.state.textReference}
              close={this.manageBackMain}
              openDay={this.openChokDayFromPicker}
              parshiot={isShnayimRef(this.state.textReference) ? shnayimContents(this.state.textReference) : null}/>);
        }
        return (
          <ReaderTextTableOfContents
            textUnavailableAlert={this.textUnavailableAlert}
            textToc={this.state.textToc}
            title={this.state.textTitle}
            currentRef={this.state.textReference}
            currentHeRef={this.state.heRef}
            close={this.manageBackMain}
            openRef={this.openRefTOC}
            reportError={this.reportCommentaryError}
            openUri={this.openUri}/>);
        break;
      case ("search"):
        return(
          <SearchPage
            subMenuOpen={this.state.subMenuOpen}
            openSubMenu={this.openSubMenu}
            hasInternet={this.state.hasInternet}
            onBack={this.manageBackMain}
            search={this.onQueryChange}
            openRef={this.openRefSearch}
            setLoadTail={this.setLoadQueryTail}
            setIsNewSearch={this.setIsNewSearch}
            setSearchTypeState={this.setSearchTypeState}
            setSearchOptions={this.setSearchOptions}
            query={this.state.searchQuery}
            searchState={this._getSearchState(this.state.searchType)}
            searchType={this.state.searchType}
            textSearchState={this._getSearchState('text')}
            toggleFilter={this.toggleSearchFilter}
            isNewSearch={this.state.isNewSearch}
            setInitSearchScrollPos={this.setInitSearchScrollPos}
            clearAllFilters={this.clearAllSearchFilters}
            openAutocomplete={this.openAutocomplete}
            onChangeSearchQuery={this.onChangeSearchQuery}
          />);
        break;
      case ("autocomplete"):
        return (
          <AutocompletePage
            interfaceLanguage={this.props.interfaceLanguage}
            theme={this.props.theme}
            themeStr={this.props.themeStr}
            onBack={this.manageBackMain}
            openSearch={this.openSearch}
            setIsNewSearch={this.setIsNewSearch}
            onChange={this.onChangeSearchQuery}
            query={this.state.searchQuery}
            openRef={this.openRef}
            openTextTocDirectly={this.openTextTocDirectly}
            setCategories={cats => { /* first need to go to nav page */ this.openNav(); this.setNavigationCategories(cats);} }
            openUri={this.openUri}
            openShiurim={this.openShiurim}
            openAuthor={this.openAuthor}
          />);
        break;
      case ("settings"):
        return(<SettingsPage close={this.manageBackMain} openUri={this.openUri} />);
      case ("history"):
        return(<HistorySavedPage openRef={this.openRef} openMenu={this.openMenu} hasInternet={this.state.hasInternet}/>);  
        break;

      case ("about"):
        return <AboutPage close={this.manageBackMain} openUri={this.openUri} />;
      case ("shiurim"):
        return <ShiurimPage key={JSON.stringify(this.state.shiurimStart || null)} close={this.manageBackMain} start={this.state.shiurimStart} />;
      case ("author"):
        return <AuthorPage key={this.state.authorKey || ''} authorKey={this.state.authorKey || ''} close={this.manageBackMain} openBook={this.openTextTocDirectly} />;
    }
    const isSheet = !!this.state.sheet;
    let textColumnFlex = this.state.textListVisible ? 1.0 - this.state.textListFlex : 1.0;
    let relatedData = {};
    try {
      relatedData = this.state.relatedBySectionRef[this.state.sectionArray[this.state.sectionIndexRef]][this.state.segmentIndexRef].relatedWOLinks || {};
    } catch(e) {}
    const vowelToggleAvailable = Sefaria.vowelToggleAvailability(this.state.data[this.state.sectionIndexRef]);
    const { readerTabs } = this.state;
    const showTabBar = readerTabs.tabs.length > 0;
    const activeTab = findTab(readerTabs, readerTabs.activeTabId);
    const activeSchedule = !isSheet && activeTab && hasSequence(activeTab.schedule) ? activeTab.schedule : null;
    const splitViewAvailable = this._isSplitViewAvailable() && !isSheet;
    const showSplit = splitViewAvailable && this.state.splitView;
    const inlineCommentary = (!isSheet && this.state.textFlow !== 'continuous') ?
      effectiveInlineCommentary(this.state.inlineCommentaryPrefs, this.state.textTitle) : null;
    this._inlineCommentaryShown = inlineCommentary;
    const { source: noteSource, inline: inlineNotes } = this.openNoteSource(inlineCommentary);
    // Nikud by computer (Dicta) for texts without nikud, as the owner's extension adds it: only while
    // vowels are shown, when the sefer's switch (or "Always add nikud") is on; else a card asks.
    const nakdanBook = (!isSheet && this.state.textFlow !== 'continuous') ? this.state.textTitle : null;
    const nakdanOn = nakdanWanted(this.state.nakdanPrefs, nakdanBook, this.props.vocalization);
    const mainLacksNikud = !!nakdanBook && vowelToggleAvailable === VOCALIZATION.NONE &&
      sectionLacksNikud(this.state.data[this.state.sectionIndexRef]);
    // Two switches in the Aa menu (owner, 2026-11-22: "i want to have 2 nikkud options, for main text
    // and for commentary"): the text's own (where it has no nikud of its own - else the Vowels row
    // shows and hides that), and the commentary's under each passage, each kept apart for the sefer
    const nakdanSwitchAvailable = !!nakdanBook && this.props.vocalization !== VOCALIZATION.NONE &&
      vowelToggleAvailable === VOCALIZATION.NONE;
    const commentaryNakdanAvailable = !!nakdanBook && this.props.vocalization !== VOCALIZATION.NONE;
    const commentaryNakdanOn = nakdanWanted(this.state.nakdanPrefs, commentaryNakdanKey(nakdanBook), this.props.vocalization);
    const showNakdanAsk = false;  // popup hidden; toggle lives in Aa menu & Settings
    const showNakdanCredit = !loading && ((nakdanOn && mainLacksNikud) || (commentaryNakdanOn && (!!inlineCommentary || !!this.state.connectionsMode)));
    return (
        <Animated.View
          style={[styles.container, this.props.theme.container]}
        >
            {showTabBar ?
              <ReaderTabBar
                tabs={readerTabs.tabs}
                activeTabId={readerTabs.activeTabId}
                archived={readerTabs.archived}
                onSelect={this.switchToTab}
                onClose={this.closeReaderTab}
                onCloseOthers={this.closeOtherReaderTabs}
                onNewTab={this.openNav}
                onRestoreArchived={this.restoreArchivedReaderTab}
                onRemoveArchived={this.removeArchivedReaderTab}
                onClearArchived={this.clearArchivedReaderTabs}
                recentlyClosed={readerTabs.recentlyClosed || []}
                onRestoreClosed={this.restoreRecentlyClosedReaderTab}
                onRemoveClosed={this.removeRecentlyClosedReaderTab}
                onClearClosed={this.clearRecentlyClosedReaderTabs}
                onPin={this.pinReaderTab}
                onUnpin={this.unpinReaderTab}
                onAddToHomeScreen={this.addReaderTabToHomeScreen}
              /> : null}
            <CategoryColorLine category={Sefaria.primaryCategoryForTitle(this.state.textTitle, isSheet)} />
            <ReaderControls
              enRef={this.state.textReference}
              heRef={this.state.heRef}
              categories={Sefaria.categoriesForTitle(this.state.textTitle, isSheet)}
              textTitle={isSheet ? undefined : this.state.textTitle}
              currVersionObjects={this.state.currVersionObjects}
              goHome={this.goHomeFromReader}
              openTextToc={this.openTextToc}
              sheet={this.state.sheet}
              toggleReaderDisplayOptionsMenu={this.toggleReaderDisplayOptionsMenu}
              openUri={this.openUri}
              getHistoryObject={this.getHistoryObject}
              showToast={this.showToast}
            />
            {activeSchedule ?
              <View onLayout={this._onScheduleBarLayout}>
                <ScheduleSequenceBar sequence={activeSchedule} onGo={this.goToScheduleReading} />
              </View> : null}

            <View style={{flex: 1, flexDirection: 'row'}}>
            <View style={{flex: 1}} ref={this._getReaderBodyRef} onLayout={this._measureReaderBody} collapsable={false}>
            { loading ?
            <LoadingView style={{flex: textColumnFlex}} category={Sefaria.primaryCategoryForTitle(this.state.textTitle)}/> :
            <View style={[{flex: textColumnFlex}, styles.mainTextPanel, this.props.theme.mainTextPanel]}
                  onStartShouldSetResponderCapture={this._onStartShouldSetResponderCapture}>
                <TextColumn
                  ref={this._getTextColumnRef}
                  interfaceLanguage={this.props.interfaceLanguage}
                  textLanguage={this.props.textLanguage}
                  showAliyot={this.props.showAliyot}
                  theme={this.props.theme}
                  themeStr={this.props.themeStr}
                  fontSize={this.props.fontSize}
                  sheetMeta={this.state.sheetMeta}
                  isSheet={isSheet}
                  openSheetDay={this.state.sheet && this.state.sheet.dayPage ? this.openChokDayFromPicker : null}
                  sheetInlineFor={this.state.sheet && this.state.sheet.dayPage ? (this.state.sheet.id === 'chok' ? chokInlineFor : noInline) : null}
                  biLayout={this.props.biLayout}
                  key={this.state.textColumnKey}
                  showToast={this.showToast}
                  textToc={this.state.textToc}
                  data={this.state.data}
                  relatedBySectionRef={this.state.relatedBySectionRef}
                  textReference={this.state.textReference}
                  sectionArray={this.state.sectionArray}
                  sectionHeArray={this.state.sectionHeArray}
                  offsetRef={this.state.offsetRef}
                  offsetPlace={this.state.offsetPlace}
                  segmentRef={this.state.segmentRef}
                  segmentIndexRef={this.state.segmentIndexRef}
                  textFlow={this.state.textFlow}
                  updateData={this.updateData}
                  updateTitle={this.updateTitle}
                  textTitle={this.state.textTitle}
                  heTitle={this.state.heTitle}
                  heRef={this.state.heRef}
                  textSegmentPressed={ this.textSegmentPressed }
                  textListVisible={this.state.textListVisible}
                  panelOpenFlex={this.state.textListFlexPreference}
                  next={this.state.next}
                  prev={this.state.prev}
                  scheduleEnd={activeSchedule && isLastReading(activeSchedule, this.state.sectionArray[this.state.sectionArray.length - 1]) ? activeSchedule : null}
                  linksLoaded={this.state.linksLoaded}
                  loadingTextTail={this.state.loadingTextTail}
                  loadingTextHead={this.state.loadingTextHead}
                  handleOpenURL={this.handleOpenURL}
                  textUnavailableAlert={this.textUnavailableAlert}
                  setDictionaryLookup={this.setDictionaryLookup}
                  shareCurrentSegment={this.shareCurrentSegment}
                  getDisplayedText={this.getDisplayedText}
                  vowelToggleAvailable={vowelToggleAvailable}
                  highlightedWordID={this.state.highlightedWordID}
                  highlightedWordSegmentRef={this.state.highlightedWordSegmentRef}
                  setHighlightedWord={this.setHighlightedWord}
                  inlineCommentary={inlineCommentary}
                  noteSource={noteSource}
                  inlineNotes={inlineNotes}
                  onNotePress={this.onNotePress}
                  nakdan={nakdanOn}
                  commentaryNakdan={commentaryNakdanOn}
                  reportCommentaryError={this.reportCommentaryError}
                  readingEditions={this.state.readingEditions}
                />
                {showNakdanCredit ? <NakdanCredit theme={this.props.theme} /> : null}
                {showNakdanAsk ?
                  <NakdanAskCard book={nakdanBook} theme={this.props.theme} interfaceLanguage={this.props.interfaceLanguage} /> : null}
                {/* a tracked perek, daf or limud ending here: "Mark as learned" (tracker/ReaderMark.js) */}
                <ReaderMark sectionRef={this.state.textReference}
                  schedule={this.state.sheet && this.state.sheet.dayPage ? dayPageDone(this.state.textReference) : (activeTab && activeTab.schedule ? activeTab.schedule.key : null)} />
            </View> }

            {this.state.textListVisible ?
              <ConnectionsPanel
                theme={this.props.theme}
                themeStr={this.props.themeStr}
                interfaceLanguage={this.props.interfaceLanguage}
                fontSize={this.props.fontSize}
                textLanguage={this.props.textLanguage}
                sheet={this.state.sheet}
                sheetMeta={this.state.sheetMeta}
                textListFlex={this.state.textListFlex}
                animating={this.state.textListAnimating}
                onStartShouldSetResponderCapture={this._onStartShouldSetResponderCapture}
                textToc={this.state.textToc}
                segmentRefOnSheet={this.state.segmentRefOnSheet}
                segmentRef={this.state.segmentRef}
                sectionRef={this.state.sectionArray[this.state.sectionIndexRef]}
                heSegmentRef={Sefaria.toHeSegmentRef(this.state.heRef, this.state.segmentRef)}
                categories={Sefaria.categoriesForTitle(this.state.textTitle, isSheet)}
                textFlow={this.state.textFlow}
                openRef={this.openRefConnectionsPanel}
                openRefHere={this.openRefHereFromPanel}
                openRefInNewTab={this.openRefInNewTab}
                showInline={this.showInlineFromPanel}
                canShowInline={!isSheet && this.state.textFlow !== 'continuous'}
                inlineKeyFor={this.inlineKeyForRef}
                commentaryNakdan={commentaryNakdanOn}
                reportCommentaryError={this.reportCommentaryError}
                inlineCommentary={inlineCommentary}
                noteLabels={inlineNotes ? null : this.panelNoteLabels(noteSource)}
                noteFocus={this.state.noteFocus}
                measurements={this._measurementsOnScreen()}
                openShiurim={this.openShiurim}
                setConnectionsMode={this.setConnectionsMode}
                openFilter={this.openFilter}
                closeCat={this.closeLinkCat}
                updateLinkCat={this.updateLinkCat}
                updateVersionCat={this.updateVersionCat}
                loadLinkContent={this.loadLinkContent}
                loadVersionContent={this.loadVersionContent}
                linkSummary={this.state.linkSummary}
                linkContents={this.state.linkContents}
                versionContents={this.state.versionContents}
                loading={this.state.loadingLinks}
                relatedHasError={this.state.linksLoaded && (this.state.linksLoaded[this.state.sectionIndexRef] === 'error')}
                loadRelated={this.loadRelated}
                connectionsMode={this.state.connectionsMode}
                filterIndex={this.state.filterIndex}
                recentFilters={this.state.linkRecentFilters}
                versionRecentFilters={this.state.versionRecentFilters}
                versionFilterIndex={this.state.versionFilterIndex}
                currVersionObjects={this.state.currVersionObjects}
                versions={this.state.versions}
                versionsApiError={this.state.versionsApiError}
                relatedData={relatedData}
                onDragStart={this.onTextListDragStart}
                onDragMove={this.onTextListDragMove}
                onDragEnd={this.onTextListDragEnd}
                textTitle={this.state.textTitle}
                openUri={this.openUri}
                handleOpenURL={this.handleOpenURL}
                dictLookup={this.state.dictLookup}
                copyCurrentSegment={this.copyCurrentSegment}
                shareCurrentSegment={this.shareCurrentSegment}
                viewOnSite={this.viewOnSite}
                reportError={this.reportError}
                reportMarkupError={!isSheet && this.props.textLanguage !== 'english' ? this.reportMarkupError : null}
                translations={this.state.currentTranslations}
              />
               : null
            }
            </View>
            {showSplit ?
              <SplitTabPane
                tab={this._getSplitTab()}
                otherTabs={this._otherTabs()}
                theme={this.props.theme}
                themeStr={this.props.themeStr}
                fontSize={this.props.fontSize}
                textLanguage={this.props.textLanguage}
                interfaceLanguage={this.props.interfaceLanguage}
                biLayout={this.props.biLayout}
                showAliyot={this.props.showAliyot}
                hasInternet={this.state.hasInternet}
                onPickTab={this.pickSplitTab}
                onFocusTab={this.focusSplitTab}
                onPlaceChange={this.onSplitTabPlaceChange}
                showToast={this.showToast}
                handleOpenURL={this.handleOpenURL}
                textUnavailableAlert={this.textUnavailableAlert}
              /> : null}
            </View>
            {this.state.ReaderDisplayOptionsMenuVisible ?
              (<ReaderDisplayOptionsMenu
                ref={this._getReaderDisplayOptionsMenuRef}
                theme={this.props.theme}
                textFlow={this.state.textFlow}
                biLayout={this.props.biLayout}
                textReference={this.state.textReference}
                interfaceLanguage={this.props.interfaceLanguage}
                textLanguage={this.props.textLanguage}
                showAliyot={this.props.showAliyot}
                vocalization={this.props.vocalization}
                setTextFlow={this.setTextFlow}
                setBiLayout={this.setBiLayout}
                setAliyot={this.setAliyot}
                setTextLanguage={this.setTextLanguage}
                setVocalization={this.setVocalization}
                incrementFont={this.incrementFont}
                incrementCommentaryFont={this.incrementCommentaryFont}
                hebrewFont={this.props.hebrewFont}
                setHebrewFont={this.setHebrewFont}
                commentaryFont={this.props.commentaryFont}
                setCommentaryFont={this.setCommentaryFont}
                setTheme={this.setTheme}
                canBeContinuous={Sefaria.canBeContinuous(this.state.textTitle)}
                canHaveAliyot={Sefaria.canHaveAliyot(this.state.textTitle) || !!(this.state.sheet && this.state.sheet.id === 'chok')}
                vowelToggleAvailable={vowelToggleAvailable}
                themeStr={this.props.themeStr}
                inlineSources={isSheet ? [] : inlineSourcesOf(this.state.relatedBySectionRef)}
                inlineConnections={isSheet ? [] : inlineConnectionsOf(this.state.relatedBySectionRef)}
                inlineCommentary={inlineCommentary}
                setInlineCommentary={this.setInlineCommentaryForBook}
                nakdanAvailable={nakdanSwitchAvailable}
                nakdan={nakdanOn}
                setNakdan={this.setNakdanForThisBook}
                commentaryNakdanAvailable={commentaryNakdanAvailable}
                commentaryNakdan={commentaryNakdanOn}
                setCommentaryNakdan={this.setCommentaryNakdanForThisBook}
                splitViewAvailable={splitViewAvailable}
                splitView={this.state.splitView}
                setSplitView={this.setSplitView}
                bookTitle={isSheet ? null : this.state.textTitle}
                bookRef={isSheet ? null : this.state.textReference}
                bookHeTitle={isSheet ? null : Sefaria.index(this.state.textTitle)?.heTitle}
                topOffset={displayMenuTop(showTabBar ? READER_TAB_BAR_HEIGHT : 0, activeSchedule ? this.state.scheduleBarHeight : 0)}
              />) : null
            }
        </Animated.View>
    );
  }

  getBottomSafeAreaEdges = (menuOpen) => {
    const bottomSafeAreaEdges = ["left", "right"];
    if (this.shouldShowFooter(menuOpen)) {
      bottomSafeAreaEdges.push("bottom");
    }
    return bottomSafeAreaEdges;
  }

  /**
   * Handles "Return to Nav" errors by attempting to go up one reference level and loadNewText again.
   * @param {string} ref - The original reference that failed
   * @param {Object} versions - Version information
   * @param {boolean} isLoadingVersion - Whether we're loading a specific version
   * @param {number} numTries - Number of previous attempts
   * @param {Function} resolve - Promise resolve function
   */
  _handleNavError = (ref, versions, isLoadingVersion, numTries, resolve) => {
    // In case of unfound ref, try going one ref up (up to the book) before dealing with error by returning to nav.
    // We do this to avoid failing in case of ref to a non existent ref after a changing index of a book.
    const refUpOne = Sefaria.refUpOne(ref, true);

    // Break if there is no more ref up to do.
    // refUpOne checks if book exists, so code wont go into this if if the book doesn't exist
    if (ref !== refUpOne) {
      console.warn(`Navigation fallback: ${ref} -> ${refUpOne} (try ${numTries + 1})`);

      this.loadNewText({ ref: refUpOne, versions, isLoadingVersion, numTries: numTries + 1 }).then(resolve);
    } else {

      console.warn(`Navigation failure: cannot resolve ${ref} (tries ${numTries})`);

      const bookTitle = Sefaria.textTitleForRef(ref);
      if (bookTitle) {
        this.openTextTocDirectly(bookTitle);
      }
      // Pop up here because we silence the error in Sefaria.api._request to avoid uneeded popups during the recursive refUpone call.
      this.textUnavailableAlert(ref);
    }
    resolve();
  };

  render() {
    // (the passages loaded: the text a commentary's quotes are looked for in - reader/quoteBold.js)
    if (!this.state.sheet) {
      // (on Tanach one rare word may be a quote too: the book's categories start with "Tanakh", as Sofer's)
      let cats = [];
      try { cats = Sefaria.categoriesForTitle(this.state.textTitle) || []; } catch (e) { cats = []; }
      registerQuoteBase(this.state.sectionArray, this.state.data, { tanach: isTanakhText(cats) });
    }
    // StatuBar comment: can't figure out how to get barStyle = light-content to be respected on Android
    const { safeViewStyle, statusBarBackgroundColor, statusBarStyle } = getSafeViewStyleAndStatusBarBackground(this.state, this.props.theme.mainTextPanel, this.props.themeStr !== "black");
    const readerAppContextData = this._getContextValue();

    return (
      <ReaderAppContext.Provider value={readerAppContextData}>
        <View style={styles.rootContainer} onTouchStart={noteTouch}>
          <SafeAreaView edges={["top"]} style={[{ flex: 0 }, safeViewStyle]} />
          <SafeAreaView
             edges={this.getBottomSafeAreaEdges(this.state.menuOpen)}
             style={[styles.safeArea, this.props.theme.mainTextPanel]}
          >
            <View style={[styles.container, this.props.theme.mainTextPanel]}>
                <StatusBar barStyle={statusBarStyle} backgroundColor={statusBarBackgroundColor}/>
              <ConditionalProgressWrapper
                conditionMethod={(state, props) => {
                  return state && (props.menuOpen !== 'settings' || state.downloadNotification === 'Update');
                }}
                initialValue={DownloadTracker.getDownloadStatus()}
                downloader={DownloadTracker}
                listenerName={'ReaderAppBar'}
                menuOpen={this.state.menuOpen}
              >
                <SefariaProgressBar
                  onPress={()=>{
                    this.openMenu("settings")
                  }}
                  onClose={() => DownloadTracker.cancelDownload()}
                  download={DownloadTracker}
                  identity={'ReaderApp'}
                />
              </ConditionalProgressWrapper>
                { this.renderContent() }
              { this.shouldShowFooter(this.state.menuOpen) && (
                  <FooterTabBar selectedTabName={TabMetadata.selectedTabName(this.state.menuOpen, this.state.footerTab)} setTab={this.setFooterTab} />
              )}
            </View>
          </SafeAreaView>
          <DeepLinkRouter
            ref={this._getDeepLinkRouterRef}
            openNav={this.openNav}
            onAppIconLaunch={this.onAppIconLaunch}
            openMenu={this.openMenu}
            openRef={this.openRef}
            openRefInNewTab={this.openRefInNewTab}
            openTabShortcut={this.openTabShortcut}
            openUri={this.openUri}
            openSearch={this.openSearch}
            setSearchOptions={this.setSearchOptions}
            openTextTocDirectly={this.openTextTocDirectly}
            setTextLanguage={this.setTextLanguage}
            setNavigationCategories={this.setNavigationCategories}
          />
          {this.state.extraDownload ? (
            <ExtraDownloadModal
              title={this.state.extraDownload.title}
              name={this.state.extraDownload.name}
              theme={this.props.theme}
              langStyle={this.props.interfaceLanguage === 'hebrew' ? styles.heInt : styles.enInt}
            />
          ) : null}
          {this.state.actionToast ? (
            <ActionToast
              key={this.state.actionToast.key}
              text={this.state.actionToast.text}
              actionLabel={this.state.actionToast.actionLabel}
              onAction={this.state.actionToast.onAction}
              onHide={this.hideActionToast}
              langStyle={this.props.interfaceLanguage === 'hebrew' ? styles.heInt : styles.enInt}
            />
          ) : null}
        </View>
      </ReaderAppContext.Provider>
    );
  }
}

export default ReaderApp;
