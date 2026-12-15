// The tracker in Excel: written out for any computer, and a person's own spreadsheet read in (owner,
// 2026-12-15: "have an option to export for cross platform usage. i attached examples"). The two kinds he
// attached are known by what they hold: a row for each perek under its masechta, or a row for each masechta
// with the perakim it needs; "done" beside what was learned. Read and written with SheetJS (Apache-2.0),
// loaded only when it is used.
import { findBook } from './names';
import { unitsOf } from './structure';
import { booksOfTrack, marksOf, isDone, progress, pace } from './model';

const xlsx = () => require('xlsx');

const DONE = /^(done|finished|complete|completed|learned|yes|y|x|v|true|✓|✔|☑|נלמד|למדתי|סיימתי|גמרתי|נגמר|בוצע|הושלם|כן|הדרן)$/i;
const isDoneCell = c => c === true || DONE.test(String(c === null || c === undefined ? '' : c).trim());
const VALUES = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ל: 30, מ: 40, נ: 50, ס: 60, ע: 70, פ: 80, צ: 90, ק: 100 };
const numberOf = s => {
  const t = String(s).replace(/["'׳״]/g, '').trim();
  if (/^\d+$/.test(t)) { return Number(t); }
  return /^[א-ק]{1,3}$/.test(t) ? [...t].reduce((n, c) => n + (VALUES[c] || NaN), 0) : NaN;
};
const perekOf = c => {
  const m = /^\s*(?:פרק|perek|chapter|ch\.?)\s*([\d]+|[א-ק"'׳״]{1,5})(?=\s|$|[·:.,-])/i.exec(String(c || ''));
  return m ? numberOf(m[1]) : NaN;
};
/** "3", "4-11", "1, 3-5" -> [4, 5 ...]; null for anything else */
export function perakimOf(cell) {
  const s = String(cell === null || cell === undefined ? '' : cell).trim();
  if (!/^\d+(\s*[-–]\s*\d+)?(\s*,\s*\d+(\s*[-–]\s*\d+)?)*$/.test(s)) { return null; }
  const out = [];
  for (const part of s.split(',')) {
    const [a, z = a] = part.split(/[-–]/).map(Number);
    if (z < a || z - a > 200) { return null; }
    for (let n = a; n <= z; n++) { out.push(n); }
  }
  return out;
}

const MISHNAH = /mishn|משנ/i;
const GEMARA = /talmud|gemara|shas|bavli|daf|תלמוד|גמרא|ש["״]ס|דפים|דף/i;

/**
 * What a sheet's rows hold: {group, unit, scope, done: [itemId], unread: [name]} for a new track, or null.
 * `group` ('bavli' | 'mishnah') when the reader says which; else by the sheet's own words.
 */
export function readRows(rows, { group, name = '' } = {}) {
  const words = `${name} ${rows.slice(0, 4).concat(rows.slice(0, 400).map(r => r.slice(0, 1))).flat().filter(c => typeof c === 'string').join(' ')}`;
  const score = g => rows.reduce((n, r) => n + (r.some(c => typeof c === 'string' && findBook(c, g)) ? 1 : 0), 0);
  const guess = group || (GEMARA.test(words) && !MISHNAH.test(words) ? 'bavli' : MISHNAH.test(words) ? 'mishnah' : score('mishnah') > score('bavli') ? 'mishnah' : 'bavli');
  const bookIn = r => { for (const c of r) { const t = typeof c === 'string' && !isDoneCell(c) ? findBook(c, guess) : null; if (t) { return t; } } return null; };
  const scope = []; const done = []; const unread = [];
  // (the column "done" is in: a summary beside the list may have the word "Completed" in a row of it)
  const marks = {};
  for (const r of rows) { r.forEach((c, i) => { if (isDoneCell(c)) { marks[i] = (marks[i] || 0) + 1; } }); }
  const doneColumn = Number(Object.keys(marks).sort((a, b) => marks[b] - marks[a])[0]);
  const isDoneRow = r => isDoneCell(r[doneColumn]);

  if (rows.some(r => r.some(c => perekOf(c) > 0))) {
    let book = null;
    const seen = new Set();
    for (const r of rows) {
      const n = r.map(perekOf).find(x => x > 0);
      const b = bookIn(r);
      if (b) { book = b; }
      if (!n) {
        // (a masechta that has no Gemara, in a list of Shas: told, as it is not one of its perakim)
        const other = r.find(c => typeof c === 'string' && findBook(c.replace(/\bdone\b/i, ''), 'mishnah'));
        if (!b && other && (isDoneRow(r) || /\bdone\b/i.test(other))) { unread.push(other.trim()); }
        continue;
      }
      if (!book) { continue; }
      if (!seen.has(book)) { seen.add(book); scope.push({ b: book }); }
      const unit = unitsOf(book, 'perek').find(u => u.n === n);
      if (!unit) { unread.push(`${book} ${n}`); } else if (isDoneRow(r)) { done.push(unit.id); }
    }
    return scope.length ? { group: guess, unit: 'perek', scope, done: [...new Set(done)], unread } : null;
  }

  // (the column of the perakim it needs: its heading speaks of chapters and not of how many in all)
  let heading = -1; let need = -1;
  rows.slice(0, 10).some((r, i) => {
    need = r.findIndex(c => typeof c === 'string' && /chapter|perek|perakim|פרק/i.test(c) && !/total|number|#|סה|מספר/i.test(c));
    if (need >= 0) { heading = i; }
    return need >= 0;
  });
  const columns = {};
  for (const r of rows) { r.forEach((c, i) => { if (typeof c === 'string' && !isDoneCell(c) && findBook(c, guess)) { columns[i] = (columns[i] || 0) + 1; } }); }
  const column = Number(Object.keys(columns).sort((a, b) => columns[b] - columns[a])[0]);
  if (Number.isNaN(column)) { return null; }
  rows.forEach((r, i) => {
    const cell = r[column];
    if (i <= heading || typeof cell !== 'string' || !cell.trim()) { return; }
    const book = findBook(cell, guess);
    if (!book) { if (heading >= 0) { unread.push(cell.trim()); } return; }
    if (scope.some(s => s.b === book)) { return; }
    const only = need >= 0 ? perakimOf(r[need]) : null;
    const known = new Set(unitsOf(book, 'perek').map(u => u.n));
    const some = only ? only.filter(n => known.has(n)) : [];
    scope.push(some.length && some.length < known.size ? { b: book, only: some } : { b: book });
    if (isDoneRow(r)) { done.push(`${book}|*`); }
  });
  return scope.length ? { group: guess, unit: 'book', scope, done, unread } : null;
}

/** An Excel or CSV file (base64) -> [{name, ...readRows}], the sheets that hold masechtos */
export function readWorkbook(base64, options = {}) {
  const X = xlsx();
  const wb = X.read(base64, { type: 'base64' });
  return wb.SheetNames.map(name => {
    const rows = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
    const found = readRows(rows, { ...options, name: `${name} ${options.file || ''}` });
    return found ? { name, ...found } : null;
  }).filter(Boolean);
}

const sheetName = (name, used) => {
  const base = (name || 'Track').replace(/[\\/?*[\]:]/g, ' ').replace(/^'|'$/g, '').trim().slice(0, 27) || 'Track';
  let n = base;
  for (let i = 2; used.has(n.toLowerCase()); i++) { n = `${base} ${i}`; }
  used.add(n.toLowerCase());
  return n;
};

/**
 * The tracks as a workbook (base64): a sheet with all of them, then one for each. `text` gives the
 * headings in the reader's language, `nameOf(track)` and `layerName(track, layer)` its names.
 */
export function writeWorkbook(tracks, { text, nameOf, layerName, today, hebrew = false }) {
  const X = xlsx();
  const wb = X.utils.book_new();
  if (hebrew) { wb.Workbook = { Views: [{ RTL: true }] }; }
  const used = new Set();
  const lang = o => (hebrew ? o.he : o.en);
  const add = (rows, widths, name) => {
    const ws = X.utils.aoa_to_sheet(rows);
    ws['!cols'] = widths.map(wch => ({ wch }));
    X.utils.book_append_sheet(wb, ws, sheetName(name, used));
  };
  add([
    [text.track, text.done, text.total, '%', text.goal, text.per_day, text.ahead],
    ...tracks.map(t => {
      if (t.kind === 'yomi') { return [nameOf(t), Object.keys(t.marks).length, null, null, null, null, null]; }
      const p = progress(t); const g = pace(t, today);
      return [nameOf(t), p.done, p.total, p.percent, g && g.end ? g.end : null, g ? g.perDay : null, g ? g.ahead : null];
    }),
  ], [34, 10, 10, 6, 14, 10, 14], text.all_tracks);
  for (const t of tracks) {
    const layers = t.layers.map(l => layerName(t, l));
    const cells = id => t.layers.map(l => { const m = marksOf(t, id, l.id); return m.length ? m[m.length - 1].d || text.done : null; });
    if (t.kind === 'yomi') {
      const days = Object.keys(t.marks).sort();
      add([[text.day, text.learning, ...layers], ...days.map(d => [d, (t.refs[d] || []).join(', ') || null, ...cells(d)])], [12, 40, ...layers.map(() => 14)], nameOf(t));
      continue;
    }
    const rows = [[text.sefer, text.part, ...layers, text.times]];
    for (const b of booksOfTrack(t)) {
      for (const i of b.items) { rows.push([lang(b.title), lang(i), ...cells(i.id), isDone(t, i.id) ? marksOf(t, i.id).length : null]); }
    }
    add(rows, [26, 30, ...layers.map(() => 14), 10], nameOf(t));
  }
  return X.write(wb, { type: 'base64', bookType: 'xlsx', compression: true });
}
