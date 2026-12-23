'use strict';

import PropTypes from 'prop-types';
import React, { useContext, useState, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  ScrollView,
  Alert,
  Platform,
  PermissionsAndroid, Button, TextInput, KeyboardAvoidingView, Keyboard, Modal,
  Linking,
} from 'react-native';
import VersionNumber from 'react-native-version-number';
import NetInfo from "@react-native-community/netinfo";
import ProgressBar from './ProgressBar';
import {
  CategoryColorLine,
  ConditionalProgressWrapper,
  CloseButton,
  ButtonToggleSet,
  LibraryNavButton,
  SefariaProgressBar,
  SystemButton,
  LoadingView,
} from './Misc.js';
import { GlobalStateContext, DispatchContext, STATE_ACTIONS, getTheme } from './StateManager';
import styles from './Styles';
import strings from './LocalizedStrings';
import { OPINIONS as SHIURIM_OPINIONS } from './shiurim/shiurim';
import { setShiurimOpinion } from './shiurim/shiurimPrefs';
import { useShiurimOpinion } from './shiurim/ShiurCard';
import { useQuotesBold, setQuotesBold } from './reader/quoteBoldPrefs';
import { useNoteNumbers, setNoteNumbers } from './reader/noteNumbersPrefs';
import {
  PackagesState,
  Tracker as DownloadTracker,
  downloadPackage,
  checkUpdatesFromServer,
  promptLibraryUpdate,
  wereBooksDownloaded,
  markLibraryForDeletion,
  Package,
  deleteBooks,
  doubleDownload, getLocalBookList,
  isDownloadAllowed,
  FILE_DIRECTORY, downloadUpdate,
  packageFits, lowSpaceNotification,
  syncSoferBooksPacks,
} from './DownloadControl';
import { loadOfflineSearch, setOfflineSearch } from './searchPrefs';
import { KEEP_SCREEN_ON_CHOICES, loadKeepScreenOn, setKeepScreenOn, subscribeKeepScreenOn } from './reader/keepScreenOn';
import Sefaria from "./sefaria";
import * as FileSystem from 'expo-file-system/legacy';
import { ContentFilterSettings } from './shomer/ContentFilterSettings';
import { NakdanSettings } from './reader/NakdanNotices';
import { onPackageChosen, FULL_LIBRARY } from './fullLibrary';
import { LibrariesSettings } from './LibrariesSettings';
import { startPackageDownload } from './libraryDownload';
import ReaderAppContext from './context';
import { loadTabs } from './tabs/tabStorage';
import { shownTitle,
  MAX_APP_ICON_SHORTCUTS,
  getShortcutPinnedIds,
  loadShortcutPinnedIds,
  subscribeShortcutPinnedIds,
  toggleShortcutPinnedId,
} from './tabs/tabShortcuts';
const DEBUG_MODE = false;

/**
 * Maps a settings option name to its interface-string id.
 *
 * The option names are also the values persisted in global state (e.g. setTextLanguage
 * is called with 'bilingual'), so they must stay exactly as they are — only the string
 * they render is looked up here.
 */
const SETTINGS_OPTION_STRING_IDS = {
  english:       'languages.english',
  hebrew:        'languages.hebrew',
  bilingual:     'settings.bilingual',
  sephardi:      'settings.sephardi',
  ashkenazi:     'settings.ashkenazi',
  diaspora:      'settings.outside_israel',
  israel:        'settings.israel',
  wifiOnly:      'settings.wifi_only',
  mobileNetwork: 'settings.mobile_network',
  on:            'common.on',
  off:           'common.off',
  onFem:         'common.on_fem',
  offFem:        'common.off_fem',
};

/** Maps a settings toggle name (also a global-state key) to its section-header string id. */
const SETTINGS_HEADER_STRING_IDS = {
  textLanguage:           'settings.text_language',
  interfaceLanguage:      'settings.interface_language',
  readingHistory:         'settings.reading_history',
  preferredCustom:        'settings.preferred_custom',
  calendarLocation:       'settings.calendar_location',
  downloadNetworkSetting: 'settings.download_network_setting',
  groggerActive:          'settings.grogger_active',
};

/**
 *
 * @param {array} options
 * @param {func} onPress
 * @param {array} values. optional list of values that should be passed to onPress if present. should be same length as options
 */
const generateOptions = (options, onPress, values=[]) => Sefaria.util.zip([options, values]).map(([o,v]) => ({
  name: o,
  text: strings.getString(SETTINGS_OPTION_STRING_IDS[o]),
  value: v,
  onPress: () => { onPress(typeof v == 'undefined' ? o : v); },
}));

const getIsDisabledObj = () => {
  const isDisabledObj = {};
  for (let [pkgName, pkgObj] of Object.entries(PackagesState)) {
    isDisabledObj[pkgName] = !!pkgObj.supersededByParent;
  }
  return isDisabledObj;
};

const onPressDisabled = (child, parent) => {
  Alert.alert(
    strings.download.already_downloaded,
    strings.formatString(strings.download.are_included_in, { package: parent }),
    [
      {text: strings.common.ok, onPress: () => {}}
    ]
  );
};


const usePkgState = () => {
  const { interfaceLanguage, downloadNetworkSetting } = useContext(GlobalStateContext);
  const [isDisabledObj, setIsDisabledObj] = useState(getIsDisabledObj());  // React Hook


  // (withExtras: false when the full-library panel downloads Sefaria's part and chose the others itself)
  const onPackagePress = async (pkgObj, {withExtras = true} = {}) => {
    const onPressActive = async (pkgName) => {
      const removePackage = async () => {
        DownloadTracker.cancelDownload();
        const booksToDelete = await PackagesState[pkgName].unclick();
        setIsDisabledObj(getIsDisabledObj());
        await deleteBooks(booksToDelete);
      };
      if (PackagesState[pkgName].clicked) {
        Alert.alert(
          strings.common.delete,
          strings.download.are_you_sure_delete_package,
          [{text: strings.common.yes, onPress: removePackage}, {text: strings.common.no}]
        )
      }
      else {
        // (libraryDownload.js: the welcome message's "Download all" starts it the same way)
        await startPackageDownload(pkgName, {withExtras, downloadNetworkSetting,
          onChosen: () => setIsDisabledObj(getIsDisabledObj())});
      }
    };
    const parent = pkgObj.parent;
    const shortIntLang = interfaceLanguage.slice(0,2);
    //NOTE: onPressDisabled() takes pkgNames in curr intLang while onPress() takes eng
    if (pkgObj.supersededByParent) {
      onPressDisabled(pkgObj[shortIntLang], PackagesState[parent].jsonData[shortIntLang]); }
    else {
     await onPressActive(pkgObj.name);
    }
  };

  return {
    isDisabledObj,
    setIsDisabledObj,
    onPackagePress,
  };
};

function abstractUpdateChecker(disableUpdateComponent, networkMode) {
  async function f() {
    if (DownloadTracker.downloadInProgress()) {
      doubleDownload();
      return
    }
    disableUpdateComponent(true);
    try {
      const [totalDownloads, newBooks] = await checkUpdatesFromServer();

      if (totalDownloads.length > 0) {
        promptLibraryUpdate(totalDownloads, newBooks, networkMode);
      }
      else {
        Alert.alert(
          strings.download.library_up_to_date,
          strings.formatString(strings.download.library_up_to_date_message, { platform: Platform.OS }),
          [
            {text: strings.common.ok}
          ])}
    } catch (e) {
      console.log(e);  // todo: proper error handling
    }
    finally {
      disableUpdateComponent(false);
    }
  }
  return f
}

const defaultBaseHost = Sefaria.api._baseHost;

/**
 * "Open Sefaria links in this app" (Android). The manifest lists sefaria.org links, but Android 12+
 * opens them in an app only when the site vouches for it (we don't own sefaria.org) or the user
 * turns on "Open supported links" for the app. This opens the app's page in Android's settings,
 * with a line saying what to tap there.
 *
 * (The "Open by default" page itself, Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, needs a
 * `package:` data URI, which React Native's Linking.sendIntent cannot attach - it sends only
 * extras, so that intent would not resolve. Linking.openSettings opens the app's info page,
 * one tap away from "Open by default".)
 */
export const openSefariaLinkSettings = () =>
  Linking.openSettings().catch(e => console.log('could not open the app settings', e));

export const AppIconShortcutsSettings = ({ langStyle }) => {
  const { themeStr, interfaceLanguage } = useContext(GlobalStateContext);
  const { readerTabs } = useContext(ReaderAppContext) || {};
  const theme = getTheme(themeStr);
  const [loadedTabs, setLoadedTabs] = useState([]);
  const [pinnedIds, setPinnedIds] = useState(() => getShortcutPinnedIds());

  useEffect(() => {
    let alive = true;
    const unsub = subscribeShortcutPinnedIds(ids => { if (alive) { setPinnedIds(ids); } });
    loadShortcutPinnedIds().then(ids => { if (alive) { setPinnedIds(ids); } }).catch(() => {});
    if (!readerTabs?.tabs) {
      loadTabs().then(state => { if (alive && state?.tabs) { setLoadedTabs(state.tabs); } }).catch(() => {});
    }
    return () => { alive = false; unsub(); };
  }, [readerTabs]);

  const tabs = (readerTabs && Array.isArray(readerTabs.tabs)) ? readerTabs.tabs : loadedTabs;
  const isHeb = interfaceLanguage === 'hebrew';
  return (
    <View style={styles.settingsSection} testID="app-icon-shortcuts-settings">
      <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>
        {strings.settings.app_icon_shortcuts}
      </Text>
      <Text style={[langStyle, theme.secondaryText, { fontSize: 13, marginBottom: 8, textAlign: 'center' }]}>
        {strings.formatString(strings.settings.app_icon_shortcuts_desc, { count: MAX_APP_ICON_SHORTCUTS })}
      </Text>
      {tabs.length === 0 ? (
        <Text style={[langStyle, theme.secondaryText, { fontSize: 13, textAlign: 'center', fontStyle: 'italic' }]}>
          {strings.settings.app_icon_shortcuts_empty}
        </Text>
      ) : (
        <View style={{ flexDirection: isHeb ? 'row-reverse' : 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
          {tabs.map(tab => {
            const pinned = pinnedIds.includes(tab.id);
            const label = (isHeb && tab.heTitle) ? tab.heTitle : shownTitle(tab.title);
            return (
              <TouchableOpacity
                key={tab.id}
                testID={`shortcut-pin-${tab.id}`}
                onPress={() => toggleShortcutPinnedId(tab.id)}
                style={[
                  {
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 16,
                    borderWidth: 1,
                  },
                  pinned
                    ? { borderColor: '#C49A3C', backgroundColor: '#C49A3C22' }
                    : theme.lighterGreyBorder,
                ]}
              >
                <Text style={[langStyle, pinned ? theme.text : theme.secondaryText, { fontSize: 13, fontWeight: pinned ? 'bold' : 'normal' }]}>
                  {`${pinned ? '★ ' : ''}${label}`}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

/**
 * Offline search on or off (searchPrefs.js). Off (the default) keeps no search files - on the
 * 32-bit tablet they were 6.65 GB of the app's 9.6 GB - and search goes to Sefaria online.
 */
export const OfflineSearchSetting = ({ langStyle }) => {
  const globalState = useContext(GlobalStateContext);
  const theme = getTheme(globalState.themeStr);
  const [on, setOn] = useState(null);
  useEffect(() => { loadOfflineSearch().then(setOn); }, []);
  if (on === null) { return null; }
  const choose = value => {
    if (value === on) { return; }
    const apply = async () => {
      setOn(value);
      await setOfflineSearch(value);
      if (value) { syncSoferBooksPacks(globalState.downloadNetworkSetting).catch(() => {}); }
    };
    if (value) { apply(); return; }
    Alert.alert(strings.settings.offline_search, strings.settings.offline_search_off_confirm, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: strings.common.ok, onPress: apply },
    ]);
  };
  return (
    <View style={styles.settingsSection} testID="offline-search-setting">
      <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.settings.offline_search}</Text>
      <ButtonToggleSet
        options={[
          { name: 'on', text: strings.common.on, onPress: () => choose(true) },
          { name: 'off', text: strings.common.off, onPress: () => choose(false) },
        ]}
        lang={globalState.interfaceLanguage}
        active={on ? 'on' : 'off'} />
      <Text style={[langStyle, theme.secondaryText, { fontSize: 13, marginTop: 6, marginHorizontal: 4 }]}>
        {on ? strings.settings.offline_search_on_note : strings.settings.offline_search_off_note}
      </Text>
    </View>
  );
};

/** Keeping the screen on while reading (reader/keepScreenOn.js) */
const keepScreenOnLabels = () => ({
  off: strings.settings.keep_screen_on_off,
  5: strings.settings.keep_screen_on_5,
  10: strings.settings.keep_screen_on_10,
  30: strings.settings.keep_screen_on_30,
  always: strings.settings.keep_screen_on_always,
});
/**
 * "Words quoted from the text: Bold / Plain" - a commentary's quotes of the main text in bold
 * (reader/quoteBold.js; owner, 2026-12-06), as on the website. Plain until changed
 * (owner, 2026-12-22); turned on, Sofer's stored ones are downloaded (packs.js).
 */
export const QuoteBoldSetting = ({ langStyle }) => {
  const globalState = useContext(GlobalStateContext);
  const theme = getTheme(globalState.themeStr);
  const on = useQuotesBold();
  return (
    <View style={styles.settingsSection} testID="quotes-bold-setting">
      <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.settings.quotes_bold}</Text>
      <ButtonToggleSet
        options={[
          { name: 'bold', text: strings.settings.quotes_bold_on, onPress: () => {
            setQuotesBold(true);
            syncSoferBooksPacks(globalState.downloadNetworkSetting, { smallOnly: true }).catch(() => {});
          } },
          { name: 'plain', text: strings.settings.quotes_bold_off, onPress: () => setQuotesBold(false) },
        ]}
        lang={globalState.interfaceLanguage}
        active={on ? 'bold' : 'plain'} />
      <Text style={[langStyle, theme.secondaryText, { fontSize: 13, marginTop: 6, marginHorizontal: 4 }]}>
        {strings.settings.quotes_bold_note}
      </Text>
    </View>
  );
};

/**
 * "Note numbers in the text: Shown / Hidden" - the numbers of the open commentary's notes in the main
 * text, where the print has them (reader/noteNumbers.js; owner, 2026-12-15). Shown until changed.
 */
export const NoteNumbersSetting = ({ langStyle }) => {
  const globalState = useContext(GlobalStateContext);
  const theme = getTheme(globalState.themeStr);
  const on = useNoteNumbers();
  return (
    <View style={styles.settingsSection} testID="note-numbers-setting">
      <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.settings.note_numbers}</Text>
      <ButtonToggleSet
        options={[
          { name: 'shown', text: strings.settings.note_numbers_on, onPress: () => setNoteNumbers(true) },
          { name: 'hidden', text: strings.settings.note_numbers_off, onPress: () => setNoteNumbers(false) },
        ]}
        lang={globalState.interfaceLanguage}
        active={on ? 'shown' : 'hidden'} />
      <Text style={[langStyle, theme.secondaryText, { fontSize: 13, marginTop: 6, marginHorizontal: 4 }]}>
        {strings.settings.note_numbers_note}
      </Text>
    </View>
  );
};

export const KeepScreenOnSetting = ({ langStyle }) => {
  const globalState = useContext(GlobalStateContext);
  const theme = getTheme(globalState.themeStr);
  const [choice, setChoice] = useState(null);
  useEffect(() => {
    loadKeepScreenOn().then(setChoice);
    return subscribeKeepScreenOn(setChoice);
  }, []);
  if (choice === null) { return null; }
  return (
    <View style={styles.settingsSection} testID="keep-screen-on-setting">
      <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.settings.keep_screen_on}</Text>
      <ButtonToggleSet
        options={KEEP_SCREEN_ON_CHOICES.map(c => ({ name: c, text: keepScreenOnLabels()[c], onPress: () => setKeepScreenOn(c) }))}
        lang={globalState.interfaceLanguage}
        active={choice} />
      <Text style={[langStyle, theme.secondaryText, { fontSize: 13, marginTop: 6, marginHorizontal: 4 }]}>
        {strings.settings.keep_screen_on_note}
      </Text>
    </View>
  );
};

/**
 * Shiurim: the opinion shown first wherever measures are shown (shiurim/shiurim.js) (owner, 2026-12-04;
 * no link to the converter here - owner, 2026-12-04: "no need for shiurim converter button on the settings page").
 */
export const ShiurimSetting = ({ langStyle }) => {
  const globalState = useContext(GlobalStateContext);
  const theme = getTheme(globalState.themeStr);
  const opinion = useShiurimOpinion();
  const isHeb = globalState.interfaceLanguage === 'hebrew';
  return (
    <View style={styles.settingsSection} testID="shiurim-setting">
      <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.shiurim.settings_header}</Text>
      <ButtonToggleSet
        options={SHIURIM_OPINIONS.map(o => ({ name: o.id, text: isHeb ? o.he : o.en, onPress: () => setShiurimOpinion(o.id) }))}
        lang={globalState.interfaceLanguage}
        active={opinion} />
    </View>
  );
};

export const SefariaLinksSetting = ({ langStyle }) => {
  const globalState = useContext(GlobalStateContext);
  const theme = getTheme(globalState.themeStr);
  if (Platform.OS !== 'android') { return null; }
  return (
    <View style={styles.settingsSection} testID="sefaria-links-setting">
      <SystemButton onPress={openSefariaLinkSettings} text={strings.settings.open_sefaria_links} />
      <Text style={[langStyle, theme.secondaryText, { fontSize: 13, marginTop: 6, marginHorizontal: 4 }]}>
        {strings.settings.open_sefaria_links_explanation}
      </Text>
    </View>
  );
};

const AppVersionSection = ({ versionNumber, langStyle, headerStyle }) => {
  // changing host in 7 clicks
  const clickCount = useRef(0);
  const [showHostChange, setShowHostChange] = useState(false);
  const [host, setHost] = useState('');
  const handlePress = () => {
    clickCount.current += 1;
    if (clickCount.current === 7) {
      setShowHostChange(true);
      clickCount.current = 0;
    }
  }
  function normalizeUrl(input) {
    input = input.trim();
    if (!/:\/\//.test(input)) {
      input = 'https://' + input;
    }
    if (!input.endsWith('/')) {
      input += '/';
    }
    return input;
  }
  const applyHost = (newHost) => {
    Sefaria.api._baseHost = newHost;
    setShowHostChange(false);
  }
  const handleSubmit = () => applyHost(normalizeUrl(host));
  const handleClear = () => applyHost(defaultBaseHost);

  return (
    <View style={{ marginTop: 10 }}>
      <Text style={[langStyle, ...headerStyle]}>
        {`${strings.settings.app_version}:`}
        <Text onPress={handlePress}> {versionNumber}</Text>
      </Text>
      <Modal visible={showHostChange} transparent animationType="fade" onRequestClose={() => setShowHostChange(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', paddingHorizontal: 20 }}>
          <View style={{ backgroundColor: 'white', borderRadius: 8, padding: 12, flexDirection: 'row', gap: 8 }}>
            <TextInput style={{ flex: 1 }} placeholder="Set host url" onChangeText={setHost} value={host} numberOfLines={1} autoFocus />
            <Button title="Save" onPress={handleSubmit} />
            <Button title="Clear" onPress={handleClear} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const SettingsPage = ({ close, openUri }) => {
  const [numPressesDebug, setNumPressesDebug] = useState(0);
  const globalState = useContext(GlobalStateContext);
  const { themeStr, interfaceLanguage, downloadNetworkSetting } = globalState;
  const { isDisabledObj, setIsDisabledObj, onPackagePress } = usePkgState();
  const theme = getTheme(themeStr);
  const [updatesDisabled, setUpdatesDisabled] = useState(false);
  const checkUpdatesForSettings = abstractUpdateChecker(setUpdatesDisabled, downloadNetworkSetting);
  const scrollRef = useRef(null);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      scrollRef.current?.scrollToEnd({animated: true});
    });
    return () => sub.remove();
  }, []);

  const deleteLibrary = async () => {
    DownloadTracker.cancelDownload(true);
    const booksToDelete = await markLibraryForDeletion();
    setIsDisabledObj(getIsDisabledObj);
    await deleteBooks(booksToDelete);
  };
  const langStyle = interfaceLanguage === "hebrew" ? styles.heInt : styles.enInt;
  return (
    <View style={[styles.menu, theme.menu]}>
      <CategoryColorLine category={"Other"} />
      <View style={[styles.header, theme.header]}>
        <CloseButton onPress={close} />
        <Text style={[langStyle, styles.settingsHeader, theme.text]}>{strings.common.settings.toUpperCase()}</Text>
      </View>

      <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === 'ios'} style={{flex: 1}}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.menuContent}>

          <ButtonToggleSection
            langStyle={langStyle}
          />

          <View style={[styles.readerDisplayOptionsMenuDivider, styles.settingsDivider, theme.readerDisplayOptionsMenuDivider]}/>
          <ContentFilterSettings langStyle={langStyle} />
          <NakdanSettings langStyle={langStyle} />
          <QuoteBoldSetting langStyle={langStyle} />
          <NoteNumbersSetting langStyle={langStyle} />
          <AppIconShortcutsSettings langStyle={langStyle} />

          <View style={[styles.readerDisplayOptionsMenuDivider, styles.settingsDivider, theme.readerDisplayOptionsMenuDivider]}/>
          {/* every library's books in one place: Sefaria's and the others' (LibrariesSettings.js) */}
          <LibrariesSettings
            langStyle={langStyle}
            sefaria={{
              onPackagePress,
              isDisabledObj,
              deleteLibrary,
              checkUpdates: checkUpdatesForSettings,
              updatesBusy: updatesDisabled,
            }}
          />
          <View style={[styles.readerDisplayOptionsMenuDivider, styles.settingsDivider, styles.underOfflinePackages, theme.readerDisplayOptionsMenuDivider]}/>
          <TouchableWithoutFeedback onPress={() => {
            if (numPressesDebug < 6) { setNumPressesDebug(prev => prev + 1); }
            else {
              Sefaria.debugNoLibrary = !Sefaria.debugNoLibrary;
              setNumPressesDebug(0);
              Alert.alert(
                'Debug No Offline Library Mode',
                `You've just ${Sefaria.debugNoLibrary ? "enabled" : "disabled"} debugging without the offline library. You can change this by tapping 'System' 7 times.`,
                [
                  {text: 'OK', onPress: ()=>{}},
                ]
              );
            }
          }}>
            <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.settings.system}</Text>
          </TouchableWithoutFeedback>
          <OfflineSearchSetting langStyle={langStyle} />
          <KeepScreenOnSetting langStyle={langStyle} />
          <ShiurimSetting langStyle={langStyle} />
          <SefariaLinksSetting langStyle={langStyle} />
          <AppVersionSection
            versionNumber={VersionNumber.appVersion}
            langStyle={langStyle}
            headerStyle={[styles.settingsSectionHeader, theme.tertiaryText]}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};
SettingsPage.propTypes = {
  close:   PropTypes.func.isRequired,
  openUri: PropTypes.func.isRequired,
};

const ButtonToggleSection = ({ langStyle }) => {
  const dispatch = useContext(DispatchContext);
  const globalState = useContext(GlobalStateContext);
  const theme = getTheme(globalState.themeStr);
  const setInterfaceLanguage = language => {
    dispatch({
      type: STATE_ACTIONS.setInterfaceLanguage,
      value: language,
      time: Sefaria.util.epoch_time(),
    });
  };
  // not synced with web settings
  const setTextLanguage = language => {
    dispatch({
      type: STATE_ACTIONS.setTextLanguage,
      value: language,
    })
  };
  const setPreferredCustom = custom => {
    dispatch({
      type: STATE_ACTIONS.setPreferredCustom,
      value: custom,
      time: Sefaria.util.epoch_time(),
    });
  };
  // Israel or outside Israel: the parsha in the learning schedules (learningSchedules/calendarLocation.js)
  const setCalendarLocation = location => {
    dispatch({
      type: STATE_ACTIONS.setCalendarLocation,
      value: location,
    });
  };
  const setDownloadNetworkSetting = wifiOnly => {
    dispatch({
      type: STATE_ACTIONS.setDownloadNetworkSetting,
      value: wifiOnly,
    });
    // changing network settings mid-download is problematic. Best is to drop download and request a new one
    if (DownloadTracker.hasEventListener()) {
      DownloadTracker.cancelDownload(true);
      DownloadTracker.removeEventListener();
      downloadUpdate(wifiOnly, false).then(() => {})
    }
  };
  const setReadingHistory = isReadingHistory => {
    const dispatcher = () => (
      dispatch({
        type: STATE_ACTIONS.setReadingHistory,
        value: isReadingHistory,
        time: Sefaria.util.epoch_time(),
      })
    );
    if (!isReadingHistory && globalState.readingHistory) {
      Alert.alert(
        strings.common.delete,
        strings.settings.turning_this_feature_off,
        [
          {text: strings.common.cancel, onPress: ()=>{}},
          {
            text: strings.common.delete,
            onPress: dispatcher,
            style: 'destructive',
          }
        ]
      );
    } else { dispatcher(); }
  };
  const setGroggerActive = isActive => {
    dispatch({
      type: STATE_ACTIONS.setGroggerActive,
      value: isActive,
    });
  };
  const setHebrewFont = font => {
    dispatch({
      type: STATE_ACTIONS.setHebrewFont,
      value: font,
    });
  };
  const setCommentaryFont = font => {
    dispatch({
      type: STATE_ACTIONS.setCommentaryFont,
      value: font,
    });
  };
  const options = {
    interfaceLanguageOptions: generateOptions(['english', 'hebrew'], setInterfaceLanguage),
    textLanguageOptions: generateOptions(['english', 'bilingual', 'hebrew'], setTextLanguage),
    preferredCustomOptions: generateOptions(['sephardi', 'ashkenazi'], setPreferredCustom),
    calendarLocationOptions: generateOptions(['diaspora', 'israel'], setCalendarLocation),
    downloadNetworkSettingOptions: generateOptions(['wifiOnly', 'mobileNetwork'], setDownloadNetworkSetting),
    readingHistoryOptions: generateOptions(['onFem', 'offFem'], setReadingHistory, [true, false]),
    groggerActiveOptions: generateOptions(['on', 'off'], setGroggerActive),
  };
  const hebrewFontOptions = [
    { name: 'FrankSofer', text: strings.reader.font_frank_sofer, onPress: () => setHebrewFont('FrankSofer') },
    { name: 'VilnaSofer', text: strings.reader.font_vilna_sofer, onPress: () => setHebrewFont('VilnaSofer') },
    { name: 'Hadassah', text: strings.reader.font_hadassah, onPress: () => setHebrewFont('Hadassah') },
  ];
  const commentaryFontOptions = [
    { name: 'FrankSofer', text: strings.reader.font_frank_sofer, onPress: () => setCommentaryFont('FrankSofer') },
    { name: 'MekorotRashi', text: strings.reader.font_rashi, onPress: () => setCommentaryFont('MekorotRashi') },
    { name: 'VilnaSofer', text: strings.reader.font_vilna_sofer, onPress: () => setCommentaryFont('VilnaSofer') },
    { name: 'Hadassah', text: strings.reader.font_hadassah, onPress: () => setCommentaryFont('Hadassah') },
  ];
  /* stateKey prop is used for testing */
  const toggleButtons = ['textLanguage', 'interfaceLanguage', 'readingHistory', 'preferredCustom', 'calendarLocation', 'downloadNetworkSetting'];
  if (Sefaria.isGettinToBePurimTime()) { toggleButtons.push('groggerActive'); }
  return (
    <View>
      {toggleButtons.map(s => (
        <View style={styles.settingsSection} key={s} stateKey={s}>
          <View>
            <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.getString(SETTINGS_HEADER_STRING_IDS[s])}</Text>
          </View>
          <ButtonToggleSet
            options={options[`${s}Options`]}
            lang={globalState.interfaceLanguage}
            active={globalState[s]} />
        </View>))}
      <View style={styles.settingsSection} key="hebrewFont">
        <View>
          <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.reader.font}</Text>
        </View>
        <ButtonToggleSet
          options={hebrewFontOptions}
          lang={globalState.interfaceLanguage}
          active={globalState.hebrewFont || 'FrankSofer'} />
      </View>
      <View style={styles.settingsSection} key="commentaryFont">
        <View>
          <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText]}>{strings.reader.commentary_font}</Text>
        </View>
        <ButtonToggleSet
          options={commentaryFontOptions}
          lang={globalState.interfaceLanguage}
          active={globalState.commentaryFont || 'FrankSofer'} />
      </View>
    </View>
  );
};

const OfflinePackageList = ({ isDisabledObj, onPackagePress }) => {
  return (
    <View style={styles.settingsOfflinePackages}>
      {
        /*
        * Note the usage of Global state here. Having a context manager or reducer (useContext or useReducer) might
        * be a better way to handle this data. Or possibly a Prop on a higher level component.
        *
        * This works because after initialization we change state on ReaderApp and force a re-render. Clicking a package
        * works because we change state on a click to PackageComponent. Essentially the changes to packages are caught
        * in the re-render. We aren't tuned in to changes to PackagesState or the Package objects directly and are
        * relying on peripheral changes in order to render the correct result.
        */
        Object.values(PackagesState).sort((a, b) => a.order - b.order).map(p => {
          return (
            <View key={p.name}>
              <PackageComponent onPackagePress={onPackagePress} packageObj={p} isDisabledObj={isDisabledObj}/>
            </View>
          )
        })
      }

  </View>
  );
};

const PackageComponent = ({ packageObj, onPackagePress, isDisabledObj }) => {
  const isSelected = packageObj.clicked;

  // clicking multiple times in succession causes issues and is likely a mistake. Give a small timeout to prevent double clicks
  const [doubleTap, setDoubleTap] = useState(false);
  const preventDoubleTap = () => {
    setDoubleTap(true);
    setTimeout(() => setDoubleTap(false), 1500);
  };

  const onPress = doubleTap ? () => {} : async () => {
    preventDoubleTap();
    await onPackagePress(packageObj);
  };

  return (
    <View key={packageObj.name}>
      <LibraryNavButton
        catColor={Sefaria.palette.categoryColor(packageObj.jsonData.color)}
        enText={packageObj.name}
        heText={packageObj.jsonData['he']}
        count={`${Math.round(packageObj.jsonData['size'] / 1e6)}mb`  /* NOTE: iOS uses 1e6 def of mb*/ }
        onPress={onPress}
        onPressCheckBox={onPress}
        checkBoxSelected={0+isSelected}
        buttonStyle={{margin: 0, padding: 0, opacity: isDisabledObj[packageObj.en] ? 0.6 : 1.0}}
      />
      <ConditionalProgressWrapper
        conditionMethod={ (state, props) => state && state.downloadNotification === props.packageName}
        initialValue={DownloadTracker.getDownloadStatus()}
        downloader={DownloadTracker}
        listenerName={`PackageComponent${packageObj.name}`}
        packageName={packageObj.name}
      >
      <SefariaProgressBar
        download={DownloadTracker}
        identity={'SettingsPage'}
        downloadSize={packageObj.jsonData.size} />
      </ConditionalProgressWrapper>
    </View>
  )
};
PackageComponent.propTypes = {
  packageObj: PropTypes.instanceOf(Package).isRequired,
  onPackagePress: PropTypes.func.isRequired,
  isDisabledObj: PropTypes.object
};

export default SettingsPage;
