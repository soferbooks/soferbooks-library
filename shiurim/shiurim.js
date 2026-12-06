'use strict';
/**
 * Shiurim: Torah measures in modern units, by the opinion of the poskim (owner, 2026-12-04: "a spot on the
 * app that will auto convert shiurim for u to modern ones"). Three ways in, one set of figures here:
 * the measures found in the passage on screen (connections panel, "Measurements"), a measure word
 * looked up in the dictionary, the converter page (shiurim/ShiurimPage.js) and a
 * query typed in Search.
 *
 * The figures. The units' relations (6 tefachim to the amah, 2000 amos to the mil, 1.5 beitzim to the
 * revi'is ...) follow TorahCalc's unit tables (github.com/torahcalc/torahcalc, src/lib/js/unitconverter.js,
 * GPL-3.0 like this app). Each opinion's base size was checked against the sefarim themselves, and
 * TorahCalc's were not taken where they differ (its "R' Chaim Naeh" volume makes a revi'is 81 ml, the
 * size of a kezayis of 27 ml times three; his revi'is is 86.4 ml):
 *  - R' Chaim Naeh (Shiurei Torah): an etzba 2 cm, so the amah 48 cm; a beitzah 57.6 ml, the revi'is 86.4 ml.
 *  - Chazon Ish (Kuntres HaShiurim, Chazon Ish OC 39:9): "the amah 58 cm", the etzba about 2.5 cm; the
 *    measures of eggs doubled (the Noda BiYehuda's), a beitzah 100 ml, the revi'is 150 ml.
 *  - R' Moshe Feinstein (Igros Moshe OC 1:136): an amah of 21¼ inches, "and one may be strict to 23";
 *    the revi'is is the water of three of our eggs (the Chasam Sofer); the 3.3 and 4.42 fluid ounces
 *    said in his name.
 *  - Weights and coins: the Rambam's barley grains (a dinar 96, a perutah half a grain), at the Chazon
 *    Ish's "20 grains are a gram" (Kuntres HaShiurim 39:9).
 *  - Times: each its own poskim (the hiluch mil 18, 22.5 or 24 minutes; k'dei achilas pras 3 to 9).
 * Nothing here decides the halacha: every opinion is shown, the reader's own first (Settings).
 */

export const OPINIONS = [
  { id: 'naeh', en: "R' Chaim Naeh", he: "ר' חיים נאה" },
  { id: 'feinstein', en: "R' Moshe Feinstein", he: "ר' משה פיינשטיין" },
  { id: 'chazon_ish', en: 'Chazon Ish', he: 'חזון איש' },
];
export const DEFAULT_OPINION = 'naeh';

// the base of each kind under each opinion: the amah in cm, the beitzah in ml ("strict": the stringent
// figure the posek gives himself, shown beside it)
const AMAH_CM = { naeh: { v: 48 }, feinstein: { v: 21.25 * 2.54, strict: 23 * 2.54 }, chazon_ish: { v: 58 } };
const BEITZAH_ML = {
  naeh: { v: 57.6 },
  feinstein: { v: (3.3 * 29.5735) / 1.5, strict: (4.42 * 29.5735) / 1.5 },
  chazon_ish: { v: 100 },
};
const GRAM_PER_GRAIN = 1 / 20;
const FL_OZ_ML = 29.5735;

/**
 * The units. `kind`: length (in amos), volume (in beitzim), weight (in barley grains), time (in minutes,
 * with its own opinions). `he`/`en`: the singular; `words`: the Hebrew forms found in a text (with the
 * count a dual form carries); `needsNumber`: a word with another meaning too (אמה a maidservant, פרסה
 * a hoof, סלע a rock), counted only with a number beside it; `en_words`: the English spellings typed in Search.
 */
export const UNITS = {
  etzba:    { kind: 'length', size: 1 / 24, he: 'אצבע', en: 'etzba', plural: { he: 'אצבעות', en: "etzba'os" }, words: { 'אצבע': 1, 'אצבעות': 1 }, needsNumber: true, en_words: ['etzba', 'etzbaos', "etzba'os", 'etzbaot', 'finger', 'fingers', 'fingerbreadth', 'fingerbreadths'] },
  tefach:   { kind: 'length', size: 1 / 6, he: 'טפח', en: 'tefach', plural: { he: 'טפחים', en: 'tefachim' }, words: { 'טפח': 1, 'טפחים': 1, 'טפחיים': 2 }, en_words: ['tefach', 'tefachim', 'tefah', 'tefahim', 'handbreadth', 'handbreadths'] },
  zeret:    { kind: 'length', size: 1 / 2, he: 'זרת', en: 'zeres', plural: { he: 'זרתות', en: 'zaros' }, words: { 'זרת': 1, 'זרתות': 1 }, en_words: ['zeret', 'zeres', 'span', 'spans'] },
  amah:     { kind: 'length', size: 1, he: 'אמה', en: 'amah', plural: { he: 'אמות', en: 'amos' }, words: { 'אמה': 1, 'אמות': 1, 'אמתים': 2, 'באמה': 1 }, needsNumber: ['אמה', 'אמות'], en_words: ['amah', 'amos', 'amot', 'ama', 'cubit', 'cubits'] },
  kaneh:    { kind: 'length', size: 6, he: 'קנה', en: 'kaneh', plural: { he: 'קנים', en: 'kanim' }, words: { 'קנה': 1, 'קנים': 1 }, needsNumber: true, en_words: ['kaneh', 'kanim', 'reed', 'reeds'] },
  ris:      { kind: 'length', size: 2000 / 7.5, he: 'ריס', en: 'ris', plural: { he: 'ריסין', en: 'ris' }, words: { 'ריס': 1, 'ריסין': 1, 'ריסים': 1 }, needsNumber: true, en_words: ['ris'] },
  mil:      { kind: 'length', size: 2000, he: 'מיל', en: 'mil', plural: { he: 'מילין', en: 'milin' }, words: { 'מיל': 1, 'מילין': 1, 'מילים': 1 }, en_words: ['mil', 'milin', 'mile (torah)'] },
  parsah:   { kind: 'length', size: 8000, he: 'פרסה', en: 'parsah', plural: { he: 'פרסאות', en: "parsa'os" }, words: { 'פרסה': 1, 'פרסאות': 1, 'פרסי': 1 }, needsNumber: ['פרסה', 'פרסי'], en_words: ['parsah', 'parsa', 'parsaos', "parsa'os", 'parsaot'] },
  derech_yom: { kind: 'length', size: 40000, he: 'מהלך יום', en: "a day's walk", plural: { he: 'ימים', en: "days' walk" }, words: {}, phrases: { 'מהלך יום': 1, 'דרך יום': 1 }, en_words: ['derech yom', 'mahalach yom'] },
  amah_5:   { kind: 'length', size: 5 / 6, he: 'אמה בת חמשה', en: 'amah of five tefachim', plural: { he: 'אמות בנות חמשה', en: 'amos of five tefachim' }, words: {}, phrases: { 'אמה בת חמשה': 1, 'אמה בת חמשה טפחים': 1 }, en_words: ['short amah', 'amah of five tefachim'] },

  etzba_sq: { kind: 'area', size: 1 / 576, he: 'אצבע על אצבע', en: 'square etzba', plural: { he: 'אצבעות מרובעות', en: "square etzba'os" }, words: {}, en_words: ['square etzba', 'etzba merubaas'] },
  adashah:  { kind: 'area', size: 75000 / 48e7, he: 'כעדשה', en: 'adashah (lentil)', plural: { he: 'עדשות', en: "adashos" }, words: { 'כעדשה': 1 }, en_words: ['adashah', 'adasha', 'lentil', 'lentils'] },
  gris:     { kind: 'area', size: (75000 * 9) / 48e7, he: 'כגריס', en: 'gris', plural: { he: 'גריסין', en: 'grisin' }, words: { 'כגריס': 1, 'גריס': 1 }, needsNumber: ['גריס'], en_words: ['gris', 'bean'] },
  tefach_sq: { kind: 'area', size: 1 / 36, he: 'טפח על טפח', en: 'square tefach', plural: { he: 'טפחים מרובעים', en: 'square tefachim' }, words: {}, en_words: ['square tefach', 'tefach merubah'] },
  amah_sq:  { kind: 'area', size: 1, he: 'אמה על אמה', en: 'square amah', plural: { he: 'אמות מרובעות', en: 'square amos' }, words: {}, en_words: ['square amah', 'square amos', 'amah merubaas'] },
  beis_rova: { kind: 'area', size: 2500 / 24, he: 'בית רובע', en: 'beis rova', plural: { he: 'בית רובע', en: 'beis rova' }, words: {}, phrases: { 'בית רובע': 1, 'בית רבע': 1 }, en_words: ['beis rova', 'beit rova'] },
  beis_kav: { kind: 'area', size: 2500 / 6, he: 'בית קב', en: 'beis kav', plural: { he: 'בית קבין', en: 'beis kabin' }, words: {}, phrases: { 'בית קב': 1 }, en_words: ['beis kav', 'beit kav'] },
  beis_seah: { kind: 'area', size: 2500, he: 'בית סאה', en: "beis se'ah", plural: { he: 'בית סאין', en: "beis se'in" }, words: {}, phrases: { 'בית סאה': 1 }, en_words: ["beis se'ah", 'beis seah', 'beit seah', "beit se'ah"] },
  beis_sasayim: { kind: 'area', size: 5000, he: 'בית סאתים', en: "beis sasayim", plural: { he: 'בית סאתים', en: 'beis sasayim' }, words: {}, phrases: { 'בית סאתים': 1 }, en_words: ['beis sasayim', 'beit sasayim', 'beis seasayim'] },
  beis_lesech: { kind: 'area', size: 37500, he: 'בית לתך', en: 'beis lesech', plural: { he: 'בית לתך', en: 'beis lesech' }, words: {}, phrases: { 'בית לתך': 1 }, en_words: ['beis lesech', 'beit letech'] },
  beis_kor: { kind: 'area', size: 75000, he: 'בית כור', en: 'beis kor', plural: { he: 'בית כורין', en: 'beis korin' }, words: {}, phrases: { 'בית כור': 1 }, en_words: ['beis kor', 'beit kor'] },

  kezayis:  { kind: 'volume', size: 1 / 2, he: 'כזית', en: 'kezayis', plural: { he: 'כזיתים', en: 'kezeisim' }, words: { 'כזית': 1, 'כזיתים': 1, 'זית': 1, 'זיתים': 1 }, needsNumber: ['זית', 'זיתים'], note: 'kezayis', en_words: ['kezayis', 'kezayit', 'kezait', 'kzayis', 'kzayit', 'olive', 'olives', 'olive size'] },
  grogeres: { kind: 'volume', size: 1 / 3, he: 'כגרוגרת', en: 'grogeres', plural: { he: 'גרוגרות', en: 'grogros' }, words: { 'כגרוגרת': 1, 'גרוגרת': 1, 'גרוגרות': 1 }, needsNumber: ['גרוגרת', 'גרוגרות'], en_words: ['grogeres', 'grogeret', 'dried fig', 'fig'] },
  beitzah:  { kind: 'volume', size: 1, he: 'כביצה', en: 'kebeitzah', plural: { he: 'ביצים', en: 'beitzim' }, words: { 'כביצה': 1, 'ביצה': 1, 'ביצים': 1, 'כביצים': 1 }, needsNumber: ['ביצה', 'ביצים'], en_words: ['kebeitzah', 'kbeitzah', 'kebeitza', 'beitzah', 'beitzim', 'egg', 'eggs', 'egg size'] },
  reviis:   { kind: 'volume', size: 1.5, he: 'רביעית', en: "revi'is", plural: { he: 'רביעיות', en: "revi'iyos" }, words: { 'רביעית': 1, 'רביעיות': 1 }, en_words: ["revi'is", 'reviis', "revi'it", 'reviit', 'revi’is', 'reviit'] },
  log:      { kind: 'volume', size: 6, he: 'לוג', en: 'log', plural: { he: 'לוגין', en: 'lugin' }, words: { 'לוג': 1, 'לוגין': 1, 'לגין': 1, 'לג': 1 }, needsNumber: ['לג', 'לגין'], en_words: ['log', 'lugin'] },
  kav:      { kind: 'volume', size: 24, he: 'קב', en: 'kav', plural: { he: 'קבין', en: 'kabin' }, words: { 'קב': 1, 'קבין': 1, 'קביים': 2 }, en_words: ['kav', 'kab', 'kabin'] },
  seah:     { kind: 'volume', size: 144, he: 'סאה', en: "se'ah", plural: { he: 'סאין', en: "se'in" }, words: { 'סאה': 1, 'סאין': 1, 'סאתים': 2 }, en_words: ["se'ah", 'seah', 'seahs', "se'in", 'sein'] },
  issaron:  { kind: 'volume', size: 43.2, he: 'עשרון', en: 'issaron', plural: { he: 'עשרונים', en: 'esronim' }, words: { 'עשרון': 1, 'עשרן': 1, 'עשרונים': 1, 'עשרנים': 1 }, en_words: ['issaron', 'isaron', 'esronim', 'omer'] },
  hin:      { kind: 'volume', size: 72, he: 'הין', en: 'hin', plural: { he: 'הינים', en: 'hins' }, words: { 'הין': 1 }, en_words: ['hin'] },
  eifah:    { kind: 'volume', size: 432, he: 'איפה', en: 'eifah', plural: { he: 'איפות', en: 'eifos' }, words: { 'איפה': 1, 'איפות': 1 }, needsNumber: true, en_words: ['eifah', 'ephah', 'eipha'] },
  kor:      { kind: 'volume', size: 4320, he: 'כור', en: 'kor', plural: { he: 'כורין', en: 'korin' }, words: { 'כור': 1, 'כורין': 1, 'כורים': 1 }, needsNumber: true, en_words: ['kor', 'korin', 'chomer', 'homer'] },
  kortov:   { kind: 'volume', size: 6 / 64, he: 'קורטוב', en: 'kortov', plural: { he: 'קורטובים', en: 'kortov' }, words: { 'קורטוב': 1, 'קרטוב': 1 }, en_words: ['kortov', 'kurtov'] },
  mesurah:  { kind: 'volume', size: 6 / 36, he: 'משורה', en: 'mesurah', plural: { he: 'משורות', en: 'mesuros' }, words: { 'משורה': 1 }, needsNumber: true, en_words: ['mesurah', 'mesura'] },
  uchla:    { kind: 'volume', size: 24 / 20, he: 'עוכלא', en: 'uchla', plural: { he: 'עוכלי', en: 'uchla' }, words: { 'עוכלא': 1, 'עכלא': 1 }, en_words: ['uchla', 'uchlah', 'ukhla'] },
  tomen:    { kind: 'volume', size: 3, he: 'תומן', en: 'tomen', plural: { he: 'תומני', en: 'tomen' }, words: { 'תומן': 1 }, en_words: ['tomen'] },
  rova:     { kind: 'volume', size: 6, he: 'רובע', en: 'rova (a quarter kav)', plural: { he: 'רבעים', en: "rova'im" }, words: {}, en_words: ['rova', 'rova hakav'] },
  log_yerushalmi: { kind: 'volume', size: 6 * 6 / 5, he: 'לוג ירושלמי', en: 'log (Jerusalem)', plural: { he: 'לוגין ירושלמיים', en: 'lugin (Jerusalem)' }, words: {}, en_words: ['log yerushalmi', 'jerusalem log'] },
  log_tzippori: { kind: 'volume', size: 6 * 36 / 25, he: 'לוג ציפורי', en: 'log (Tzippori)', plural: { he: 'לוגין ציפוריים', en: 'lugin (Tzippori)' }, words: {}, en_words: ['log tzippori', 'tzippori log'] },
  kav_yerushalmi: { kind: 'volume', size: 24 * 6 / 5, he: 'קב ירושלמי', en: 'kav (Jerusalem)', plural: { he: 'קבין ירושלמיים', en: 'kabin (Jerusalem)' }, words: {}, en_words: ['kav yerushalmi', 'jerusalem kav'] },
  kav_tzippori: { kind: 'volume', size: 24 * 36 / 25, he: 'קב ציפורי', en: 'kav (Tzippori)', plural: { he: 'קבין ציפוריים', en: 'kabin (Tzippori)' }, words: {}, en_words: ['kav tzippori', 'tzippori kav'] },
  tarkav:   { kind: 'volume', size: 72, he: 'תרקב', en: 'tarkav', plural: { he: 'תרקבים', en: 'tarkavim' }, words: { 'תרקב': 1, 'תרקבין': 1 }, en_words: ['tarkav'] },
  seah_yerushalmi: { kind: 'volume', size: 144 * 6 / 5, he: 'סאה ירושלמית', en: "se'ah (Jerusalem)", plural: { he: 'סאין ירושלמיות', en: "se'in (Jerusalem)" }, words: {}, en_words: ['seah yerushalmi', 'jerusalem seah'] },
  seah_tzippori: { kind: 'volume', size: 144 * 36 / 25, he: 'סאה ציפורית', en: "se'ah (Tzippori)", plural: { he: 'סאין ציפוריות', en: "se'in (Tzippori)" }, words: {}, en_words: ['seah tzippori', 'tzippori seah'] },
  eifah_yerushalmi: { kind: 'volume', size: 432 * 6 / 5, he: 'איפה ירושלמית', en: 'eifah (Jerusalem)', plural: { he: 'איפות ירושלמיות', en: 'eifos (Jerusalem)' }, words: {}, en_words: ['eifah yerushalmi'] },
  eifah_tzippori: { kind: 'volume', size: 432 * 36 / 25, he: 'איפה ציפורית', en: 'eifah (Tzippori)', plural: { he: 'איפות ציפוריות', en: 'eifos (Tzippori)' }, words: {}, en_words: ['eifah tzippori'] },
  lesech:   { kind: 'volume', size: 2160, he: 'לתך', en: 'lesech', plural: { he: 'לתכים', en: 'lesech' }, words: { 'לתך': 1 }, en_words: ['lesech', 'letech', 'lethech'] },

  perutah:  { kind: 'weight', size: 0.5, he: 'פרוטה', en: 'perutah', plural: { he: 'פרוטות', en: 'perutos' }, words: { 'פרוטה': 1, 'פרוטות': 1 }, en_words: ['perutah', 'pruta', 'prutah', 'perutos'] },
  maah:     { kind: 'weight', size: 16, he: 'מעה', en: "ma'ah", plural: { he: 'מעות', en: "ma'os" }, words: { 'מעה': 1 }, needsNumber: true, en_words: ["ma'ah", 'maah'] },
  dinar:    { kind: 'weight', size: 96, he: 'דינר', en: 'dinar', plural: { he: 'דינרים', en: 'dinarim' }, words: { 'דינר': 1, 'דינרים': 1, 'דינרין': 1, 'זוז': 1, 'זוזים': 1, 'זוזי': 1 }, en_words: ['dinar', 'dinarim', 'zuz', 'zuzim', 'denar'] },
  sela:     { kind: 'weight', size: 384, he: 'סלע', en: 'sela', plural: { he: 'סלעים', en: "sela'im" }, words: { 'סלע': 1, 'סלעים': 1, 'סלעין': 1 }, needsNumber: true, en_words: ['sela', 'selaim', "sela'im", 'shekel (torah)'] },
  maneh:    { kind: 'weight', size: 9600, he: 'מנה', en: 'maneh', plural: { he: 'מנים', en: 'manim' }, words: { 'מנה': 1 }, needsNumber: true, en_words: ['maneh', 'mina', 'litra'] },
  mesimas:  { kind: 'weight', size: 2, he: 'מסימס', en: 'mesimas', plural: { he: 'מסימסין', en: 'mesimas' }, words: { 'מסימס': 1 }, en_words: ['mesimas'] },
  kontrank: { kind: 'weight', size: 1, he: 'קונטרנק', en: 'kontrank', plural: { he: 'קונטרנקין', en: 'kontrank' }, words: { 'קונטרנק': 1, 'קונטרק': 1 }, en_words: ['kontrank', 'kontrak'] },
  isar:     { kind: 'weight', size: 4, he: 'איסר', en: 'isar', plural: { he: 'איסרים', en: 'isarim' }, words: { 'איסר': 1, 'איסרין': 1, 'איסרים': 1 }, needsNumber: true, en_words: ['isar', 'issar', 'isarim'] },
  pundyon:  { kind: 'weight', size: 8, he: 'פונדיון', en: 'pundyon', plural: { he: 'פונדיונים', en: 'pundyonim' }, words: { 'פונדיון': 1, 'פונדיונין': 1, 'פונדיונים': 1 }, en_words: ['pundyon', 'pondion'] },
  dinar_medinah: { kind: 'weight', size: 12, he: 'דינר מדינה', en: 'dinar medinah', plural: { he: 'דינרי מדינה', en: 'dinarim medinah' }, words: {}, en_words: ['dinar medinah'] },
  gerah:    { kind: 'weight', size: 384 / 20, he: 'גרה', en: 'gerah', plural: { he: 'גרות', en: 'gerahs' }, words: { 'גרה': 1 }, needsNumber: true, en_words: ['gerah', 'gera'] },
  istera:   { kind: 'weight', size: 48, he: 'איסתרא', en: 'istera / tarpik', plural: { he: 'איסתרי', en: 'istera' }, words: { 'איסתרא': 1, 'אסתרא': 1, 'טרפעיק': 1 }, en_words: ['istera', 'tarpik', 'tarpaik'] },
  sela_medinah: { kind: 'weight', size: 48, he: 'סלע מדינה', en: 'sela medinah', plural: { he: 'סלעים מדינה', en: "sela'im medinah" }, words: {}, en_words: ['sela medinah'] },
  shekel:   { kind: 'weight', size: 192, he: 'שקל (שבתלמוד)', en: 'shekel (of the Talmud)', plural: { he: 'שקלים', en: 'shekalim' }, words: {}, en_words: ['shekel', 'shekalim', 'half shekel', 'machatzis hashekel'] },
  beka:     { kind: 'weight', size: 192, he: 'בקע', en: 'beka', plural: { he: 'בקעים', en: "beka'im" }, words: {}, en_words: ['beka', 'bekah'] },
  dinar_zahav: { kind: 'weight', size: 2400, he: 'דינר זהב', en: 'gold dinar', plural: { he: 'דינרי זהב', en: 'gold dinarim' }, words: {}, phrases: { 'דינר זהב': 1, 'דינרי זהב': 1 }, en_words: ['dinar zahav', 'gold dinar'] },
  tartimar: { kind: 'weight', size: 4800, he: 'תרטימר', en: 'tartimar', plural: { he: 'תרטימרין', en: 'tartimar' }, words: { 'תרטימר': 1, 'תרטימרין': 1 }, en_words: ['tartimar'] },
  maneh_kodesh: { kind: 'weight', size: 19200, he: 'מנה של קודש', en: 'maneh of the Sanctuary', plural: { he: 'מנים של קודש', en: 'manim of the Sanctuary' }, words: {}, en_words: ['maneh kodesh', 'maneh shel kodesh'] },
  kikar:    { kind: 'weight', size: 576000, he: 'ככר', en: 'kikar', plural: { he: 'ככרים', en: 'kikarim' }, words: { 'ככר': 1, 'ככרים': 1, 'כיכר': 1 }, needsNumber: true, en_words: ['kikar', 'talent'] },
  kikar_kodesh: { kind: 'weight', size: 1152000, he: 'ככר של קודש', en: 'kikar of the Sanctuary', plural: { he: 'ככרים של קודש', en: 'kikarim of the Sanctuary' }, words: {}, en_words: ['kikar kodesh', 'kikar shel kodesh'] },

  hiluch_mil: { kind: 'time', he: 'הילוך מיל', en: 'walking a mil', plural: { he: 'מילין', en: 'mil walks' }, words: {}, phrases: { 'הילוך מיל': 1, 'מהלך מיל': 1, 'שיעור מיל': 1 }, en_words: ['hiluch mil', 'mil walk'],
    minutes: [{ id: 'sa_harav', en: 'Shulchan Aruch HaRav', he: 'שולחן ערוך הרב', v: 18 }, { id: 'gra', en: 'Biur HaGra', he: 'ביאור הגר"א', v: 22.5 }, { id: 'sa_harav_24', en: 'Shulchan Aruch HaRav (strict)', he: 'שולחן ערוך הרב (לחומרא)', v: 24 }] },
  achilas_pras: { kind: 'time', he: 'כדי אכילת פרס', en: "k'dei achilas pras", plural: { he: 'אכילות פרס', en: "k'dei achilas pras" }, words: {}, phrases: { 'כדי אכילת פרס': 1, 'אכילת פרס': 1 }, en_words: ['achilas pras', 'achilat pras', "k'dei achilas pras", 'kdei achilas pras'],
    minutes: [{ id: 'aruch_hashulchan', en: 'Aruch HaShulchan', he: 'ערוך השולחן', v: 3 }, { id: 'naeh', en: "R' Chaim Naeh", he: "ר' חיים נאה", v: 4 }, { id: 'chasam_sofer', en: 'Chasam Sofer', he: 'חתם סופר', v: 9 }] },
};

/**
 * The modern units, to convert to and from (owner, 2026-12-06: "every modern unit"): `per`, one of it in
 * cm, cm², ml or g (the international definitions: an inch 2.54 cm, a US gallon 231 in³, an imperial gallon
 * 4.54609 L, a pound 453.59237 g, a troy ounce 31.1034768 g, a dunam 1000 m²).
 */
const US_GAL = 3785.411784, IMP_GAL = 4546.09;
export const MODERN = {
  mm: { kind: 'length', per: 0.1, en: 'millimeters', he: 'מילימטר' },
  cm: { kind: 'length', per: 1, en: 'centimeters', he: 'סנטימטר' },
  m: { kind: 'length', per: 100, en: 'meters', he: 'מטר' },
  km: { kind: 'length', per: 1e5, en: 'kilometers', he: 'קילומטר' },
  in: { kind: 'length', per: 2.54, en: 'inches', he: 'אינץ\'' },
  ft: { kind: 'length', per: 30.48, en: 'feet', he: 'רגל' },
  yd: { kind: 'length', per: 91.44, en: 'yards', he: 'יארד' },
  mi: { kind: 'length', per: 160934.4, en: 'miles', he: 'מייל' },

  cm2: { kind: 'area', per: 1, en: 'square centimeters', he: 'סמ"ר' },
  m2: { kind: 'area', per: 1e4, en: 'square meters', he: 'מ"ר' },
  dunam: { kind: 'area', per: 1e7, en: 'dunams', he: 'דונם' },
  ha: { kind: 'area', per: 1e8, en: 'hectares', he: 'הקטר' },
  km2: { kind: 'area', per: 1e10, en: 'square kilometers', he: 'קמ"ר' },
  in2: { kind: 'area', per: 6.4516, en: 'square inches', he: 'אינץ\' רבוע' },
  ft2: { kind: 'area', per: 929.0304, en: 'square feet', he: 'רגל רבועה' },
  yd2: { kind: 'area', per: 8361.2736, en: 'square yards', he: 'יארד רבוע' },
  acre: { kind: 'area', per: 40468564.224, en: 'acres', he: 'אקר' },
  mi2: { kind: 'area', per: 25899881103.36, en: 'square miles', he: 'מייל רבוע' },

  ml: { kind: 'volume', per: 1, en: 'milliliters (cc)', he: 'מ"ל (סמ"ק)' },
  l: { kind: 'volume', per: 1000, en: 'liters', he: 'ליטר' },
  m3: { kind: 'volume', per: 1e6, en: 'cubic meters', he: 'מטר מעוקב' },
  tsp: { kind: 'volume', per: US_GAL / 768, en: 'teaspoons (US)', he: 'כפית (ארה"ב)' },
  tbsp: { kind: 'volume', per: US_GAL / 256, en: 'tablespoons (US)', he: 'כף (ארה"ב)' },
  floz: { kind: 'volume', per: US_GAL / 128, en: 'fluid ounces (US)', he: 'אונקיה נוזלית (ארה"ב)' },
  cup: { kind: 'volume', per: US_GAL / 16, en: 'cups (US)', he: 'כוס (ארה"ב)' },
  pt: { kind: 'volume', per: US_GAL / 8, en: 'pints (US)', he: 'פיינט (ארה"ב)' },
  qt: { kind: 'volume', per: US_GAL / 4, en: 'quarts (US)', he: 'קווארט (ארה"ב)' },
  gal: { kind: 'volume', per: US_GAL, en: 'gallons (US)', he: 'גלון (ארה"ב)' },
  imp_floz: { kind: 'volume', per: IMP_GAL / 160, en: 'fluid ounces (UK)', he: 'אונקיה נוזלית (בריטניה)' },
  imp_pt: { kind: 'volume', per: IMP_GAL / 8, en: 'pints (UK)', he: 'פיינט (בריטניה)' },
  imp_gal: { kind: 'volume', per: IMP_GAL, en: 'gallons (UK)', he: 'גלון (בריטניה)' },
  in3: { kind: 'volume', per: 16.387064, en: 'cubic inches', he: 'אינץ\' מעוקב' },
  ft3: { kind: 'volume', per: 28316.846592, en: 'cubic feet', he: 'רגל מעוקבת' },

  mg: { kind: 'weight', per: 0.001, en: 'milligrams', he: 'מיליגרם' },
  g: { kind: 'weight', per: 1, en: 'grams', he: 'גרם' },
  kg: { kind: 'weight', per: 1000, en: 'kilograms', he: 'קילוגרם' },
  t: { kind: 'weight', per: 1e6, en: 'metric tons', he: 'טון' },
  oz: { kind: 'weight', per: 28.349523125, en: 'ounces', he: 'אונקיה' },
  lb: { kind: 'weight', per: 453.59237, en: 'pounds', he: 'ליברה' },
  ozt: { kind: 'weight', per: 31.1034768, en: 'troy ounces', he: 'אונקיית טרוי' },
};
export const modernOfKind = kind => Object.keys(MODERN).filter(id => MODERN[id].kind === kind);
export const isModern = id => !!MODERN[id];
export const kindOf = id => (UNITS[id] || MODERN[id] || {}).kind;

const KIND_ORDER = ['length', 'area', 'volume', 'weight', 'time'];
export const KINDS = KIND_ORDER;
// (smallest first; the times in their own order)
export const unitsOfKind = kind => Object.keys(UNITS).filter(id => UNITS[id].kind === kind)
  .map((id, i) => [id, i]).sort((a, b) => (UNITS[a[0]].size || 0) - (UNITS[b[0]].size || 0) || a[1] - b[1]).map(x => x[0]);

/* ---------- figures ---------- */

/** One unit of a kind's base (the amah, the square amah, the beitzah, the barley grain) in cm, cm², ml or g: {v, strict?} */
const baseOf = (kind, opinion) => {
  if (kind === 'length') { return AMAH_CM[opinion] || null; }
  if (kind === 'area') {
    const a = AMAH_CM[opinion];
    return a ? { v: a.v * a.v, ...(a.strict ? { strict: a.strict * a.strict } : {}) } : null;
  }
  if (kind === 'volume') { return BEITZAH_ML[opinion] || null; }
  if (kind === 'weight') { return { v: GRAM_PER_GRAIN }; }
  return null;
};

/** The size of `amount` of unit `id` in the modern base (cm, ml, g) by `opinion`: {v, strict?}; minutes for times (a list). */
export const sizeOf = (id, amount = 1, opinion = DEFAULT_OPINION) => {
  const u = UNITS[id];
  if (!u) { return null; }
  if (u.kind === 'time') { return u.minutes.map(m => ({ ...m, v: m.v * amount })); }
  const base = baseOf(u.kind, opinion);
  if (!base) { return null; }
  const out = { v: base.v * u.size * amount };
  if (base.strict) { out.strict = base.strict * u.size * amount; }
  return out;
};

/** Does the figure depend on the opinion? (weights are one figure; times have their own poskim) */
export const byOpinion = id => { const k = (UNITS[id] || MODERN[id] || {}).kind; return k === 'length' || k === 'area' || k === 'volume'; };

const round = (n, places) => {
  const f = Math.pow(10, places);
  return Math.round(n * f) / f;
};
const sig = n => (n >= 100 ? Math.round(n) : n >= 10 ? round(n, 1) : n >= 1 ? round(n, 2) : round(n, 3));

/** A modern size in its fitting units: [metric, imperial], e.g. ["9.6 m", "31.5 ft"] */
export const modern = (kind, base) => {
  if (base == null) { return []; }
  if (kind === 'length') {
    const metric = base >= 100000 ? `${sig(base / 100000)} km` : base >= 100 ? `${sig(base / 100)} m` : `${sig(base)} cm`;
    const inches = base / 2.54;
    const imperial = inches >= 63360 ? `${sig(inches / 63360)} mi` : inches >= 36 ? `${sig(inches / 12)} ft` : `${sig(inches)} in`;
    return [metric, imperial];
  }
  if (kind === 'area') {
    const metric = base >= 1e8 ? `${sig(base / 1e8)} ha` : base >= 1e4 ? `${sig(base / 1e4)} m²` : `${sig(base)} cm²`;
    const sqin = base / 6.4516;
    const imperial = sqin >= 6272640 ? `${sig(sqin / 6272640)} acres` : sqin >= 144 ? `${sig(sqin / 144)} ft²` : `${sig(sqin)} in²`;
    return [metric, imperial];
  }
  if (kind === 'volume') {
    const metric = base >= 1000 ? `${sig(base / 1000)} L` : `${sig(base)} ml`;
    const oz = base / FL_OZ_ML;
    const imperial = oz >= 128 ? `${sig(oz / 128)} gal` : `${sig(oz)} fl oz`;
    return [metric, imperial];
  }
  if (kind === 'weight') {
    const metric = base >= 1000 ? `${sig(base / 1000)} kg` : `${sig(base)} g`;
    const oz = base / 28.3495;
    const imperial = oz >= 16 ? `${sig(oz / 16)} lb` : `${sig(oz)} oz`;
    return [metric, imperial];
  }
  if (kind === 'time') {
    if (base < 1) { return [`${Math.round(base * 60)} sec`]; }
    if (base >= 120) { return [`${sig(base / 60)} hours`]; }
    const whole = Math.floor(base), sec = Math.round((base - whole) * 60);
    return [sec ? `${whole} min ${sec} sec` : `${whole} min`];
  }
  return [];
};

/**
 * Every opinion's figure for `amount` of unit `id`, the reader's own first: [{id, en, he, text, strict?}]
 * (`text`: "9.6 m · 31.5 ft"; weights: one row, "by the Rambam's measures").
 */
export const opinionRows = (id, amount = 1, mine = DEFAULT_OPINION) => {
  const u = UNITS[id];
  if (!u) { return []; }
  if (u.kind === 'time') {
    return sizeOf(id, amount).map(m => ({ id: m.id, en: m.en, he: m.he, text: modern('time', m.v).join(' · ') }));
  }
  if (u.kind === 'weight') {
    return [{ id: 'rambam', en: 'Rambam (in silver)', he: 'רמב"ם (בכסף)', text: modern('weight', sizeOf(id, amount).v).join(' · ') }];
  }
  // (not a sort: the phone's engine may not keep the others' order - R' Moshe after R' Chaim Naeh, owner 2026-12-06)
  const ordered = [...OPINIONS.filter(o => o.id === mine), ...OPINIONS.filter(o => o.id !== mine)];
  return ordered.map(o => {
    const s = sizeOf(id, amount, o.id);
    return { id: o.id, en: o.en, he: o.he, text: modern(u.kind, s.v).join(' · '), strict: s.strict ? modern(u.kind, s.strict).join(' · ') : null };
  });
};

/** `amount` of unit `id` in every other unit of its kind (the converter page): [{id, amount}] */
export const inOtherUnits = (id, amount = 1) => {
  const u = UNITS[id];
  if (!u || u.kind === 'time') { return []; }
  return unitsOfKind(u.kind).filter(x => x !== id).map(x => ({ id: x, amount: (u.size * amount) / UNITS[x].size }));
};

/**
 * `amount` of unit `id` - a Torah measure or a modern unit - in every other unit of its kind, by
 * `opinion` where the kind has opinions (a modern unit in Torah measures, or the other way):
 * {torah: [{id, amount}], modern: [{id, amount}]}
 */
export const convertAll = (id, amount = 1, opinion = DEFAULT_OPINION) => {
  const kind = kindOf(id);
  if (!kind || kind === 'time') { return { torah: [], modern: [] }; }
  const base = baseOf(kind, opinion);
  // (in the modern base: cm, cm², ml, g)
  const modernBase = MODERN[id] ? MODERN[id].per * amount : base.v * UNITS[id].size * amount;
  return {
    torah: unitsOfKind(kind).filter(x => x !== id).map(x => ({ id: x, amount: modernBase / (base.v * UNITS[x].size) })),
    modern: modernOfKind(kind).filter(x => x !== id).map(x => ({ id: x, amount: modernBase / MODERN[x].per })),
  };
};

/** A unit's name: a Torah measure's or a modern unit's */
export const unitName = (id, lang = 'en') => {
  const u = UNITS[id] || MODERN[id];
  return u ? u[lang] : '';
};

/** A modern unit's name for one of it ("1 meter", "1 square foot") */
export const modernOne = (id, lang = 'en') => {
  const u = MODERN[id];
  if (!u) { return ''; }
  if (lang !== 'en') { return u[lang]; }
  return u.en.replace(/^([^(]*?)(inches|feet|s)(\s*\(.*)?$/, (m, a, b, c) => a + (b === 'inches' ? 'inch' : b === 'feet' ? 'foot' : '') + (c || ''));
};

/** A small number in its first two figures, written out (0.00000039, not 3.9e-7) */
export const plainNumber = (n, figures = 2) => {
  const p = Number(n.toPrecision(figures));
  return /e/.test(`${p}`) ? p.toFixed(Math.min(20, figures - 1 - Math.floor(Math.log10(p)))).replace(/0+$/, '') : `${p}`;
};

export const fmtAmount = n => {
  if (n == null || !isFinite(n)) { return ''; }
  const frac = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
  const whole = Math.floor(n), rest = round(n - whole, 3);
  if (frac[rest] && whole < 1000) { return `${whole || ''}${frac[rest]}`; }
  if (Math.abs(n - 1 / 3) < 1e-6) { return '⅓'; }
  if (Math.abs(n - 2 / 3) < 1e-6) { return '⅔'; }
  // (a small part keeps its first figures - 1 amah is 0.000125 of a parsah, not 0)
  if (n > 0 && n < 0.01) { return plainNumber(n); }
  const [int, dec] = `${sig(n)}`.split('.');
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dec ? `.${dec}` : '');
};

/** "4 amos" / "ד' אמות" — the amount and the unit's name in the language asked */
export const unitLabel = (id, amount, lang = 'en') => {
  const u = UNITS[id];
  if (!u) { return ''; }
  const one = amount === 1 || amount == null;
  const name = one ? u[lang] : u.plural[lang];
  return one ? name : `${fmtAmount(amount)} ${name}`;
};

/* ---------- finding the measures in a passage ---------- */

const NIKUD = /[֑-ׇ]/g;
const ONES = { 'אחת': 1, 'אחד': 1, 'שתי': 2, 'שני': 2, 'שתים': 2, 'שתיים': 2, 'שנים': 2, 'שניים': 2, 'שלש': 3, 'שלוש': 3, 'שלשה': 3, 'שלושה': 3, 'ארבע': 4, 'ארבעה': 4, 'חמש': 5, 'חמשה': 5, 'חמישה': 5, 'שש': 6, 'ששה': 6, 'שישה': 6, 'שבע': 7, 'שבעה': 7, 'שמונה': 8, 'שמנה': 8, 'תשע': 9, 'תשעה': 9, 'עשר': 10, 'עשרה': 10 };
const TENS = { 'עשרים': 20, 'שלשים': 30, 'שלושים': 30, 'ארבעים': 40, 'חמשים': 50, 'חמישים': 50, 'ששים': 60, 'שישים': 60, 'שבעים': 70, 'שמונים': 80, 'תשעים': 90 };
const BIG = { 'מאה': 100, 'מאת': 100, 'מאתים': 200, 'מאות': 100, 'אלף': 1000, 'אלפים': 2000, 'אלפיים': 2000 };
const FRACTIONS = { 'חצי': 0.5, 'רביע': 0.25, 'שליש': 1 / 3 };
const GEMATRIA = { 'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ך': 20, 'ל': 30, 'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400 };

/** A number word with its prefixes off (ו, ב, מ, כ, ל, ה, ש): its value, else null */
const numberOf = word => {
  if (!word) { return null; }
  // letters as a number: ד' / י"ב (the Shulchan Aruch's)
  const g = word.match(/^[ובמכלהש]?([א-ת]{1,3})['"׳״]([א-ת])?$/);
  if (g) {
    const letters = (g[1] + (g[2] || '')).split('');
    if (letters.every(c => GEMATRIA[c])) { return letters.reduce((s, c) => s + GEMATRIA[c], 0); }
  }
  // (not ה: "האחת" is "the one", not a count)
  for (let cut = 0; cut <= 2; cut++) {
    if (cut && !/^[ובמכלש]/.test(word.slice(cut - 1))) { break; }
    const w = word.slice(cut);
    if (ONES[w] != null) { return ONES[w]; }
    if (TENS[w] != null) { return TENS[w]; }
    if (BIG[w] != null) { return BIG[w]; }
    if (FRACTIONS[w] != null) { return FRACTIONS[w]; }
    if (/^\d+(\.\d+)?$/.test(w)) { return Number(w); }
  }
  return null;
};

/** The amount written before a unit at word `i` of `words` ("עשרים וארבע", "שלש מאות", "ד'", "חצי"): {n, from} */
const amountBefore = (words, i) => {
  let total = 0, from = i, part = 0, found = false;
  for (let j = i - 1; j >= 0 && j >= i - 4; j--) {
    const n = numberOf(words[j]);
    if (n == null) { break; }
    found = true;
    from = j;
    if (n === 100 && words[j].endsWith('מאות')) { part = 100; continue; }      // "שלש מאות": the next word multiplies
    if (part) { total += n * part; part = 0; continue; }
    total += n;
  }
  if (part) { total += part; }
  return found ? { n: total, from } : null;
};

/** The words of a passage, plain (no nikud, no HTML, maqaf a space) */
export const plainWords = html => (html || '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&[a-z]+;/g, ' ')
  .replace(NIKUD, '')
  .replace(/[־־]/g, ' ')
  .split(/[\s.,:;!?()[\]{}|—–]+/)
  .filter(Boolean);

// a word's unit: the forms in UNITS[...].words, with the prefixes ו ב כ מ ה ש ל (at most 3) taken off
const WORD_INDEX = (() => {
  const m = new Map();
  for (const [id, u] of Object.entries(UNITS)) {
    for (const [w, count] of Object.entries(u.words || {})) { m.set(w, { id, count, needs: u.needsNumber === true || (Array.isArray(u.needsNumber) && u.needsNumber.includes(w)) }); }
  }
  return m;
})();
const PHRASES = Object.entries(UNITS).flatMap(([id, u]) => Object.keys(u.phrases || {}).map(p => ({ id, words: p.split(' ') })));

const unitAt = word => {
  for (let cut = 0; cut <= 3; cut++) {
    if (cut && !/^[ובכמהשל]$/.test(word[cut - 1])) { break; }
    const hit = WORD_INDEX.get(word.slice(cut));
    if (hit) { return { ...hit, prefix: word.slice(0, cut) }; }
  }
  return null;
};

/**
 * The measures written in a Hebrew passage: [{id, amount, text}] in their order, each once per
 * amount ("עשרים אמה" and "עשר אמות" are two; "טפח על טפח" one). A word that also means something
 * else (אמה, פרסה, סלע ...) counts only with a number beside it; "לאמה" (to her mother) never.
 */
export const findMeasures = html => {
  const words = plainWords(html);
  const found = [];
  const seen = new Set();
  const add = (id, amount, from, to) => {
    const key = `${id}|${amount}`;
    if (seen.has(key)) { return; }
    seen.add(key);
    found.push({ id, amount, text: words.slice(from, to + 1).join(' ') });
  };
  for (let i = 0; i < words.length; i++) {
    const phrase = PHRASES.find(p => p.words.every((w, k) => (words[i + k] || '').replace(/^[ובכמהשל]{1,2}(?=כדי|אכילת|הילוך|מהלך|שיעור|דרך|בית|דינר)/, '') === w));
    if (phrase) {
      const before = amountBefore(words, i);
      add(phrase.id, before ? before.n : 1, before ? before.from : i, i + phrase.words.length - 1);
      i += phrase.words.length - 1;
      continue;
    }
    const hit = unitAt(words[i]);
    if (!hit || numberOf(words[i]) != null) { continue; }                     // "שמנה": eight, not the maneh
    if (hit.prefix.endsWith('ל') && hit.id === 'amah') { continue; }           // לאמה / ולאמה: her mother
    if (hit.id === 'amah' && /^(העבריה|עבריה|עבריות)$/.test(words[i + 1] || '')) { continue; }  // a maidservant
    if (hit.id === 'reviis' && /^ה/.test(words[i + 1] || '') && words[i + 1] !== 'הלוג') { continue; } // "רביעית השנה" / "רביעית ההין": a quarter of
    const before = amountBefore(words, i);
    let amount = before ? before.n : hit.count;
    // "רביעית ההין", "שלישית ההין", "חצי ההין": a part of the hin
    const PART = { 'רביעית': 0.25, 'וברביעית': 0.25, 'ורביעית': 0.25, 'שלישית': 1 / 3, 'ושלישית': 1 / 3, 'חצי': 0.5, 'וחצי': 0.5 };
    if (hit.id === 'hin' && PART[words[i - 1]] != null) { add('hin', PART[words[i - 1]], i - 1, i); continue; }
    if (before && hit.count === 2) { amount = before.n * 2; }
    let to = i;
    // "...וחצי" after the unit: and a half
    const half = /^(וחצי|ומחצה)$/.test(words[i + 1] || '');
    if (half) { amount += 0.5; to = i + 1; }
    if (hit.needs && !before && hit.count !== 2 && !half) {
      // a word with another meaning: a measure only beside a number, or in "X על X" ("אמה על אמה")
      const next = unitAt(words[i + 2] || '');
      if (!(words[i + 1] === 'על' && next && next.id === hit.id)) { continue; }
    }
    add(hit.id, amount, before ? before.from : i, to);
  }
  return found;
};

/* ---------- a query typed in Search ---------- */

const EN_INDEX = (() => {
  const m = new Map();
  for (const [id, u] of Object.entries(UNITS)) { for (const w of u.en_words || []) { m.set(w.toLowerCase(), id); } }
  return m;
})();
const EN_NUMBERS = { half: 0.5, quarter: 0.25, third: 1 / 3, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, twenty: 20, forty: 40, fifty: 50, hundred: 100, thousand: 1000 };

/**
 * A Search query that asks for a measure ("4 amos", "revi'is", "ד' אמות", "כזית", "10 tefachim"):
 * {id, amount}, else null. Only the whole query: "amah" is a measure, "the amah of the Mishkan" a search.
 */
export const parseMeasureQuery = query => {
  const q = (query || '').trim().replace(NIKUD, '');
  if (!q || q.length > 40) { return null; }
  if (/[א-ת]/.test(q)) {
    const found = findMeasures(q);
    if (found.length !== 1) { return null; }
    const words = plainWords(q);
    // all the words are the measure's own (its amount and name)
    return found[0].text.split(' ').length === words.length ? { id: found[0].id, amount: found[0].amount } : null;
  }
  // (a name of two words: "beis se'ah", "kav yerushalmi")
  const whole = EN_INDEX.get(q.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' '));
  if (whole) { return { id: whole, amount: 1 }; }
  const m = q.toLowerCase().replace(/[’`]/g, "'").match(/^(?:(\d+(?:\.\d+)?|\d+\/\d+|[a-z]+)\s+)?(?:(?:and\s+)?a\s+half\s+)?([a-z' ()]+?)(\s+and\s+a\s+half)?$/);
  if (!m) { return null; }
  let amount = 1;
  if (m[1]) {
    if (/^\d+\/\d+$/.test(m[1])) { const [a, b] = m[1].split('/').map(Number); amount = a / b; }
    else if (/^\d/.test(m[1])) { amount = Number(m[1]); }
    else if (EN_NUMBERS[m[1]] != null) { amount = EN_NUMBERS[m[1]]; }
    else { return null; }
  }
  const id = EN_INDEX.get(m[2].trim()) || EN_INDEX.get(m[2].trim().replace(/s$/, ''));
  if (!id) { return null; }
  if (m[3]) { amount += 0.5; }
  return { id, amount };
};

/**
 * The measure a word looked up in the dictionary belongs to: among the passage's measures, the one written with that
 * word ("אמה" in "עשרים אמה": twenty amos); else the word's own unit when it means only a measure
 * ("כזית"); else null (the dictionary alone).
 */
export const measureForWord = (word, measurements = []) => {
  const w = plainWords(word)[0];
  if (!w) { return null; }
  const inPassage = (measurements || []).find(m => m.text.split(' ').includes(w));
  if (inPassage) { return inPassage; }
  const own = findMeasures(w);
  return own.length === 1 ? own[0] : null;
};
