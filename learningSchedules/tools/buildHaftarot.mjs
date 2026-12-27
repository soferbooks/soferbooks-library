/**
 * learningSchedules/data/haftarot.json: where Ashkenazim and Sephardim read different haftarot, each one's
 * haftarah and the weekday Nevi'im that goes with it, for the Chok's page (learningSchedules/chokPlan.js). From
 * @hebcal/leyning (BSD-2-Clause, https://github.com/hebcal/hebcal-leyning). Not a dependency of the app:
 *   npm pack @hebcal/leyning && tar xzf *.tgz, then
 *   node learningSchedules/tools/buildHaftarot.mjs <package/dist/esm/aliyot.json.js>
 * The Chok's Nevi'im of Sunday to Thursday are the haftarah's first 26 pesukim (6, 4, 5, 6, 5, as the Torah's),
 * going on into the next perek or sefer; where the Chok follows one custom, the other's are counted the same way.
 * Verse counts: the library's Tanach (SOFER_LIBRARY), only read.
 * {parsha: {chok: 'a' | 's' | null (its weekdays suit both), a, s: {haftarah: [{r, hr}], sun ... thu: [{r, hr}]}}}
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { gematriya } from '@hebcal/core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.join(process.env.SOFER_LIBRARY || 'C:/Users/morde/SoferShared/library', 'sefaria-export/json/Tanakh/Prophets');
const NEVIIM = { Joshua: 'יהושע', Judges: 'שופטים', 'I Samuel': 'שמואל א', 'II Samuel': 'שמואל ב', 'I Kings': 'מלכים א', 'II Kings': 'מלכים ב',
  Isaiah: 'ישעיהו', Jeremiah: 'ירמיהו', Ezekiel: 'יחזקאל', Hosea: 'הושע', Joel: 'יואל', Amos: 'עמוס', Obadiah: 'עובדיה', Jonah: 'יונה',
  Micah: 'מיכה', Nahum: 'נחום', Habakkuk: 'חבקוק', Zephaniah: 'צפניה', Haggai: 'חגי', Zechariah: 'זכריה', Malachi: 'מלאכי' };
const BOOKS = Object.keys(NEVIIM);
export const COUNTS = { sun: 6, mon: 4, tue: 5, wed: 6, thu: 5 };

const sizes = {};
const sizeOf = book => {
  if (!sizes[book]) {
    const t = JSON.parse(fs.readFileSync(path.join(LIB, book, 'Hebrew', 'Miqra according to the Masorah.json'), 'utf8')).text;
    sizes[book] = t.map(perek => perek.length);
  }
  return sizes[book];
};
const refOf = (book, c1, v1, c2, v2) => {
  const n = x => gematriya(x);
  const end = c1 === c2 ? (v1 === v2 ? ['', ''] : [`-${v2}`, `-${n(v2)}`]) : [`-${c2}:${v2}`, `-${n(c2)}:${n(v2)}`];
  return { r: `${book} ${c1}:${v1}${end[0]}`, hr: `${NEVIIM[book]} ${n(c1)}:${n(v1)}${end[1]}` };
};
/** The weekdays' Nevi'im from `book` c:v on: {sun: [{r, hr}] ...} */
export const weekdaysFrom = (book, c, v) => {
  const out = {};
  for (const [day, count] of Object.entries(COUNTS)) {
    out[day] = [];
    let left = count;
    while (left > 0) {
      const size = sizeOf(book);
      let [c2, v2] = [c, v];
      let n = 1;
      while (n < left) {
        if (v2 < size[c2 - 1]) { v2++; } else if (c2 < size.length) { c2++; v2 = 1; } else { break; }
        n++;
      }
      out[day].push(refOf(book, c, v, c2, v2));
      left -= n;
      if (v2 < size[c2 - 1]) { [c, v] = [c2, v2 + 1]; } else if (c2 < size.length) { [c, v] = [c2 + 1, 1]; } else { book = BOOKS[BOOKS.indexOf(book) + 1]; [c, v] = [1, 1]; }
    }
  }
  return out;
};

const PARSHIOT = [...fs.readFileSync(path.join(HERE, '../chokDay.js'), 'utf8').match(/PARSHIOT_HE = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const days = JSON.parse(fs.readFileSync(path.join(HERE, '../data/chokSheets.json'), 'utf8')).days;
const neviim = (parsha, day) => days[`${parsha}|${day}`].parts.find(p => p.h === 'נביאים').items.filter(i => i.r).map(i => i.r);
const at = s => s.split(':').map(Number);
const start = haft => { const h = [].concat(haft)[0]; return [h.k, ...at(h.b)]; };

// the counting is the Chok's own: from each parsha's Sunday on, the same pesukim as its sheets
const differ = [];
for (const p of PARSHIOT) {
  const m = /^(.+) (\d+):(\d+)/.exec(neviim(p, 'sun')[0]);
  const mine = weekdaysFrom(m[1], +m[2], +m[3]);
  for (const d of Object.keys(COUNTS)) {
    const [x, y] = [neviim(p, d).join(), mine[d].map(i => i.r).join()];
    if (x !== y) { differ.push(`${p} ${d}: Chok ${x}, counted ${y}`); }
  }
}
console.log(`counted as the Chok: ${PARSHIOT.length * 5 - differ.length} of ${PARSHIOT.length * 5} days`, differ);

const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'haftarot-')), 'aliyot.mjs');
fs.copyFileSync(process.argv[2], copy);
const table = (await import(pathToFileURL(copy))).default;
const out = {};
for (const x of Object.values(table)) {
  if (!x.haft || !x.seph) { continue; }
  const names = (x.combined ? [x.num1, x.num2] : [x.num]).map(n => PARSHIOT[n - 1]);
  const last = names[names.length - 1];
  const entry = {};
  for (const [custom, haft] of [['a', x.haft], ['s', x.seph]]) {
    entry[custom] = { haftarah: [].concat(haft).map(h => refOf(h.k, ...at(h.b), ...at(h.e))) };
  }
  // which custom the Chok's weekdays follow: the one whose haftarah begins in its Sunday's pesukim
  const sunday = weekdaysFrom(...(m => [m[1], +m[2], +m[3]])(/^(.+) (\d+):(\d+)/.exec(neviim(last, 'sun')[0])));
  const inSunday = haft => {
    const [book, c, v] = start(haft);
    return sunday.sun.some(({ r }) => {
      const m = /^(.+) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/.exec(r);
      const [from, to] = [[+m[2], +m[3]], [+(m[4] || m[2]), +(m[5] || m[3])]];
      const n = ([a, b]) => a * 1000 + b;
      return m[1] === book && n([c, v]) >= n(from) && n([c, v]) <= n(to);
    });
  };
  const same = start(x.haft).join() === start(x.seph).join();
  entry.chok = same ? null : inSunday(x.seph) ? 's' : inSunday(x.haft) ? 'a' : null;
  if (entry.chok) {
    const other = entry.chok === 's' ? 'a' : 's';
    Object.assign(entry[other], weekdaysFrom(...start(other === 's' ? x.seph : x.haft)));
  }
  out[names.join('+')] = entry;
  console.log(names.join('+'), 'Chok:', entry.chok, '| a', entry.a.haftarah.map(h => h.r).join(' + '), entry.a.sun ? [entry.a.sun, entry.a.thu].flat().map(h => h.r).join(' … ') : '',
    '| s', entry.s.haftarah.map(h => h.r).join(' + '), entry.s.sun ? [entry.s.sun, entry.s.thu].flat().map(h => h.r).join(' … ') : '');
}
fs.writeFileSync(path.join(HERE, '../data/haftarot.json'), JSON.stringify(out, null, 1) + '\n');
