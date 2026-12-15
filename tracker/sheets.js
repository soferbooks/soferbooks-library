// The tracker in Excel: written out for any computer, and a person's own spreadsheet read in (owner,
// 2026-12-15: "have an option to export for cross platform usage. i attached examples"). The two kinds he
// attached are known by what they hold: a row for each perek under its masechta, or a row for each masechta
// with the perakim it needs; "done" beside what was learned. Read and written with SheetJS (Apache-2.0),
// loaded only when it is used.
import { findBook } from './names';
import { bookOf, booksOfGroup, GROUPS, groupOfScope, shortTitle, unitsOf } from './structure';
import { marksOf, isDone, itemsOf, newTrack, progress, pace, unitFor, TEXT } from './model';
import { SCHEDULES } from './limud';
import { GROUP_IDS } from './text';
import EN from '../i18n/en.json';
import HE from '../i18n/he.json';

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
    // (a box for each of its perakim: as one box for the masechta, which perakim it needs was not seen - owner,
    //  2026-12-15: "the mishna from chok didnt import properly")
    if (isDoneRow(r)) { done.push(...unitsOf(book, 'perek').filter(u => !some.length || some.includes(u.n)).map(u => u.id)); }
  });
  return scope.length ? { group: guess, unit: 'perek', scope, done, unread } : null;
}

// ---------- the app's own table ----------
//
// One form for writing and for reading (owner, 2026-12-15: "have some form of standard that is easily human
// readable"; docs/tracker-spreadsheet.md). A sheet for each thing learned, a row for each part of it:
//
//   Type     Sefer     Part      Learned on   Rashi        Times
//   Gemara   Beitzah   Perek 1   2026-12-15   done         1
//
// "Learned on" is a date, or "done" when it is not known, or nothing. A commentary followed too has a column of
// its own. A daily limud has: Limud, Day, Learning, Learned on. The headings may be English or Hebrew.

const low = c => String(c === null || c === undefined ? '' : c).split('·')[0].trim().toLowerCase();
const is = (cell, key) => [EN[key], HE[key]].some(w => low(w) === low(cell));
const groupOfType = cell => (String(cell || '').includes(' · ') ? null : GROUPS.find(g => is(cell, GROUP_IDS[g])) || (MISHNAH.test(cell) ? 'mishnah' : GEMARA.test(cell) ? 'bavli' : null));
const titleOf = (cell, group) => {
  const b = booksOfGroup(group).find(x => { const t = shortTitle(x); return [t.en, t.he, x.title, x.he].some(n => low(n) === low(cell)); });
  return b ? b.title : findBook(String(cell || ''), group);
};
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** A cell of "Learned on": {d: '2026-12-15'}, {d: null} for learned with no date, null for not learned */
export function learnedCell(cell) {
  if (cell === null || cell === undefined || cell === false || /^\s*(no|n|false|0|-|–|לא)?\s*$/i.test(String(cell))) { return null; }
  // (a date typed in Excel or Google Sheets is a number of days)
  if (typeof cell === 'number' && cell > 20000 && cell < 80000) { const t = xlsx().SSF.parse_date_code(cell); return { d: iso(t.y, t.m, t.d) }; }
  const m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(cell));
  return { d: m ? iso(m[1], m[2], m[3]) : null };
}
const rangesIn = cell => (/^\d+\s*[-–]|,/.test(String(cell || '').trim()) ? perakimOf(cell) : null);
const ALL_UNITS = ['perek', 'daf', 'amud', 'mishna', 'siman', 'halacha'];

const KNOWN_LAYERS = layers => layers.map(({ name }) => ({ id: name === null ? TEXT : `m:${name.trim().toLowerCase()}`, name: name || '' }));
const marksFrom = (r, columns, layers, times) => {
  const out = {};
  columns.forEach((c, k) => {
    const got = learnedCell(r[c]);
    if (!got) { return; }
    const more = k === 0 && times >= 0 ? Math.min(999, Math.max(1, parseInt(r[times], 10) || 1)) - 1 : 0;
    out[layers[k].id] = [...Array.from({ length: more }, () => ({ d: null })), got];
  });
  return out;
};

/** One of the app's own tables -> a track, or null when it is not one. `mefaresh(name)`: a commentary's English name;
 *  `own(name, type)`: a sefer of no group as it is kept, on the shelf its type names */
export function readTable(rows, today, mefaresh = n => n, own = name => ({ name })) {
  const top = rows.slice(0, 10).findIndex(r => (r.some(c => is(c, 'tracker.sheet_sefer')) && r.some(c => is(c, 'tracker.sheet_part'))) || (r.some(c => is(c, 'tracker.sheet_limud')) && r.some(c => is(c, 'tracker.sheet_day'))));
  if (top < 0) { return null; }
  const head = rows[top];
  const at = key => head.findIndex(c => is(c, key));
  const body = rows.slice(top + 1);
  const times = at('tracker.sheet_times');
  const fixed = ['tracker.sheet_type', 'tracker.sheet_sefer', 'tracker.sheet_part', 'tracker.sheet_times', 'tracker.sheet_limud', 'tracker.sheet_day', 'tracker.sheet_learning'].map(at);
  const columns = head.map((c, i) => i).filter(i => low(head[i]) && !fixed.includes(i));
  if (!columns.length) { return null; }
  const layers = KNOWN_LAYERS(columns.map(i => ({ name: is(head[i], 'tracker.sheet_learned') ? null : mefaresh(String(head[i]).trim()) })));

  if (at('tracker.sheet_limud') >= 0) {
    const named = body.map(r => r[at('tracker.sheet_limud')]).find(c => low(c));
    const s = SCHEDULES.find(x => low(x.en) === low(named) || low(x.he) === low(named));
    if (!s) { return null; }
    const marks = {}; const refs = {};
    for (const r of body) {
      const day = learnedCell(r[at('tracker.sheet_day')]);
      const m = day && day.d ? marksFrom(r, columns, layers, times) : {};
      if (!Object.keys(m).length) { continue; }
      marks[day.d] = m;
      const what = at('tracker.sheet_learning') >= 0 ? String(r[at('tracker.sheet_learning')] || '').split(';').map(x => x.trim()).filter(Boolean) : [];
      if (what.length) { refs[day.d] = what; }
    }
    return newTrack({ kind: 'yomi', yomi: s.en, weekly: !!s.weekly, layers, marks, refs }, today);
  }

  // (the sefer may stand only in the first of its rows)
  let type = null; let sefer = null;
  const list = [];
  for (const r of body) {
    if (at('tracker.sheet_type') >= 0 && low(r[at('tracker.sheet_type')])) { type = r[at('tracker.sheet_type')]; }
    if (low(r[at('tracker.sheet_sefer')])) { sefer = String(r[at('tracker.sheet_sefer')]).trim(); }
    if (!sefer || !r.some(c => low(c))) { continue; }
    const group = groupOfType(type);
    const b = group ? titleOf(sefer, group) : null;
    list.push({ r, sefer, b, own: b ? null : own(sefer, type), part: r[at('tracker.sheet_part')] });
  }
  const mine = list.filter(x => x.b);
  const wholes = mine.filter(x => !low(x.part) || is(x.part, 'tracker.all') || rangesIn(x.part)).length;
  const finders = {};
  const unitIn = (x, unit) => {
    const u = unitFor(bookOf(x.b), unit);
    const key = `${x.b}|${u}`;
    if (!finders[key]) { finders[key] = new Map(unitsOf(x.b, u).flatMap(i => [[low(i.en), i], [low(i.he), i], ...(u === 'perek' || u === 'siman' ? [[String(i.n), i]] : [])])); }
    return finders[key].get(low(x.part)) || (u === 'perek' && unitsOf(x.b, u).find(i => i.n === perekOf(x.part))) || null;
  };
  const score = unit => mine.filter(x => unitIn(x, unit)).length;
  const best = ALL_UNITS.reduce((x, u) => (score(u) > score(x) ? u : x), 'perek');
  // (the halachos' simanim are found as perakim too: the sefarim's own word for it)
  const ownWhole = list.every(x => x.b || !parseInt(x.part, 10));
  const unit = !mine.length ? (ownWhole ? 'book' : 'perek') : wholes === mine.length && ownWhole ? 'book' : unitFor(bookOf(mine[0].b), best);
  const scope = []; const marks = {}; const unread = [];
  const parts = new Map();
  for (const x of list) {
    const learned = marksFrom(x.r, columns, layers, times);
    let id = null;
    if (!x.b) {
      const n = parseInt(x.part, 10) || 0;
      const had = scope.find(s => s.name === x.own.name);
      if (had) { had.parts = Math.max(had.parts, n); } else { scope.push({ ...x.own, parts: n }); }
      id = `x:${x.own.name}|${n || '*'}`;
    } else if (unit === 'book') {
      const only = rangesIn(x.part);
      if (!scope.some(s => s.b === x.b)) { scope.push(only ? { b: x.b, only } : { b: x.b }); }
      id = `${x.b}|*`;
    } else {
      const u = unitIn(x, unit);
      if (!u) { unread.push(`${x.sefer} ${x.part || ''}`.trim()); continue; }
      if (!parts.has(x.b)) { parts.set(x.b, new Map()); scope.push({ b: x.b }); }
      const n = u.unit === 'amud' ? Math.floor(u.n / 2) + 1 : u.unit === 'mishna' || u.unit === 'halacha' ? parseInt(u.id.split('|')[1].slice(1), 10) : u.n;
      parts.get(x.b).set(u.id, n);
      id = u.id;
    }
    if (Object.keys(learned).length) { marks[id] = learned; }
  }
  // (only some of its perakim are in the table: only those are learned)
  for (const s of scope) {
    const got = s.b && parts.get(s.b);
    if (got && got.size < unitsOf(s.b, unitFor(bookOf(s.b), unit)).length) { s.only = [...new Set(got.values())].sort((a, b) => a - b); }
  }
  return scope.length ? { ...newTrack({ unit, scope, layers, marks }, today), ...(unread.length ? { unread } : {}) } : null;
}

const rowsOf = (wb, name) => xlsx().utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
// (a CSV is UTF-8, also with nothing at its start to say so)
const opened = base64 => xlsx().read(base64, { type: 'base64', codepage: 65001 });
/** The app's own tables in a file: [{name, track}] */
export function readTables(base64, today, mefaresh, own) {
  const wb = opened(base64);
  return wb.SheetNames.map(name => ({ name, track: readTable(rowsOf(wb, name), today, mefaresh, own) })).filter(x => x.track);
}

/** An Excel or CSV file (base64) of a person's own -> [{name, ...readRows}], the sheets that hold masechtos */
export function readWorkbook(base64, options = {}) {
  const wb = opened(base64);
  return wb.SheetNames.map(name => {
    const rows = rowsOf(wb, name);
    const found = readRows(rows, { ...options, name: `${name} ${options.file || ''}` });
    return found ? { name, ...found } : null;
  }).filter(Boolean);
}

/** [4, 5, 6, 9] -> "4-6, 9" */
export const ranges = list => {
  const out = [];
  for (const n of list || []) { const last = out[out.length - 1]; if (last && last[1] === n - 1) { last[1] = n; } else { out.push([n, n]); } }
  return out.map(([a, z]) => (a === z ? String(a) : `${a}-${z}`)).join(', ');
};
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
    const layers = t.layers.map(l => (l.id === TEXT ? text.learned : layerName(t, l)));
    const cells = id => t.layers.map(l => { const m = marksOf(t, id, l.id); return m.length ? m[m.length - 1].d || text.done : null; });
    const wide = layers.map(() => 14);
    if (t.kind === 'yomi') {
      const s = SCHEDULES.find(x => x.en === t.yomi);
      add([[text.limud, text.day, text.learning, ...layers], ...Object.keys(t.marks).sort().map(d => [s ? lang(s) : t.yomi, d, (t.refs[d] || []).join('; ') || null, ...cells(d)])], [20, 12, 40, ...wide], nameOf(t));
      continue;
    }
    const only = new Map(t.scope.filter(x => x.only).map(x => [x.b, x.only]));
    const rows = [[text.type, text.sefer, text.part, ...layers, text.times]];
    for (const i of itemsOf(t)) {
      const group = bookOf(i.book) ? groupOfScope([{ b: i.book }]) : null;
      const mine = group ? null : t.scope.find(x => `x:${x.name}` === i.book);
      // (a part of a library sefer: its number, then its name)
      const part = !i.id.endsWith('|*') ? (i.ref ? `${i.n} · ${lang(i)}` : lang(i)) : only.has(i.book) ? ranges(only.get(i.book)) : text.all;
      rows.push([group ? text.groups[group] : mine && mine.cat && mine.cat.length ? mine.cat.map(lang).join(' · ') : text.other, lang(i.title), part, ...cells(i.id), isDone(t, i.id) ? marksOf(t, i.id).length : null]);
    }
    add(rows, [12, 26, 30, ...wide, 8], nameOf(t));
  }
  return X.write(wb, { type: 'base64', bookType: 'xlsx', compression: true });
}
