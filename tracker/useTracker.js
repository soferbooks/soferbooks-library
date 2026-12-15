// The tracker in the app's screens: what is kept, marking, and the word for a siyum
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import strings from '../LocalizedStrings';
import Sefaria from '../sefaria';
import { useGlobalState } from '../Hooks';
import * as store from './store';
import { newlyFinished, trackOf, markYomi, unmark, isDone, limudDay } from './model';
import { setCalendarPrefs, limudOn } from './limud';
import { trackName, lang } from './text';

/** {state, ready, today} - and the calendar, for a limud yomi's learning of the day */
export function useTracker() {
  const { preferredCustom, calendarLocation } = useGlobalState();
  if (preferredCustom) { setCalendarPrefs(preferredCustom, calendarLocation); }
  const [state, setState] = useState(store.getState());
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let here = true;
    const off = store.subscribe(x => { if (here) { setState(x); } });
    Promise.all([store.load(), Sefaria.calendar ? null : Promise.resolve(Sefaria._loadCalendar && Sefaria._loadCalendar()).catch(() => {})])
      .then(([x]) => { if (here) { store.refreshDay(); setState(store.getState() || x); setReady(true); } });
    return () => { here = false; off(); };
  }, []);
  return { state, ready, today: store.today() };
}

/** Change it, and say mazel tov for a sefer (or all of a track) just finished */
export async function change(fn, trackId) {
  const before = store.getState();
  const after = await store.update(fn);
  if (!trackId || before === after) { return after; }
  const { books, track } = newlyFinished(before, after, trackId);
  const t = trackOf(after, trackId);
  const all = track && t.scope.length > 1;
  if (all || books.length) {
    Alert.alert(strings.tracker.mazel_tov, strings.formatString(strings.tracker.siyum_message, { name: all ? trackName(t) : books.map(b => lang(b.title)).join(', ') }));
  }
  return after;
}

/** Mark the day's limud, or take the mark back */
export const toggleLimud = (track, day, layer) => {
  const of = limudDay(track, day);
  return change(s => (isDone(trackOf(s, track.id), of, layer) ? unmark(s, track.id, [of], { layer, all: true })
    : markYomi(s, track.id, [{ day: of, refs: (limudOn(track.yomi, day) || {}).refs }], store.today(), layer)), track.id);
};

/** The track that follows this schedule (the calendar's English name), or null */
export const limudTrack = (state, schedule) => state.tracks.find(t => t.kind === 'yomi' && !t.archived && t.yomi === schedule) || null;
