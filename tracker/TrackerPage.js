// The Torah tracker's page (owner, 2026-12-15: "i want to add a torah tracker to the app"): today's limud,
// what is being learned and how it stands, what to review, siyumim, and the backup.
import React, { useCallback, useContext, useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import strings from '../LocalizedStrings';
import ReaderAppContext from '../context';
import { useGlobalState } from '../Hooks';
import styles from '../Styles';
import { BackButtonRow, LoadingView } from '../Misc';
import { T, Title, Row, Item, DayBox, Button, Heading, s } from './ui';
import { trackColor } from './color';
import { useTracker, toggleLimud, change } from './useTracker';
import { progress, reviewDue, siyumim, isDone, limudDay, missedDays, catchUpToday, addTrack, mark, updateTrack, newTrack, trackOf } from './model';
import { limudOn } from './limud';
import { trackName, countText, goalText, lang, unitWord } from './text';
import { TrackView, missedActions } from './TrackView';
import { AddChooser, TrackForm } from './TrackForm';
import { BackupView } from './BackupView';
import { SiyumView } from './SiyumView';
import { openScheduleRef } from '../reader/inlineCommentaryPrefs';

const HOME = { name: 'home' };
// (the page as it was left, for coming back from the text)
let left = HOME;
export const _resetView = () => { left = HOME; };

export const LimudRow = ({ track, today, openRef }) => {
  const { openScheduleItem } = useContext(ReaderAppContext) || {};
  const limud = limudOn(track.yomi, today);
  const day = limudDay(track, today);
  const done = isDone(track, day);
  const missed = missedDays(track, today).length;
  const makeUp = catchUpToday(track, today).length;
  const open = () => {
    if (limud && limud.calendarItem && openScheduleItem) { openScheduleRef(limud.calendarItem, 0, openRef, openScheduleItem); } else if (limud && limud.refs.length) { openRef(limud.refs[0]); }
  };
  return (
    <Item onPress={open} label={trackName(track)}>
      <Row>
        <View style={s.grow}>
          <T quiet>{trackName(track)}</T>
          {limud ? <Title size={20}>{lang(limud)}</Title> : null}
        </View>
        <Button small main={!done} text={done ? `✓ ${strings.tracker.done}` : strings.tracker.mark_done} onPress={() => toggleLimud(track, today)} />
      </Row>
      {missed ? (
        <Row>
          <T size={14} quiet style={s.grow}>{(missed === 1 ? strings.tracker.missed_one : strings.formatString(strings.tracker.missed, { n: missed })) + (makeUp ? ` · ${strings.tracker.make_up_today}: ${makeUp}` : '')}</T>
          <Button small text={strings.tracker.make_up} onPress={() => missedActions(track, today)} />
        </Row>
      ) : null}
    </Item>
  );
};

const TrackCard = ({ track, today, onPress }) => {
  const p = progress(track);
  const goal = goalText(track, today);
  return (
    <Item onPress={onPress} label={trackName(track)} color={trackColor(track)} percent={p.percent}>
      <Row>
        <Title size={24} style={s.grow}>{trackName(track)}</Title>
        <T quiet>{p.left || !p.total ? `${p.percent}%` : `✓ ${strings.tracker.finished}`}</T>
      </Row>
      <T size={14} quiet>{countText(track, p)}</T>
      {goal.length ? <T size={14} quiet>{goal.join(' · ')}</T> : null}
    </Item>
  );
};

const Home = ({ state, today, go, openRef }) => {
  const shown = state.tracks.filter(t => !t.archived);
  const limudim = shown.filter(t => t.kind === 'yomi');
  const books = shown.filter(t => t.kind !== 'yomi');
  const away = state.tracks.filter(t => t.archived);
  const due = books.map(t => ({ t, n: reviewDue(t, today).length })).filter(x => x.n);
  const near = books.flatMap(t => siyumim(t).near.map(b => ({ t, b })));
  const open = t => go({ name: 'track', id: t.id });
  if (!state.tracks.length) { return <AddChooser onChoose={draft => go({ name: 'edit', draft })} onFile={() => go({ name: 'backup' })} />; }
  return (
    <>
      {limudim.length || due.length ? (
        <DayBox>
          <T bold quiet>{strings.tracker.today}</T>
          {limudim.map(t => <LimudRow key={t.id} track={t} today={today} openRef={openRef} />)}
          {due.map(({ t, n }) => (
            <Item key={`r${t.id}`} onPress={() => go({ name: 'track', id: t.id, due: true })}>
              <Row><T style={s.grow}>{trackName(t)}</T><T quiet>{strings.formatString(strings.tracker.to_review, { n })}</T></Row>
            </Item>
          ))}
        </DayBox>
      ) : null}
      {near.length ? <Heading>{strings.tracker.near_siyum}</Heading> : null}
      {near.map(({ t, b }) => (
        <Item key={t.id + b.book} onPress={() => go({ name: 'track', id: t.id, book: b.book })}>
          <T>{strings.formatString(strings.tracker.siyum_left, { name: lang(b.title), n: b.left, units: unitWord(b.items[0].unit || 'part', b.left) })}</T>
        </Item>
      ))}
      {books.length || limudim.length ? <Heading>{strings.tracker.my_learning}</Heading> : null}
      {books.map(t => <TrackCard key={t.id} track={t} today={today} onPress={() => open(t)} />)}
      {limudim.map(t => <Item key={t.id} color={trackColor(t)} onPress={() => open(t)}><Title size={24}>{trackName(t)}</Title><T size={14} quiet>{`${Object.keys(t.marks).length} ${strings.tracker.done}`}</T></Item>)}
      <View style={{ height: 8 }} />
      <Button main text={strings.tracker.add} onPress={() => go({ name: 'add' })} />
      {books.length ? <Button text={strings.tracker.plan_siyum} onPress={() => go({ name: 'siyum' })} /> : null}
      <Button text={strings.tracker.backup} onPress={() => go({ name: 'backup' })} />
      {away.length ? <Heading>{strings.tracker.put_away}</Heading> : null}
      {away.map(t => <Item key={t.id} onPress={() => open(t)}><T quiet>{trackName(t)}</T></Item>)}
    </>
  );
};

/** `header`: the headers of the tab it is in (HistorySavedPage.js), over its first page */
export const TrackerPage = ({ openRef, header = null }) => {
  const { theme } = useGlobalState();
  const { state, ready, today } = useTracker();
  const [view, setView] = useState(left);
  const go = useCallback(v => { left = v; setView(v); }, []);
  const track = view.id ? trackOf(state, view.id) : null;
  const back = useCallback(() => go(view.name === 'edit' && view.id ? { name: 'track', id: view.id } : view.name === 'edit' ? { name: 'add' } : HOME), [go, view]);
  const home = view.name === 'home';
  useEffect(() => {
    if (home) { return undefined; }
    const off = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => off.remove();
  }, [home, back]);

  // a track from the form: new ones with what was marked in a spreadsheet, or a changed one
  const save = useCallback(async (fields, { id, done = [] }) => {
    if (id) { await change(x => updateTrack(x, id, fields)); go({ name: 'track', id }); return; }
    const made = newTrack(fields, today);
    await change(x => { const next = addTrack(x, made); return done.length ? mark(next, made.id, done, { day: null }) : next; });
    go({ name: 'track', id: made.id });
  }, [go, today]);

  let page = null;
  if (!ready) { page = <LoadingView />; }
  else if (view.name === 'track' && track) { page = <TrackView key={track.id} track={track} today={today} book={view.book} due={view.due} openRef={openRef} onEdit={() => go({ name: 'edit', id: track.id })} onGone={() => go(HOME)} />; }
  else if (view.name === 'add') { page = <AddChooser onChoose={draft => go({ name: 'edit', draft })} onFile={() => go({ name: 'backup' })} />; }
  else if (view.name === 'edit' && (track || view.draft)) { page = <TrackForm track={track} draft={view.draft} today={today} onSave={save} />; }
  else if (view.name === 'backup') { page = <BackupView state={state} today={today} onSheet={draft => go({ name: 'edit', draft })} />; }
  else if (view.name === 'siyum') {
    page = <SiyumView state={state} today={today} onGoal={(p, when) => {
      const from = trackOf(state, p.track);
      go({ name: 'edit', draft: { unit: from.unit, scope: from.scope.filter(x => (x.b || `x:${x.name}`) === p.book), layers: from.layers, goal: { when } } });
    }} />;
  }
  else { page = <Home state={state} today={today} go={go} openRef={openRef} />; }

  return (
    <View style={[styles.menu, theme.mainTextPanel]}>
      <ScrollView key={view.name + (view.id || '')} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        {home || !ready ? <View style={s.edge}>{header}</View> : <BackButtonRow onPress={back} />}
        {page}
      </ScrollView>
    </View>
  );
};
