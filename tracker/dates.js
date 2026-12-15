// The tracker's days: kept as "2026-12-15", goals by the Hebrew or the English date, and the days
// without reminders (Shabbos and Yom Tov). Pure JavaScript, offline (@hebcal/core).
import { HDate, HebrewCalendar, flags } from '@hebcal/core';
import { heNum } from './structure';

const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = fromIso(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
export const daysBetween = (a, b) => {
  const x = fromIso(a); const y = fromIso(b);
  return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
};
export const validIso = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && iso(fromIso(s)) === s;

export const MONTHS = [
  ['Tishrei', 'תשרי'], ['Cheshvan', 'חשון'], ['Kislev', 'כסלו'], ['Tevet', 'טבת'], ["Sh'vat", 'שבט'], ['Adar', 'אדר'],
  ['Adar I', 'אדר א׳'], ['Adar II', 'אדר ב׳'], ['Nisan', 'ניסן'], ['Iyyar', 'אייר'], ['Sivan', 'סיון'], ['Tamuz', 'תמוז'], ['Av', 'אב'], ['Elul', 'אלול'],
].map(([en, he]) => ({ en, he }));

/** Days people finish for */
export const EVENTS = {
  erev_rosh_hashana: { d: 29, m: 'Elul' },
  erev_pesach: { d: 14, m: 'Nisan' },
  shavuos: { d: 5, m: 'Sivan' },
  simchas_torah: { d: 22, m: 'Tishrei' },
};

/** A Hebrew date in a year (Adar of a plain year is Adar I in a leap year, as a yahrzeit commonly is) */
export function hebrewDateIn({ d, m }, year) {
  const leap = HDate.isLeapYear(year);
  const month = m.startsWith('Adar') ? (leap && m === 'Adar II' ? 13 : 12) : HDate.monthFromName(m);
  return new HDate(Math.min(d, HDate.daysInMonth(month, year)), month, year);
}

/** The first time a goal's day comes on or after `after` ({h: {d, m}} or {g: '2027-05-01'}) */
export function goalDay(when, after) {
  if (!when) { return null; }
  if (when.g) { return when.g; }
  const year = new HDate(fromIso(after)).getFullYear();
  for (const y of [year, year + 1]) {
    const day = iso(hebrewDateIn(when.h, y).greg());
    if (day >= after) { return day; }
  }
  return null;
}

const monthName = hd => {
  const m = hd.getMonth();
  const en = m === 12 ? (hd.isLeapYear() ? 'Adar I' : 'Adar') : m === 13 ? 'Adar II' : null;
  return MONTHS.find(x => (en ? x.en === en : HDate.monthFromName(x.en) === m && !x.en.startsWith('Adar')));
};
/** {en: "29 Elul 5787", he: "כט אלול תשפז"} */
export function hebrewDay(day) {
  const hd = new HDate(fromIso(day));
  const m = monthName(hd);
  return { en: `${hd.getDate()} ${m.en} ${hd.getFullYear()}`, he: `${heNum(hd.getDate())} ${m.he} ${heNum(hd.getFullYear() % 1000)}` };
}

/** A Hebrew date without its year ({d, m}): {en: "29 Elul", he: "כט אלול"} */
export const dayOfYear = h => {
  const m = MONTHS.find(x => x.en === h.m) || { en: h.m, he: h.m };
  return { en: `${h.d} ${m.en}`, he: `${heNum(h.d)} ${m.he}` };
};

const QUIET = new Map();
/** Shabbos or Yom Tov (not Chol HaMoed) */
export function isQuietDay(day, israel = false) {
  const key = `${day}|${israel}`;
  if (!QUIET.has(key)) {
    const d = fromIso(day);
    const yomTov = (HebrewCalendar.getHolidaysOnDate(new HDate(d), israel) || []).some(e => e.getFlags() & flags.CHAG);
    QUIET.set(key, d.getDay() === 6 || yomTov);
  }
  return QUIET.get(key);
}

// (without the phone's location: from 3 in the afternoon it may be Shabbos already in the winter; the
//  reminder of an erev Shabbos or erev Yom Tov that was to come later comes at 1 instead)
const EREV_LATEST = 15;
const EREV_AT = 13;
/** When a reminder for `day` at {h, m} comes: a Date, or null on a day without reminders */
export function reminderTime(day, { h, m }, israel = false) {
  if (isQuietDay(day, israel)) { return null; }
  const d = fromIso(day);
  const early = h >= EREV_LATEST && isQuietDay(addDays(day, 1), israel);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), early ? EREV_AT : h, early ? 0 : m);
}
