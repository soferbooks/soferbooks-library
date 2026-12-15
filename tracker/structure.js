// What each sefer is made of, for the tracker: its perakim, dapim, amudim, mishnayot ... Each unit is a
// stretch [from, to) of the sefer's passages (tracker/data/structure.json, from Sefaria's text structure:
// tools/buildStructure.mjs), so a perek, a daf and the day's Daf Yomi can count toward one another.
// Pure JavaScript (__tests__/tracker.test.js).
import { gematriya } from '@hebcal/core';
import DATA from './data/structure.json';

/** Shas has Shekalim, which is Yerushalmi (the Daf Yomi's dapim 2-22 of it) */
export const SHEKALIM = 'Jerusalem Talmud Shekalim';
const SHEKALIM_LAST_DAF = 22;

const sum = a => a.reduce((x, y) => x + (Array.isArray(y) ? sum(y) : y), 0);
const starts = c => { let n = 0; return c.map(x => { const at = n; n += Array.isArray(x) ? sum(x) : x; return at; }); };

const BOOKS = new Map();
for (const b of DATA.books) { BOOKS.set(b.t, { ...b, title: b.t, he: b.h, group: b.g, section: b.s, at: starts(b.c), size: sum(b.c) }); }
const LONGEST_FIRST = [...BOOKS.keys()].sort((a, b) => b.length - a.length);

export const bookOf = title => BOOKS.get(title) || null;

export const GROUPS = ['bavli', 'mishnah', 'tanakh', 'rambam', 'halacha', 'yerushalmi'];
export function booksOfGroup(group) {
  const list = [...BOOKS.values()].filter(b => b.group === group);
  if (group !== 'bavli') { return list; }
  // (in the order they are learned: Rosh Hashanah after Beitzah, and Shekalim before Yoma)
  const rosh = BOOKS.get('Rosh Hashanah');
  return list.filter(b => b !== rosh).flatMap(b => (b.title === 'Yoma' ? [BOOKS.get(SHEKALIM), b] : b.title === 'Beitzah' ? [b, rosh] : [b]));
}
/** [{section, books}] in order, for choosing */
export function sectionsOfGroup(group) {
  const out = [];
  for (const b of booksOfGroup(group)) {
    const found = out.find(s => s.section === b.section);
    if (found) { found.books.push(b); } else { out.push({ section: b.section, books: [b] }); }
  }
  return out;
}

/** The group a track's sefarim are of, or null when they are of several (Shekalim goes with Shas) */
export function groupOfScope(scope) {
  const groups = new Set(scope.filter(x => x.b !== SHEKALIM).map(x => (x.b && BOOKS.has(x.b) ? BOOKS.get(x.b).group : null)));
  return groups.size ? (groups.size === 1 ? [...groups][0] : null) : scope.length ? 'bavli' : null;
}

/** How a group's sefarim may be counted, the usual one first */
export const UNITS = {
  bavli: ['perek', 'daf', 'amud', 'book'],
  mishnah: ['perek', 'mishna', 'book'],
  tanakh: ['perek', 'book'],
  rambam: ['perek', 'book'],
  halacha: ['siman', 'book'],
  yerushalmi: ['perek', 'halacha', 'book'],
};

/** "א", "טו": a number in Hebrew letters, without the marks */
export const heNum = n => gematriya(Number(n)).replace(/[׳״]/g, '');
const amudEn = i => `${Math.floor(i / 2) + 1}${i % 2 ? 'b' : 'a'}`;
const amudHe = i => `${heNum(Math.floor(i / 2) + 1)}${i % 2 ? ' ע״ב' : ' ע״א'}`;
const span = (b, i) => [b.at[i], b.at[i] + (Array.isArray(b.c[i]) ? sum(b.c[i]) : b.c[i])];

const CACHE = new Map();
/**
 * The units of a sefer: [{id, book, unit, n, from, to, en, he, weight}]. `weight`: how much of the
 * sefer's own measure it is - dapim in Shas, mishnayot in Mishnah, perakim in the rest.
 */
export function unitsOf(title, unit) {
  const key = `${title}|${unit}`;
  if (CACHE.has(key)) { return CACHE.get(key); }
  const b = BOOKS.get(title);
  if (!b) { return []; }
  const out = [];
  const add = (code, n, from, to, en, he, weight) => out.push({ id: `${title}|${code}`, book: title, unit, n, from, to, en, he, weight });
  const bavli = b.group === 'bavli';
  if (unit === 'book') {
    const weight = title === SHEKALIM ? SHEKALIM_LAST_DAF - 1 : bavli ? b.c.filter(x => x).length / 2 : b.group === 'mishnah' ? b.size : b.c.length;
    add('*', 1, 0, b.size, b.title, b.he, weight);
  } else if (unit === 'daf' || unit === 'amud') {
    if (title === SHEKALIM) {
      // (the dapim of Yerushalmi Shekalim, numbered only: their places in the perakim are not in the data)
      for (let d = 2; d <= SHEKALIM_LAST_DAF; d++) {
        if (unit === 'daf') { add(`d${d}`, d, null, null, `Daf ${d}`, `דף ${heNum(d)}`, 1); continue; }
        add(`a${d}a`, d * 2 - 2, null, null, `${d}a`, amudHe(d * 2 - 2), 0.5);
        add(`a${d}b`, d * 2 - 1, null, null, `${d}b`, amudHe(d * 2 - 1), 0.5);
      }
    } else if (unit === 'amud') {
      b.c.forEach((c, i) => { if (c) { add(`a${amudEn(i)}`, i, ...span(b, i), amudEn(i), amudHe(i), 0.5); } });
    } else {
      for (let i = 0; i < b.c.length; i += 2) {
        const has = [i, i + 1].filter(k => b.c[k]);
        if (has.length) { add(`d${i / 2 + 1}`, i / 2 + 1, span(b, has[0])[0], span(b, has[has.length - 1])[1], `Daf ${i / 2 + 1}`, `דף ${heNum(i / 2 + 1)}`, has.length / 2); }
      }
    }
  } else if (unit === 'mishna' || unit === 'halacha') {
    b.c.forEach((c, i) => {
      const parts = Array.isArray(c) ? c : Array(c).fill(1);
      const at = starts(parts);
      parts.forEach((n, j) => { if (n) { add(`${unit[0]}${i + 1}:${j + 1}`, j + 1, b.at[i] + at[j], b.at[i] + at[j] + n, `${i + 1}:${j + 1}`, `${heNum(i + 1)}:${heNum(j + 1)}`, unit === 'mishna' ? 1 : 1 / parts.length); } });
    });
  } else if (b.p) {
    b.p.forEach(([fa, fs, ta, ts, en, he], i) => {
      add(`c${i + 1}`, i + 1, b.at[fa] + fs - 1, b.at[ta] + ts, `Perek ${i + 1}${en ? ` · ${en}` : ''}`, `פרק ${heNum(i + 1)}${he ? ` · ${he}` : ''}`,
        // (the share of each amud it starts or ends in: the perakim's dapim add up to the masechta's)
        b.c.reduce((w, c, k) => (c && k >= fa && k <= ta ? w + ((k === ta ? ts : c) - (k === fa ? fs - 1 : 0)) / c / 2 : w), 0));
    });
  } else {
    const siman = b.group === 'halacha';
    const perek = b.group === 'tanakh' ? 'Chapter' : 'Perek';
    b.c.forEach((c, i) => { if (Array.isArray(c) ? sum(c) : c) {
      add(`c${i + 1}`, i + 1, ...span(b, i), `${siman ? 'Siman' : perek} ${i + 1}`, `${siman ? 'סימן' : 'פרק'} ${heNum(i + 1)}`, b.group === 'mishnah' ? c : title === SHEKALIM ? sum(c) / b.size * (SHEKALIM_LAST_DAF - 1) : 1);
    } });
  }
  CACHE.set(key, out);
  return out;
}

/** The unit `weight` counts in, when it says more than the number of units ('' otherwise) */
export function measureOf(title, unit) {
  const b = BOOKS.get(title);
  if (!b) { return ''; }
  if (b.group === 'bavli' || title === SHEKALIM) { return unit === 'perek' || unit === 'book' ? 'daf' : ''; }
  if (b.group === 'mishnah') { return unit === 'mishna' ? '' : 'mishna'; }
  return unit === 'book' ? (b.group === 'halacha' ? 'siman' : 'perek') : '';
}

/** A sefer's short name: "Berakhot", "Prayer" - its group is said already */
export const shortTitle = b => ({
  en: b.title === SHEKALIM ? 'Shekalim' : b.title.replace(/^(Mishnah (?!Berurah)|Jerusalem Talmud |Mishneh Torah, |Shulchan Arukh, )/, ''),
  he: b.title === SHEKALIM ? 'שקלים' : b.he.replace(/^(משנה (?!ברורה)|תלמוד ירושלמי |משנה תורה, (הלכות )?|שולחן ערוך, )/, ''),
});

/** Where the reader opens a unit (its id): "Berakhot|c2" -> "Berakhot 13a"; null when it has no place */
export function refOfUnit(id) {
  const [title, code] = id.split('|');
  const b = BOOKS.get(title);
  if (!b) { return null; }
  if (code === '*') { return b.group === 'bavli' ? `${title} ${amudEn(b.c.findIndex(x => x))}` : `${title} 1`; }
  if (title === SHEKALIM && /^[da]/.test(code)) { return null; }
  const n = code.slice(1);
  if (code[0] === 'd') { return `${title} ${b.c[n * 2 - 2] ? n + 'a' : n + 'b'}`; }
  return `${title} ${code[0] === 'c' && b.p ? amudEn(b.p[n - 1][0]) : n}`;
}

// ---------- a reference as a stretch of passages ----------

const addressOf = (b, part) => {
  const talmud = b.group === 'bavli';
  const bits = part.split(':').map(x => x.trim());
  return bits.map((x, i) => {
    if (i === 0 && talmud) { const m = /^(\d+)([ab])$/.exec(x); return m ? (Number(m[1]) - 1) * 2 + (m[2] === 'b' ? 1 : 0) : NaN; }
    return /^\d+$/.test(x) ? Number(x) - 1 : NaN;
  });
};
function stretch(b, address) {
  if (address.some(Number.isNaN)) { return null; }
  let level = b.c;
  let at = 0;
  for (let i = 0; i < address.length; i++) {
    const k = address[i];
    if (!Array.isArray(level)) { return k >= 0 && k < level ? [at + k, at + k + 1] : null; }
    if (k < 0 || k >= level.length) { return null; }
    at += starts(level)[k];
    level = level[k];
  }
  return [at, at + (Array.isArray(level) ? sum(level) : level)];
}

/** "Mishnah Peah 2:1-3" -> {book, from, to}; null when it is not in a sefer the tracker knows */
export function stretchOfRef(ref) {
  const s = String(ref || '');
  const title = LONGEST_FIRST.find(t => s === t || s.startsWith(`${t} `));
  if (!title) { return null; }
  const b = BOOKS.get(title);
  const rest = s.slice(title.length).trim();
  if (!rest) { return { book: title, from: 0, to: b.size }; }
  const [first, last] = rest.split(/[-–]/);
  const a = addressOf(b, first);
  const begin = stretch(b, a);
  if (!begin) { return null; }
  if (!last) { return { book: title, from: begin[0], to: begin[1] }; }
  const z = addressOf(b, last);
  const end = stretch(b, a.slice(0, a.length - z.length).concat(z));
  return end && end[1] >= begin[1] ? { book: title, from: begin[0], to: end[1] } : null;
}

/** Whether `need` {from, to} is all inside the stretches of `have` */
export function covered(need, have) {
  let at = need.from;
  for (const h of [...have].sort((x, y) => x.from - y.from)) {
    if (h.from > at) { break; }
    if (h.to > at) { at = h.to; }
    if (at >= need.to) { return true; }
  }
  return at >= need.to;
}
