// The tracker with the library's own tree: choosing, typing in, shelves, parts, the end of a sefer; and the
// library in chronological order (owner, 2026-12-15)
import React from 'react';
import { Alert, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import * as FileSystem from 'expo-file-system/legacy';
import en from '../i18n/en.json';
import TOC from '../ios/sources/toc.json';
import Sefaria from '../sefaria';
import TestContextWrapper from '../TestContextWrapper';
import { chronological, hasOrder, setChronological, yearOfItem } from '../bookOrder';
import { TextCategoryPage } from '../TextCategoryPage';
import * as store from '../tracker/store';
import * as m from '../tracker/model';
import * as lib from '../tracker/library';
import { excelText, readFile } from '../tracker/transfer';
import { trackName, countText, layerFrom } from '../tracker/text';
import { TrackerPage, _resetView } from '../tracker/TrackerPage';
import { SeferEnd, endsSefer } from '../tracker/SeferEnd';
import { markable } from '../tracker/ReaderMark';

jest.mock('react-native-safe-area-context', () => { const { View } = require('react-native'); return { ...jest.requireActual('react-native-safe-area-context'), SafeAreaProvider: View, SafeAreaView: View }; });

const flush = () => act(async () => { for (let i = 0; i < 30; i++) { await Promise.resolve(); } });
const texts = inst => inst.root.findAllByType(Text).map(t => [t.props.children].flat(5).filter(x => typeof x === 'string' || typeof x === 'number').join('')).filter(Boolean);
const button = (inst, label) => inst.root.findAll(n => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || n.findAllByType(Text).some(t => [t.props.children].flat(5).join('') === label)));
const press = async (inst, label) => { const b = button(inst, label); expect({ label, found: b.length > 0 }).toEqual({ label, found: true }); await act(async () => { b[b.length - 1].props.onPress(); }); await flush(); };
const show = async (child, childProps) => { let inst; await act(async () => { inst = renderer.create(<TestContextWrapper child={child} childProps={childProps} />); }); await flush(); return inst; };
const at = path => Sefaria.tocItemsByCategories(path);
const names = list => list.map(i => i.category || i.title);
let TODAY;

beforeAll(() => { Sefaria.toc = TOC; Sefaria._cacheIndexFromToc(TOC, true); Sefaria.calendar = {}; Sefaria.getCalendars = () => []; TODAY = store.today(); });
beforeEach(async () => {
  store._reset(); _resetView(); setChronological(false);
  jest.spyOn(Alert, 'alert').mockClear().mockImplementation(() => {});
  for (const f of [store.FILE(), store.KEPT()]) { await FileSystem.deleteAsync(f, { idempotent: true }); }
});

describe('chronological order', () => {
  test('Rishonim by when they lived', () => {
    const order = names(chronological(at(['Tanakh', 'Rishonim on Tanakh'])));
    const places = ['Saadia Gaon', 'Rashi', 'Ibn Ezra', 'Ramban', 'Abarbanel', 'Sforno'].map(n => order.indexOf(n));
    expect(places.every(p => p >= 0)).toBe(true);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(order).toHaveLength(at(['Tanakh', 'Rishonim on Tanakh']).length);
  });
  test('Tanach and Shas keep their own order, and stand before what explains them', () => {
    expect(hasOrder(at(['Tanakh', 'Torah']))).toBe(false);
    expect(names(chronological(at(['Talmud', 'Bavli', 'Seder Moed'])))).toEqual(names(at(['Talmud', 'Bavli', 'Seder Moed'])));
    expect(names(chronological(at(['Tanakh']))).slice(0, 3)).toEqual(['Torah', 'Prophets', 'Writings']);
    const rambam = names(chronological(at(['Halakhah', 'Mishneh Torah'])));
    expect(rambam[rambam.length - 1]).toBe('Commentary');
    expect(yearOfItem({ title: 'No such sefer' })).toBe(null);
  });
  test('the library page offers it, and remembers it', async () => {
    const inst = await show(TextCategoryPage, { categories: ['Jewish Thought', 'Rishonim'], setCategories: jest.fn(), openRef: jest.fn(), onBack: jest.fn() });
    const listed = () => texts(inst).filter(t => ['עקידת יצחק', 'הכוזרי', 'האמונות והדעות'].includes(t)).filter((t, i, a) => a.indexOf(t) === i);
    expect(listed()).toEqual(['עקידת יצחק', 'האמונות והדעות', 'הכוזרי']);
    await press(inst, en['nav.order_chronological']);
    expect(listed()).toEqual(['האמונות והדעות', 'הכוזרי']);
    await act(async () => { inst.unmount(); });
  });
});

describe('other sefarim', () => {
  test('a whole shelf at once, philosophy from the tree, one typed in: by their shelves', async () => {
    const inst = await show(TrackerPage, { openRef: jest.fn() });
    await press(inst, en['tracker.kind_sefarim']);
    await press(inst, en['tracker.kind_other']);
    await press(inst, 'מחשבת ישראל');
    await press(inst, 'האמונות והדעות');
    await press(inst, 'דרשות הר"ן');
    const field = inst.root.findAll(n => n.props.onChangeText && n.props.accessibilityLabel === en['tracker.sefer_name'])[0];
    await act(async () => { field.props.onChangeText('Moreh HaMoreh'); });
    await press(inst, 'Rishonim');
    await press(inst, '+');
    await press(inst, 'Back');
    await press(inst, 'ספרי מוסר');
    const minor = at(['Musar', 'Rishonim']).filter(i => !i.category).length;
    await press(inst, `All ${minor}`);
    await press(inst, `Done choosing (${minor + 3})`);
    await press(inst, 'Start');
    const t = store.getState().tracks[0];
    expect(t.unit).toBe('book');
    expect(t.scope).toHaveLength(minor + 3);
    expect(t.scope[3].cat.map(c => c.en)).toEqual(['Musar', 'Rishonim']);
    expect(t.scope.slice(0, 3).map(x => x.name)).toEqual(['Derashot HaRan', 'HaEmunot veHaDeot', 'Moreh HaMoreh']);
    expect(t.scope[2]).toMatchObject({ cat: [{ en: 'Jewish Thought' }, { en: 'Rishonim' }] });
    expect(texts(inst)).toEqual(expect.arrayContaining(['Musar · Rishonim', 'Jewish Thought · Rishonim', `0 / ${minor} Done`, '0 / 3 Done']));
    await press(inst, 'HaEmunot veHaDeot: Mark as done');
    expect(texts(inst)).toContain('1 / 3 Done');
    expect(Alert.alert).not.toHaveBeenCalled();      // (learned before: no mazel tov for each)
    expect(countText(store.getState().tracks[0])).toBe(`1 of ${minor + 3} sefarim`);
    await press(inst, en['tracker.show_left']);
    expect(texts(inst)).not.toContain('HaEmunot veHaDeot');
    await act(async () => { inst.unmount(); });
  });
  test('typing the name of one the library has finds it there', () => {
    expect(lib.titleNamed('הכוזרי')).toBe('Kuzari');
    expect(lib.titleNamed('kuzari', [{ en: 'Musar' }])).toBe(null);
    expect(lib.scopeOf('Beitzah')).toEqual({ b: 'Beitzah' });
    expect(lib.shelfNamed('Jewish Thought · Rishonim').map(x => x.en)).toEqual(['Jewish Thought', 'Rishonim']);
    expect(lib.shelfNamed('Nothing · Here')).toBe(null);
  });
  const INDEX = { schema: { nodes: [{ title: 'Introduction', heTitle: 'הקדמה', nodeType: 'JaggedArrayNode', depth: 1 }, { default: true, nodeType: 'JaggedArrayNode', depth: 2, addressTypes: ['Integer', 'Integer'], sectionNames: ['Chapter', 'Paragraph'], content_counts: [3, 4, 0, 2] }] } };
  test('its perakim come from its contents; one ending in the text can be marked', async () => {
    const parts = lib.partsOf(INDEX.schema, 'Mesillat Yesharim');
    expect(parts.map(p => p[2])).toEqual(['Mesillat Yesharim, Introduction', 'Mesillat Yesharim 1', 'Mesillat Yesharim 2', 'Mesillat Yesharim 4']);
    const spy = jest.spyOn(Sefaria.offlineOnline, 'textToc').mockImplementation(async t => { if (t === 'Kuzari') { throw new Error('offline'); } return INDEX; });
    const { scope, unread } = await lib.withParts(['Mesillat Yesharim', 'Kuzari'].map(lib.scopeOf));
    spy.mockRestore();
    expect(unread.map(x => x.name)).toEqual(['Kuzari']);
    const t = m.newTrack({ unit: 'perek', scope }, TODAY);
    expect(m.progress(t).total).toBe(5);
    let s = m.addTrack(m.emptyState(), t);
    const got = markable(s, { sectionRef: 'Mesillat Yesharim 2', schedule: null, today: TODAY });
    expect(got.name).toBe('Mesillat Yesharim, Chapter 2');
    // counted by sefer afterwards, and back: what was learned stays
    s = m.mark(s, t.id, m.itemsOf(t).filter(i => i.book === 'x:Mesillat Yesharim').map(i => i.id), { day: TODAY });
    s = m.updateTrack(s, t.id, { unit: 'book' });
    expect(m.isDone(m.trackOf(s, t.id), 'x:Mesillat Yesharim|*')).toBe(true);
    s = m.updateTrack(s, t.id, { unit: 'perek' });
    expect(m.progress(m.trackOf(s, t.id)).done).toBe(4);
  });
  test('through the spreadsheet: shelves, marks and names', () => {
    const t = m.newTrack({ name: 'Machshavah', unit: 'book', scope: [lib.scopeOf('Tractate Soferim'), lib.scopeOf('Kuzari'), { name: 'Moreh HaMoreh', parts: 0, cat: lib.shelfOf(['Jewish Thought', 'Rishonim']) }, { b: 'Genesis' }] }, TODAY);
    const s = m.mark(m.addTrack(m.emptyState(), t), t.id, ['x:Kuzari|*', 'x:Moreh HaMoreh|*'], { day: '2026-12-01' });
    const back = readFile('x.xlsx', { base64: excelText(s, TODAY) }, TODAY).tracks[0];
    expect(back).toMatchObject({ name: 'Machshavah', unit: 'book', marks: m.trackOf(s, t.id).marks });
    expect(back.scope.map(x => [x.b || x.t || x.name, (x.cat || []).length])).toEqual([['Tractate Soferim', 3], ['Kuzari', 2], ['Moreh HaMoreh', 2], ['Genesis', 0]]);
  });
});

test('the library\'s meforashim on a sefer, by their shelves', () => {
  const on = lib.meforashimOn('tanakh', ['Genesis']);
  expect(on.map(x => x.shelf.en)).toEqual(expect.arrayContaining(['Rishonim on Tanakh', 'Acharonim on Tanakh']));
  expect(on.find(x => x.shelf.en === 'Rishonim on Tanakh').list.map(x => x.en)).toEqual(expect.arrayContaining(['Rashi', 'Abarbanel', 'Chizkuni']));
  expect(layerFrom(on.flatMap(x => x.list).find(x => x.en === 'Rashi'))).toEqual({ name: 'Rashi' });
  for (const g of ['tanakh', 'mishnah', 'bavli', 'yerushalmi', 'rambam', 'halacha']) { expect({ g, n: lib.meforashimOn(g).flatMap(x => x.list).length > 3 }).toEqual({ g, n: true }); }
  expect(lib.meforashimOn(null, [])).toEqual([]);
});

describe('the end of a sefer', () => {
  const end = title => show(SeferEnd, { title, sectionRef: title === 'Beitzah' ? 'Beitzah 40b' : `${title} 5` });
  test('only after its last line, and only for a sefer the tracker knows or has', async () => {
    expect(endsSefer('Beitzah', 'Beitzah 40b')).toBe(true);
    expect(endsSefer('Beitzah', 'Beitzah 39b')).toBe(false);
    expect(texts(await end('Kuzari'))).toEqual([]);
  });
  test('in no list: one tap puts it in "Sefarim I finished", today', async () => {
    const inst = await end('Beitzah');
    await press(inst, '✓ Finished Beitzah? Add it to My Learning');
    const t = store.getState().tracks[0];
    expect(trackName(t)).toBe('Sefarim I finished');
    expect(m.marksOf(t, 'Beitzah|*')).toEqual([{ d: TODAY }]);
    expect(Alert.alert).toHaveBeenCalledWith('Mazel tov!', 'You finished Beitzah.');
    expect(texts(inst).some(x => x.startsWith('✓ Finished: Beitzah'))).toBe(true);
    // the next one goes in the same list
    const s = m.addFinished(store.getState(), 'Genesis', TODAY);
    expect(s.state.tracks).toHaveLength(1);
    expect(s.state.tracks[0].scope).toEqual([{ b: 'Beitzah' }, { b: 'Genesis' }]);
    await act(async () => { inst.unmount(); });
  });
  test('in a list with perakim left: it asks before marking them', async () => {
    const t = m.newTrack({ unit: 'perek', scope: [{ b: 'Beitzah' }] }, TODAY);
    await store.update(s => m.mark(m.addTrack(s, t), t.id, ['Beitzah|c1', 'Beitzah|c2'], { day: null }));
    const inst = await end('Beitzah');
    expect(texts(inst)).toContain('Not marked yet: 3 perakim');
    await press(inst, '✓ Mark all of Beitzah as learned');
    expect(m.progress(store.getState().tracks[0]).done).toBe(2);
    await act(async () => { Alert.alert.mock.calls[0][2][1].onPress(); });
    await flush();
    expect(m.progress(store.getState().tracks[0]).left).toBe(0);
    expect(store.getState().tracks).toHaveLength(1);
    await act(async () => { inst.unmount(); });
  });
});
