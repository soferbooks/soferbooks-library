// Adding something to track, and changing it: which sefarim, how they are counted ("other ppl may wat by the
// daf, others by amud, make a choice for when user adds a new thing to track" - owner, 2026-12-15), with which
// meforashim or a commentary alone, the goal, the reminder, chazara.
import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import strings from '../LocalizedStrings';
import { T, Title, Row, Item, Button, Chip, Choice, Field, Heading, Stepper, Toggle, Wrap, s } from './ui';
import { HebrewDatePicker, WhenPicker } from './WhenPicker';
import { bookOf, groupOfScope, GROUPS, sectionsOfGroup, shortTitle, UNITS } from './structure';
import { lostBy, newTrack, REVIEW_AFTER, TEXT } from './model';
import { SCHEDULES } from './limud';
import { chokMissingScope } from './chokMissing';
import { perakimOf } from './sheets';
import { EVENTS, validIso } from './dates';
import { byUnit, groupName, lang, mefareshName, MEFORASHIM, sectionName, usualName } from './text';
import { getState } from './store';
import { askForReminders } from './reminders';

const Option = ({ title, about, onPress }) => <Item onPress={onPress} label={title}><Title size={21}>{title}</Title>{about ? <T size={14} quiet>{about}</T> : null}</Item>;

/** What to track: gives the form a draft to begin from */
export const AddChooser = ({ onChoose, onFile }) => {
  const [yomi, setYomi] = useState(false);
  return (
    <>
      <Title>{strings.tracker.what_to_track}</Title>
      <View style={{ height: 10 }} />
      <Option title={strings.tracker.kind_yomi} about={strings.tracker.kind_yomi_about} onPress={() => setYomi(!yomi)} />
      {yomi ? <Wrap>{SCHEDULES.map(x => <Chip key={x.en} text={lang(x)} onPress={() => onChoose({ kind: 'yomi', yomi: x.en, weekly: !!x.weekly })} />)}</Wrap> : null}
      <Heading>{strings.tracker.kind_sefarim}</Heading>
      <Wrap>{GROUPS.map(g => <Chip key={g} text={groupName(g)} onPress={() => onChoose({ group: g, unit: UNITS[g][0] })} />)}</Wrap>
      <View style={{ height: 10 }} />
      <Option title={strings.tracker.kind_chok} about={strings.tracker.kind_chok_about} onPress={() => onChoose({
        name: strings.tracker.kind_chok, group: 'mishnah', unit: 'book', scope: chokMissingScope(), goal: { when: { h: EVENTS.erev_rosh_hashana } }, yearly: true })} />
      <Option title={strings.tracker.kind_other} about={strings.tracker.kind_other_about} onPress={() => onChoose({ other: true })} />
      <Option title={strings.tracker.kind_file} onPress={onFile} />
    </>
  );
};

/** [4, 5, 6, 9] -> "4-6, 9" */
export const ranges = list => {
  const out = [];
  for (const n of list || []) { const last = out[out.length - 1]; if (last && last[1] === n - 1) { last[1] = n; } else { out.push([n, n]); } }
  return out.map(([a, b]) => (a === b ? String(a) : `${a}-${b}`)).join(', ');
};
const onlyId = (group, unit) => (unit === 'daf' || unit === 'amud' ? 'tracker.only_dapim' : group === 'halacha' ? 'tracker.only_simanim' : 'tracker.only_perakim');

const Sefarim = ({ group, scope, setScope, unit }) => {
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
      <Heading>{strings.tracker.sefarim}</Heading>
      <Row><View style={s.grow} /><Button small text={has.size === order.length ? strings.tracker.none : strings.tracker.all} onPress={() => flip(order)} /></Row>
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
    </>
  );
};

const layerId = name => `m:${name.trim().toLowerCase()}`;
const Learned = ({ group, layers, setLayers }) => {
  const [other, setOther] = useState('');
  const known = (MEFORASHIM[group] || []).map(([en]) => en);
  const mine = layers.filter(l => l.id !== TEXT);
  const names = [...known, ...mine.map(l => l.name).filter(n => !known.includes(n))];
  const on = n => mine.some(l => l.name === n);
  const flip = n => setLayers(on(n) ? layers.filter(l => l.id === TEXT || l.name !== n) : [...layers, { id: layerId(n), name: n }]);
  const add = () => { const n = other.trim(); if (n && !on(n)) { flip(n); } setOther(''); };
  return (
    <>
      <Heading>{strings.tracker.what_learned}</Heading>
      <Toggle text={strings.tracker.text_itself} value={layers.some(l => l.id === TEXT)} onChange={v => setLayers(v ? [{ id: TEXT, name: '' }, ...mine] : mine)} />
      <T>{strings.tracker.meforashim}</T>
      <T size={13} quiet>{strings.tracker.meforashim_about}</T>
      <Wrap>{names.map(n => <Chip key={n} text={mefareshName(n)} on={on(n)} onPress={() => flip(n)} />)}</Wrap>
      <Row><Field style={s.grow} value={other} placeholder={strings.tracker.add_mefaresh} onChange={setOther} onSubmit={add} /><Button small text="+" onPress={add} /></Row>
    </>
  );
};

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
const NOT_FIELDS = ['group', 'other', 'done', 'unread'];

/** `track`: the one to change, or `draft`: what a new one begins from ({group?, other?, done?, unread?, ...fields}) */
export const TrackForm = ({ track, draft = {}, today, onSave }) => {
  const from = useMemo(() => track || newTrack(Object.fromEntries(Object.entries(draft).filter(([k]) => !NOT_FIELDS.includes(k))), today), [track, draft, today]);
  const [name, setName] = useState(from.name);
  const [scope, setScope] = useState(from.scope);
  const [unit, setUnit] = useState(from.unit);
  const [layers, setLayers] = useState(from.layers);
  const [goal, setGoal] = useState(from.goal);
  const [yearly, setYearly] = useState(from.yearly);
  const [remind, setRemind] = useState(from.remind);
  const [review, setReview] = useState(from.review);
  const [memory, setMemory] = useState(from.memory);
  const yomi = from.kind === 'yomi';
  const own = !yomi && (!!draft.other || from.scope.some(x => !x.b));
  const [parts, setParts] = useState(own && from.scope[0] ? String(from.scope[0].parts || 0) : '0');
  const [ownName, setOwnName] = useState(own && from.scope[0] ? from.scope[0].name : '');
  const group = yomi || own ? null : draft.group || groupOfScope(from.scope) || 'bavli';
  const kindOfGoal = !goal ? 'none' : goal.when ? 'date' : 'pace';
  const say = text => Alert.alert(strings.tracker.title, text);

  const save = () => {
    if (!yomi && (own ? !ownName.trim() : !scope.length)) { say(strings.tracker.name_needed); return; }
    if (!layers.length) { say(strings.tracker.commentary_needed); return; }
    if (goal && goal.when && !goal.when.h && !validIso(goal.when.g)) { say(strings.tracker.date_wrong); return; }
    const mine = { name: ownName.trim(), parts: Math.min(2000, Math.max(0, parseInt(parts, 10) || 0)) };
    const fields = {
      name: name.trim(), unit, goal, remind, review,
      scope: own ? [mine, ...from.scope.slice(1)] : scope,
      // (the text, when it is learned, comes first: it says what is complete)
      layers: [...layers.filter(l => l.id === TEXT), ...layers.filter(l => l.id !== TEXT)],
      yearly: !!(yearly && goal && goal.when && goal.when.h),
      memory: memory && (memory.name || memory.h) ? memory : null,
    };
    if (!track) { onSave({ ...from, ...fields }, { done: draft.done }); return; }
    const go = () => onSave(fields, { id: track.id });
    if (group && lostBy(getState(), track.id, fields)) {
      Alert.alert(strings.tracker.lost_title, strings.tracker.lost_message, [{ text: strings.common.cancel, style: 'cancel' }, { text: strings.tracker.change, onPress: go }]);
    } else { go(); }
  };

  const usual = own ? ownName || strings.tracker.kind_other : yomi || scope.length ? usualName({ ...from, scope, layers, unit }) : groupName(group);
  return (
    <>
      <Title>{name || usual}</Title>
      {draft.unread && draft.unread.length ? <T size={14} quiet>{strings.formatString(strings.tracker.sheet_unread, { names: draft.unread.join(', ') })}</T> : null}
      <Heading>{strings.tracker.name}</Heading>
      {own ? (
        <>
          <Field value={ownName} onChange={setOwnName} placeholder={strings.tracker.name} />
          <T quiet style={{ marginTop: 10 }}>{strings.tracker.how_many_parts}</T>
          <Field number value={parts} onChange={setParts} placeholder="0" />
        </>
      ) : <Field value={name} onChange={setName} placeholder={usual} />}
      {group ? (
        <>
          <Heading>{strings.tracker.count_by}</Heading>
          <Choice value={unit} onChange={setUnit} options={UNITS[group].map(u => ({ value: u, text: byUnit(u) }))} />
          <Sefarim group={group} scope={scope} setScope={setScope} unit={unit} />
        </>
      ) : null}
      <Learned group={group || (yomi && /Daf/.test(from.yomi) ? 'bavli' : null)} layers={layers} setLayers={setLayers} />

      {yomi ? null : (
        <>
          <Heading>{strings.tracker.goal}</Heading>
          <Choice value={kindOfGoal} options={[{ value: 'none', text: strings.tracker.goal_none }, { value: 'date', text: strings.tracker.goal_date }, { value: 'pace', text: strings.tracker.goal_pace }]}
            onChange={k => setGoal(k === 'none' ? null : k === 'date' ? { when: { h: memory && memory.h ? memory.h : EVENTS.erev_rosh_hashana } } : { pace: 1, per: 'day' })} />
          {kindOfGoal === 'date' ? <WhenPicker value={goal.when} today={today} memory={memory} onChange={when => setGoal({ when })} /> : null}
          {kindOfGoal === 'date' && goal.when.h ? <Toggle text={strings.tracker.every_year} about={strings.tracker.every_year_about} value={yearly} onChange={setYearly} /> : null}
          {kindOfGoal === 'pace' ? (
            <>
              <Stepper text={String(goal.pace)} onLess={() => setGoal({ ...goal, pace: Math.max(1, goal.pace - 1) })} onMore={() => setGoal({ ...goal, pace: goal.pace + 1 })} />
              <Choice value={goal.per} onChange={per => setGoal({ ...goal, per })} options={[{ value: 'day', text: strings.tracker.per_day }, { value: 'week', text: strings.tracker.per_week }]} />
            </>
          ) : null}
        </>
      )}
      <View style={{ height: 10 }} />
      <Remind remind={remind} setRemind={setRemind} />
      {yomi ? null : <Toggle text={strings.tracker.review} about={strings.tracker.review_about} value={!!review} onChange={v => setReview(v ? REVIEW_AFTER : null)} />}
      <Heading>{strings.tracker.in_memory}</Heading>
      <Field value={(memory && memory.name) || ''} placeholder={strings.tracker.name} onChange={n => setMemory({ ...(memory || {}), name: n })} />
      {memory && (memory.name || memory.h) ? (
        <>
          <T quiet style={{ marginTop: 8 }}>{strings.tracker.yahrzeit}</T>
          <HebrewDatePicker value={memory.h} onChange={h => setMemory({ ...memory, h })} />
        </>
      ) : null}
      <View style={{ height: 16 }} />
      <Button main text={strings.tracker.save} onPress={save} />
    </>
  );
};
