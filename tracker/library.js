// The library for the tracker: a sefer chosen from its tree, the shelf it is on, its parts, and its meforashim
// (owner, 2026-12-15: "it forces you to type them in, is there any way to make it the same tree as our sefarim
// picker", "Add typing too for things not in library (and where to sort them)")
import Sefaria from '../sefaria';
import * as extras from '../extras';
import { chronological } from '../bookOrder';
import { bookOf } from './structure';

/** A path of the library's categories -> the shelf, in both languages: [{en, he}] */
export const shelfOf = (categories = []) => categories.map((c, i) => { const x = Sefaria.tocObjectByCategories(categories.slice(0, i + 1)); return { en: c, he: (x && x.heCategory) || c }; });

const indexOf = title => Sefaria.index(title) || {};
/** A sefer of the library as the tracker keeps it: {b} for one whose perakim and dapim it knows */
export function scopeOf(title) {
  if (bookOf(title)) { return { b: title }; }
  const { heTitle, categories } = indexOf(title);
  const en = (extras.isExtraTitle(title) && ((extras.englishTitleOf && extras.englishTitleOf(title)) || heTitle)) || title;
  return { name: en, ...(heTitle ? { he: heTitle } : {}), t: title, cat: shelfOf(categories || []) };
}
export const keyOf = x => x.b || x.t || `x:${x.name}`;
/** Where the reader opens a sefer of the library */
export const firstRef = title => indexOf(title).firstSection || null;

const plain = s => String(s || '').replace(/[֑-ׇ"'׳״”“’‘]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
/** A sefer of the library by its exact name, English or Hebrew (on this shelf, when one is given); or null */
export function titleNamed(name, shelf) {
  const want = plain(name);
  if (!want) { return null; }
  const path = shelf && shelf.length ? shelf.map(c => c.en).join('|') : '';
  const all = Object.keys(Sefaria.booksDict || {}).filter(t => plain(t) === want || plain(indexOf(t).heTitle) === want);
  return all.find(t => path && (indexOf(t).categories || []).join('|').startsWith(path)) || (path ? null : all[0]) || null;
}
/** "Jewish Thought · Rishonim", in either language -> the shelf; null when the library has none by that name */
export function shelfNamed(text) {
  const names = String(text || '').split(' · ').map(plain);
  let list = Sefaria.toc || [];
  const path = [];
  for (const n of names) {
    const x = list.find(c => c.category && (plain(c.category) === n || plain(c.heCategory) === n));
    if (!x) { return null; }
    path.push({ en: x.category, he: x.heCategory || x.category });
    list = x.contents || [];
  }
  return path;
}

/** In the library's order: by shelf, then as they stand on it; those typed in after the others of their shelf */
export function inOrder(scope) {
  const place = new Map(); let n = 0;
  const walk = (items, path) => items.forEach(i => {
    if (i.category) { const p = [...path, i.category]; place.set(`shelf:${p.join('|')}`, n++); walk(i.contents || [], p); place.set(`end:${p.join('|')}`, n++); } else { place.set(i.title, n++); }
  });
  walk(Sefaria.toc || [], []);
  const at = x => { const k = x.b || x.t; const p = k ? place.get(k) : place.get(`end:${(x.cat || []).map(c => c.en).join('|')}`); return p === undefined ? Infinity : p; };
  return scope.map((x, i) => ({ x, i, p: at(x) })).sort((a, b) => (a.p === b.p ? a.i - b.i : a.p - b.p)).map(y => y.x);
}

// ---------- a sefer's parts ----------

const MOST = 2000;
const some = c => (Array.isArray(c) ? c.some(some) : c > 0);
const addressName = (type, i) => (type === 'Talmud' ? `${Math.floor(i / 2) + 1}${i % 2 ? 'b' : 'a'}` : type === 'Folio' ? `${Math.floor(i / 4) + 1}${'abcd'[i % 4]}` : String(i + 1));
/** The parts a sefer's contents list, as [[en, he, ref]]; [] for one of a single part */
export function partsOf(schema, title) {
  const out = [];
  const walk = (node, path, en, he) => {
    if (Array.isArray(node.nodes)) {
      for (const c of node.nodes) {
        const names = c.default ? [en, he] : [[en, c.title || c.key].filter(Boolean).join(', '), [he, c.heTitle || c.title || c.key].filter(Boolean).join(', ')];
        walk(c, c.default ? path : `${path}, ${c.title || c.key}`, ...names);
      }
      return;
    }
    const word = (node.sectionNames || [])[0] || '';
    if (node.depth >= 2 && Array.isArray(node.content_counts)) {
      node.content_counts.forEach((c, i) => {
        if (!some(c)) { return; }
        const n = addressName((node.addressTypes || [])[0], i);
        out.push([`${en ? `${en} · ` : ''}${word} ${n}`.trim(), `${he ? `${he} · ` : ''}${Sefaria.hebrewSectionName(word) || ''} ${n}`.trim(), `${path} ${n}`]);
      });
    } else if (en) { out.push([en, he || en, path]); }
  };
  walk(schema || {}, title, '', '');
  return out.length > 1 && out.length <= MOST ? out : [];
}

const WAIT_MS = 20000;
const oneSefer = async title => {
  const index = await Promise.race([Sefaria.offlineOnline.textToc(title), new Promise((_, no) => setTimeout(() => no(new Error('too long')), WAIT_MS))]);
  return partsOf(index && index.schema, title);
};
/** The parts of these sefarim, from the phone or from Sefaria -> {scope, unread: [names]} (those are one whole each) */
export async function withParts(scope) {
  const unread = [];
  const out = scope.slice();
  const todo = scope.map((x, i) => i).filter(i => scope[i].t && !scope[i].secs);
  const work = async () => {
    for (let i = todo.shift(); i !== undefined; i = todo.shift()) {
      try { const secs = await oneSefer(scope[i].t); out[i] = { ...scope[i], secs }; } catch (e) { unread.push(scope[i]); }
    }
  };
  await Promise.all([1, 2, 3, 4].map(work));
  return { scope: out, unread };
}

// ---------- meforashim ----------

const ROOT = { tanakh: ['Tanakh'], mishnah: ['Mishnah'], bavli: ['Talmud', 'Bavli'], yerushalmi: ['Talmud', 'Yerushalmi'], rambam: ['Halakhah', 'Mishneh Torah'], halacha: ['Halakhah', 'Shulchan Arukh'] };
/**
 * The library's meforashim on these sefarim (all of the group's, when none is given), by the shelves they are on:
 * [{shelf: {en, he}, list: [{en, he}]}]
 */
export function meforashimOn(group, titles = [], chrono = false) {
  const root = ROOT[group] || [];
  const top = root.length ? Sefaria.tocObjectByCategories(root) : { contents: Sefaria.toc || [] };
  if (!top || (!group && !titles.length)) { return []; }
  const want = new Set(titles);
  const shelves = [];
  const walk = (items, path, he) => {
    for (const i of items || []) {
      if (i.category) { walk(i.contents, [...path, i.category], [...he, i.heCategory]); continue; }
      const on = i.base_text_titles || [];
      if (i.hidden || !i.collectiveTitle || !on.length || (want.size && !on.some(t => want.has(t)))) { continue; }
      let at = path.findIndex(p => /Rishonim|Acharonim|Modern|Targum|Commentary/.test(p));
      if (at < 0) { at = 0; }
      const name = path[at] || root[root.length - 1];
      let shelf = shelves.find(s => s.shelf.en === name);
      if (!shelf) { shelf = { shelf: { en: name, he: he[at] || name }, list: [] }; shelves.push(shelf); }
      if (!shelf.list.some(x => x.en === i.collectiveTitle)) { shelf.list.push({ en: i.collectiveTitle, he: i.heCollectiveTitle || i.collectiveTitle, title: i.title, collectiveTitle: i.collectiveTitle }); }
    }
  };
  walk(top.contents, [], []);
  return shelves.map(s => ({ ...s, list: chrono ? chronological(s.list) : s.list }));
}
