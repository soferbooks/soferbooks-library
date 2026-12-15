// What a limud yomi has on a day, and the mishnayos missing from Chok (tracker/limud.js, chokMissing.js)
import { dafYomi } from '../tracker/limud';
import { chokMissingScope } from '../tracker/chokMissing';
import { stretchOfRef } from '../tracker/structure';
import { addDays } from '../tracker/dates';
import * as m from '../tracker/model';

describe('Daf Yomi without the calendar file', () => {
  test('known days', () => {
    expect(dafYomi('2026-12-15')).toMatchObject({ en: 'Arakhin 28', he: 'ערכין כח', refs: ['Arakhin 28a-28b'] });
  });
  test('a whole cycle: every daf of the Bavli is one the tracker knows', () => {
    const unknown = {}; const none = {};
    for (let i = 0; i < 2711; i++) {
      const d = dafYomi(addDays('2027-06-08', i));
      const name = d.en.replace(/ \d+$/, '');
      if (!d.refs.length) { none[name] = (none[name] || 0) + 1; }
      for (const r of d.refs) { if (!stretchOfRef(r)) { unknown[r] = 1; } }
    }
    expect(Object.keys(unknown)).toEqual([]);
    expect(none).toEqual({ Shekalim: 21, Kinnim: 3, Midot: 4 });
  });
});

test('the mishnayos missing from Chok: 34 masechtos, 201 perakim, as in the owner\'s list (its 1,684 mishnayos count ten too many in Eduyot)', () => {
  const t = m.newTrack({ unit: 'perek', scope: chokMissingScope() }, '2026-09-12');
  expect(t.scope).toHaveLength(34);
  expect(m.progress(t)).toMatchObject({ total: 201, weight: 1674 });
  expect(t.scope.find(s => s.b === 'Mishnah Nedarim')).toMatchObject({ only: [4, 5, 6, 7, 8, 9, 10, 11] });
});
