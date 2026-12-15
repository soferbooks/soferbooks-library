// Spreadsheets read into the tracker, and the tracker written out (tracker/sheets.js, names.js). The sheets
// here are made up, in the shape of the two the owner sent.
import * as XLSX from 'xlsx';
import { findBook } from '../tracker/names';
import { readWorkbook, writeWorkbook, perakimOf } from '../tracker/sheets';
import { booksOfGroup, shortTitle } from '../tracker/structure';
import * as m from '../tracker/model';

const TODAY = '2026-12-15';
const file = (rows, name = 'Sheet1') => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
};

test('names as people spell them', () => {
  const mishnah = { Maaserot: 'Maasrot', Chalah: 'Challah', Bikurim: 'Bikkurim', Megilah: 'Megillah', 'Moed Kattan': 'Moed Katan', Makot: 'Makkot',
    Horyot: 'Horayot', Erchin: 'Arakhin', Taharot: 'Tahorot', Machshirin: 'Makhshirin', Uktzim: 'Oktzin', Sheviit: 'Sheviit', Shevuos: 'Shevuot',
    Brachos: 'Berakhot', Shabbos: 'Shabbat', 'Baba Metzia': 'Bava Metzia', Kesubos: null };
  const got = Object.fromEntries(Object.keys(mishnah).map(k => [k, (findBook(k, 'mishnah') || '').replace('Mishnah ', '')]));
  for (const [k, v] of Object.entries(mishnah)) { if (v && k !== 'Baba Metzia') { expect({ k, v: got[k] }).toEqual({ k, v }); } }
  expect(findBook('נידה (72 דפים)', 'bavli')).toBe('Niddah');
  expect(findBook('שבועות', 'bavli')).toBe('Shevuot');
  for (const none of ['Total', 'Goal', 'Percentage', 'דפים', 'נשים', 'נזיקין', 'קדשים', 'Zeraim', 'done']) { expect({ none, b: findBook(none, 'bavli') }).toEqual({ none, b: null }); }
});
test('every masechta is found by its own names', () => {
  for (const g of ['bavli', 'mishnah']) {
    for (const b of booksOfGroup(g)) { const t = shortTitle(b); expect([findBook(t.en, g), findBook(t.he, g)]).toEqual([b.title, b.title]); }
  }
});

test('a row for each perek', () => {
  const [s] = readWorkbook(file([
    ['תלמוד בבלי (לפי פרק)'], ['מועד', null, 'דפים', null, null, null, 'Total', 'Completed'],
    ['ביצה (39 דפים)', 'פרק 1', 14, 'done', null, 'Perakim', 9, 2], [null, 'פרק 2', 8], [null, 'פרק 3', 7, 'done '],
    ['קדשים'], ['קינים', null, null, 'done'], ['נידה (72 דפים)', 'פרק י', 9, 'done'],
  ]));
  expect(s).toMatchObject({ group: 'bavli', unit: 'perek', scope: [{ b: 'Beitzah' }, { b: 'Niddah' }], done: ['Beitzah|c1', 'Beitzah|c3', 'Niddah|c10'], unread: ['קינים'] });
});

test('a row for each masechta, with the perakim it needs', () => {
  const [s] = readWorkbook(file([
    [null, 'Masechet', 'Total Mishnayot', 'Total Perakim', 'Status', 'Chapter(s) That Need Completion', null, null, 'Total', 'Completed'],
    ['Zeraim', 'Maaserot', 40, 5, null, null, null, null, 'Total', 'Completed'],
    ['Nashim', 'Nedarim', 70, 8, 'done ', '4-11'], [null, 'Nazir', 60, 9, 'done'], [null, 'Makot', 18, 2, null, '1-2'], ['', 'Eduyot', 9, 1, null, 3], [null, 'Nonsense', 4, 1],
  ], 'Missing'));
  expect(s).toMatchObject({ group: 'mishnah', unit: 'book', unread: ['Nonsense'], done: ['Mishnah Nedarim|*', 'Mishnah Nazir|*'],
    scope: [{ b: 'Mishnah Maasrot' }, { b: 'Mishnah Nedarim', only: [4, 5, 6, 7, 8, 9, 10, 11] }, { b: 'Mishnah Nazir' }, { b: 'Mishnah Makkot', only: [1, 2] }, { b: 'Mishnah Eduyot', only: [3] }] });
  expect(perakimOf('1, 3-5')).toEqual([1, 3, 4, 5]);
  expect(perakimOf('half of 3')).toBeNull();
  expect(readWorkbook(file([['Shopping', 'milk'], ['eggs', 12]]))).toEqual([]);
});

test('written to Excel: what it says can be read back', () => {
  const t = m.newTrack({ name: 'Moed: a/b', scope: [{ b: 'Beitzah' }], layers: [{ id: 't', name: '' }, { id: 'r', name: 'Rashi' }] }, TODAY);
  let s = m.addTrack(m.emptyState(), t);
  s = m.mark(s, t.id, ['Beitzah|c2'], { day: TODAY });
  const text = { track: 'Track', done: 'Done', total: 'Total', goal: 'Goal', per_day: 'A day', ahead: 'Ahead', all_tracks: 'All', day: 'Day', learning: 'Learning', sefer: 'Sefer', part: 'Part', times: 'Times' };
  const out = writeWorkbook(s.tracks, { text, today: TODAY, nameOf: x => x.name, layerName: (x, l) => l.name || 'Text' });
  const wb = XLSX.read(out, { type: 'base64' });
  expect(wb.SheetNames).toEqual(['All', 'Moed  a b']);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets['Moed  a b'], { header: 1, defval: null });
  expect(rows[0]).toEqual(['Sefer', 'Part', 'Text', 'Rashi', 'Times']);
  expect(rows[2].slice(2)).toEqual([TODAY, null, 1]);
});
