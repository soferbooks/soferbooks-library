'use strict';
/**
 * The shiurim converter (owner, 2026-12-04: "a spot on the app that will auto convert shiurim for u to
 * modern ones"): a kind (length, volume, weight, time), an amount and a unit; the answer in modern
 * units under every opinion, the reader's own first, and the amount in the other Torah units.
 * Opened from a measure in the text (its "Open converter", with that measure filled in), from Settings,
 * from Search and from the home page.
 */
import PropTypes from 'prop-types';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { BackButtonRow, ButtonToggleSet, Header } from '../Misc';
import { useGlobalState } from '../Hooks';
import { BRAND_NAVY } from '../Styles';
import strings from '../LocalizedStrings';
import { KINDS, OPINIONS, UNITS, unitsOfKind, inOtherUnits, fmtAmount, byOpinion } from './shiurim';
import { ShiurCard, useShiurimOpinion, kindLabel } from './ShiurCard';
import { setShiurimOpinion } from './shiurimPrefs';

const DEFAULT_UNIT = { length: 'amah', volume: 'reviis', weight: 'dinar', time: 'hiluch_mil' };

export const ShiurimPage = ({ close, start }) => {
  const { theme, interfaceLanguage } = useGlobalState();
  const isHeb = interfaceLanguage === 'hebrew';
  const opinion = useShiurimOpinion();
  const startUnit = start && UNITS[start.id] ? start.id : 'amah';
  const [unit, setUnit] = useState(startUnit);
  const [amountText, setAmountText] = useState(start && start.amount ? `${start.amount}` : '1');
  const kind = UNITS[unit].kind;
  const parsed = Number(amountText.replace(',', '.'));
  const amount = amountText.trim() && isFinite(parsed) && parsed >= 0 ? parsed : null;
  const align = isHeb ? local.right : null;
  const chooseKind = k => setUnit(DEFAULT_UNIT[k]);
  return (
    <View style={[{ alignSelf: 'stretch', flex: 1 }, theme.mainTextPanel]} testID="shiurim-page">
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <BackButtonRow onPress={close} />
        <Header titleKey={'shiurim.title'} />
        <View style={local.section}>
          <ButtonToggleSet
            options={KINDS.map(k => ({ name: k, text: kindLabel(k), onPress: () => chooseKind(k) }))}
            active={kind} />
        </View>
        {byOpinion(unit) ? (
          <View style={local.section}>
            <Text style={[local.label, theme.tertiaryText, align]}>{strings.shiurim.your_opinion}</Text>
            <ButtonToggleSet
              options={OPINIONS.map(o => ({ name: o.id, text: isHeb ? o.he : o.en, onPress: () => setShiurimOpinion(o.id) }))}
              active={opinion} />
          </View>
        ) : null}
        <View style={[local.section, local.amountRow, isHeb ? local.rtl : null]}>
          <Text style={[local.label, theme.tertiaryText]}>{strings.shiurim.amount}</Text>
          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            keyboardType="decimal-pad"
            style={[local.input, theme.text, theme.lighterGreyBorder]}
            accessibilityLabel={strings.shiurim.amount}
            testID="shiurim-amount" />
        </View>
        <View style={[local.units, isHeb ? local.rtl : null]}>
          {unitsOfKind(kind).map(id => (
            <TouchableOpacity key={id} onPress={() => setUnit(id)} accessibilityRole="button" accessibilityState={{ selected: id === unit }}
              style={[local.unit, theme.lighterGreyBorder, id === unit ? local.unitOn : null]}>
              <Text style={[local.unitText, id === unit ? local.unitOnText : theme.text]}>{isHeb ? UNITS[id].he : UNITS[id].en}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {amount == null ? (
          <Text style={[local.label, theme.secondaryText, align]}>{strings.shiurim.enter_amount}</Text>
        ) : (
          <>
            <ShiurCard id={unit} amount={amount} testID="shiurim-answer" />
            {kind !== 'time' ? (
              <View style={[local.card, theme.lighterGreyBorder]}>
                <Text style={[local.label, theme.tertiaryText, align]}>{strings.shiurim.in_other_units}</Text>
                {inOtherUnits(unit, amount).map(o => (
                  <View key={o.id} style={[local.row, theme.lighterGreyBorder, isHeb ? local.rtl : null]}>
                    <Text style={[local.name, theme.secondaryText]}>{isHeb ? UNITS[o.id].he : UNITS[o.id].en}</Text>
                    <Text style={[local.figure, theme.text]}>{fmtAmount(o.amount)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
        <Text style={[local.note, theme.secondaryText, align]}>{strings.shiurim.note}</Text>
        <Text style={[local.note, theme.secondaryText, align]}>{strings.shiurim.sources}</Text>
      </ScrollView>
    </View>
  );
};
ShiurimPage.propTypes = {
  close: PropTypes.func.isRequired,
  start: PropTypes.shape({ id: PropTypes.string, amount: PropTypes.number }),
};

const local = StyleSheet.create({
  section: { marginTop: 12 },
  label: { fontSize: 14, marginBottom: 6 },
  rtl: { flexDirection: 'row-reverse' },
  right: { textAlign: 'right', writingDirection: 'rtl' },
  amountRow: { flexDirection: 'row', alignItems: 'center' },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6, minWidth: 90, marginHorizontal: 10, fontSize: 16, textAlign: 'center' },
  units: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 12 },
  unit: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, margin: 3 },
  unitOn: { backgroundColor: BRAND_NAVY, borderColor: BRAND_NAVY },
  unitText: { fontSize: 14 },
  unitOnText: { fontSize: 14, color: '#fff' },
  card: { borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 14 },
  figure: { fontSize: 15, fontWeight: '500' },
  note: { fontSize: 13, marginTop: 10 },
});

export default ShiurimPage;
