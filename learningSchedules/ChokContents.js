/**
 * Chok LeYisrael's table of contents: every parsha, and each of its days (Thursday night - ליל
 * שישי - among them); a day opens in the same tab (ReaderApp.openChokDayFromPicker). The day page
 * is the reader's sheet mode, which has no book contents of its own: the contents page showed only
 * a spinner (owner, 2026-11-22: "make it that u can go to any parsha and day from there").
 */
import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { FlatList, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { CloseButton } from '../Misc';
import styles from '../Styles';
import strings from '../LocalizedStrings';
import { useGlobalState } from '../Hooks';
import { PARSHIOT_HE, DAYS, THURSDAY_NIGHT } from './chokDay';
import { WEEK_DAY_KEYS, chokSheetRef, keysOfChokRef, parseKey } from './chokSheet';

const dayOf = key => (key === THURSDAY_NIGHT.key ? THURSDAY_NIGHT : DAYS.find(d => d.key === key));

const ChokContents = ({ currentRef, close, openDay, parshiot = null }) => {
  const { theme, interfaceLanguage } = useGlobalState();
  const current = useMemo(() => new Set(keysOfChokRef(currentRef || '')), [currentRef]);
  const currentParsha = useMemo(() => {
    const k = [...current][0];
    const p = k && parseKey(k);
    return p ? p.parshaHe : null;
  }, [current]);
  // (parshiot: another learning's own list - Shnayim Mikra's aliyot, learningSchedules/shnayimMikra.js shnayimContents)
  const list = useMemo(() => parshiot || PARSHIOT_HE.map(he => ({
    key: he, he, current: he === currentParsha,
    days: WEEK_DAY_KEYS.map(k => ({ key: k, he: dayOf(k).he, ref: chokSheetRef([`${he}|${k}`]), active: current.has(`${he}|${k}`) })),
  })), [parshiot, current, currentParsha]);
  const start = Math.max(0, list.findIndex(p => p.current));
  const langStyle = interfaceLanguage === 'hebrew' ? styles.heInt : styles.enInt;
  const renderItem = ({ item: parsha }) => (
    <View style={[local.parsha, theme.lighterGreyBorder]}>
      <Text style={[styles.he, local.parshaName, theme.text]}>{`פרשת ${parsha.he}`}</Text>
      <View style={local.days}>
        {parsha.days.map(({ key, he, ref, active }) => {
          return (
            <TouchableOpacity
              key={key}
              onPress={() => openDay(ref)}
              style={[styles.choiceButton, styles.boxShadow, theme.mainTextPanel, theme.lighterGreyBorder, local.day, active ? styles.choiceButtonActive : null]}
              accessibilityRole="button"
              testID={`chok-day-${parsha.he}|${key}`}
            >
              <Text style={[local.dayText, theme.text, active ? local.dayTextActive : null]}>{he}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
  return (
    <View style={[styles.menu, theme.menu]}>
      <View style={[styles.header, theme.header]}>
        <CloseButton onPress={close} />
        <Text style={[langStyle, styles.textTocHeaderTitle, styles.textCenter, theme.text]}>{strings.reader.table_of_contents}</Text>
        <View style={{ width: 40 }} />
      </View>
      <FlatList
        data={list}
        keyExtractor={p => p.key}
        renderItem={renderItem}
        initialScrollIndex={start}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        contentContainerStyle={{ paddingBottom: 40 }}
      />
    </View>
  );
};

const ROW_HEIGHT = 126;
const local = StyleSheet.create({
  parsha: { height: ROW_HEIGHT, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1 },
  parshaName: { fontSize: 22, textAlign: 'right', writingDirection: 'rtl' },
  days: { flexDirection: 'row-reverse', flexWrap: 'wrap', marginTop: 6 },
  // (as the day page's own day buttons: TextColumn dayStyles)
  day: { minHeight: 30, paddingHorizontal: 9, paddingVertical: 2, marginLeft: 7, marginBottom: 7 },
  dayText: { fontFamily: 'FrankSofer', fontSize: 16 },
  dayTextActive: { color: '#FFFFFF' },
});

ChokContents.propTypes = {
  currentRef: PropTypes.string,
  close: PropTypes.func.isRequired,
  openDay: PropTypes.func.isRequired,
  parshiot: PropTypes.array,
};

export default ChokContents;
