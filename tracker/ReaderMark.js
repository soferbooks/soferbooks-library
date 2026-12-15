// In the text: "Mark as learned: Perek 2", when a perek, daf or the day's limud that is tracked ends on the page
// being read; and the tick beside a tracked limud in the day's learning.
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import strings from '../LocalizedStrings';
import appStyles from '../Styles';
import { T, Tick, useLook } from './ui';
import { change, limudTrack, toggleLimud, useTracker } from './useTracker';
import { endingAt, isDone, limudDay, mainLayer, mark, TEXT } from './model';
import { itemName, lang, trackName, unitWord } from './text';

/** What the page read can mark: {key, name, act}, or null */
export function markable(state, { sectionRef, schedule, today }) {
  const limud = schedule ? limudTrack(state, schedule) : null;
  if (limud && !isDone(limud, limudDay(limud, today))) { return { key: `${limud.id}|${today}`, name: trackName(limud), act: () => toggleLimud(limud, today) }; }
  const all = endingAt(state, sectionRef).filter(x => mainLayer(x.track) === TEXT);
  if (!all.length) { return null; }
  const { track } = all[0];
  const first = all.filter(x => x.track === track).map(x => x.item);
  const name = first.length === 1 ? itemName(first[0]) : `${lang(first[0].title)}, ${first.length} ${unitWord(first[0].unit, first.length)}`;
  // (in each track that has it: one counted by perek, another by daf)
  const ids = {};
  for (const x of all) { (ids[x.track.id] = ids[x.track.id] || []).push(x.item.id); }
  return { key: sectionRef, name, act: () => change(s => Object.entries(ids).reduce((n, [id, items]) => mark(n, id, items, { day: today }), s), track.id) };
}

export const ReaderMark = ({ sectionRef, schedule }) => {
  const { state, today } = useTracker();
  const { row } = useLook();
  const [hidden, setHidden] = useState(null);
  const m = state.tracks.length ? markable(state, { sectionRef, schedule, today }) : null;
  if (!m || hidden === m.key) { return null; }
  const text = strings.formatString(strings.tracker.mark_learned, { name: m.name });
  return (
    <View style={styles.place} pointerEvents="box-none">
      <View style={[styles.pill, row, appStyles.choiceButtonActive]}>
        <TouchableOpacity onPress={m.act} accessibilityRole="button" accessibilityLabel={text} style={styles.main}><T size={14} style={{ color: '#fff' }} lines={2}>{`✓ ${text}`}</T></TouchableOpacity>
        <TouchableOpacity onPress={() => setHidden(m.key)} accessibilityRole="button" accessibilityLabel={strings.common.not_now} hitSlop={8} style={styles.close}><T size={16} style={{ color: '#fff' }}>✕</T></TouchableOpacity>
      </View>
    </View>
  );
};

/** Beside a limud in the day's learning, when it is tracked */
export const LimudTick = ({ schedule }) => {
  const { state, today } = useTracker();
  const track = limudTrack(state, schedule);
  if (!track) { return null; }
  return <Tick size={18} state={isDone(track, limudDay(track, today)) ? 1 : 0} label={`${trackName(track)}: ${strings.tracker.mark_done}`} onPress={() => toggleLimud(track, today)} />;
};

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center' },
  pill: { borderRadius: 5, alignItems: 'center', maxWidth: '88%', elevation: 4, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  main: { paddingVertical: 11, paddingHorizontal: 16, flexShrink: 1 },
  close: { paddingVertical: 11, paddingHorizontal: 14 },
});
