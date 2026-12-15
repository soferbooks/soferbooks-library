// A masechta's name as people spell it ("Megilah", "Moed Kattan", "נידה") -> the tracker's sefer, for
// reading a spreadsheet (tracker/sheets.js). Names are compared by their consonants, and among those alike
// (Sheviit, Shevuot) the closest spelling is taken.
import { booksOfGroup, shortTitle } from './structure';

const plain = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '').toLowerCase()
  .replace(/\([^)]*\)/g, ' ').replace(/^\s*(mishnah|mishna|masechet|maseches|masekhet|tractate|pirkei|pirke|משנה|מסכת|מס['׳]|פרקי)\s+/, '')
  .replace(/[^a-zא-ת]/g, '');
const ending = s => s.replace(/ם$/, 'ן').replace(/m$/, 'n').replace(/(o|e)?s$/, 't');
const bones = name => {
  const s = ending(plain(name));
  if (/[א-ת]/.test(s)) { return s.replace(/[וי]/g, ''); }
  return s.replace(/[ckq]h/g, 'h').replace(/th/g, 't').replace(/t[zs]/g, 'z').replace(/ph/g, 'f').replace(/[cq]/g, 'k')
    .replace(/h$/, '').replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
};
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) { next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); }
    row = next;
  }
  return row[b.length];
}

const LISTS = {};
const namesOf = group => {
  if (!LISTS[group]) {
    LISTS[group] = booksOfGroup(group).flatMap(b => { const t = shortTitle(b); return [t.en, t.he].map(n => ({ title: b.title, plain: plain(n), bones: bones(n) })); });
  }
  return LISTS[group];
};

/** The title of the sefer of `group` ('bavli', 'mishnah') that `name` means, or null */
export function findBook(name, group) {
  const p = plain(name);
  if (p.length < 2) { return null; }
  const list = namesOf(group);
  const same = list.find(n => n.plain === p);
  if (same) { return same.title; }
  const b = bones(name);
  if (b.length < 2) { return null; }
  const near = list.filter(n => n.bones === b).map(n => ({ n, far: apart(n.plain, p) })).sort((x, y) => x.far - y.far)[0];
  return near && near.far <= Math.max(2, Math.ceil(p.length * 0.4)) ? near.n.title : null;
}
