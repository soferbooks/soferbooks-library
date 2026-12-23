'use strict';

/**
 * The "Beta" label of SoferBooks' own editions read from old prints by computer (OCR), and the way to
 * correct them (owner, 2026-12-19: "add a beta label to the app and invite user to correct anything that
 * may be wrong"). A book is one when the Sofer Library's catalogue says so (extras/sofer.js: betaBooks).
 *
 *   short  "Beta" beside a comment's or a book's name
 *   full   "Beta · Found a mistake? Tell us" at the head of the book and of each of its sections
 *
 * Tapped: what it means, and "Report a mistake" (an email to SoferBooks, as Report Error: reportError.js).
 */
import React from 'react';
import PropTypes from 'prop-types';
import { Alert, StyleSheet, Text, TouchableOpacity } from 'react-native';
import strings from '../LocalizedStrings';
import styles from '../Styles';

export const explainBeta = onReport => Alert.alert(strings.beta.label, strings.beta.about, [
  { text: onReport ? strings.common.cancel : strings.common.ok, style: 'cancel' },
  ...(onReport ? [{ text: strings.beta.report, onPress: onReport }] : []),
]);

const BetaNote = ({ short = false, onReport = null, theme, interfaceLanguage, style = null }) => {
  const hebrew = interfaceLanguage === 'hebrew';
  return (
    <TouchableOpacity onPress={() => explainBeta(onReport)} accessibilityRole="button" hitSlop={8}
      testID="beta-note" style={[short ? local.short : local.full, style]}>
      <Text style={[hebrew ? styles.heInt : styles.enInt, local.text, theme && theme.secondaryText]}>
        <Text style={local.label}>{strings.beta.label}</Text>
        {short ? null : ` · ${strings.beta.invite}`}
      </Text>
    </TouchableOpacity>
  );
};
BetaNote.propTypes = {
  short:             PropTypes.bool,
  onReport:          PropTypes.func,
  theme:             PropTypes.object,
  interfaceLanguage: PropTypes.string,
  style:             PropTypes.oneOfType([PropTypes.object, PropTypes.array]),
};

const local = StyleSheet.create({
  full: { alignSelf: 'center', marginTop: -4, marginBottom: 12, marginHorizontal: 30 },
  short: { alignSelf: 'flex-start' },
  text: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  label: { fontWeight: 'bold' },
});

export default BetaNote;
