// The tracker in the app: kept on the phone, its reminders, its files, and its pages (tracker/)
import React from 'react';
import { Alert, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import * as FileSystem from 'expo-file-system/legacy';
import * as XLSX from 'xlsx';
import en from '../i18n/en.json';
import Sefaria from '../sefaria';
import TestContextWrapper from '../TestContextWrapper';
import * as kit from 'react-native-notify-kit';
import * as store from '../tracker/store';
import * as m from '../tracker/model';
import * as reminders from '../tracker/reminders';
import { backupText, mergeTracks, readFile } from '../tracker/transfer';
import { addDays, fromIso } from '../tracker/dates';
import { countText, goalText, trackName, _SECTIONS } from '../tracker/text';
import { booksOfGroup, GROUPS, refOfUnit, stretchOfRef, unitsOf, UNITS } from '../tracker/structure';
import { TrackerPage, _resetView } from '../tracker/TrackerPage';
import { ReaderMark, markable } from '../tracker/ReaderMark';
import { ranges } from '../tracker/sheets';

Sefaria.calendar = {};
Sefaria.getCalendars = () => [{ title: { en: 'Daf Yomi', he: 'דף יומי' }, subs: [{ en: 'Arakhin 28', he: 'ערכין כ״ח' }], refs: ['Arakhin 28a-28b'] }];

const TODAY = store.today();
const shas = (more = {}) => m.newTrack({ unit: 'perek', scope: [{ b: 'Beitzah' }, { b: 'Arakhin' }], ...more }, TODAY);
const yomi = (more = {}) => m.newTrack({ kind: 'yomi', yomi: 'Daf Yomi', ...more }, TODAY);
const flush = () => act(async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); } });
const texts = inst => inst.root.findAllByType(Text).map(t => [t.props.children].flat(5).filter(x => typeof x === 'string' || typeof x === 'number').join('')).filter(Boolean);
const button = (inst, label) => inst.root.findAll(n => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || n.findAllByType(Text).some(t => [t.props.children].flat(5).join('') === label)));
const press = async (inst, label) => { const b = button(inst, label); expect({ label, found: b.length > 0 }).toEqual({ label, found: true }); await act(async () => { b[b.length - 1].props.onPress(); }); await flush(); };
const page = async (props = {}) => { let inst; await act(async () => { inst = renderer.create(<TestContextWrapper child={TrackerPage} childProps={{ openRef: jest.fn(), ...props }} />); }); await flush(); return inst; };

beforeEach(async () => {
  store._reset(); reminders._reset(); _resetView(); kit._kept.clear();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  for (const f of [store.FILE(), store.KEPT()]) { await FileSystem.deleteAsync(f, { idempotent: true }); }
});

describe('kept on the phone', () => {
  test('what is marked is there when the app is opened again', async () => {
    const t = shas();
    await store.update(s => m.mark(m.addTrack(s, t), t.id, ['Beitzah|c1'], { day: TODAY }));
    store._reset();
    expect(m.progress(m.trackOf(await store.load(), t.id)).done).toBe(1);
  });
  test('a broken file is not written over: the one kept from before is used', async () => {
    await FileSystem.writeAsStringAsync(store.FILE(), '{"tracks": [');
    await FileSystem.writeAsStringAsync(store.KEPT(), JSON.stringify({ tracks: [shas({ name: 'Kept' })] }));
    expect((await store.load()).tracks[0].name).toBe('Kept');
  });
});

describe('reminders', () => {
  const at = (day, h) => { const d = fromIso(day); d.setHours(h); return d; };
  test('the day\'s limud, none on Shabbos, and none for a day already learned', () => {
    const t = yomi({ remind: { h: 20, m: 0 }, start: '2026-12-15' });
    let s = m.addTrack(m.emptyState(), t);
    let plan = reminders.planReminders(s, at('2026-12-15', 9));
    expect(plan[0]).toMatchObject({ id: 'tracker-2026-12-15-2000', body: 'Daf Yomi: Arakhin 28', onlyLimud: true, limudim: [{ id: t.id, day: '2026-12-15', refs: ['Arakhin 28a-28b'] }] });
    expect(plan.some(p => p.at.getDay() === 6)).toBe(false);
    expect(plan.find(p => p.at.getDay() === 5).at.getHours()).toBe(13);
    expect(plan.length).toBeLessThanOrEqual(50);
    s = m.markYomi(s, t.id, [{ day: '2026-12-15', refs: [] }], '2026-12-15');
    plan = reminders.planReminders(s, at('2026-12-15', 9));
    expect(plan[0].id).toBe('tracker-2026-12-16-2000');
  });
  test('two at one time are one notification; only on the chosen days', () => {
    const s = [yomi({ remind: { h: 20, m: 0 } }), shas({ name: 'Shas', remind: { h: 20, m: 0, days: [3] }, goal: { pace: 2, per: 'day' } })].reduce(m.addTrack, m.emptyState());
    const plan = reminders.planReminders(s, at('2026-12-15', 9));
    expect(plan[0].body).toBe('Daf Yomi: Arakhin 28');
    expect(plan[1]).toMatchObject({ body: 'Daf Yomi: Arakhin 28\nShas: 2 dapim', onlyLimud: false });
  });
  test('"Mark as done" on the notification marks the day, in the Shas too', async () => {
    const t = yomi({ remind: { h: 20, m: 0 } }); const b = shas({ unit: 'daf' });
    await store.update(s => m.addTrack(m.addTrack(s, b), t));
    await reminders.onNotificationEvent({ type: 2, detail: { pressAction: { id: 'done' }, notification: { id: 'tracker-x', data: { limudim: JSON.stringify([{ id: t.id, day: TODAY, refs: ['Arakhin 28a-28b'] }]) } } } });
    expect(m.isDone(m.trackOf(store.getState(), t.id), TODAY)).toBe(true);
    expect(m.isDone(m.trackOf(store.getState(), b.id), 'Arakhin|d28')).toBe(true);
  });
  test('set on the phone, and taken away with the track', async () => {
    const t = yomi({ remind: { h: 20, m: 0 } });
    await store.update(s => m.addTrack(s, t));
    await reminders._set();
    expect(kit._kept.size).toBeGreaterThan(20);
    // one whose time came a moment ago, not shown yet by Android, is not taken away
    const first = [...kit._kept.keys()].sort()[0];
    const spy = jest.spyOn(Date, 'now').mockReturnValue(kit._kept.get(first).trigger.timestamp + 600000);
    await reminders._set();
    spy.mockRestore();
    expect(kit._kept.has(first)).toBe(true);
    await store.update(s => m.removeTrack(s, t.id));
    await reminders._set();
    expect(kit._kept.size).toBe(0);
  });
});

describe('files', () => {
  test('a saved file is read back whole, and put together with what is here', () => {
    const t = shas();
    const s = m.mark(m.addTrack(m.emptyState(), t), t.id, ['Beitzah|c1'], { day: '2026-12-01' });
    const read = readFile('x.json', { text: backupText(s) });
    expect(read.tracks).toEqual(JSON.parse(JSON.stringify(s.tracks)));
    const here = m.mark(m.addTrack(m.emptyState(), t), t.id, ['Beitzah|c1', 'Beitzah|c2'], { day: '2026-12-03' });
    const both = m.trackOf(mergeTracks(here, read.tracks), t.id);
    expect(m.progress(both).done).toBe(2);
    expect(m.marksOf(both, 'Beitzah|c1').map(x => x.d)).toEqual(['2026-12-01', '2026-12-03']);
    expect(readFile('x.json', { text: '{"a":1}' })).toEqual({ unknown: true });
    expect(readFile('x.txt', { text: 'hello' })).toEqual({ unknown: true });
  });
});

describe('words', () => {
  test('names and counts', () => {
    const all = m.newTrack({ unit: 'perek', scope: booksOfGroup('bavli').map(b => ({ b: b.title })) }, TODAY);
    expect(trackName(all)).toBe('Gemara');
    expect(countText(all)).toBe('0 of 321 perakim · 0 of 2,696 dapim');
    expect(trackName(m.newTrack({ scope: booksOfGroup('mishnah').filter(b => b.section === 'Seder Moed').map(b => ({ b: b.title })) }, TODAY))).toBe('Seder Moed');
    expect(trackName(m.newTrack({ scope: [{ b: 'Genesis' }], layers: [{ id: 'm:malbim', name: 'Malbim' }] }, TODAY))).toBe('Malbim · Genesis');
    const goal = goalText(m.newTrack({ unit: 'daf', scope: [{ b: 'Beitzah' }], goal: { pace: 1, per: 'day' } }, TODAY), TODAY);
    expect(goal.slice(1)).toEqual(['1 daf a day', 'On time']);
    expect(ranges([4, 5, 6, 9])).toBe('4-6, 9');
  });
  test('every section has a Hebrew name, and every unit opens where it begins', () => {
    const wrong = [];
    for (const g of GROUPS) {
      for (const b of booksOfGroup(g)) {
        if (b.section && !_SECTIONS[b.section] && g !== 'halacha') { wrong.push(b.section); }
        for (const u of UNITS[b.group]) {
          for (const x of unitsOf(b.title, u)) {
            const s = stretchOfRef(refOfUnit(x.id));
            if (!s || s.from > x.from || s.to <= x.from) { wrong.push([x.id, refOfUnit(x.id)]); }
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('the page', () => {
  test('adding Beitzah by daf with Rashi, then marking a daf', async () => {
    const inst = await page();
    await press(inst, 'Sefarim I learn or finished');
    await press(inst, 'Gemara');
    await press(inst, 'By daf');
    await press(inst, 'I will choose');
    await press(inst, 'Beitzah');
    await press(inst, 'More options');
    await press(inst, 'Meforashim');
    await press(inst, 'Rashi');
    await press(inst, 'Start');
    const t = store.getState().tracks[0];
    expect(t).toMatchObject({ unit: 'daf', scope: [{ b: 'Beitzah' }], layers: [{ id: 't' }, { name: 'Rashi' }] });
    await press(inst, 'Beitzah, Daf 2');
    expect(m.isDone(store.getState().tracks[0], 'Beitzah|d2')).toBe(true);
    expect(texts(inst).some(x => x.includes('1 of 39 dapim'))).toBe(true);
    await press(inst, 'Beitzah, Daf 2');
    expect(m.isDone(store.getState().tracks[0], 'Beitzah|d2')).toBe(false);
    await act(async () => { inst.unmount(); });
  });
  test('all of Shas, as it comes: two choices and Start', async () => {
    const inst = await page();
    expect(texts(inst).some(x => /Chok/.test(x))).toBe(false);
    await press(inst, 'Sefarim I learn or finished');
    await press(inst, 'Gemara');
    await press(inst, 'Start');
    expect(m.progress(store.getState().tracks[0]).total).toBe(321);
    await press(inst, 'Berakhot');
    await press(inst, `Berakhot, ${m.itemsOf(store.getState().tracks[0])[0].en}`);
    // (what is filled in first was learned before: no date)
    expect(m.marksOf(store.getState().tracks[0], 'Berakhot|c1')).toEqual([{ d: null }]);
    expect(texts(inst)).not.toContain('When did you learn it?');
    await act(async () => { inst.unmount(); });
  });
  test('checked another day, or with a goal, it is today\'s learning', async () => {
    const t = shas({ start: addDays(TODAY, -3) }); const g = shas({ name: 'Goal', goal: { pace: 1, per: 'day' } });
    for (const x of [t, g]) {
      await store.update(() => m.addTrack(m.emptyState(), x));
      _resetView();
      const inst = await page();
      await press(inst, trackName(x));
      await press(inst, 'Beitzah');
      await press(inst, `Beitzah, ${unitsOf('Beitzah', 'perek')[0].en}`);
      expect(m.marksOf(store.getState().tracks[0], 'Beitzah|c1')).toEqual([{ d: TODAY }]);
      await act(async () => { inst.unmount(); });
    }
  });
  test('a Google Sheet, from its link to its list', async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[null, 'Masechet', 'Chapter(s)', 'Status'], [null, 'Erchin', '7-9', 'done'], [null, 'Nazir', null, null]]), 'Mishnayos');
    const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
    const spy = jest.spyOn(FileSystem, 'downloadAsync').mockImplementation(async (u, path) => { await FileSystem.writeAsStringAsync(path, base64, { encoding: 'base64' }); return { status: 200, uri: path }; });
    const inst = await page();
    await press(inst, en['tracker.kind_file']);
    const box = inst.root.findAll(n => n.props.accessibilityLabel === en['tracker.google_placeholder'] && n.props.onChangeText)[0];
    await act(async () => { box.props.onChangeText('https://docs.google.com/spreadsheets/d/1AbC_dEfGhIjKlMnOpQrStUvWxYz/edit'); });
    await press(inst, en['tracker.google_read']);
    await press(inst, en['tracker.add_these']);
    const t = store.getState().tracks[0];
    expect(t).toMatchObject({ unit: 'perek', scope: [{ b: 'Mishnah Arakhin', only: [7, 8, 9] }, { b: 'Mishnah Nazir' }] });
    expect(m.progress(t)).toMatchObject({ done: 3, total: 12 });
    expect(texts(inst).some(x => x.includes('3 of 12 perakim'))).toBe(true);
    spy.mockRestore();
    await act(async () => { inst.unmount(); });
  });
  test('the mishnayos missing from Chok, under Mishnah', async () => {
    const inst = await page();
    await press(inst, 'Sefarim I learn or finished');
    await press(inst, 'Mishnah');
    expect(button(inst, en['tracker.kind_chok']).length).toBe(0);
    await press(inst, 'I will choose');
    await press(inst, en['tracker.kind_chok']);
    await press(inst, 'Start');
    expect(store.getState().tracks[0]).toMatchObject({ unit: 'perek', yearly: true, goal: { when: { h: { d: 29, m: 'Elul' } } } });
    expect(store.getState().tracks[0].scope).toHaveLength(34);
    await act(async () => { inst.unmount(); });
  });
  test('a limud yomi: marked from the page', async () => {
    const inst = await page();
    await press(inst, 'A daily or weekly limud');
    await press(inst, 'Daf Yomi');
    await press(inst, 'Start');
    await press(inst, 'Back');
    await press(inst, 'Mark as done');
    expect(m.isDone(store.getState().tracks[0], TODAY)).toBe(true);
    await act(async () => { inst.unmount(); });
  });
  test('planning a siyum: no date is offered, one is picked', async () => {
    await store.update(s => m.addTrack(s, shas()));
    const inst = await page();
    await press(inst, 'Plan a siyum');
    expect(texts(inst).some(x => /Erev/.test(x))).toBe(false);
    expect(button(inst, en['tracker.set_goal']).length).toBe(0);
    await press(inst, 'Nisan');
    expect(button(inst, en['tracker.set_goal']).length).toBeGreaterThan(0);
    await act(async () => { inst.unmount(); });
  });
  test('finishing a masechta says mazel tov', async () => {
    const t = shas();
    await store.update(s => m.mark(m.addTrack(s, t), t.id, [1, 2, 3, 4].map(n => `Beitzah|c${n}`), { day: addDays(TODAY, -1) }));
    const inst = await page();
    await press(inst, trackName(m.trackOf(store.getState(), t.id)));
    await press(inst, 'Beitzah');
    const last = m.itemsOf(t).find(i => i.id === 'Beitzah|c5');
    await press(inst, `Beitzah, ${last.en}`);
    expect(Alert.alert).toHaveBeenCalledWith('Mazel tov!', 'You finished Beitzah.', [
      { text: 'Not Now', style: 'cancel' }, { text: 'Start round 2', onPress: expect.any(Function) }]);
    // (chazara, owner 2026-12-18: the next round begun - Beitzah's boxes empty, its first round kept)
    const buttons = Alert.alert.mock.calls.find(c => c[0] === 'Mazel tov!')[2];
    await act(async () => { await buttons[1].onPress(); });
    const now = m.trackOf(store.getState(), t.id);
    expect(m.roundOf(now, 'Beitzah')).toBe(2);
    expect(m.itemsOf(now).filter(i => i.book === 'Beitzah' && m.isDone(now, i.id))).toEqual([]);
    await act(async () => { inst.unmount(); });
  });
});

test('in the text: the perek that ends here, in every track that has it', async () => {
  const a = shas(); const b = m.newTrack({ unit: 'daf', scope: [{ b: 'Beitzah' }] }, TODAY);
  await store.update(s => m.addTrack(m.addTrack(s, a), b));
  const end = unitsOf('Beitzah', 'perek')[0];
  const amud = unitsOf('Beitzah', 'amud').find(x => x.from < end.to && x.to >= end.to);
  const got = markable(store.getState(), { sectionRef: `Beitzah ${amud.en}`, schedule: null, today: TODAY });
  expect(got.name).toBe(`Beitzah, ${end.en}`);
  let inst;
  await act(async () => { inst = renderer.create(<TestContextWrapper child={ReaderMark} childProps={{ sectionRef: `Beitzah ${amud.en}`, schedule: null }} />); });
  await flush();
  await press(inst, `Mark as learned: Beitzah, ${end.en}`);
  expect(m.isDone(m.trackOf(store.getState(), a.id), 'Beitzah|c1')).toBe(true);
  await act(async () => { inst.unmount(); });
});
