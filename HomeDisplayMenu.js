'use strict';

/**
 * The home page's Aa menu (owner, 2026-12-08: "make the Aa menu on the home screen more comprehensive. add app
 * colors, separate menu and sefer languages"). Until then the button only switched the sefer language between
 * Hebrew and English, and the menus followed it. Now it opens a small menu:
 *   - App colors: light, cream, dark (the reader's Color, for the whole app)
 *   - Menu language: the app's own words (interfaceLanguage, Settings' "App Language")
 *   - Sefer language: book names and the text of each sefer (textLanguage, Settings' "Text Language")
 *   - Font: the Hebrew text's font
 * Each is the same setting as in Settings, so the two always agree.
 */
import React, { useContext, useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, TouchableWithoutFeedback, View, StyleSheet } from 'react-native';
import { DispatchContext, STATE_ACTIONS } from './StateManager';
import { useGlobalState } from './Hooks';
import { ButtonToggleSet, Icon } from './Misc';
import Sefaria from './sefaria';
import styles from './Styles';
import strings from './LocalizedStrings';

/** The rows of the menu: [{key, label, note?, active, options: [{name, text, onPress}]}] */
export const homeDisplayRows = (state, set) => {
  const option = (name, text, onPress) => ({ name, text, onPress });
  return [
    {
      key: 'color', label: strings.settings.app_colors, active: state.themeStr,
      options: [
        option('white', strings.a11y.theme_light, () => set.theme('white')),
        option('cream', strings.a11y.theme_cream, () => set.theme('cream')),
        option('black', strings.a11y.theme_dark, () => set.theme('black')),
      ],
    },
    {
      key: 'interfaceLanguage', label: strings.settings.menu_language, active: state.interfaceLanguage,
      options: [
        option('english', strings.languages.english, () => set.interfaceLanguage('english')),
        option('hebrew', strings.languages.hebrew, () => set.interfaceLanguage('hebrew')),
      ],
    },
    {
      // (the reader's own setting: textLanguage may be the open tab's - StateManager setTextLanguage fromTab)
      key: 'textLanguage', label: strings.settings.sefer_language, note: strings.settings.sefer_language_note,
      active: state.savedTextLanguage || state.textLanguage,
      options: [
        option('english', strings.languages.english, () => set.textLanguage('english')),
        option('bilingual', strings.settings.bilingual, () => set.textLanguage('bilingual')),
        option('hebrew', strings.languages.hebrew, () => set.textLanguage('hebrew')),
      ],
    },
    {
      key: 'hebrewFont', label: strings.reader.font, active: state.hebrewFont || 'FrankSofer',
      options: [
        option('FrankSofer', strings.reader.font_frank_sofer, () => set.hebrewFont('FrankSofer')),
        option('VilnaSofer', strings.reader.font_vilna_sofer, () => set.hebrewFont('VilnaSofer')),
        option('Hadassah', strings.reader.font_hadassah, () => set.hebrewFont('Hadassah')),
      ],
    },
  ];
};

const HomeDisplayMenu = () => {
  const state = useGlobalState();
  const { theme, interfaceLanguage } = state;
  const dispatch = useContext(DispatchContext);
  const [open, setOpen] = useState(false);
  const isHeb = interfaceLanguage === 'hebrew';
  const langStyle = isHeb ? styles.heInt : styles.enInt;
  const set = {
    theme: value => dispatch({ type: STATE_ACTIONS.setTheme, value }),
    interfaceLanguage: value => dispatch({ type: STATE_ACTIONS.setInterfaceLanguage, value, time: Sefaria.util.epoch_time() }),
    textLanguage: value => dispatch({ type: STATE_ACTIONS.setTextLanguage, value }),
    hebrewFont: value => dispatch({ type: STATE_ACTIONS.setHebrewFont, value }),
  };
  return (
    <>
      <TouchableOpacity style={[styles.languageToggle, theme.languageToggle]} onPress={() => setOpen(true)}
        accessibilityRole="button" accessibilityLabel={strings.settings.display_menu} testID="home-display-menu">
        <Icon name="a_aleph" length={15} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <TouchableWithoutFeedback onPress={() => setOpen(false)}>
          <View style={local.backdrop}>
            <TouchableWithoutFeedback>
              {/* (in a ScrollView as in Settings: ButtonToggleSet's row is flex: 1, nothing outside one) */}
              <ScrollView style={[local.panel, theme.mainTextPanel]} contentContainerStyle={local.panelContent}>
                {homeDisplayRows(state, set).map(row => (
                  <View key={row.key} style={local.row}>
                    <Text style={[langStyle, styles.settingsSectionHeader, theme.tertiaryText, local.label]}>{row.label}</Text>
                    {row.note ? <Text style={[langStyle, theme.secondaryText, local.note]}>{row.note}</Text> : null}
                    <ButtonToggleSet options={row.options} active={row.active} />
                  </View>
                ))}
              </ScrollView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
};

const local = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-start', paddingTop: 70, paddingHorizontal: 12 },
  panel: { borderRadius: 8, maxWidth: 520, width: '100%', alignSelf: 'center', flexGrow: 0 },
  panelContent: { paddingHorizontal: 12, paddingVertical: 8 },
  row: { marginVertical: 6 },
  label: { marginBottom: 4 },
  note: { fontSize: 12, textAlign: 'center', marginBottom: 6 },
});

export default HomeDisplayMenu;
