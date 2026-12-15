// After the last line of a sefer: marks it finished in My Learning, also when it was in no list (owner, 2026-12-15:
// "should we add a button automatically at the end of each book?" - "Add"). For Tanach, Mishnah, Gemara, Yerushalmi,
// Rambam and the halacha sefarim the tracker knows, and for any other sefer that is in a list.
import React from 'react';
import { Alert, View } from 'react-native';
import strings from '../LocalizedStrings';
import Sefaria from '../sefaria';
import { useGlobalState } from '../Hooks';
import { Button, T } from './ui';
import { change, useTracker } from './useTracker';
import { addFinished, mark, seferIn } from './model';
import { bookOf, shortTitle, stretchOfRef } from './structure';
import { englishDay, lang, unitWord } from './text';

/** Whether this section, the last one that is open, ends the sefer */
export function endsSefer(title, sectionRef) {
  const b = bookOf(title);
  if (!b) { return true; }                 // (the reader has nothing after it)
  const s = stretchOfRef(sectionRef);
  return !!s && s.book === title && s.to === b.size;
}

export const SeferEnd = ({ title, sectionRef }) => {
  const { theme } = useGlobalState();
  const { state, ready, today } = useTracker();
  const b = bookOf(title);
  const here = ready ? seferIn(state, title) : null;
  if (!ready || !title || (!b && !here) || !endsSefer(title, sectionRef)) { return null; }
  const name = lang(b ? shortTitle(b) : { en: title, he: (Sefaria.index(title) || {}).heTitle });
  const markAll = () => change(x => mark(x, here.track.id, here.left.map(i => i.id), { day: today }), here.track.id);
  const add = async () => {
    let made = null;
    await change(x => { made = addFinished(x, title, today); return made.state; });
    await change(x => mark(x, made.id, [made.item], { day: today }), made.id);
  };
  const n = here ? here.left.length : 0;
  const left = n ? `${n} ${unitWord(here.left[0].unit || 'part', n)}` : '';
  const sure = () => Alert.alert(strings.formatString(strings.tracker.end_mark, { name }), strings.formatString(strings.tracker.end_left, { left }), [
    { text: strings.common.cancel, style: 'cancel' }, { text: strings.tracker.mark_done, onPress: markAll },
  ]);
  return (
    <View style={[{ marginTop: 24, marginBottom: 90, marginHorizontal: 24, paddingVertical: 18, borderTopWidth: 1, gap: 8, alignItems: 'center' }, theme.lighterGreyBorder]}>
      {here && !n ? <T quiet>{`✓ ${strings.tracker.finished}: ${name}${here.last ? ` · ${englishDay(here.last)}` : ''}`}</T> : (
        <>
          {here && n < here.total ? <T size={14} quiet style={{ textAlign: 'center' }}>{strings.formatString(strings.tracker.end_left, { left })}</T> : null}
          <Button small main text={`✓ ${strings.formatString(here ? strings.tracker.end_mark : strings.tracker.end_add, { name })}`} onPress={!here ? add : n > 1 ? sure : markAll} />
        </>
      )}
    </View>
  );
};
