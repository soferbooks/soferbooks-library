// The Torah tracker's counting (tracker/: owner, 2026-12-15: "i want to add a torah tracker to the app")
import { unitsOf, stretchOfRef, covered, booksOfGroup, UNITS, GROUPS } from '../tracker/structure';
import * as m from '../tracker/model';
import { goalDay, hebrewDay, isQuietDay, reminderTime, addDays, daysBetween } from '../tracker/dates';

const TODAY = '2026-12-15';
const withTracks = (...tracks) => tracks.reduce((s, t) => m.addTrack(s, t), m.emptyState());
const books = (names, unit, more = {}) => m.newTrack({ unit, scope: names.map(b => (typeof b === 'string' ? { b } : b)), ...more }, TODAY);

describe('the sefarim', () => {
  test('every way of counting a sefer covers all of it, with nothing twice', () => {
    const wrong = [];
    for (const g of GROUPS) {
      for (const b of booksOfGroup(g)) {
        for (const u of UNITS[b.group]) {
          const units = unitsOf(b.title, u);
          let at = 0;
          for (const x of units) { if (x.from !== at) { wrong.push([x.id, x.from, at]); } at = x.to; }
          if (at !== b.size || new Set(units.map(x => x.id)).size !== units.length) { wrong.push([b.title, u, at, b.size]); }
        }
      }
    }
    expect(wrong).toEqual([]);
  });
  test('known counts: Berakhot 9 perakim, 63 dapim; 525 perakim and 4,192 mishnayot', () => {
    const weight = u => unitsOf('Berakhot', u).reduce((w, p) => w + p.weight, 0);
    expect(unitsOf('Berakhot', 'perek')).toHaveLength(9);
    expect(unitsOf('Berakhot', 'daf')).toHaveLength(63);
    expect(weight('perek')).toBeCloseTo(weight('daf'), 5);
    const mishnah = booksOfGroup('mishnah');
    expect(mishnah.reduce((n, b) => n + unitsOf(b.title, 'perek').length, 0)).toBe(525);
    expect(mishnah.reduce((n, b) => n + unitsOf(b.title, 'mishna').length, 0)).toBe(4192);
    expect(booksOfGroup('bavli').some(b => b.title === 'Jerusalem Talmud Shekalim')).toBe(true);
  });
  test('references', () => {
    const daf = unitsOf('Keritot', 'daf').find(d => d.n === 22);
    expect(stretchOfRef('Keritot 22a-22b')).toEqual({ book: 'Keritot', from: daf.from, to: daf.to });
    const ch = unitsOf('Mishnah Mikvaot', 'perek')[1];
    expect(stretchOfRef('Mishnah Mikvaot 2:1-2')).toEqual({ book: 'Mishnah Mikvaot', from: ch.from, to: ch.from + 2 });
    expect(stretchOfRef('Mishneh Torah, Oaths 1-3').from).toBe(0);
    expect(stretchOfRef('Exodus 33:12-34:26')).toMatchObject({ book: 'Exodus' });
    expect(stretchOfRef('Jerusalem Talmud Berakhot 8:2:2-12')).toMatchObject({ book: 'Jerusalem Talmud Berakhot' });
    expect(stretchOfRef('Rashi on Genesis 1')).toBeNull();
    expect(stretchOfRef('Keritot 99a')).toBeNull();
  });
  test('covered', () => {
    expect(covered({ from: 2, to: 9 }, [{ from: 5, to: 9 }, { from: 0, to: 5 }])).toBe(true);
    expect(covered({ from: 2, to: 9 }, [{ from: 6, to: 9 }, { from: 0, to: 5 }])).toBe(false);
  });
});

describe('marking', () => {
  test('a perek, with Rashi, and once more', () => {
    const t = books(['Beitzah'], 'perek', { layers: [{ id: 't', name: '' }, { id: 'r', name: 'Rashi' }] });
    let s = withTracks(t);
    const [one, two] = m.itemsOf(t);
    s = m.mark(s, t.id, [one.id, two.id], { day: TODAY });
    s = m.mark(s, t.id, [one.id], { day: TODAY, layer: 'r' });
    s = m.mark(s, t.id, [one.id], { day: TODAY, again: true });
    const now = m.trackOf(s, t.id);
    expect(m.progress(now)).toMatchObject({ done: 2, total: 5, layers: { t: 2, r: 1 } });
    expect(m.isWhole(now, one.id)).toBe(true);
    expect(m.isWhole(now, two.id)).toBe(false);
    expect(m.marksOf(now, one.id)).toHaveLength(2);
    expect(m.marksOf(m.trackOf(m.unmark(s, t.id, [one.id]), t.id), one.id)).toHaveLength(1);
  });

  test('Daf Yomi fills the Shas track: the perek is done once its last daf is', () => {
    const shas = books(['Beitzah'], 'perek');
    const yomi = m.newTrack({ kind: 'yomi', yomi: 'Daf Yomi', scope: [] }, TODAY);
    let s = withTracks(shas, yomi);
    const first = unitsOf('Beitzah', 'perek')[0];
    const dapim = unitsOf('Beitzah', 'daf').filter(d => d.from < first.to);
    dapim.forEach((d, i) => {
      expect(m.progress(m.trackOf(s, shas.id)).done).toBe(0);
      s = m.markYomi(s, yomi.id, [{ day: addDays(TODAY, i), refs: [`Beitzah ${d.n}a-${d.n}b`] }], addDays(TODAY, i));
    });
    expect(m.progress(m.trackOf(s, shas.id)).done).toBe(1);
    s = m.unmark(s, yomi.id, [addDays(TODAY, dapim.length - 1)]);
    expect(m.progress(m.trackOf(s, shas.id)).done).toBe(0);
  });

  test('a perek marked fills the dapim wholly in it, not the one it shares', () => {
    const a = books(['Berakhot'], 'perek'); const b = books(['Berakhot'], 'daf');
    const s = m.mark(withTracks(a, b), a.id, ['Berakhot|c1'], { day: TODAY });
    const t = m.trackOf(s, b.id);
    expect(m.isDone(t, 'Berakhot|d12')).toBe(true);
    expect(m.isDone(t, 'Berakhot|d13')).toBe(false);      // (the second perek begins on 13a)
  });

  test('a commentary alone does not mark the text', () => {
    const text = books(['Genesis'], 'perek');
    const malbim = books(['Genesis'], 'perek', { layers: [{ id: 'm', name: 'Malbim' }] });
    const s = m.mark(withTracks(text, malbim), malbim.id, ['Genesis|c1'], { day: TODAY });
    expect(m.progress(m.trackOf(s, malbim.id)).done).toBe(1);
    expect(m.progress(m.trackOf(s, text.id)).done).toBe(0);
  });

  test('only some perakim of a masechta, counted as one sefer (Nedarim 4-11)', () => {
    const t = books([{ b: 'Mishnah Nedarim', only: [4, 5, 6, 7, 8, 9, 10, 11] }, 'Mishnah Nazir'], 'book');
    expect(m.progress(t)).toMatchObject({ total: 2, measure: 'mishna', weight: 70 + 60 });
  });

  test('a sefer of one\'s own', () => {
    const t = m.newTrack({ scope: [{ name: 'A sefer', parts: 12 }, { name: 'Another', parts: 0 }] }, TODAY);
    expect(m.progress(t).total).toBe(13);
  });

  test('a new track has what the others learned of it; a yearly one only this year\'s', () => {
    const a = books(['Beitzah'], 'perek');
    const s = m.mark(withTracks(a), a.id, ['Beitzah|c1'], { day: null });
    const b = books(['Beitzah'], 'perek'); const c = books(['Beitzah'], 'perek', { yearly: true });
    const next = m.addTrack(m.addTrack(s, b), c);
    expect(m.progress(m.trackOf(next, b.id)).done).toBe(1);
    expect(m.progress(m.trackOf(next, c.id)).done).toBe(0);
  });

  test('counted another way, what was learned stays; a part of a perek is told as lost', () => {
    const t = books(['Berakhot'], 'perek');
    let s = m.mark(withTracks(t), t.id, m.itemsOf(t).map(i => i.id), { day: TODAY });
    expect(m.lostBy(s, t.id, { unit: 'daf' })).toBe(0);
    s = m.updateTrack(s, t.id, { unit: 'daf' });
    expect(m.progress(m.trackOf(s, t.id)).done).toBe(63);
    s = m.unmark(s, t.id, ['Berakhot|d64']);
    expect(m.lostBy(s, t.id, { unit: 'perek' })).toBeGreaterThan(0);
  });
});

describe('goals', () => {
  const hok = { goal: { when: { h: { d: 29, m: 'Elul' } } }, yearly: true, start: '2026-09-12' };
  test('erev Rosh Hashana: 5787 is a leap year of 385 days', () => {
    expect(goalDay(hok.goal.when, hok.start)).toBe('2027-10-01');
    expect(daysBetween('2026-09-12', '2027-10-01') + 1).toBe(385);
    expect(hebrewDay('2027-10-01')).toEqual({ en: '29 Elul 5787', he: 'כט אלול תשפז' });
  });
  test('what is left a day, and ahead or behind', () => {
    const t = books(['Mishnah Nazir'], 'mishna', { ...hok });
    const s = m.mark(withTracks(t), t.id, m.itemsOf(t).slice(0, 31).map(i => i.id), { day: '2026-10-01' });
    const p = m.pace(m.trackOf(s, t.id), TODAY);
    expect(p).toMatchObject({ end: '2027-10-01', daysLeft: 291, perDay: 0.1 });
    expect(p.ahead).toBeCloseTo(31 - 60 * 94 / 385, 1);
  });
  test('a yearly track begins again after its day, and the year is kept', () => {
    const t = books(['Mishnah Nazir'], 'book', { ...hok });
    let s = m.mark(withTracks(t), t.id, ['Mishnah Nazir|*'], { day: TODAY });
    expect(m.rollOver(s, '2027-10-01')).toBe(s);
    s = m.rollOver(s, '2027-10-02');
    expect(m.trackOf(s, t.id)).toMatchObject({ start: '2027-10-02', marks: {}, past: [{ start: '2026-09-12', end: '2027-10-01', done: 1, total: 1 }] });
  });
  test('so much a day', () => {
    const t = books(['Berakhot'], 'daf', { goal: { pace: 1, per: 'day' } });
    expect(m.pace(t, TODAY)).toMatchObject({ daysLeft: 63, perDay: 1, ahead: 0, end: addDays(TODAY, 62) });
  });
});

describe('days, review and siyumim', () => {
  test('missed days: made up a few a day, or skipped', () => {
    const t = m.newTrack({ kind: 'yomi', yomi: 'Daf Yomi', start: '2026-12-10', catchUp: 2 }, TODAY);
    let s = m.markYomi(withTracks(t), t.id, [{ day: '2026-12-11', refs: [] }], '2026-12-11');
    const now = () => m.trackOf(s, t.id);
    expect(m.missedDays(now(), TODAY)).toEqual(['2026-12-10', '2026-12-12', '2026-12-13', '2026-12-14']);
    s = m.markYomi(s, t.id, [{ day: '2026-12-10', refs: [] }], TODAY);
    expect(m.catchUpToday(now(), TODAY)).toEqual(['2026-12-12']);
    s = m.skipDays(s, t.id, ['2026-12-12', '2026-12-13', '2026-12-14']);
    expect(m.missedDays(now(), TODAY)).toEqual([]);
  });
  test('a weekly limud is kept by its Shabbos', () => {
    const t = m.newTrack({ kind: 'yomi', yomi: 'Shnayim Mikra', weekly: true, start: '2026-12-01' }, TODAY);
    expect(m.limudDay(t, TODAY)).toBe('2026-12-19');
    expect(m.missedDays(t, TODAY)).toEqual(['2026-12-05', '2026-12-12']);
  });
  test('review is due after a day, a week ...', () => {
    const t = books(['Beitzah'], 'perek', { review: [1, 7] });
    let s = m.mark(withTracks(t), t.id, ['Beitzah|c1'], { day: TODAY });
    const due = day => m.reviewDue(m.trackOf(s, t.id), day).length;
    expect([due(TODAY), due(addDays(TODAY, 1))]).toEqual([0, 1]);
    s = m.mark(s, t.id, ['Beitzah|c1'], { day: addDays(TODAY, 1), again: true });
    expect([due(addDays(TODAY, 7)), due(addDays(TODAY, 8))]).toEqual([0, 1]);
  });
  test('a siyum: the last perek finishes the masechta', () => {
    const t = books(['Beitzah', 'Sukkah'], 'perek');
    const s = m.mark(withTracks(t), t.id, [1, 2, 3, 4].map(n => `Beitzah|c${n}`), { day: TODAY });
    expect(m.siyumim(m.trackOf(s, t.id)).near.map(b => b.book)).toEqual(['Beitzah']);
    const after = m.mark(s, t.id, ['Beitzah|c5'], { day: TODAY });
    expect(m.newlyFinished(s, after, t.id)).toMatchObject({ books: [{ book: 'Beitzah' }], track: false });
    expect(m.siyumPlan(s, addDays(TODAY, 9), TODAY)[0]).toMatchObject({ book: 'Beitzah', begun: true, measure: 'daf' });
  });
  test('the reader offers what ends on the page', () => {
    const s = withTracks(books(['Berakhot'], 'perek'));
    expect(m.endingAt(s, 'Berakhot 12b')).toEqual([]);
    expect(m.endingAt(s, 'Berakhot 13a').map(x => x.item.id)).toEqual(['Berakhot|c1']);
  });
  test('no reminder on Shabbos or Yom Tov; before them, not late in the day', () => {
    expect(isQuietDay('2026-12-19')).toBe(true);
    expect(isQuietDay('2027-04-29', false)).toBe(true);    // the 8th day of Pesach
    expect(isQuietDay('2027-04-29', true)).toBe(false);
    expect(isQuietDay('2027-04-25')).toBe(false);          // Chol HaMoed
    expect(reminderTime('2026-12-19', { h: 9, m: 0 })).toBeNull();
    expect(reminderTime('2026-12-18', { h: 20, m: 30 }).getHours()).toBe(13);
    expect(reminderTime('2026-12-18', { h: 9, m: 30 }).getHours()).toBe(9);
    expect(reminderTime('2026-12-17', { h: 20, m: 30 }).getHours()).toBe(20);
  });
});
