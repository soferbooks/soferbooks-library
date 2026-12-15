// What a limud yomi has on a day, from the app's calendars (sefaria.js getCalendars, all offline). The
// calendar file covers about a year; Daf Yomi is known for any day (@hebcal/core).
import { DafYomi } from '@hebcal/core';
import Sefaria from '../sefaria';
import { isDiaspora } from '../learningSchedules/calendarLocation';
import { fromIso } from './dates';
import { booksOfGroup, heNum, shortTitle, SHEKALIM } from './structure';

/** The schedules that can be followed, in order; `weekly`: one for the week */
export const SCHEDULES = [
  { en: 'Daf Yomi', he: 'דף יומי' }, { en: 'Daily Mishnah', he: 'משנה יומית' }, { en: 'Daily Rambam', he: 'הרמב"ם היומי' },
  { en: 'Daily Rambam (3 Chapters)', he: 'הרמב"ם היומי (3 פרקים)' }, { en: 'Mishnah Berurah Yomi', he: 'משנה ברורה יומי' },
  { en: 'Halakhah Yomit', he: 'הלכה יומית' }, { en: 'Arukh HaShulchan Yomi', he: 'ערוך השולחן היומי' },
  { en: 'Chok LeYisrael', he: 'חק לישראל' }, { en: 'Yerushalmi Yomi', he: 'ירושלמי יומי' }, { en: '929', he: '929' },
  { en: 'Tanakh Yomi', he: 'תנ״ך יומי' }, { en: 'Tanya Yomi', he: 'תניא יומי' },
  { en: 'Tehillim (Monthly)', he: 'תהלים לפי ימי החודש' }, { en: 'Tehillim (Weekly)', he: 'תהלים לפי ימי השבוע' },
  { en: 'Shnayim Mikra', he: 'שניים מקרא ואחד תרגום', weekly: true }, { en: 'Parashat Hashavua', he: 'פרשת השבוע', weekly: true },
  { en: 'Daf a Week', he: 'דף השבוע', weekly: true },
];
export const scheduleOf = en => SCHEDULES.find(s => s.en === en) || { en, he: en };

let prefs = { custom: 'ashkenazi', location: undefined };
let cache = new Map();
let days = new Map();
/** The calendar's settings (minhag; Israel or not), as Settings has them */
export function setCalendarPrefs(custom, location) {
  if (custom === prefs.custom && location === prefs.location) { return; }
  prefs = { custom, location };
  cache = new Map();
  days = new Map();
}
export const inIsrael = () => !isDiaspora(prefs.location);

// (hebcal's names of the masechtos that the app's library spells otherwise)
const DAF_NAMES = { Berachot: 'Berakhot', 'Rosh Hashana': 'Rosh Hashanah', 'Baba Kamma': 'Bava Kamma', 'Baba Metzia': 'Bava Metzia',
  'Baba Batra': 'Bava Batra', Gitin: 'Gittin', Bechorot: 'Bekhorot', Arachin: 'Arakhin' };
export function dafYomi(day) {
  const d = new DafYomi(fromIso(day));
  const name = DAF_NAMES[d.getName()] || d.getName();
  const n = d.getBlatt();
  if (name === 'Shekalim') { return { en: `Shekalim ${n}`, he: `שקלים ${heNum(n)}`, refs: [], item: `${SHEKALIM}|d${n}` }; }
  const b = booksOfGroup('bavli').find(x => x.title === name);
  if (!b) { return { en: `${name} ${n}`, he: `${name} ${n}`, refs: [] }; }      // (Kinnim and Middos: mishnayos)
  const t = shortTitle(b);
  const last = b.c.length;      // (a masechta that ends on the first amud)
  return { en: `${t.en} ${n}`, he: `${t.he} ${heNum(n)}`, refs: [(n * 2) <= last && b.c[n * 2 - 1] ? `${name} ${n}a-${n}b` : `${name} ${n}a`] };
}

/** {en, he, refs, item?, calendarItem?}: what `schedule` has on `day`; null when the calendar does not say */
export function limudOn(schedule, day) {
  const key = `${schedule}|${day}`;
  if (cache.has(key)) { return cache.get(key); }
  let found = null;
  if (Sefaria.calendar) {
    if (!days.has(day)) { days.set(day, Sefaria.getCalendars(prefs.custom, isDiaspora(prefs.location), fromIso(day))); }
    const it = days.get(day).find(c => c.title.en === schedule);
    if (it) {
      const subs = it.summary || { en: (it.subs || []).map(s => s.en).join(', '), he: (it.subs || []).map(s => s.he).join(', ') };
      found = { ...subs, refs: it.refs || [], calendarItem: it };
    }
  }
  if (schedule === 'Daf Yomi') {
    const daf = dafYomi(day);
    if (!found || daf.item) { found = { ...found, ...daf }; }
  }
  if (Sefaria.calendar) { cache.set(key, found); }
  return found;
}
