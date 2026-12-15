// The tracker's words: names of tracks, sefarim and meforashim, counts, and where a goal stands
import strings from '../LocalizedStrings';
import { bookOf, shortTitle, booksOfGroup, groupOfScope } from './structure';
import { TEXT, itemsOf, progress, pace } from './model';
import { scheduleOf } from './limud';
import { hebrewDay, fromIso } from './dates';

export const isHeb = () => strings.getLanguage() === 'he';
export const lang = o => (o ? (isHeb() ? o.he : o.en) || o.en : '');

/** Meforashim to choose from, by what is learned; any other is typed in */
export const MEFORASHIM = {
  bavli: [['Rashi', 'רש״י'], ['Tosafos', 'תוספות'], ['Rif', 'רי״ף'], ['Rosh', 'רא״ש'], ['Ran', 'ר״ן'], ['Rashba', 'רשב״א'], ['Ritva', 'ריטב״א'], ['Maharsha', 'מהרש״א']],
  mishnah: [['Bartenura', 'ברטנורא'], ['Tosafos Yom Tov', 'תוספות יום טוב'], ['Tiferes Yisrael', 'תפארת ישראל'], ['Kehati', 'קהתי']],
  tanakh: [['Rashi', 'רש״י'], ['Onkelos', 'אונקלוס'], ['Ramban', 'רמב״ן'], ['Ibn Ezra', 'אבן עזרא'], ['Sforno', 'ספורנו'], ['Ohr HaChaim', 'אור החיים'], ['Kli Yakar', 'כלי יקר'], ['Malbim', 'מלבי״ם'], ['Radak', 'רד״ק'], ['Metzudos', 'מצודות']],
  rambam: [['Raavad', 'ראב״ד'], ['Maggid Mishneh', 'מגיד משנה'], ['Kesef Mishneh', 'כסף משנה']],
  halacha: [['Mishnah Berurah', 'משנה ברורה'], ['Biur Halacha', 'ביאור הלכה'], ['Taz', 'ט״ז'], ['Shach', 'ש״ך'], ['Magen Avraham', 'מגן אברהם']],
  yerushalmi: [['Penei Moshe', 'פני משה'], ['Korban HaEidah', 'קרבן העדה']],
};
const KNOWN = new Map(Object.values(MEFORASHIM).flat());
export const mefareshName = en => (isHeb() && KNOWN.get(en)) || en;
/** The name a commentary is kept under, from either language's */
export const mefareshId = name => { for (const [en, he] of KNOWN) { if (name === he || name.toLowerCase() === en.toLowerCase()) { return en; } } return name; };
export const nameOfLayer = layer => (layer.id === TEXT ? strings.tracker.the_text : (isHeb() && layer.he) || mefareshName(layer.name));
export const layerName = (track, layer) => nameOfLayer(layer);
const letters = s => String(s || '').replace(/["'׳״”“]/g, '').trim();
/** A commentary of the library -> {name, he}: under the name it is offered by, when it is one of those */
export const layerFrom = ({ en, he }) => { for (const [known, heb] of KNOWN) { if (letters(heb) === letters(he) || known.toLowerCase() === en.toLowerCase()) { return { name: known }; } } return { name: en, he }; };
/** The shelf a sefer of a list is on: "Jewish Thought · Rishonim", "Gemara" */
export const shelfName = x => (x.b && bookOf(x.b) ? groupName(bookOf(x.b).group) : x.cat && x.cat.length ? x.cat.slice(-2).map(lang).join(' · ') : strings.tracker.no_shelf);

const id = key => strings.getString(key);
export const GROUP_IDS = { bavli: 'tracker.group_bavli', mishnah: 'tracker.group_mishnah', tanakh: 'tracker.group_tanakh', rambam: 'tracker.group_rambam',
  halacha: 'tracker.group_halacha', yerushalmi: 'tracker.group_yerushalmi' };
// (a unit: one, many, "By ...")
const UNIT_IDS = {
  perek: ['tracker.one_perek', 'tracker.many_perek', 'tracker.by_perek'],
  daf: ['tracker.one_daf', 'tracker.many_daf', 'tracker.by_daf'],
  amud: ['tracker.one_amud', 'tracker.many_amud', 'tracker.by_amud'],
  mishna: ['tracker.one_mishna', 'tracker.many_mishna', 'tracker.by_mishna'],
  siman: ['tracker.one_siman', 'tracker.many_siman', 'tracker.by_siman'],
  halacha: ['tracker.one_halacha', 'tracker.many_halacha', 'tracker.by_halacha'],
  book: ['tracker.one_book', 'tracker.many_book', 'tracker.by_book'],
  part: ['tracker.one_part', 'tracker.many_part'],
};
export const groupName = g => id(GROUP_IDS[g]);
export const byUnit = unit => id(UNIT_IDS[unit][2]);
/** "perakim": a unit's word for `n` of it */
export const unitWord = (unit, n = 2) => id(UNIT_IDS[unit][n === 1 ? 0 : 1]);

/** A name for a track that was not given one */
export function usualName(track) {
  if (track.kind === 'yomi') { return lang(scheduleOf(track.yomi)); }
  const books = track.scope;
  const only = track.layers[0] && track.layers[0].id !== TEXT ? `${track.layers.map(nameOfLayer).join(', ')} · ` : '';
  if (track.finished) { return strings.tracker.finished_list; }
  if (!books.length) { return strings.tracker.new_track; }
  if (books.length === 1) { const b = books[0].b && bookOf(books[0].b); return only + lang(b ? shortTitle(b) : { en: books[0].name, he: books[0].he }); }
  const group = groupOfScope(books);
  if (group) {
    const all = booksOfGroup(group);
    const section = bookOf(books[0].b).section;
    const same = books.every(s => bookOf(s.b).section === section) && books.length === all.filter(b => b.section === section).length;
    return only + (same && books.length < all.length ? sectionName(section) : groupName(group));
  }
  const shelf = shelfName(books[0]);
  return only + (books.every(x => x.cat || x.b) && books.every(x => shelfName(x) === shelf) ? shelf : strings.tracker.my_sefarim);
}
export const trackName = track => track.name || usualName(track);

const SECTIONS = {
  Torah: 'תורה', Prophets: 'נביאים', Writings: 'כתובים',
  'Seder Zeraim': 'סדר זרעים', 'Seder Moed': 'סדר מועד', 'Seder Nashim': 'סדר נשים', 'Seder Nezikin': 'סדר נזיקין', 'Seder Kodashim': 'סדר קדשים', 'Seder Tahorot': 'סדר טהרות', 'Seder Taharot': 'סדר טהרות',
  Introduction: 'הקדמה', 'Sefer Madda': 'ספר מדע', 'Sefer Ahavah': 'ספר אהבה', 'Sefer Zemanim': 'ספר זמנים', 'Sefer Nashim': 'ספר נשים', 'Sefer Kedushah': 'ספר קדושה', 'Sefer Haflaah': 'ספר הפלאה', 'Sefer Zeraim': 'ספר זרעים',
  'Sefer Avodah': 'ספר עבודה', 'Sefer Korbanot': 'ספר קרבנות', 'Sefer Taharah': 'ספר טהרה', 'Sefer Nezikim': 'ספר נזיקין', 'Sefer Kinyan': 'ספר קניין', 'Sefer Mishpatim': 'ספר משפטים', 'Sefer Shoftim': 'ספר שופטים',
};
export const sectionName = s => (isHeb() && SECTIONS[s]) || s || '';
export const _SECTIONS = SECTIONS;

const num = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
const unitOf = track => (groupOfScope(track.scope) ? track.unit : itemsOf(track).every(i => i.unit === 'book') ? 'book' : 'part');
/** "119 of 321 perakim · 922 of 2,696 dapim" */
export function countText(track, p = progress(track), unitsOnly = false) {
  const line = (done, total, unit) => strings.formatString(strings.tracker.done_of, { done: num(done), total: num(total), units: unitWord(unit, total) });
  if (unitsOnly) { return `${num(p.total)} ${unitWord(unitOf(track), p.total)}`; }
  const parts = [line(p.done, p.total, unitOf(track))];
  if (p.measure) { parts.push(line(Math.round(p.weightDone), Math.round(p.weight), p.measure)); }
  return parts.join(' · ');
}

const DATE = { en: 'en-US', he: 'he-IL' };
export const englishDay = day => fromIso(day).toLocaleDateString(isHeb() ? DATE.he : DATE.en, { day: 'numeric', month: 'short', year: 'numeric' });
export const dayText = day => `${lang(hebrewDay(day))} (${englishDay(day)})`;

/** ["By 29 Elul 5787 (Oct 1, 2027)", "2.8 mishnayos a day", "12 ahead"]; [] without a goal */
export function goalText(track, today) {
  const g = pace(track, today);
  if (!g || !progress(track).left) { return []; }
  const unit = g.measure || unitOf(track);
  const out = [strings.formatString(g.estimated ? strings.tracker.goal_at_this_pace : strings.tracker.goal_by, { date: dayText(g.end) })];
  if (g.late) { out.push(strings.tracker.goal_passed); return out; }
  out.push(g.perDay >= 0.2 ? strings.formatString(strings.tracker.a_day, { n: num(g.perDay), units: unitWord(unit, g.perDay) })
    : strings.formatString(strings.tracker.a_week, { n: num(Math.max(0.1, g.perDay * 7)), units: unitWord(unit, 2) }));
  const off = Math.abs(g.ahead);
  if (off >= 1) { out.push(strings.formatString(g.ahead > 0 ? strings.tracker.ahead : strings.tracker.behind, { n: num(Math.round(off)), units: unitWord(unit, Math.round(off)) })); }
  else { out.push(strings.tracker.on_time); }
  return out;
}

/** An item's name by itself ("Beitzah, Perek 2"), and short for a small box ("2", "2a", "ב.") */
export const itemName = i => (lang(i) === lang(i.title) ? lang(i.title) : `${lang(i.title)}, ${lang(i)}`);
export const shortItem = i => (isHeb() ? i.he.replace(/^(דף|פרק|סימן) /, '').replace(/ ע״א$/, '.').replace(/ ע״ב$/, ':') : i.en.replace(/^(Daf|Perek|Chapter|Siman) /, ''));
