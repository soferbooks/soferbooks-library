// The perakim of Mishnah that Chok LeYisrael does not have in the year (owner, 2026-12-15: "i finish the
// mishnayot missing from chok every year erev rosh hashana ... i need only those chapters of mishnayot in
// my tracker"): all of Mishnah without the perakim in the days of the app's own Chok
// (learningSchedules/data/chokSheets.json). His own list of them, 201 perakim, is the same.
import { booksOfGroup, stretchOfRef, unitsOf, covered } from './structure';

let made = null;
/** A track's scope: [{b, only?}] */
export function chokMissingScope() {
  if (made) { return made; }
  const have = {};
  for (const day of Object.values(require('../learningSchedules/data/chokSheets.json').days)) {
    for (const part of day.parts || []) {
      for (const { r } of part.items || []) {
        if (!r || !/^(Mishnah |Pirkei Avot)/.test(r)) { continue; }
        const s = stretchOfRef(r);
        if (s) { (have[s.book] = have[s.book] || []).push(s); }
      }
    }
  }
  made = [];
  for (const b of booksOfGroup('mishnah')) {
    const perakim = unitsOf(b.title, 'perek');
    const missing = perakim.filter(p => !covered(p, have[b.title] || []));
    if (missing.length) { made.push(missing.length === perakim.length ? { b: b.title } : { b: b.title, only: missing.map(p => p.n) }); }
  }
  return made;
}
