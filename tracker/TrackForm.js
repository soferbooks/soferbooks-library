// Adding something to track, and changing it: which sefarim, how they are counted ("other ppl may wat by the
// daf, others by amud, make a choice for when user adds a new thing to track" - owner, 2026-12-15), with which
// meforashim or a commentary alone, the goal, the reminder, chazara.
import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import strings from '../LocalizedStrings';
import { T, Title, Row, Item, Button, Chip, Choice, Field, Fold, Heading, Stepper, TextLink, Toggle, Wrap, s } from './ui';
import { HebrewDatePicker, WhenPicker } from './WhenPicker';
import { bookOf, booksOfGroup, groupOfScope, GROUPS, sectionsOfGroup, shortTitle, UNITS } from './structure';
import { lostBy, newTrack, REVIEW_AFTER, SIYUM_AFTER, TEXT } from './model';
import { SCHEDULES } from './limud';
import { chokMissingScope } from './chokMissing';
import { perakimOf, ranges } from './sheets';
import { EVENTS, goalDay, validIso } from './dates';
import { byUnit, dayText, groupName, lang, layerFrom, mefareshName, MEFORASHIM, nameOfLayer, sectionName, shelfName, usualName } from './text';
import { inOrder, keyOf, withParts } from './library';
import { LibraryPicker, MefareshPicker } from './LibraryPicker';
import { getState } from './store';
import { askForReminders } from './reminders';

const Option = ({ title, about, onPress }) => <Item onPress={onPress} label={title}><Title size={21}>{title}</Title>{about ? <T size={14} quiet>{about}</T> : null}</Item>;

/**
 * What to track, in two plain choices; gives the form a draft to begin from. It is also the tracker's page
 * before anything is in it (owner, 2026-12-15: "The tracker isnt at all user intuitive for someone who doesn't
 * know what it is").
 */
export const AddChooser = ({ onChoose, onFile }) => {
  const [open, setOpen] = useState(null);
  const flip = k => setOpen(open === k ? null : k);
  return (
    <>
      <Title>{strings.tracker.what_to_track}</Title>
      <T quiet style={{ marginTop: 6, marginBottom: 14 }}>{strings.tracker.intro}</T>
      <Option title={strings.tracker.kind_sefarim} about={strings.tracker.kind_sefarim_about} onPress={() => flip('sefarim')} />
      {open === 'sefarim' ? (
        <Wrap style={s.under}>
          {GROUPS.map(g => <Button small key={g} text={groupName(g)} onPress={() => onChoose({ group: g, unit: UNITS[g][0] })} />)}
          <Button small text={strings.tracker.kind_other} onPress={() => onChoose({ other: true })} />
        </Wrap>
      ) : null}
      <Option title={strings.tracker.kind_yomi} about={strings.tracker.kind_yomi_about} onPress={() => flip('yomi')} />
      {open === 'yomi' ? <Wrap style={s.under}>{SCHEDULES.map(x => <Button small key={x.en} text={lang(x)} onPress={() => onChoose({ kind: 'yomi', yomi: x.en, weekly: !!x.weekly })} />)}</Wrap> : null}
      <TextLink text={strings.tracker.kind_file} onPress={onFile} />
    </>
  );
};

const onlyId = (group, unit) => (unit === 'daf' || unit === 'amud' ? 'tracker.only_dapim' : group === 'halacha' ? 'tracker.only_simanim' : 'tracker.only_perakim');

const whole = group => booksOfGroup(group).map(b => ({ b: b.title }));
const isAll = (group, scope) => scope.length === booksOfGroup(group).length && !scope.some(x => x.only);

const Sefarim = ({ group, scope, setScope, unit, onChok }) => {
  const [choose, setChoose] = useState(!isAll(group, scope));
  const [some, setSome] = useState(scope.some(x => x.only));
  const [typed, setTyped] = useState(Object.fromEntries(scope.filter(x => x.only).map(x => [x.b, ranges(x.only)])));
  const has = new Map(scope.map(x => [x.b, x]));
  const sections = sectionsOfGroup(group);
  const order = sections.flatMap(x => x.books.map(b => b.title));
  const flip = titles => {
    const now = new Set(has.keys());
    if (titles.every(t => now.has(t))) { titles.forEach(t => now.delete(t)); } else { titles.forEach(t => now.add(t)); }
    setScope(order.filter(t => now.has(t)).map(t => has.get(t) || { b: t }));
  };
  const type = (t, text) => {
    setTyped({ ...typed, [t]: text });
    const only = perakimOf(text);
    setScope(scope.map(x => (x.b !== t ? x : only ? { b: t, only } : { b: t })));
  };
  return (
    <>
      <Heading>{strings.tracker.which}</Heading>
      <Choice value={choose} options={[{ value: false, text: strings.tracker.all }, { value: true, text: strings.tracker.i_choose }]}
        onChange={v => { setChoose(v); setSome(false); setTyped({}); setScope(v ? [] : whole(group)); }} />
      {!choose ? null : (
        <>
          {sections.map(x => (
            <View key={x.section}>
              {sections.length > 1 ? <Row style={{ marginTop: 12 }}><T quiet style={s.grow}>{sectionName(x.section)}</T><Button small text={strings.tracker.all} onPress={() => flip(x.books.map(b => b.title))} /></Row> : null}
              <Wrap>{x.books.map(b => <Chip key={b.title} text={lang(shortTitle(b))} on={has.has(b.title)} onPress={() => flip([b.title])} />)}</Wrap>
            </View>
          ))}
          {scope.length ? <Toggle text={strings.getString(onlyId(group, unit))} value={some}
            onChange={v => { setSome(v); if (!v) { setTyped({}); setScope(scope.map(x => (x.only ? { b: x.b } : x))); } }} /> : null}
          {some ? scope.map(x => (
            <Row key={x.b} style={{ marginBottom: 6 }}>
              <T style={s.grow}>{lang(shortTitle(bookOf(x.b)))}</T>
              <Field style={{ minWidth: 130 }} value={typed[x.b] || ''} placeholder={strings.tracker.all} onChange={text => type(x.b, text)} />
            </Row>
          )) : null}
          {onChok ? <TextLink text={strings.tracker.kind_chok} onPress={onChok} /> : null}
        </>
      )}
    </>
  );
};

/** Sefarim of any kind, by their shelves: from the library, or typed in */
const Own = ({ scope, setScope, unit, start }) => {
  const [open, setOpen] = useState(start);
  const put = (x, fields) => setScope(scope.map(y => (y === x ? { ...y, ...fields } : y)));
  return (
    <>
      <Heading>{strings.tracker.which}</Heading>
      <Button main={!scope.length} text={strings.tracker.from_library} onPress={() => setOpen(true)} />
      {scope.map((x, i) => (
        <View key={keyOf(x)}>
          {!i || shelfName(scope[i - 1]) !== shelfName(x) ? <T quiet style={{ marginTop: 12 }}>{shelfName(x)}</T> : null}
          <Row style={{ paddingVertical: 5 }}>
            <T style={s.grow}>{lang(x.b ? shortTitle(bookOf(x.b)) : { en: x.name, he: x.he })}</T>
            {!x.b && !x.t && unit !== 'book' ? <><T size={13} quiet>{strings.tracker.parts_short}</T><Field number style={{ minWidth: 64 }} value={x.parts ? String(x.parts) : ''} placeholder="0" onChange={n => put(x, { parts: Math.min(2000, parseInt(n, 10) || 0) })} /></> : null}
            <Button small text="✕" onPress={() => setScope(scope.filter(y => y !== x))} />
          </Row>
        </View>
      ))}
      {open ? <LibraryPicker scope={scope} onClose={() => setOpen(false)} onDone={list => { setOpen(false); setScope(inOrder(list)); }} /> : null}
    </>
  );
};

const layerId = name => `m:${name.trim().toLowerCase()}`;
const Learned = ({ group, titles, layers, setLayers }) => {
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState('');
  const known = (MEFORASHIM[group] || []).map(([en]) => en);
  const mine = layers.filter(l => l.id !== TEXT);
  const names = [...known, ...mine.map(l => l.name).filter(n => !known.includes(n))];
  const on = n => mine.some(l => l.name === n);
  const flip = n => setLayers(on(n) ? layers.filter(l => l.id === TEXT || l.name !== n) : [...layers, { id: layerId(n), name: n }]);
  const named = n => (mine.find(l => l.name === n) ? nameOfLayer(mine.find(l => l.name === n)) : mefareshName(n));
  const chosen = list => {
    setOpen(false);
    const fresh = list.map(layerFrom).filter(l => !on(l.name));
    setLayers([...layers, ...fresh.map(l => ({ id: layerId(l.name), ...l }))]);
  };
  const add = () => { const n = other.trim(); if (n && !on(n)) { flip(n); } setOther(''); };
  return (
    <>
      <Toggle text={strings.tracker.text_itself} value={layers.some(l => l.id === TEXT)} onChange={v => setLayers(v ? [{ id: TEXT, name: '' }, ...mine] : mine)} />
      <T>{strings.tracker.meforashim}</T>
      <T size={13} quiet>{strings.tracker.meforashim_about}</T>
      <Wrap>{names.map(n => <Chip key={n} text={named(n)} on={on(n)} onPress={() => flip(n)} />)}</Wrap>
      {group || titles.length ? <Button text={strings.tracker.from_library} onPress={() => setOpen(true)} /> : null}
      {open ? <MefareshPicker group={group} titles={titles} chosen={x => on(layerFrom(x).name)} onClose={() => setOpen(false)} onDone={chosen} /> : null}
      <Row><Field style={s.grow} value={other} placeholder={strings.tracker.add_mefaresh} onChange={setOther} onSubmit={add} /><Button small text="+" onPress={add} /></Row>
    </>
  );
};

const lang_ = x => lang({ en: x.name, he: x.he });
const two = n => String(n).padStart(2, '0');
const WEEK = [0, 1, 2, 3, 4, 5];
const DAY_NAMES = [['Sun', 'א׳'], ['Mon', 'ב׳'], ['Tue', 'ג׳'], ['Wed', 'ד׳'], ['Thu', 'ה׳'], ['Fri', 'ו׳']];
const Remind = ({ remind, setRemind }) => {
  const r = remind || { h: 20, m: 0 };
  const days = r.days && r.days.length ? r.days : WEEK;
  const turn = on => {
    setRemind(on ? r : null);
    if (on) { askForReminders().then(ok => { if (!ok) { setRemind(null); } }).catch(() => setRemind(null)); }
  };
  const flip = d => {
    const next = days.includes(d) ? days.filter(x => x !== d) : [...days, d].sort();
    if (next.length) { setRemind({ h: r.h, m: r.m, ...(next.length < WEEK.length ? { days: next } : {}) }); }
  };
  return (
    <>
      <Toggle text={strings.tracker.reminder} value={!!remind} onChange={turn} />
      {remind ? (
        <>
          {/* (the hour before the minutes, also in Hebrew) */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Stepper text={two(r.h)} onLess={() => setRemind({ ...r, h: (r.h + 23) % 24 })} onMore={() => setRemind({ ...r, h: (r.h + 1) % 24 })} />
            <T bold>:</T>
            <Stepper text={two(r.m)} onLess={() => setRemind({ ...r, m: (r.m + 45) % 60 })} onMore={() => setRemind({ ...r, m: (r.m + 15) % 60 })} />
          </View>
          <T quiet>{strings.tracker.reminder_days}</T>
          <Wrap>{WEEK.map(d => <Chip key={d} text={lang({ en: DAY_NAMES[d][0], he: DAY_NAMES[d][1] })} on={days.includes(d)} onPress={() => flip(d)} />)}</Wrap>
          <T size={13} quiet>{strings.tracker.not_on_shabbos}</T>
        </>
      ) : null}
    </>
  );
};

// (what a draft says to the form, not to the track)
const NOT_FIELDS = ['group', 'other'];

/** `track`: the one to change, or `draft`: what a new one begins from ({group?, other?, ...fields}) */
export const TrackForm = ({ track, draft = {}, today, onSave }) => {
  const from = useMemo(() => track || newTrack(Object.fromEntries(Object.entries(draft).filter(([k]) => !NOT_FIELDS.includes(k))), today), [track, draft, today]);
  const [name, setName] = useState(from.name);
  // (a new one begins with all of its sefarim: it can be started as it is)
  const [scope, setScope] = useState(!track && draft.group && !from.scope.length ? whole(draft.group) : from.scope);
  const [picked, setUnit] = useState(!track && draft.other ? null : from.unit);
  // (many sefarim: a box for each; one: its perakim, unless it is said otherwise)
  const unit = picked || (scope.length === 1 ? 'perek' : 'book');
  const [layers, setLayers] = useState(from.layers);
  const [goal, setGoal] = useState(from.goal);
  const [yearly, setYearly] = useState(from.yearly);
  const [remind, setRemind] = useState(from.remind);
  const [review, setReview] = useState(from.review);
  const [after, setAfter] = useState(from.siyumAfter || 1);
  const [memory, setMemory] = useState(from.memory);
  const yomi = from.kind === 'yomi';
  // (sefarim of several kinds, or that are not of the tracker's own groups)
  const own = !yomi && !draft.group && (!!draft.other || (from.scope.length > 0 && !groupOfScope(from.scope)));
  const [busy, setBusy] = useState(false);
  const group = yomi || own ? null : draft.group || groupOfScope(from.scope) || 'bavli';
  const [chosen, setChosen] = useState('own');
  const kindOfGoal = !goal ? 'none' : goal.when ? 'date' : 'pace';
  const say = text => Alert.alert(strings.tracker.title, text);

  const save = async () => {
    if (!yomi && !scope.length) { say(strings.tracker.name_needed); return; }
    if (!layers.length) { say(strings.tracker.commentary_needed); return; }
    if (goal && goal.when && !goal.when.h && !validIso(goal.when.g)) { say(strings.tracker.date_wrong); return; }
    let sefarim = scope;
    if (own && unit !== 'book') {
      // (a library sefer's perakim, from its contents)
      setBusy(true);
      const got = await withParts(scope);
      setBusy(false);
      sefarim = got.scope;
      if (got.unread.length) { say(strings.formatString(strings.tracker.parts_unread, { names: got.unread.map(lang_).join(', ') })); }
    }
    const fields = {
      name: name.trim(), unit, goal, remind, review,
      ...(yomi ? {} : { siyumAfter: after }),
      scope: sefarim,
      // (the text, when it is learned, comes first: it says what is complete)
      layers: [...layers.filter(l => l.id === TEXT), ...layers.filter(l => l.id !== TEXT)],
      yearly: !!(yearly && goal && goal.when && goal.when.h),
      memory: memory && (memory.name || memory.h) ? memory : null,
    };
    if (!track) { onSave({ ...from, ...fields }, {}); return; }
    const go = () => onSave(fields, { id: track.id });
    if (!yomi && lostBy(getState(), track.id, fields)) {
      Alert.alert(strings.tracker.lost_title, strings.tracker.lost_message, [{ text: strings.common.cancel, style: 'cancel' }, { text: strings.tracker.change, onPress: go }]);
    } else { go(); }
  };

  // the perakim Chok does not have: by every erev Rosh Hashana
  const chok = () => {
    setScope(chokMissingScope()); setUnit('perek'); setName(strings.tracker.chok_name);
    setGoal({ when: { h: EVENTS.erev_rosh_hashana } }); setYearly(true); setChosen('chok');
  };
  const none = strings.tracker.none;
  const goalSays = !goal ? none : goal.pace ? `${goal.pace} · ${goal.per === 'day' ? strings.tracker.per_day : strings.tracker.per_week}` : goal.when && (goal.when.h || validIso(goal.when.g)) ? dayText(goalDay(goal.when, today)) : '';
  const layersSay = layers.length === 1 && layers[0].id === TEXT ? none : layers.map(nameOfLayer).join(', ');
  const usual = own && !scope.length ? strings.tracker.kind_other : yomi || scope.length ? usualName({ ...from, scope, layers, unit }) : groupName(group);
  return (
    <>
      <Title>{name || usual}</Title>
      {own ? (
        <>
          <Own scope={scope} setScope={setScope} unit={unit} start={!track && !scope.length} />
          <Heading>{strings.tracker.count_by}</Heading>
          <Choice value={unit} onChange={setUnit} options={(groupOfScope(scope) ? UNITS[groupOfScope(scope)] : ['book', 'perek']).map(u => ({ value: u, text: byUnit(u) }))} />
        </>
      ) : null}
      {group ? (
        <>
          <Heading>{strings.tracker.count_by}</Heading>
          <Choice value={unit} onChange={setUnit} options={UNITS[group].map(u => ({ value: u, text: byUnit(u) }))} />
          <Sefarim key={chosen} group={group} scope={scope} setScope={setScope} unit={unit} onChok={group === 'mishnah' && !track ? chok : null} />
        </>
      ) : null}
      {yomi ? <View style={{ marginTop: 14 }}><Remind remind={remind} setRemind={setRemind} /></View> : null}

      <Fold title={strings.tracker.optional} start={!!track} value={(yomi ? [strings.tracker.meforashim] : [strings.tracker.goal, strings.tracker.reminder, strings.tracker.meforashim]).join(', ')}>
      {yomi ? null : (
        <>
          <Fold title={strings.tracker.goal} value={goalSays}>
            <Choice value={kindOfGoal} options={[{ value: 'none', text: strings.tracker.goal_none }, { value: 'date', text: strings.tracker.goal_date }, { value: 'pace', text: strings.tracker.goal_pace }]}
              onChange={k => setGoal(k === 'none' ? null : k === 'date' ? { when: { h: memory && memory.h ? memory.h : EVENTS.erev_rosh_hashana } } : { pace: 1, per: 'day' })} />
            {kindOfGoal === 'date' ? <WhenPicker value={goal.when} today={today} memory={memory} onChange={when => setGoal({ when: when || {} })} /> : null}
            {kindOfGoal === 'date' && goal.when.h ? <Toggle text={strings.tracker.every_year} about={strings.tracker.every_year_about} value={yearly} onChange={setYearly} /> : null}
            {kindOfGoal === 'pace' ? (
              <>
                <Stepper text={String(goal.pace)} onLess={() => setGoal({ ...goal, pace: Math.max(1, goal.pace - 1) })} onMore={() => setGoal({ ...goal, pace: goal.pace + 1 })} />
                <Choice value={goal.per} onChange={per => setGoal({ ...goal, per })} options={[{ value: 'day', text: strings.tracker.per_day }, { value: 'week', text: strings.tracker.per_week }]} />
              </>
            ) : null}
          </Fold>
          <Fold title={strings.tracker.reminder} value={remind ? `${two(remind.h)}:${two(remind.m)}` : none}><Remind remind={remind} setRemind={setRemind} /></Fold>
        </>
      )}
      <Fold title={strings.tracker.meforashim} value={layersSay}><Learned group={group || (yomi ? (/Daf/.test(from.yomi) ? 'bavli' : /mishnah/i.test(from.yomi) ? 'mishnah' : null) : groupOfScope(scope))} titles={yomi ? [] : scope.map(x => x.b || x.t).filter(Boolean)} layers={layers} setLayers={setLayers} /></Fold>
      {/* (chazara: the siyum after one time through each sefer, or more - owner, 2026-12-18) */}
      {yomi || from.finished ? null : (
        <Fold title={strings.tracker.siyum_after} value={after > 1 ? strings.formatString(strings.tracker.times_through, { n: after }) : strings.tracker.once_through}>
          <T quiet style={{ marginBottom: 8 }}>{strings.tracker.siyum_after_about}</T>
          <Choice value={after} onChange={setAfter} options={SIYUM_AFTER.map(n => ({ value: n, text: n > 1 ? strings.formatString(strings.tracker.times_through, { n }) : strings.tracker.once_through }))} />
        </Fold>
      )}
      {yomi ? null : <Fold title={strings.tracker.review} value={review ? '✓' : none}><Toggle text={strings.tracker.review} about={strings.tracker.review_about} value={!!review} onChange={v => setReview(v ? REVIEW_AFTER : null)} /></Fold>}
      <Fold title={strings.tracker.name} value={name || usual}><Field value={name} onChange={setName} placeholder={usual} /></Fold>
      <Fold title={strings.tracker.in_memory} value={memory && memory.name ? memory.name : none}>
        <Field value={(memory && memory.name) || ''} placeholder={strings.tracker.name} onChange={n => setMemory({ ...(memory || {}), name: n })} />
        {memory && (memory.name || memory.h) ? (
          <>
            <T quiet style={{ marginTop: 8 }}>{strings.tracker.yahrzeit}</T>
            <HebrewDatePicker value={memory.h} onChange={h => setMemory({ ...memory, h })} />
          </>
        ) : null}
      </Fold>
      </Fold>
      <View style={{ height: 20 }} />
      <Button main disabled={busy} text={busy ? strings.tracker.reading : track ? strings.tracker.save : strings.tracker.start} onPress={save} />
    </>
  );
};
