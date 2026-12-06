'use strict';
/**
 * The shiurim converter (owner, 2026-12-04: "a spot on the app that will auto convert shiurim for u to
 * modern ones"; 2026-12-06: what Torah Units Converter has, but its Rambam opinion - area, its many
 * units, every modern unit, a note with sources on each, saved, share and recent): a kind (length, area,
 * volume, weight, time), an amount and a unit - a Torah measure or a modern one. A Torah measure: its
 * size in modern units under every opinion, the reader's own first. Below, the amount in every other
 * Torah measure and every modern unit, by the reader's opinion; tapping one converts from it.
 * Opened from a measure in the text (its "Open converter", with that measure filled in), from Search
 * and from the home page.
 */
import PropTypes from 'prop-types';
import React, { useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { BackButtonRow, ButtonToggleSet, Header } from '../Misc';
import { useGlobalState } from '../Hooks';
import { BRAND_NAVY } from '../Styles';
import strings from '../LocalizedStrings';
import {
  KINDS, OPINIONS, UNITS, MODERN, unitsOfKind, modernOfKind, convertAll, fmtAmount, byOpinion, kindOf,
  opinionRows, unitLabel, unitName, modernOne, plainNumber,
} from './shiurim';
import { noteFor } from './notes';
import { ShiurCard, useShiurimOpinion, kindLabel } from './ShiurCard';
import { setShiurimOpinion } from './shiurimPrefs';
import { useShiurimSaved, toggleSaved, addRecent, clearRecent } from './shiurimSaved';

const DEFAULT_UNIT = { length: 'amah', area: 'beis_seah', volume: 'reviis', weight: 'dinar', time: 'hiluch_mil' };

/** "20 amos" / "2 meters" (a modern unit: its plural name, or "1 meters" read as "1 meter" is not worth a table) */
export const amountLabel = (id, amount, lang = 'en') => (UNITS[id]
  ? unitLabel(id, amount, lang)
  : `${fmtAmount(amount)} ${amount === 1 ? modernOne(id, lang) : unitName(id, lang)}`);

/** The text shared for a conversion: every opinion for a Torah measure; a modern unit in the Torah measures, by `opinion` */
export const shareText = (id, amount, opinion, lang = 'en') => {
  const head = amountLabel(id, amount, lang);
  const opinionName = o => { const x = OPINIONS.find(p => p.id === o); return x ? x[lang] : ''; };
  if (UNITS[id]) {
    const rows = opinionRows(id, amount, opinion).map(r => `${r[lang]}: ${r.text}${r.strict ? ` (${strings.shiurim.strict}: ${r.strict})` : ''}`);
    return [head, ...rows].join('\n');
  }
  const { torah } = convertAll(id, amount, opinion);
  const by = byOpinion(id) ? ` - ${strings.shiurim.by_opinion.replace('{name}', opinionName(opinion))}` : '';
  return [`${head}${by}`, ...torah.map(t => `${unitName(t.id, lang)}: ${fmtAmount(t.amount)}`)].join('\n');
};

// (a figure tapped to convert from: its first figures, not 0.00012500000000000003)
const asInput = n => (n > 0 && n < 1e-6 ? plainNumber(n, 6) : `${Number(n.toPrecision(6))}`);

export const ShiurimPage = ({ close, start }) => {
  const { theme, interfaceLanguage } = useGlobalState();
  const isHeb = interfaceLanguage === 'hebrew';
  const lang = isHeb ? 'he' : 'en';
  const opinion = useShiurimOpinion();
  const { saved, recent } = useShiurimSaved();
  const startUnit = start && (UNITS[start.id] || MODERN[start.id]) ? start.id : 'amah';
  const [unit, setUnit] = useState(startUnit);
  const [amountText, setAmountText] = useState(start && start.amount ? `${start.amount}` : '1');
  const kind = kindOf(unit);
  const parsed = Number(amountText.replace(',', '.'));
  const amount = amountText.trim() && isFinite(parsed) && parsed >= 0 ? parsed : null;
  const align = isHeb ? local.right : null;
  const dir = isHeb ? local.rtl : null;
  const chooseKind = k => setUnit(DEFAULT_UNIT[k]);
  const open = (id, n) => { setUnit(id); setAmountText(asInput(n)); };
  const opinionName = (OPINIONS.find(o => o.id === opinion) || OPINIONS[0])[lang];
  const note = noteFor(unit, lang);
  const isSavedNow = amount != null && saved.some(e => e.id === unit && e.amount === amount);
  const results = amount != null ? convertAll(unit, amount, opinion) : { torah: [], modern: [] };

  // (a conversion looked at for a moment goes into Recent)
  useEffect(() => {
    if (amount == null || amount === 0) { return undefined; }
    const t = setTimeout(() => addRecent(unit, amount), 1500);
    return () => clearTimeout(t);
  }, [unit, amount]);

  const chip = (id, on) => (
    <TouchableOpacity key={id} onPress={() => setUnit(id)} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={[local.unit, theme.lighterGreyBorder, on ? local.unitOn : null]}>
      <Text style={[local.unitText, on ? local.unitOnText : theme.text]}>{unitName(id, lang)}</Text>
    </TouchableOpacity>
  );
  const resultList = (title, rows) => (rows.length ? (
    <View style={[local.card, theme.lighterGreyBorder]}>
      <Text style={[local.label, theme.tertiaryText, align]}>{title}</Text>
      {rows.map(o => (
        <TouchableOpacity key={o.id} onPress={() => open(o.id, o.amount)} accessibilityRole="button"
          style={[local.row, theme.lighterGreyBorder, dir]} testID={`shiurim-result-${o.id}`}>
          <Text style={[local.name, theme.secondaryText, align]}>{unitName(o.id, lang)}</Text>
          <Text style={[local.figure, theme.text]}>{fmtAmount(o.amount)}</Text>
        </TouchableOpacity>
      ))}
    </View>
  ) : null);
  const list = (title, entries, extra) => (entries.length ? (
    <View style={local.section}>
      <View style={[local.listHead, dir]}>
        <Text style={[local.label, theme.tertiaryText]}>{title}</Text>
        {extra}
      </View>
      <View style={[local.units, dir, { marginVertical: 0 }]}>
        {entries.map(e => (
          <TouchableOpacity key={`${e.id}|${e.amount}`} onPress={() => open(e.id, e.amount)} accessibilityRole="button"
            style={[local.unit, theme.lighterGreyBorder]}>
            <Text style={[local.unitText, theme.text]}>{amountLabel(e.id, e.amount, lang)}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  ) : null);
  const byMine = byOpinion(unit) ? ` · ${strings.shiurim.by_opinion.replace('{name}', opinionName)}` : '';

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
              options={OPINIONS.map(o => ({ name: o.id, text: o[lang], onPress: () => setShiurimOpinion(o.id) }))}
              active={opinion} />
          </View>
        ) : null}
        <View style={[local.section, local.amountRow, dir]}>
          <Text style={[local.label, theme.tertiaryText]}>{strings.shiurim.amount}</Text>
          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            keyboardType="decimal-pad"
            style={[local.input, theme.text, theme.lighterGreyBorder]}
            accessibilityLabel={strings.shiurim.amount}
            testID="shiurim-amount" />
        </View>
        <Text style={[local.label, theme.tertiaryText, align, local.section]}>{strings.shiurim.torah_units}</Text>
        <View style={[local.units, dir]}>
          {unitsOfKind(kind).map(id => chip(id, id === unit))}
        </View>
        {modernOfKind(kind).length ? (
          <>
            <Text style={[local.label, theme.tertiaryText, align]}>{strings.shiurim.modern_units}</Text>
            <View style={[local.units, dir]}>
              {modernOfKind(kind).map(id => chip(id, id === unit))}
            </View>
          </>
        ) : null}
        {note ? <Text style={[local.about, theme.secondaryText, align]} testID="shiurim-note">{note}</Text> : null}
        {amount == null ? (
          <Text style={[local.label, theme.secondaryText, align]}>{strings.shiurim.enter_amount}</Text>
        ) : (
          <>
            <View style={[local.actions, dir]}>
              <TouchableOpacity onPress={() => toggleSaved(unit, amount)} accessibilityRole="button" accessibilityState={{ selected: isSavedNow }}
                style={[local.action, theme.lighterGreyBorder]} testID="shiurim-save">
                <Text style={[local.actionText, theme.text]}>{`${isSavedNow ? '♥' : '♡'} ${isSavedNow ? strings.shiurim.saved : strings.shiurim.save}`}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => Share.share({ message: shareText(unit, amount, opinion, lang) }).catch(() => {})}
                accessibilityRole="button" style={[local.action, theme.lighterGreyBorder]} testID="shiurim-share">
                <Text style={[local.actionText, theme.text]}>{strings.shiurim.share}</Text>
              </TouchableOpacity>
            </View>
            {UNITS[unit] ? <ShiurCard id={unit} amount={amount} testID="shiurim-answer" /> : null}
            {resultList(`${strings.shiurim.in_other_units}${MODERN[unit] ? byMine : ''}`, results.torah)}
            {resultList(`${strings.shiurim.in_modern_units}${UNITS[unit] ? byMine : ''}`, results.modern)}
          </>
        )}
        {list(strings.shiurim.saved_list, saved)}
        {list(strings.shiurim.recent, recent, (
          <TouchableOpacity onPress={clearRecent} accessibilityRole="button">
            <Text style={[local.label, theme.brandColorText]}>{strings.shiurim.clear_recent}</Text>
          </TouchableOpacity>
        ))}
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
  units: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  unit: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, margin: 3 },
  unitOn: { backgroundColor: BRAND_NAVY, borderColor: BRAND_NAVY },
  unitText: { fontSize: 14 },
  unitOnText: { fontSize: 14, color: '#fff' },
  about: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  actions: { flexDirection: 'row', marginBottom: 10 },
  action: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6, marginEnd: 8 },
  actionText: { fontSize: 14 },
  listHead: { flexDirection: 'row', justifyContent: 'space-between' },
  card: { borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 14, flexShrink: 1, marginEnd: 8 },
  figure: { fontSize: 15, fontWeight: '500' },
  note: { fontSize: 13, marginTop: 10 },
});

export default ShiurimPage;
