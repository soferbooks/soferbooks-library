'use strict';
/**
 * A measure in modern units under every opinion, the reader's own first (shiurim/shiurim.js): in the
 * connections panel's Measurements, above the definitions when a measure is looked up in the dictionary, and at
 * the top of Search for a measure typed there. "Open converter" opens the converter page on it.
 */
import PropTypes from 'prop-types';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useGlobalState } from '../Hooks';
import strings from '../LocalizedStrings';
import { UNITS, opinionRows, unitLabel } from './shiurim';
import { getShiurimOpinion, loadShiurimOpinion, subscribeShiurimOpinion } from './shiurimPrefs';

/** A kind's name (written out, so the string checks see each id) */
export const kindLabel = kind => ({
  length: strings.shiurim.kind_length,
  area: strings.shiurim.kind_area,
  volume: strings.shiurim.kind_volume,
  weight: strings.shiurim.kind_weight,
  time: strings.shiurim.kind_time,
}[kind]);

/** The reader's opinion, kept current when it changes in Settings or on the converter page */
export const useShiurimOpinion = () => {
  const [opinion, setOpinion] = useState(getShiurimOpinion());
  useEffect(() => {
    loadShiurimOpinion().then(setOpinion);
    return subscribeShiurimOpinion(setOpinion);
  }, []);
  return opinion;
};

export const ShiurCard = ({ id, amount = 1, text, onOpenConverter, testID, wholeCardOpens = false }) => {
  const { theme, interfaceLanguage } = useGlobalState();
  const opinion = useShiurimOpinion();
  const u = UNITS[id];
  if (!u) { return null; }
  const isHeb = interfaceLanguage === 'hebrew';
  const rows = opinionRows(id, amount, opinion);
  const title = isHeb ? (text || unitLabel(id, amount, 'he')) : `${unitLabel(id, amount, 'en')}${text ? ` · ${text}` : ''}`;
  const dir = isHeb ? local.rtl : null;
  const align = isHeb ? local.right : null;
  // (in the Measurements list the whole card opens the converter on its measure, a › by its title -
  //  not an "Open converter" under every card: owner, 2026-12-04)
  const tapCard = wholeCardOpens && onOpenConverter;
  const Card = tapCard ? TouchableOpacity : View;
  const cardProps = tapCard ? { onPress: () => onOpenConverter(id, amount), accessibilityRole: 'button', accessibilityHint: strings.shiurim.open_converter } : {};
  return (
    <Card style={[local.card, theme.lighterGreyBorder]} testID={testID || `shiur-card-${id}`} {...cardProps}>
      <View style={[local.titleRow, dir]}>
        <Text style={[local.title, theme.text, align, { flexShrink: 1 }]}>{title}</Text>
        {tapCard ? <Text style={[local.chevron, theme.secondaryText]}>{isHeb ? '‹' : '›'}</Text> : null}
      </View>
      <Text style={[local.kind, theme.secondaryText, align]}>{kindLabel(u.kind)}</Text>
      {rows.map(r => (
        <View key={r.id} style={[local.row, theme.lighterGreyBorder, dir]}>
          <Text style={[local.name, theme.secondaryText, align]} numberOfLines={2}>{isHeb ? r.he : r.en}</Text>
          <View style={isHeb ? local.valueHe : local.value}>
            <Text style={[local.figure, theme.text]}>{r.text}</Text>
            {r.strict ? <Text style={[local.strict, theme.secondaryText]}>{`${strings.shiurim.strict}: ${r.strict}`}</Text> : null}
          </View>
        </View>
      ))}
      {onOpenConverter && !tapCard ? (
        <TouchableOpacity onPress={() => onOpenConverter(id, amount)} accessibilityRole="button" style={[local.open, dir]}>
          <Text style={[local.openText, theme.brandColorText]}>{strings.shiurim.open_converter}</Text>
        </TouchableOpacity>
      ) : null}
    </Card>
  );
};
ShiurCard.propTypes = {
  id: PropTypes.string.isRequired,
  amount: PropTypes.number,
  text: PropTypes.string,
  onOpenConverter: PropTypes.func,
  wholeCardOpens: PropTypes.bool,
};

/** The connections panel's Measurements: every measure in the passage on screen */
export const MeasurementsBox = ({ measurements, onOpenConverter }) => {
  const { theme, interfaceLanguage } = useGlobalState();
  const isHeb = interfaceLanguage === 'hebrew';
  return (
    <ScrollView contentContainerStyle={local.box}>
      {(measurements || []).map((m, i) => (
        <ShiurCard key={`${m.id}|${m.amount}|${i}`} id={m.id} amount={m.amount} text={m.text} onOpenConverter={onOpenConverter} wholeCardOpens />
      ))}
      <Text style={[local.note, theme.secondaryText, isHeb ? local.right : null]}>{strings.shiurim.note}</Text>
    </ScrollView>
  );
};
MeasurementsBox.propTypes = {
  measurements: PropTypes.array,
  onOpenConverter: PropTypes.func,
};

const local = StyleSheet.create({
  box: { padding: 12, paddingBottom: 80 },
  card: { borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 10 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '500' },
  chevron: { fontSize: 22, marginStart: 8 },
  kind: { fontSize: 13, marginBottom: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth },
  rtl: { flexDirection: 'row-reverse' },
  right: { textAlign: 'right', writingDirection: 'rtl' },
  name: { fontSize: 14, flexShrink: 1, marginEnd: 8 },
  value: { alignItems: 'flex-end' },
  valueHe: { alignItems: 'flex-start' },
  figure: { fontSize: 15, fontWeight: '500' },
  strict: { fontSize: 12 },
  open: { marginTop: 8 },
  openText: { fontSize: 14 },
  note: { fontSize: 13, marginTop: 4, marginHorizontal: 4 },
});
