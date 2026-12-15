// Spreadsheets read into the tracker, and the tracker written out (tracker/sheets.js, names.js). The sheets
// here are made up, in the shape of the two the owner sent.
import * as XLSX from 'xlsx';
import { findBook } from '../tracker/names';
import * as FileSystem from 'expo-file-system/legacy';
import strings from '../LocalizedStrings';
import { readWorkbook, perakimOf } from '../tracker/sheets';
import { excelText, googleSheetFile, mergeTracks, readFile, readGoogleSheet, sameAsHere } from '../tracker/transfer';
import { booksOfGroup, GROUPS, shortTitle, UNITS, unitsOf } from '../tracker/structure';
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
  expect(s).toMatchObject({ group: 'mishnah', unit: 'perek', unread: ['Nonsense'],
    done: [...[4, 5, 6, 7, 8, 9, 10, 11].map(n => `Mishnah Nedarim|c${n}`), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `Mishnah Nazir|c${n}`)],
    scope: [{ b: 'Mishnah Maasrot' }, { b: 'Mishnah Nedarim', only: [4, 5, 6, 7, 8, 9, 10, 11] }, { b: 'Mishnah Nazir' }, { b: 'Mishnah Makkot', only: [1, 2] }, { b: 'Mishnah Eduyot', only: [3] }] });
  expect(perakimOf('1, 3-5')).toEqual([1, 3, 4, 5]);
  expect(perakimOf('half of 3')).toBeNull();
  expect(readWorkbook(file([['Shopping', 'milk'], ['eggs', 12]]))).toEqual([]);
});

// ---------- the app's own table ----------
const plainMarks = t => JSON.parse(JSON.stringify(t.marks));
const roundTrip = (tracks, language = 'en') => {
  strings.setLanguage(language);
  try { return readFile('x.xlsx', { base64: excelOf(m.emptyState(), tracks) }, TODAY).tracks; } finally { strings.setLanguage('en'); }
};
const excelOf = (s, tracks) => excelText({ ...s, tracks }, TODAY);

test('written to Excel as a plain table, in either language, and read back the same', () => {
  const t = m.newTrack({ name: 'Moed: a/b', scope: [{ b: 'Beitzah' }], layers: [{ id: 't', name: '' }, { id: 'm:rashi', name: 'Rashi' }] }, TODAY);
  let s = m.addTrack(m.emptyState(), t);
  s = m.mark(s, t.id, ['Beitzah|c2'], { day: '2026-12-01' });
  s = m.mark(s, t.id, ['Beitzah|c2'], { day: TODAY, again: true });
  s = m.mark(s, t.id, ['Beitzah|c3'], { day: null });
  s = m.mark(s, t.id, ['Beitzah|c3'], { day: TODAY, layer: 'm:rashi' });
  const wb = XLSX.read(excelOf(s, s.tracks), { type: 'base64' });
  expect(wb.SheetNames).toEqual(['All', 'Moed  a b']);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets['Moed  a b'], { header: 1, defval: null });
  expect(rows[0]).toEqual(['Type', 'Sefer', 'Part', 'Learned on', 'Rashi', 'Times learned']);
  expect(rows[2]).toEqual(['Gemara', 'Beitzah', unitsOf('Beitzah', 'perek')[1].en, TODAY, null, 2]);
  expect(rows[3].slice(3)).toEqual(['Done', TODAY, 1]);
  for (const language of ['en', 'he']) {
    const [back] = roundTrip(s.tracks, language);
    expect(back).toMatchObject({ unit: 'perek', scope: [{ b: 'Beitzah' }], layers: t.layers });
    expect(plainMarks(back)).toEqual({ 'Beitzah|c2': { t: [{ d: null }, { d: TODAY }] }, 'Beitzah|c3': { t: [{ d: null }], 'm:rashi': [{ d: TODAY }] } });
  }
});

test('every sefer, however it is counted, is read back in both languages', () => {
  const wrong = [];
  for (const g of GROUPS) {
    for (const unit of UNITS[g]) {
      const t = m.newTrack({ name: 'x', unit, scope: booksOfGroup(g).map(b => ({ b: b.title })) }, TODAY);
      const ids = m.itemsOf(t).map(i => i.id);
      t.marks = Object.fromEntries(ids.map(id => [id, { t: [{ d: TODAY }] }]));
      for (const language of ['en', 'he']) {
        const [back] = roundTrip([t], language);
        if (back.unit !== unit || JSON.stringify(back.scope) !== JSON.stringify(t.scope) || Object.keys(back.marks).length !== ids.length || ids.some(id => !back.marks[id])) {
          wrong.push([g, unit, language, back.unit, ids.filter(id => !back.marks[id]).slice(0, 3), back.scope.filter(x => x.only).slice(0, 3)]);
        }
      }
    }
  }
  expect(wrong).toEqual([]);
}, 120000);

test('only some perakim, one\'s own sefer, and a daily limud are read back', () => {
  const some = m.newTrack({ name: 'Missing', unit: 'perek', scope: [{ b: 'Mishnah Arakhin', only: [7, 8, 9] }, { b: 'Mishnah Niddah' }] }, TODAY);
  const mishna = m.newTrack({ name: 'By mishna', unit: 'mishna', scope: [{ b: 'Mishnah Arakhin', only: [7, 9] }] }, TODAY);
  const whole = m.newTrack({ name: 'By sefer', unit: 'book', scope: [{ b: 'Mishnah Arakhin', only: [7, 8, 9] }, { b: 'Mishnah Niddah' }] }, TODAY);
  const own = m.newTrack({ name: 'Mesilas Yesharim', scope: [{ name: 'Mesilas Yesharim', parts: 26 }], marks: { 'x:Mesilas Yesharim|3': { t: [{ d: TODAY }] } } }, TODAY);
  const daf = m.newTrack({ kind: 'yomi', yomi: 'Daf Yomi', marks: { '2026-12-14': { t: [{ d: '2026-12-15' }] } }, refs: { '2026-12-14': ['Arakhin 27a-27b'] } }, TODAY);
  for (const language of ['en', 'he']) {
    const back = roundTrip([some, mishna, whole, own, daf], language);
    expect(back.map(t => [t.kind, t.unit, t.scope])).toEqual([some, mishna, whole, own, daf].map(t => [t.kind, t.unit, t.scope]));
    expect(plainMarks(back[3])).toEqual(own.marks);
    expect(back[4]).toMatchObject({ yomi: 'Daf Yomi', marks: daf.marks, refs: daf.refs });
  }
});

test('a table filled in by a person: short, with dates as Excel and Google keep them', () => {
  const base64 = file([['Type', 'Sefer', 'Part', 'Learned on'], ['Gemara', 'Beitzah', 'Perek 1', 46371], [null, null, 2, 'done'], ['Mishna', 'Brachos', 'Perek 3', null], [null, null, 'Perek 99', 'done']], 'Mine');
  const got = readFile('x.xlsx', { base64 }, TODAY);
  expect(got.unread).toEqual(['Brachos Perek 99']);
  expect(got.tracks[0]).toMatchObject({ name: 'Mine', unit: 'perek', scope: [{ b: 'Beitzah', only: [1, 2] }, { b: 'Mishnah Berakhot', only: [3] }] });
  expect(plainMarks(got.tracks[0])).toEqual({ 'Beitzah|c1': { t: [{ d: '2026-12-15' }] }, 'Beitzah|c2': { t: [{ d: null }] } });
});

test('read again, it goes to the same learning here', () => {
  const t = m.newTrack({ scope: [{ b: 'Beitzah' }], goal: { pace: 1, per: 'day' } }, TODAY);
  const s = m.addTrack(m.emptyState(), t);
  const done = m.mark(s, t.id, ['Beitzah|c1'], { day: TODAY });
  const all = mergeTracks(s, sameAsHere(s, roundTrip(done.tracks)));
  expect(all.tracks).toHaveLength(1);
  expect(all.tracks[0]).toMatchObject({ id: t.id, goal: t.goal, marks: { 'Beitzah|c1': { t: [{ d: TODAY }] } } });
});

describe('a Google Sheet by its link', () => {
  const ID = '1AbC_dEfGhIjKlMnOpQrStUvWxYz-0123456789abcd';
  test('links', () => {
    const want = `https://docs.google.com/spreadsheets/d/${ID}/export?format=xlsx`;
    for (const l of [`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`, ` docs.google.com/spreadsheets/d/${ID}/edit#gid=0`, `https://docs.google.com/spreadsheets/u/1/d/${ID}/edit`]) { expect(googleSheetFile(l)).toBe(want); }
    expect(googleSheetFile(`https://docs.google.com/spreadsheets/d/e/${ID}/pubhtml`)).toBe(`https://docs.google.com/spreadsheets/d/e/${ID}/pub?output=xlsx`);
    for (const l of ['', 'hello', `https://evil.com/docs.google.com/spreadsheets/d/${ID}`, `https://docs.google.com/document/d/${ID}/edit`]) { expect(googleSheetFile(l)).toBeNull(); }
  });
  test('read; and one that is private is told', async () => {
    const link = `https://docs.google.com/spreadsheets/d/${ID}/edit`;
    const serve = (status, base64) => jest.spyOn(FileSystem, 'downloadAsync').mockImplementation(async (u, path) => { await FileSystem.writeAsStringAsync(path, base64, { encoding: 'base64' }); return { status, uri: path }; });
    serve(200, file([[null, 'Masechet', 'Chapter(s)'], [null, 'Erchin', '7-9'], [null, 'Nazir', null]], 'Mishnayos'));
    expect((await readGoogleSheet(link, TODAY)).sheets[0]).toMatchObject({ group: 'mishnah', unit: 'perek', scope: [{ b: 'Mishnah Arakhin', only: [7, 8, 9] }, { b: 'Mishnah Nazir' }] });
    serve(200, 'PGh0bWw+U2lnbiBpbjwvaHRtbD4=');
    expect(await readGoogleSheet(link, TODAY)).toEqual({ locked: true });
    serve(401, 'AAAA');
    expect(await readGoogleSheet(link, TODAY)).toEqual({ locked: true });
    expect(await readGoogleSheet('hello', TODAY)).toEqual({ wrongLink: true });
    jest.restoreAllMocks();
  });
});
