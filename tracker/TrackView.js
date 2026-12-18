// One track: how it stands, and its sefarim with a box for each perek, daf, mishna ... to mark
import React, { useState } from 'react';
import { Alert, Platform, TouchableOpacity, View } from 'react-native';
import strings from '../LocalizedStrings';
import { T, Title, Row, Item, Line, Button, Chip, Choice, Tick, Heading, Wrap, s } from './ui';
import { change, toggleLimud } from './useTracker';
import { booksOfTrack, catchUpToday, isDone, isWhole, limudDay, mark, markYomi, marksOf, missedDays, progress, removeTrack, reviewDue, roundOf, roundsOf, siyumAfter, skipDays, startCycle, startRound, unmark, updateTrack } from './model';
import { bookOf, groupOfScope, refOfUnit } from './structure';
import { firstRef } from './library';
import { addDays, dayOfYear, hebrewDay } from './dates';
import { limudOn } from './limud';
import { ranges } from './sheets';
import { trackColor } from './color';
import { countText, dayText, englishDay, goalText, itemName, lang, layerName, sectionName, shelfName, shortItem, trackName, unitWord } from './text';

// (Android shows three buttons at most, and closes with a tap beside them; an iPhone needs its own)
const ask = (title, message, buttons) => Alert.alert(title, message, Platform.OS === 'ios' ? [...buttons, { text: strings.common.cancel, style: 'cancel' }] : buttons, { cancelable: true });

/** The days missed: learned all the same, made up a few a day, or skipped */
export function missedActions(track, today) {
  const days = missedDays(track, today);
  const few = () => ask(strings.tracker.how_many_a_day, '', [1, 2, 3].map(n => ({ text: String(n), onPress: () => change(x => updateTrack(x, track.id, { catchUp: n })) })));
  ask(strings.tracker.missed_title, days.length === 1 ? strings.tracker.missed_one : strings.formatString(strings.tracker.missed, { n: days.length }), [
    { text: strings.tracker.missed_skip, onPress: () => change(x => skipDays(x, track.id, days)) },
    { text: strings.tracker.missed_spread, onPress: few },
    { text: strings.tracker.missed_done, onPress: () => change(x => markYomi(x, track.id, days.map(day => ({ day, refs: (limudOn(track.yomi, day) || {}).refs })), today)) },
  ]);
}

const Memory = ({ track }) => {
  if (!track.memory || !track.memory.name) { return null; }
  const { name, h } = track.memory;
  return <T size={14} quiet>{`${strings.tracker.in_memory} ${name}${h ? ` · ${strings.tracker.yahrzeit}: ${lang(dayOfYear(h))}` : ''}`}</T>;
};

const Layers = ({ track, layer, setLayer }) => (track.layers.length < 2 ? null : (
  <Choice value={layer} onChange={setLayer} options={track.layers.map(l => ({ value: l.id, text: layerName(track, l) }))} />
));

const Manage = ({ track, onEdit, onGone }) => (
  <>
    <View style={{ height: 14 }} />
    <Button text={strings.tracker.edit} onPress={onEdit} />
    <Button text={track.archived ? strings.tracker.bring_back : strings.tracker.put_away_action} onPress={() => { onGone(); change(x => updateTrack(x, track.id, { archived: !track.archived })); }} />
    <Button text={strings.tracker.remove} onPress={() => Alert.alert(strings.tracker.remove, strings.formatString(strings.tracker.remove_confirm, { name: trackName(track) }), [
      { text: strings.common.cancel, style: 'cancel' },
      { text: strings.tracker.remove, style: 'destructive', onPress: () => { onGone(); change(x => removeTrack(x, track.id)); } },
    ])} />
  </>
);

const YomiView = ({ track, today, onEdit, onGone }) => {
  const [layer, setLayer] = useState(track.layers[0].id);
  const days = [];
  for (let d = today, i = 0; i < 30 && limudDay(track, d) >= limudDay(track, track.start); i++, d = addDays(d, track.weekly ? -7 : -1)) { days.push(d); }
  const makeUp = new Set(catchUpToday(track, today));
  const missed = missedDays(track, today).length;
  // (a limud yomi begun again - a new cycle of Chok LeYisrael: owner, 2026-12-18)
  const cycles = track.past || [];
  const newCycle = () => Alert.alert(strings.tracker.start_cycle, strings.tracker.start_cycle_about, [
    { text: strings.common.cancel, style: 'cancel' },
    { text: strings.tracker.start_cycle, onPress: () => change(x => startCycle(x, track.id, today)) },
  ]);
  return (
    <>
      <Title>{trackName(track)}</Title>
      {cycles.length ? <T quiet>{strings.formatString(strings.tracker.cycle, { n: cycles.length + 1 })}</T> : null}
      <Memory track={track} />
      <Layers track={track} layer={layer} setLayer={setLayer} />
      {missed ? <Button text={`${strings.tracker.make_up} (${missed})`} onPress={() => missedActions(track, today)} /> : null}
      <Heading>{strings.tracker.recent_days}</Heading>
      {days.map(d => {
        const of = limudDay(track, d);
        const limud = limudOn(track.yomi, d);
        const name = limud ? lang(limud) : lang(hebrewDay(of));
        return (
          <Item key={d}>
            <Row>
              <View style={s.grow}>
                <Title size={19}>{name}</Title>
                <T size={13} quiet>{`${dayText(of)}${makeUp.has(of) ? ` · ${strings.tracker.make_up_today}` : ''}`}</T>
              </View>
              <Tick state={isDone(track, of, layer) ? 1 : 0} label={name} onPress={() => toggleLimud(track, d, layer)} />
            </Row>
          </Item>
        );
      })}
      <View style={{ height: 14 }} />
      <Button text={strings.tracker.start_cycle} onPress={newCycle} />
      {cycles.length ? <Heading>{strings.tracker.past_cycles}</Heading> : null}
      {cycles.map((c, n) => <T key={`${c.start}${n}`} quiet>{`${strings.formatString(strings.tracker.cycle, { n: n + 1 })}: ${dayText(c.start)} – ${dayText(c.end)} · ${c.done}`}</T>)}
      <Manage track={track} onEdit={onEdit} onGone={onGone} />
    </>
  );
};

// (so many sefarim have a choice of all, what is left, or what is done)
const MANY = 8;

const BooksView = ({ track, today, book, openRef, onEdit, onGone }) => {
  const [layer, setLayer] = useState(track.layers[0].id);
  const books = booksOfTrack(track);
  const [show, setShow] = useState('all');
  const [open, setOpen] = useState(book || (books.length === 1 ? books[0].book : null));
  // The day is today's, not asked (owner, 2026-12-15: "remove the when did u learn it"). With no goal and no
  // chazara to count from it, what is checked the day the list is made, or a whole sefer at once, was learned
  // before: no date
  const dayFor = many => (!track.goal && !track.review && (track.start === today || many) ? null : today);
  const p = progress(track);
  const review = reviewDue(track, today);
  const done = i => isDone(track, i.id, layer);
  // (filling in sefarim finished long ago: no mazel tov for each)
  const quiet = ids => ids.every(id => id.endsWith('|*')) && !dayFor(ids.length > 1);
  const set = (ids, on) => change(x => (on ? mark(x, track.id, ids, { day: dayFor(ids.length > 1), layer }) : unmark(x, track.id, ids, { layer, all: true })), quiet(ids) ? null : track.id);

  const more = i => {
    const m = marksOf(track, i.id, layer);
    const last = m.length ? m[m.length - 1].d : null;
    const date = last ? englishDay(last) : strings.tracker.no_date;
    const mine = track.scope.find(x => !x.b && `x:${x.name}` === i.book);
    const ref = mine ? i.ref || (mine.t ? firstRef(mine.t) : null) : refOfUnit(i.id);
    ask(itemName(i), !m.length ? '' : m.length === 1 ? strings.formatString(strings.tracker.learned_once, { date }) : strings.formatString(strings.tracker.times_learned, { n: m.length, date }), [
      ...(ref ? [{ text: strings.tracker.open_in_reader, onPress: () => openRef(ref) }] : []),
      ...(m.length ? [{ text: strings.tracker.unmark_last, onPress: () => change(x => unmark(x, track.id, [i.id], { layer })) }] : []),
      { text: m.length ? strings.tracker.learned_again : strings.tracker.mark_done, onPress: () => change(x => mark(x, track.id, [i.id], { day: m.length ? today : dayFor(false), layer, again: true }), track.id) },
    ]);
  };
  // (some of its layers learned, not all)
  const some = i => !isWhole(track, i.id) && track.layers.some(l => isDone(track, i.id, l.id));
  const chip = i => <Chip key={i.id} text={shortItem(i)} label={itemName(i)} on={done(i)} half={some(i)} onPress={() => set([i.id], !done(i))} onLongPress={() => more(i)} />;
  const line = i => (
    <Row key={i.id} style={{ paddingVertical: 3 }}>
      <Tick state={done(i) ? 1 : 0} label={itemName(i)} onPress={() => set([i.id], !done(i))} />
      <T style={s.grow} size={15}>{lang(i)}</T>
      <TouchableOpacity onPress={() => more(i)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${itemName(i)} ⋯`}><T quiet style={{ paddingHorizontal: 8 }}>⋯</T></TouchableOpacity>
    </Row>
  );
  // (a sefer counted whole, of which only some perakim are learned: which)
  const only = b => ranges((track.scope.find(x => x.b === b) || {}).only);
  const sefer = b => {
    const n = b.items.filter(done).length;
    const all = n === b.items.length;
    const single = b.items.length === 1;
    const shown = open === b.book && !single;
    const ids = b.items.map(i => i.id);
    const round = roundOf(track, b.book);
    const of = siyumAfter(track);
    const earlier = roundsOf(track, b.book);
    const nextRound = { text: strings.formatString(strings.tracker.start_round, { n: round + 1 }), onPress: () => change(x => startRound(x, track.id, b.book, today)) };
    const toggle = () => {
      if (single && !(all && !track.finished)) { set(ids, !all); return; }
      // (a whole sefer is not marked or unmarked by a slip; one finished may be begun again - its next round)
      ask(lang(b.title), `${n} / ${b.items.length}`, [
        { text: all ? strings.tracker.unmark_last : strings.tracker.mark_done, onPress: () => set(ids, !all) },
        ...(all && !track.finished ? [nextRound] : []),
      ]);
    };
    const roundText = of > 1 ? strings.formatString(strings.tracker.round_of, { n: round, of }) : round > 1 ? strings.formatString(strings.tracker.round, { n: round }) : null;
    return (
      <Item key={b.book} onPress={single ? () => more(b.items[0]) : () => setOpen(shown ? null : b.book)} label={lang(b.title)}>
        <Row>
          <Tick state={all ? 1 : n ? 2 : 0} label={`${lang(b.title)}: ${strings.tracker.mark_done}`} onPress={toggle} />
          <View style={s.grow}>
            <Title size={20}>{lang(b.title)}</Title>
            {roundText ? <T size={13} quiet>{roundText}</T> : null}
          </View>
          {single && only(b.book) ? <T size={14} quiet>{`${unitWord('perek', 2)} ${only(b.book)}`}</T> : null}
          {single ? null : <T size={14} quiet>{`${n} / ${b.items.length} ${unitWord(b.items[0].unit || 'part', b.items.length)}`}</T>}
          {single ? null : <T quiet>{shown ? '▴' : '▾'}</T>}
        </Row>
        {!shown ? null : b.items.some(i => i.en.includes('·')) ? b.items.map(line) : <Wrap>{b.items.map(chip)}</Wrap>}
        {shown && earlier.length ? <T size={13} quiet style={{ marginTop: 8 }}>{strings.tracker.earlier_rounds}</T> : null}
        {shown ? earlier.map((r, k) => <T key={k} size={13} quiet>{strings.formatString(strings.tracker.round_finished, { n: k + 1, date: englishDay(r.end) })}</T>) : null}
      </Item>
    );
  };

  // By their shelves, each with how much of it is done (owner, 2026-12-15: "I would want that sorted that I can
  // see what's done easily"): the subject in a mixed list, the seder in Shas
  const mixed = !groupOfScope(track.scope);
  const shelves = [];
  for (const b of books) {
    const x = track.scope.find(y => (y.b || `x:${y.name}`) === b.book);
    const name = mixed ? shelfName(x) : sectionName((bookOf(b.book) || {}).section);
    let shelf = shelves.find(y => y.name === name);
    if (!shelf) { shelf = { name, books: [] }; shelves.push(shelf); }
    shelf.books.push(b);
  }
  const whole = b => b.items.every(done);
  const shown = b => show === 'all' || (show === 'done') === whole(b);
  const part = shelf => {
    const list = shelf.books.filter(shown);
    if (!list.length) { return null; }
    const heading = shelf.name && (shelves.length > 1 || mixed) && books.length > 1;
    return (
      <View key={shelf.name}>
        {heading ? <Row style={{ marginTop: 22 }}><T bold quiet style={s.grow}>{shelf.name}</T><T size={14} quiet>{`${shelf.books.filter(whole).length} / ${shelf.books.length} ${strings.tracker.done}`}</T></Row> : null}
        {list.map(sefer)}
      </View>
    );
  };
  return (
    <>
      <Title>{trackName(track)}</Title>
      <Memory track={track} />
      <Line percent={p.percent} color={trackColor(track)} />
      <T quiet>{countText(track, p)}</T>
      {track.layers.length > 1 ? <T size={14} quiet>{track.layers.map(l => `${layerName(track, l)}: ${p.layers[l.id]}`).join(' · ')}</T> : null}
      {track.goal ? <T quiet>{goalText(track, today).join(' · ')}</T> : null}

      {review.length ? <Heading>{strings.tracker.due_now}</Heading> : null}
      {review.map(i => (
        <Row key={i.id} style={{ paddingVertical: 4 }}>
          <T style={s.grow}>{itemName(i)}</T>
          <Button small text={strings.tracker.reviewed} onPress={() => change(x => mark(x, track.id, [i.id], { day: today, again: true }))} />
        </Row>
      ))}

      <T style={{ marginTop: 16 }}>{strings.tracker.check_hint}</T>
      <Layers track={track} layer={layer} setLayer={setLayer} />
      {books.length > MANY ? <Choice value={show} onChange={setShow} options={[{ value: 'all', text: strings.tracker.all }, { value: 'left', text: strings.tracker.show_left }, { value: 'done', text: strings.tracker.done }]} /> : null}
      {shelves.map(part)}
      <T size={13} quiet style={{ marginTop: 12 }}>{strings.tracker.hold_hint}</T>

      {track.past.length ? <Heading>{strings.tracker.past_years}</Heading> : null}
      {track.past.map(y => <T key={y.end} quiet>{`${dayText(y.end)}: ${y.done} / ${y.total}`}</T>)}
      <Manage track={track} onEdit={onEdit} onGone={onGone} />
    </>
  );
};

export const TrackView = props => (props.track.kind === 'yomi' ? <YomiView {...props} /> : <BooksView {...props} />);
