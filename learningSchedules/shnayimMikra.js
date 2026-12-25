/**
 * Shnayim Mikra (owner, 2026-12-25: "should have the pasuk twice and onkelos once from opening the first time.
 * It should have Aliyah's on top like chok"): one aliyah on a page, each pasuk twice and then its Onkelos, with
 * the parsha's seven aliyot on top to open another. The day's aliyah opens: Sunday the first ... Shabbat the
 * seventh.
 *
 * The page is the reader's sheet mode, as Chok LeYisrael's (ReaderApp.loadShnayimPage); its tab's ref is
 * "Sheet shnayim:<parsha>|<aliyah>", two parshiot read together "ויקהל+פקודי|3". The aliyot are Hebcal's
 * (data/aliyot.json, made by tools/buildAliyot.mjs), so they are known without the internet.
 */
import { PARSHIOT_EN, PARSHIOT_HE, weekParshiot } from './chokDay';
import { segmentsOf, segmentRefOf } from './chokSheet';
import { aliyahNames } from '../reader/aliyot';
import { stripTrailingBreaks } from '../reader/trailingBreaks';
import ALIYOT from './data/aliyot.json';

export const SHNAYIM_TITLE = { en: 'Shnayim Mikra', he: 'שניים מקרא ואחד תרגום' };
export const SHNAYIM_REF_PREFIX = 'Sheet shnayim:';
export const isShnayimRef = ref => typeof ref === 'string' && ref.startsWith(SHNAYIM_REF_PREFIX);
export const shnayimRef = (parshiotHe, aliyah) => `${SHNAYIM_REF_PREFIX}${[].concat(parshiotHe).join('+')}|${aliyah}`;

const NAMES_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי'];
const placesKey = places => places.join('+');

/** {places (in PARSHIOT_HE), parshiotHe, aliyah (1-7), range ("Genesis 47:28-48:9")}, or null */
export const parseShnayimRef = ref => {
  const m = isShnayimRef(ref) ? /^(.+)\|([1-7])$/.exec(ref.slice(SHNAYIM_REF_PREFIX.length)) : null;
  if (!m) { return null; }
  const parshiotHe = m[1].split('+');
  const places = parshiotHe.map(p => PARSHIOT_HE.indexOf(p));
  const aliyah = Number(m[2]);
  const ranges = ALIYOT[placesKey(places)];
  return ranges ? { places, parshiotHe, aliyah, range: ranges[aliyah - 1] } : null;
};

/** The item for the home page and the schedules page (Sefaria's calendar item shape) */
export function shnayimCalendarItem(date = new Date(), { israel = false } = {}) {
  const week = weekParshiot(date, israel);
  if (!week.length) { return null; }
  const aliyah = date.getDay() + 1;
  const ref = shnayimRef(week.map(p => p.he), aliyah);
  if (!parseShnayimRef(ref)) { return null; }
  const summary = {
    en: `${week.map(p => p.en).join('-')}, ${aliyahNames()[aliyah - 1].en}`,
    he: `${week.map(p => p.he).join('-')}, ${NAMES_HE[aliyah - 1]}`,
  };
  return { title: SHNAYIM_TITLE, category: 'Tanakh', order: 1.5, refs: [ref], subs: [summary], summary, shnayim: true };
}

/** The page's title and the tab's label */
export function shnayimTitles(ref) {
  const at = parseShnayimRef(ref);
  if (!at) { return { he: SHNAYIM_TITLE.he, en: SHNAYIM_TITLE.en, tabHe: SHNAYIM_TITLE.he, tabEn: SHNAYIM_TITLE.en }; }
  const he = `${SHNAYIM_TITLE.he} · פרשת ${at.parshiotHe.join('-')}, ${NAMES_HE[at.aliyah - 1]}`;
  const en = `${SHNAYIM_TITLE.en} · ${at.places.map(i => PARSHIOT_EN[i]).join('-')}, ${aliyahNames()[at.aliyah - 1].en}`;
  return { he, en, tabHe: he, tabEn: en };
}

/** The aliyot of a parsha, as the page's row of buttons: [{key, he, en, ref, active}] */
export const aliyahButtons = (parshiotHe, aliyah = null) => NAMES_HE.map((he, i) => ({
  key: String(i + 1), he, en: aliyahNames()[i].en, ref: shnayimRef(parshiotHe, i + 1), active: i + 1 === aliyah,
}));

/** The page's buttons and arrows: {days, nav: {prev, next, today}, following (the aliyah after this one)} */
export function shnayimNav(ref, now = new Date(), { israel = false } = {}) {
  const at = parseShnayimRef(ref);
  if (!at) { return { days: [], nav: null, following: null }; }
  const week = i => (PARSHIOT_HE[i] ? shnayimRef(PARSHIOT_HE[i], at.aliyah) : null);
  const item = shnayimCalendarItem(now, { israel });
  const days = aliyahButtons(at.parshiotHe, at.aliyah);
  return {
    days,
    nav: {
      prev: week(at.places[0] - 1),
      next: week(at.places[at.places.length - 1] + 1),
      today: item && item.refs[0] !== ref ? item.refs[0] : null,
    },
    following: days[at.aliyah] || null,
  };
}

/** Every parsha with its aliyot, for the contents page (two that may be read together also as one) */
export const shnayimContents = ref => {
  const at = parseShnayimRef(ref);
  const here = at ? placesKey(at.places) : null;
  return Object.keys(ALIYOT)
    .map(key => ({ key, places: key.split('+').map(Number) }))
    .sort((a, b) => (a.places[a.places.length - 1] - b.places[b.places.length - 1]) || (a.places.length - b.places.length))
    .map(({ key, places }) => {
      const names = places.map(i => PARSHIOT_HE[i]);
      return { key, he: names.join('-'), current: key === here, days: aliyahButtons(names, key === here ? at.aliyah : null) };
    });
};

/**
 * The aliyah as the reader's sheet rows: each pasuk, the pasuk again (`again`: no number of its own, and no
 * translation a second time) with its Onkelos under it (`targum`: the link InlineCommentary shows). null when
 * the Chumash cannot be read.
 */
export async function shnayimRows(ref, { loadSection, titleOf }) {
  const at = parseShnayimRef(ref);
  if (!at) { return null; }
  const segments = await segmentsOf(at.range, loadSection);
  const title = titleOf(at.range);
  const rows = segments.flatMap(s => {
    const sourceRef = segmentRefOf(s.sectionRef, s.segmentNumber, title);
    const row = { type: 'ref', sourceRef, sourceHeRef: '', he: stripTrailingBreaks(s.he), text: s.text,
      sectionRef: s.sectionRef, segmentIndex: s.index, segmentNumber: s.segmentNumber };
    return [row, { ...row, text: '', again: true,
      targum: [{ sourceRef: `Onkelos ${sourceRef}`, collectiveTitle: 'Onkelos', category: 'Targum' }] }];
  });
  return rows.length ? rows : null;
}
