// Chazara in the tracker (owner, 2026-12-18): each time through a sefer is a round, its siyum after as many as the
// list says, and a limud yomi begun again keeps the cycle that ended
import * as m from '../tracker/model';
import { mergeTracks } from '../tracker/transfer';

const TODAY = '2026-12-18';
const withTracks = (...tracks) => tracks.reduce((s, t) => m.addTrack(s, t), m.emptyState());
const beitzah = (more = {}) => m.newTrack({ unit: 'perek', scope: [{ b: 'Beitzah' }], ...more }, TODAY);
const all = t => m.itemsOf(t).map(i => i.id);

test('a round: its marks kept, the boxes empty, the next round counted', () => {
  const t = beitzah();
  let s = m.mark(withTracks(t), t.id, all(t), { day: TODAY });
  expect(m.roundOf(m.trackOf(s, t.id), 'Beitzah')).toBe(1);
  s = m.startRound(s, t.id, 'Beitzah', '2026-12-20');
  const now = m.trackOf(s, t.id);
  expect(m.progress(now).done).toBe(0);
  expect(m.roundOf(now, 'Beitzah')).toBe(2);
  expect(m.roundsOf(now, 'Beitzah')).toHaveLength(1);
  expect(m.roundsOf(now, 'Beitzah')[0].end).toBe(TODAY);
  expect(Object.keys(m.roundsOf(now, 'Beitzah')[0].marks)).toHaveLength(all(t).length);
  // (nothing learned yet: no round to keep)
  expect(m.startRound(s, t.id, 'Beitzah', TODAY)).toBe(s);
});

test('the siyum after one time through, or after four', () => {
  const once = beitzah();
  let s = withTracks(once);
  let after = m.mark(s, once.id, all(once), { day: TODAY });
  expect(m.newlyFinished(s, after, once.id).books).toMatchObject([{ book: 'Beitzah', round: 1, siyum: true }]);

  const four = beitzah({ siyumAfter: 4 });
  s = withTracks(four);
  for (let r = 1; r <= 4; r++) {
    after = m.mark(s, four.id, all(four), { day: TODAY });
    expect(m.newlyFinished(s, after, four.id).books).toMatchObject([{ book: 'Beitzah', round: r, siyum: r === 4 }]);
    s = m.startRound(after, four.id, 'Beitzah', TODAY);
  }
  expect(m.roundOf(m.trackOf(s, four.id), 'Beitzah')).toBe(5);
});

test('a limud yomi begun again: the cycle that ended kept, the new one from today', () => {
  const chok = m.newTrack({ kind: 'yomi', yomi: 'Chok LeYisrael', scope: [], start: '2026-01-01' }, '2026-01-01');
  let s = m.markYomi(withTracks(chok), chok.id, [{ day: '2026-06-01', refs: [] }, { day: '2026-06-02', refs: [] }], '2026-06-02');
  s = m.startCycle(s, chok.id, TODAY);
  const t = m.trackOf(s, chok.id);
  expect(t.start).toBe(TODAY);
  expect(t.marks).toEqual({});
  expect(t.past).toEqual([expect.objectContaining({ start: '2026-01-01', end: '2026-12-17', done: 2 })]);
  expect(m.missedDays(t, TODAY)).toEqual([]);
});

test('a backup read in keeps the copy with more rounds', () => {
  const t = beitzah();
  const s = m.startRound(m.mark(withTracks(t), t.id, all(t), { day: TODAY }), t.id, 'Beitzah', TODAY);
  const merged = mergeTracks(withTracks(t), m.trackOf(s, t.id) ? s.tracks : []);
  expect(m.roundOf(m.trackOf(merged, t.id), 'Beitzah')).toBe(2);
});
