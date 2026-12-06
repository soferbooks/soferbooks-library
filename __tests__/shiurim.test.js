/**
 * Shiurim (owner, 2026-12-04): Torah measures in modern units by the poskim, found in the passage on
 * screen, from a word looked up in the dictionary, on the converter page and from Search. shiurim/shiurim.js.
 */
import { findMeasures, sizeOf, opinionRows, parseMeasureQuery, modern, inOtherUnits, unitLabel, fmtAmount } from '../shiurim/shiurim';

const ids = text => findMeasures(text).map(m => [m.id, m.amount]);

describe('the figures, by the sefarim', () => {
  test("an amah: R' Chaim Naeh 48 cm, Chazon Ish 58 cm (Kuntres HaShiurim), R' Moshe 21¼ inches, strict 23 (Igros Moshe OC 1:136)", () => {
    expect(sizeOf('amah', 1, 'naeh').v).toBeCloseTo(48);
    expect(sizeOf('amah', 1, 'chazon_ish').v).toBeCloseTo(58);
    expect(sizeOf('amah', 1, 'feinstein').v).toBeCloseTo(21.25 * 2.54);
    expect(sizeOf('amah', 1, 'feinstein').strict).toBeCloseTo(23 * 2.54);
    expect(sizeOf('tefach', 1, 'naeh').v).toBeCloseTo(8);
    expect(sizeOf('etzba', 1, 'naeh').v).toBeCloseTo(2);
    expect(sizeOf('mil', 1, 'naeh').v).toBeCloseTo(96000);
  });
  test("a revi'is: R' Chaim Naeh 86.4 ml, Chazon Ish 150 ml, R' Moshe 3.3 fl oz (4.42 strict)", () => {
    expect(sizeOf('reviis', 1, 'naeh').v).toBeCloseTo(86.4);
    expect(sizeOf('reviis', 1, 'chazon_ish').v).toBeCloseTo(150);
    expect(sizeOf('reviis', 1, 'feinstein').v / 29.5735).toBeCloseTo(3.3);
    expect(sizeOf('reviis', 1, 'feinstein').strict / 29.5735).toBeCloseTo(4.42);
    expect(sizeOf('beitzah', 1, 'naeh').v).toBeCloseTo(57.6);
    expect(sizeOf('kezayis', 1, 'naeh').v).toBeCloseTo(28.8);
    expect(sizeOf('log', 1, 'naeh').v).toBeCloseTo(345.6);
  });
  test('a dinar: 96 of the Rambam\'s barley grains, 20 to a gram (Chazon Ish)', () => {
    expect(sizeOf('dinar').v).toBeCloseTo(4.8);
    expect(sizeOf('perutah').v).toBeCloseTo(0.025);
  });
  test('modern units: metric and imperial', () => {
    expect(modern('length', 960)).toEqual(['9.6 m', '31.5 ft']);
    expect(modern('volume', 86.4)).toEqual(['86.4 ml', '2.92 fl oz']);
    expect(modern('time', 22.5)).toEqual(['22 min 30 sec']);
  });
  test("the reader's own opinion first; every opinion listed", () => {
    const rows = opinionRows('amah', 20, 'chazon_ish');
    expect(rows.map(r => r.id)).toEqual(['chazon_ish', 'naeh', 'feinstein']);
    expect(rows[1].text).toBe('9.6 m · 31.5 ft');
    expect(rows.find(r => r.id === 'feinstein').strict).toBeTruthy();
    // (R' Moshe always after R' Chaim Naeh - owner, 2026-12-06)
    expect(opinionRows('amah', 1, 'naeh').map(r => r.id)).toEqual(['naeh', 'feinstein', 'chazon_ish']);
    expect(opinionRows('amah', 1, 'feinstein').map(r => r.id)).toEqual(['feinstein', 'naeh', 'chazon_ish']);
  });
  test('in the other units of its kind', () => {
    const other = Object.fromEntries(inOtherUnits('amah', 1).map(o => [o.id, o.amount]));
    expect(other.tefach).toBeCloseTo(6);
    expect(other.etzba).toBeCloseTo(24);
    expect(other.mil).toBeCloseTo(1 / 2000);
    expect(unitLabel('amah', 4)).toBe('4 amos');
    expect(fmtAmount(2.5)).toBe('2½');
    expect(fmtAmount(1 / 8000)).toBe('0.00013');            // an amah in parsaos: not 0
    expect(fmtAmount(1 / 1000)).toBe('0.001');
    expect(fmtAmount(12000)).toBe('12,000');
  });
});

describe('the measures in a passage', () => {
  test('Mishnah Eruvin 1:1: twenty amos and ten amos', () => {
    const he = 'מָבוֹי שֶׁהוּא גָבוֹהַ לְמַעְלָה מֵעֶשְׂרִים אַמָּה, יְמַעֵט. רַבִּי יְהוּדָה אוֹמֵר, אֵינוֹ צָרִיךְ. וְהָרָחָב מֵעֶשֶׂר אַמּוֹת, יְמַעֵט';
    expect(ids(he)).toEqual([['amah', 20], ['amah', 10]]);
  });
  test('numbers of every kind: compound, hundreds, letters, a half, a dual', () => {
    expect(ids('ארך היריעה האחת שמנה ועשרים באמה')).toEqual([['amah', 28]]);
    expect(ids('ועשית חצר המשכן ... מאה באמה ארך')).toEqual([['amah', 100]]);
    expect(ids('ארון עצי שטים אמתים וחצי ארכו ואמה וחצי רחבו')).toEqual([['amah', 2.5], ['amah', 1.5]]);
    expect(ids('צריך שיהא ברחבו ד\' טפחים')).toEqual([['tefach', 4]]);
    expect(ids('עד שלש מאות אמה')).toEqual([['amah', 300]]);
    expect(ids('גבוה עשרה טפחים ורחב ארבעה')).toEqual([['tefach', 10]]);
    expect(ids('נוטלים מחצי לוג')).toEqual([['log', 0.5]]);
  });
  test('measures without a number: kezayis, revi\'is, tefach', () => {
    expect(ids('אכל כזית מצה')).toEqual([['kezayis', 1]]);
    expect(ids('שתה רביעית יין')).toEqual([['reviis', 1]]);
    expect(ids('טפח על טפח')).toEqual([['tefach', 1]]);
    expect(ids('אמה על אמה')).toEqual([['amah', 1]]);
  });
  test('words with another meaning are passed over', () => {
    expect(ids('ומגדנת נתן לאחיה ולאמה')).toEqual([]);              // her mother
    expect(ids('וכי ימכר איש את בתו לאמה')).toEqual([]);            // a maidservant
    expect(ids('ממנה יהיו')).toEqual([]);                           // from it
    expect(ids('שמנה מאות שנה')).toEqual([]);                       // eight hundred
    expect(ids('מפרסת פרסה')).toEqual([]);                          // a hoof
    expect(ids('ויך את הסלע')).toEqual([]);                          // the rock
    expect(ids('ותופס אצבע אמצעית')).toEqual([]);                    // a finger
    expect(ids('ביום רביעית השבוע')).toEqual([]);                    // a fourth of
    expect(ids('ואכלתי בטרם אמות')).toEqual([]);                     // I shall die
    expect(ids('ושמעה קול אלה')).toEqual([]);                        // and heard
    expect(ids('אין מולגין את הגדי')).toEqual([]);                   // scalding
  });
  test('the issaron and the hin, and a part of the hin', () => {
    expect(ids('ושני עשרנים סלת ... ויין רביעית ההין')).toEqual([['issaron', 2], ['hin', 0.25]]);
  });
  test('times: hiluch mil, k\'dei achilas pras', () => {
    expect(ids('בכדי אכילת פרס')).toEqual([['achilas_pras', 1]]);
    expect(ids('כשיעור הילוך ארבעה מילין')).toEqual([['mil', 4]]);
    expect(opinionRows('hiluch_mil', 1).map(r => r.text)).toEqual(['18 min', '22 min 30 sec', '24 min']);
  });
});

describe('a measure typed in Search', () => {
  test('English and Hebrew; the whole query only', () => {
    expect(parseMeasureQuery('4 amos')).toEqual({ id: 'amah', amount: 4 });
    expect(parseMeasureQuery("revi'is")).toEqual({ id: 'reviis', amount: 1 });
    expect(parseMeasureQuery('Kezayis')).toEqual({ id: 'kezayis', amount: 1 });
    expect(parseMeasureQuery('10 tefachim')).toEqual({ id: 'tefach', amount: 10 });
    expect(parseMeasureQuery('ד\' אמות')).toEqual({ id: 'amah', amount: 4 });
    expect(parseMeasureQuery('כזית')).toEqual({ id: 'kezayis', amount: 1 });
    expect(parseMeasureQuery('2.5 cubits')).toEqual({ id: 'amah', amount: 2.5 });
    expect(parseMeasureQuery('the amah of the mishkan')).toBeNull();
    expect(parseMeasureQuery('Genesis 1')).toBeNull();
    expect(parseMeasureQuery('ארבע אמות של הלכה')).toBeNull();
  });
});

describe('what Torah Units Converter has, but its Rambam opinion (owner, 2026-12-06)', () => {
  const { UNITS, MODERN, convertAll, unitsOfKind, KINDS } = require('../shiurim/shiurim');
  const { NOTES } = require('../shiurim/notes');
  test("area: a beis se'ah 50 by 50 amos (Eruvin 23b) - 576 m² by R' Chaim Naeh, 841 by the Chazon Ish", () => {
    expect(KINDS).toEqual(['length', 'area', 'volume', 'weight', 'time']);
    expect(sizeOf('beis_seah', 1, 'naeh').v / 1e4).toBeCloseTo(576);
    expect(sizeOf('beis_seah', 1, 'chazon_ish').v / 1e4).toBeCloseTo(841);
    expect(sizeOf('beis_sasayim', 1, 'naeh').v).toBeCloseTo(2 * sizeOf('beis_seah', 1, 'naeh').v);
    expect(modern('area', 576e4)).toEqual(['576 m²', '6200 ft²']);
  });
  test('a modern unit in Torah measures, by the opinion: a meter is 2.08 amos by R\' Chaim Naeh, 1.72 by the Chazon Ish', () => {
    const amos = op => convertAll('m', 1, op).torah.find(t => t.id === 'amah').amount;
    expect(amos('naeh')).toBeCloseTo(100 / 48);
    expect(amos('chazon_ish')).toBeCloseTo(100 / 58);
    expect(convertAll('amah', 1, 'naeh').modern.find(t => t.id === 'in').amount).toBeCloseTo(48 / 2.54);
    expect(convertAll('l', 1, 'naeh').torah.find(t => t.id === 'reviis').amount).toBeCloseTo(1000 / 86.4);
    expect(convertAll('g', 1).torah.find(t => t.id === 'perutah').amount).toBeCloseTo(40);
    expect(convertAll('hiluch_mil', 1)).toEqual({ torah: [], modern: [] });
  });
  test('the measures, by their sources', () => {
    const r = (a, b) => UNITS[a].size / UNITS[b].size;
    expect(r('seah_yerushalmi', 'beitzah')).toBeCloseTo(172.8);          // Eruvin 83a
    expect(r('seah_tzippori', 'beitzah')).toBeCloseTo(207.36);
    expect(r('isar', 'perutah')).toBe(8);                                 // Kiddushin 12a
    expect(r('mesimas', 'kontrank')).toBe(2);
    expect(r('kontrank', 'perutah')).toBe(2);
    expect(r('pundyon', 'isar')).toBe(2);
    expect(r('maah', 'pundyon')).toBe(2);
    expect(r('sela', 'gerah')).toBeCloseTo(20);                           // Shemos 30:13
    expect(r('kikar_kodesh', 'sela')).toBe(3000);                         // Shemos 38:25-26
    expect(r('maneh_kodesh', 'maneh')).toBe(2);                           // Bechoros 5a
    expect(r('derech_yom', 'parsah')).toBe(5);
    expect(r('beis_kor', 'beis_seah')).toBe(30);
    expect(r('kor', 'lesech')).toBe(2);
    expect(r('log', 'mesurah')).toBe(36);
    expect(r('log', 'kortov')).toBe(64);
  });
  test('every Torah measure has a note, in English and Hebrew; the units smallest first', () => {
    for (const id of Object.keys(UNITS)) {
      expect([id, !!(NOTES[id] && NOTES[id].en && NOTES[id].he)]).toEqual([id, true]);
    }
    const sizes = unitsOfKind('volume').map(id => UNITS[id].size);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(Object.values(MODERN).every(m => m.per > 0 && m.en && m.he)).toBe(true);
  });
  test('new measures found in a text, and typed in Search', () => {
    expect(ids('קרפף יותר מבית סאתים')).toEqual([['beis_sasayim', 1]]);
    expect(ids('נגע כגריס')).toEqual([['gris', 1]]);
    expect(ids('שני פונדיונים')).toEqual([['pundyon', 2]]);
    expect(ids('ככר לחם')).toEqual([]);
    expect(parseMeasureQuery("beis se'ah")).toEqual({ id: 'beis_seah', amount: 1 });
    expect(parseMeasureQuery('3 isarim')).toEqual({ id: 'isar', amount: 3 });
  });
});

test('a small figure written out; one modern unit by its singular name', () => {
  const { plainNumber, modernOne } = require('../shiurim/shiurim');
  expect(fmtAmount(3.9e-7)).toBe('0.00000039');
  expect(plainNumber(1.234e-8, 6)).toBe('0.00000001234');
  expect(['m2', 'ft', 'in', 'floz', 'ml'].map(id => modernOne(id))).toEqual(['square meter', 'foot', 'inch', 'fluid ounce (US)', 'milliliter (cc)']);
});
