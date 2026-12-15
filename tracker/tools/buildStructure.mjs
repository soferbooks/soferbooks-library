// Makes tracker/data/structure.json: what each sefer the tracker knows is made of - its chapters, the
// passages in each (Sefaria's api/shape) and the Bavli's perakim (the index's "Chapters"). Sefaria's
// text structure, as the app's library uses it.   node tracker/tools/buildStructure.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOST = 'https://www.sefaria.org';
const get = async p => {
  for (let i = 0; ; i++) {
    const r = await fetch(`${HOST}${p}`).catch(() => null);
    if (r && r.ok) { return r.json(); }
    if (i > 4) { throw new Error(`${p}: ${r && r.status}`); }
    await new Promise(z => setTimeout(z, 2000 * (i + 1)));
  }
};
const GROUPS = [
  ['tanakh', 'Tanakh'], ['mishnah', 'Mishnah'], ['bavli', 'Talmud/Bavli'],
  ['yerushalmi', 'Talmud/Yerushalmi'], ['rambam', 'Halakhah/Mishneh%20Torah'],
];
const SINGLES = ['Shulchan Arukh, Orach Chayim', "Shulchan Arukh, Yoreh De'ah", 'Shulchan Arukh, Even HaEzer',
  'Shulchan Arukh, Choshen Mishpat', 'Mishnah Berurah', 'Kitzur Shulchan Arukh'];

const amud = s => { const m = /^(\d+)([ab])$/.exec(s); return (Number(m[1]) - 1) * 2 + (m[2] === 'b' ? 1 : 0); };
const point = s => { const [a, seg] = s.split(':'); return [amud(a), seg ? Number(seg) : null]; };

async function perakim(title, counts) {
  const index = await get(`/api/v2/raw/index/${encodeURIComponent(title.replace(/ /g, '_'))}`);
  return index.alt_structs.Chapters.nodes.map(n => {
    const [b, e] = n.wholeRef.slice(title.length + 1).split('-');
    const from = point(b);
    const to = !e ? [from[0], null] : /[ab]/.test(e) ? point(e) : [from[0], Number(e)];
    const name = l => (n.titles.find(t => t.lang === l && t.primary) || {}).text || '';
    return [from[0], from[1] || 1, to[0], to[1] || counts[to[0]], name('en').replace(/^Chapter \d+;\s*/, ''), name('he').replace(/^פרק\s+\S+\s*/, '')];
  });
}

const books = [];
for (const [group, p] of GROUPS) {
  for (const b of (await get(`/api/shape/${p}`)).flat()) {
    if (group === 'bavli' && !/^Seder /.test(b.section || '')) { continue; }   // (not the minor tractates)
    if (!b.title || b.section === 'Steinsaltz' || b.section === 'Introduction' || b.title === 'Kuntres Zikah') { continue; }   // (commentary, and no halachos)
    const c = Array.isArray(b.chapters) ? b.chapters : [b.chapters];
    const book = { t: b.title, h: b.heTitle, g: group, s: b.section, c };
    if (group === 'bavli') { book.p = await perakim(b.title, c); }
    books.push(book);
  }
  console.log(group, books.filter(b => b.g === group).length);
}
for (const t of SINGLES) {
  const [b] = await get(`/api/shape/${encodeURIComponent(t)}`);
  books.push({ t: b.title, h: b.heTitle, g: 'halacha', s: b.section, c: b.chapters });
}
fs.writeFileSync(path.join(HERE, '../data/structure.json'), `${JSON.stringify({ source: `${HOST}/api/shape`, built: new Date().toISOString().slice(0, 10), books })}\n`);
