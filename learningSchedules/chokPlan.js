/**
 * What a day of Chok LeYisrael holds, before it is read (learningSchedules/chokSheet.js chokRows draws it):
 * the sheet's parts, with the reader's custom in the Nevi'im and the haftarah, and a week of two parshiot
 * laid out as one (owner, 2026-12-27).
 *
 * Customs: where Ashkenazim and Sephardim differ (data/haftarot.json), the custom chosen in Settings is
 * open and the other's is closed, a tap away. The weekday Nevi'im are the haftarah's beginning, so they
 * follow it.
 *
 * Two parshiot: the first is learned Sunday to Friday, the second's Torah all on Friday. Of the rest of the
 * second's, all closed: what goes on from week to week (Mishnah; Tehillim; Friday's Gemara, Zohar and
 * Halachah) is under the same day's; what goes on from day to day comes where the first's ends (Mishlei,
 * Halachah, Zohar - and the Gemara, as he asked - on Thursday, Mussar on Friday). Nevi'im and the haftarah
 * are those of the haftarah read: the second's, but for Nitzavim-Vayelech, Nitzavim's.
 *
 * A part: {h: its heading, items: [{r, hr} | {t}], closed: its name when it opens with a tap}.
 * Pure (__tests__/chokPlan.test.js).
 */
import HAFTAROT from './data/haftarot.json';

const SHORT = ['sun', 'mon', 'tue', 'wed', 'thu'];
const DAY_HE = { sun: 'יום ראשון', mon: 'יום שני', tue: 'יום שלישי', wed: 'יום רביעי', thu: 'יום חמישי', fri: 'יום שישי' };
const CUSTOM_HE = { a: 'כמנהג האשכנזים', s: 'כמנהג הספרדים' };
const HAFTARAH_OF_FIRST = new Set(['נצבים+וילך']);

const TORAH = 'תורה', NEVIIM = 'נביאים', KESUVIM = 'כתובים', HAFTARAH = 'הפטרה', MISHNAH = 'משנה', GEMARA = 'גמרא', ZOHAR = 'זוהר', HALACHAH = 'הלכה פסוקה', MUSSAR = 'מוסר';

const plain = item => !item.r;
const isNach = r => !/^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) /.test(r);
const refsOf = items => items.map(i => i.r).filter(Boolean).join();
const has = items => items.length > 0;

export function chokPlan(days, keys, { custom = 'sephardi' } = {}) {
  const list = [].concat(keys).map(key => { const at = key.lastIndexOf('|'); return { parsha: key.slice(0, at), day: key.slice(at + 1) }; });
  const mine = String(custom)[0] === 'a' ? 'a' : 's';
  const other = mine === 'a' ? 's' : 'a';
  const items = (parsha, day, h) => (((days[`${parsha}|${day}`] || {}).parts || []).find(p => p.h === h) || { items: [] }).items;

  /** The haftarah's day (Friday; a week that ends on Thursday night has it there) and its texts, by custom */
  const haftarahOf = (parsha, table) => {
    for (const day of ['fri', 'thu_night']) {
      let found = items(parsha, day, HAFTARAH);
      // (Tetzaveh's sheet has it at the end of the Torah)
      if (!has(found)) { const torah = items(parsha, day, TORAH); const i = torah.findIndex(x => x.r && isNach(x.r)); found = i < 0 ? [] : torah.slice(i); }
      if (!has(found)) { continue; }
      if (!table) { return { day, parts: [{ h: HAFTARAH, items: found }] }; }
      // (what is said after it: "אחר קריאת פרשת השבוע ...")
      const last = found.map(x => !!x.r).lastIndexOf(true);
      const after = found.slice(last + 1);
      return { day, parts: [
        { h: `${HAFTARAH} ${CUSTOM_HE[mine]}`, items: table[mine].haftarah },
        { closed: `${HAFTARAH} ${CUSTOM_HE[other]}`, items: table[other].haftarah },
        ...(has(after) ? [{ items: after }] : []),
      ] };
    }
    return null;
  };
  const neviimOf = (parsha, day, table, name = '') => {
    const chok = items(parsha, day, NEVIIM);
    if (!table || !table.chok) { return has(chok) ? [{ h: `${NEVIIM}${name}`, items: chok }] : []; }
    const of = c => table[c][day] || chok;
    return [{ h: `${NEVIIM}${name} ${CUSTOM_HE[mine]}`, items: of(mine) }, { closed: `${NEVIIM}${name} ${CUSTOM_HE[other]}`, items: of(other) }];
  };

  if (list.length !== 2) {
    return list.flatMap(({ parsha, day }) => {
      const table = HAFTAROT[parsha];
      const parts = ((days[`${parsha}|${day}`] || {}).parts || []);
      if (!table) { return parts; }
      return parts.flatMap(part => (part.h === NEVIIM ? neviimOf(parsha, day, table)
        : part.h === HAFTARAH ? haftarahOf(parsha, table).parts : [part]));
    });
  }

  const [{ parsha: A, day }, { parsha: B }] = list;
  const pair = `${A}+${B}`;
  const read = HAFTARAH_OF_FIRST.has(pair) ? A : B;
  const table = HAFTAROT[pair] || HAFTAROT[read];
  const nameA = ` · פרשת ${A}`;
  const nameB = ` · פרשת ${B}`;
  const torahOf = (parsha, d) => items(parsha, d, TORAH).filter(x => !(x.r && isNach(x.r)));
  const own = h => { const x = items(A, day, h); return has(x) ? [{ h, items: x }] : []; };
  const sameDay = h => { const x = items(B, day, h); return has(x) ? [{ closed: `${h}${nameB}`, items: x }] : []; };
  const week = (h, which) => {
    const x = which.flatMap(d => { const found = items(B, d, h); return has(found) ? [{ t: `<small><b>${DAY_HE[d]}</b></small>` }, ...found] : []; });
    return has(x) ? [{ closed: `${h}${nameB} · כל השבוע`, items: x }] : [];
  };
  const parts = [];
  const torahA = torahOf(A, day);
  if (torahA.some(x => x.r)) { parts.push({ h: `${TORAH}${nameA}`, items: torahA }); }
  if (day === 'thu_night') { return parts; }

  if (day === 'fri') {
    // (the kavanot of each day's pesukim belong to that day; the second parsha is read here through)
    parts.push({ h: `${TORAH}${nameB}`, items: ['sun', 'mon', 'tue', 'wed', 'thu', 'thu_night', 'fri'].flatMap(d => torahOf(B, d).filter(x => !plain(x))) });
    parts.push(...haftarahOf(read, table).parts);
    for (const h of [MISHNAH, GEMARA, ZOHAR, HALACHAH]) { parts.push(...own(h), ...sameDay(h)); }
    parts.push(...own(MUSSAR), ...week(MUSSAR, [...SHORT, 'fri']));
    return parts;
  }

  const neviim = neviimOf(read, day, table, ` · פרשת ${read}`);
  parts.push(...neviim);
  // (the other parsha's, not to be lost)
  const rest = read === A ? B : A;
  const restNeviim = items(rest, day, NEVIIM);
  if (has(restNeviim) && !neviim.some(p => refsOf(p.items) === refsOf(restNeviim))) { parts.push({ closed: `${NEVIIM} · פרשת ${rest}`, items: restNeviim }); }
  // (Mishlei goes on from day to day, Tehillim from week to week)
  const byDay = items(B, 'sun', KESUVIM).some(x => /^Proverbs /.test(x.r || ''));
  parts.push(...own(KESUVIM), ...(!byDay ? sameDay(KESUVIM) : day === 'thu' ? week(KESUVIM, SHORT) : []));
  parts.push(...own(MISHNAH), ...sameDay(MISHNAH));
  for (const h of [GEMARA, ZOHAR, HALACHAH]) { parts.push(...own(h), ...(day === 'thu' ? week(h, SHORT) : [])); }
  parts.push(...own(MUSSAR));
  return parts;
}
