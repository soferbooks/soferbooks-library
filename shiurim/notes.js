'use strict';
/**
 * A note on each Torah measure: what it is, how it stands to the others, and where it is written
 * (owner, 2026-12-06: "a note with sources for each unit"). Written here from the sources themselves -
 * a source is named only where the measure is written there; the relations between the measures are
 * TorahCalc's tables (shiurim.js), checked against them.
 */

export const NOTES = {
  etzba: {
    en: "The width of the thumb; four to the tefach.",
    he: 'רוחב הגודל; ארבע אצבעות בטפח.',
  },
  tefach: {
    en: 'Four etzba\'os; six to the amah (Kelim 17:10).',
    he: 'ארבע אצבעות; ששה טפחים באמה (כלים יז, י).',
  },
  zeret: {
    en: 'The span from the thumb to the little finger: half an amah, three tefachim.',
    he: 'מן הגודל עד הזרת: חצי אמה, שלשה טפחים.',
  },
  amah: {
    en: 'Six tefachim (Kelim 17:10). Its size in our measures is where the poskim differ.',
    he: 'ששה טפחים (כלים יז, י). שיעורה במידות שלנו הוא מחלוקת הפוסקים.',
  },
  amah_5: {
    en: "An amah of five tefachim: by R' Yehudah, the amah of vessels, the amah of building being six (Kelim 17:10).",
    he: 'אמה בת חמשה טפחים: לרבי יהודה אמת הכלים, ואמת הבנין ששה (כלים יז, י).',
  },
  kaneh: {
    en: 'A measuring reed of six amos (Yechezkel 40:5).',
    he: 'קנה המדה, שש אמות (יחזקאל מ, ה).',
  },
  ris: {
    en: 'Seven and a half to the mil: 266⅔ amos.',
    he: 'שבעה ריסין ומחצה במיל: רסו ושני שלישים אמות.',
  },
  mil: {
    en: '2000 amos, the techum Shabbos.',
    he: 'אלפים אמה, כתחום שבת.',
  },
  parsah: {
    en: 'Four mil (Pesachim 93b-94a).',
    he: 'ארבעה מילין (פסחים צג: - צד.).',
  },
  derech_yom: {
    en: "A day's walk of an average man: ten parsa'os, forty mil (Pesachim 93b).",
    he: 'מהלך אדם בינוני ביום: עשר פרסאות, ארבעים מיל (פסחים צג:).',
  },

  etzba_sq: { en: 'An etzba by an etzba.', he: 'אצבע על אצבע.' },
  adashah: {
    en: 'The size of a lentil, the smallest measure of the laws of nega\'im (Negaim).',
    he: 'כעדשה, השיעור הקטן שבהלכות נגעים (נגעים).',
  },
  gris: {
    en: 'A Cilician bean, square: the size of a nega (Negaim); nine adashos.',
    he: 'כגריס הקלקי מרובע, שיעור הנגע (נגעים); תשע עדשות.',
  },
  tefach_sq: { en: 'A tefach by a tefach.', he: 'טפח על טפח.' },
  amah_sq: { en: 'An amah by an amah.', he: 'אמה על אמה.' },
  beis_rova: { en: 'Land sown with a rova (a quarter kav) of seed: a quarter of a beis kav.', he: 'מקום זריעת רובע הקב: רביע בית קב.' },
  beis_kav: { en: "Land sown with a kav of seed: a sixth of a beis se'ah.", he: 'מקום זריעת קב: שתות בית סאה.' },
  beis_seah: {
    en: "Land sown with a se'ah of seed: fifty amos by fifty, 2500 square amos (Eruvin 23b).",
    he: 'מקום זריעת סאה: חמשים על חמשים, אלפים וחמש מאות אמה (עירובין כג:).',
  },
  beis_sasayim: {
    en: "Two beis se'ah, 5000 square amos: the courtyard of the Mishkan, a hundred by fifty (Eruvin 23b). An enclosure up to this size may be carried in on Shabbos.",
    he: 'בית סאתים, חמשת אלפים אמה: כחצר המשכן, מאה על חמשים (עירובין כג:). קרפף עד בית סאתים מטלטלין בו בשבת.',
  },
  beis_lesech: { en: "Land sown with a lesech: fifteen beis se'ah.", he: 'מקום זריעת לתך: חמש עשרה בית סאה.' },
  beis_kor: { en: "Land sown with a kor: thirty beis se'ah, 75,000 square amos.", he: 'מקום זריעת כור: שלשים בית סאה, שבעים וחמשה אלף אמה.' },

  kortov: { en: 'A sixty-fourth of a log.', he: 'אחד מששים וארבעה בלוג.' },
  mesurah: { en: 'A thirty-sixth of a log (the measure of liquids, Vayikra 19:35).', he: 'אחד משלשים ושש בלוג (מדת הלח, ויקרא יט, לה).' },
  grogeres: {
    en: 'A dried fig: a third of a beitzah. The measure of carrying food on Shabbos.',
    he: 'כגרוגרת: שליש ביצה. שיעור הוצאת אוכלין בשבת.',
  },
  kezayis: {
    en: 'An olive: half a beitzah (Shulchan Aruch OC 486); by the Rambam, a third (Mishnah Berurah there, 1).',
    he: 'כזית: חצי ביצה (שו"ע או"ח תפו); ולדעת הרמב"ם כשליש ביצה (משנה ברורה שם, א).',
  },
  beitzah: {
    en: "An egg: the base of the measures of volume; a sixth of a log. The Chazon Ish doubles it (the Noda BiYehuda's measure).",
    he: 'כביצה: יסוד מדות הנפח; שתות הלוג. החזון איש כופלה (כשיטת הנודע ביהודה).',
  },
  uchla: { en: 'A twentieth of a kav.', he: 'אחד מעשרים בקב.' },
  reviis: {
    en: "A quarter of a log, a beitzah and a half: the cup of Kiddush and of the four cups.",
    he: 'רביעית הלוג, ביצה ומחצה: שיעור כוס של קידוש ושל ארבע כוסות.',
  },
  tomen: { en: 'An eighth of a kav: half a log.', he: 'שמינית הקב: חצי לוג.' },
  rova: { en: 'A quarter of a kav: one log.', he: 'רובע הקב: לוג אחד.' },
  log: { en: 'Six beitzim; four to the kav.', he: 'ששה ביצים; ארבעה לוגין בקב.' },
  log_yerushalmi: {
    en: "By Jerusalem's measures, larger than those of the Wilderness by a sixth of themselves, a fifth of the smaller: a Jerusalem se'ah is 172.8 beitzim to the Wilderness's 144 (Eruvin 83a).",
    he: 'במדה ירושלמית, יתירה על מדברית שתות (שתות שלה, חומש של המדברית): סאה ירושלמית קעב ביצים וארבע חמישיות, ומדברית קמד (עירובין פג.).',
  },
  log_tzippori: {
    en: "By Tzippori's measures, larger again than Jerusalem's by the same sixth: a Tzippori se'ah is 207.36 beitzim (Eruvin 83a).",
    he: 'במדה ציפורית, יתירה על ירושלמית שתות: סאה ציפורית רז ביצים ושליש בקירוב (עירובין פג.).',
  },
  kav: { en: "Four lugin; six to the se'ah.", he: 'ארבעה לוגין; ששה קבין בסאה.' },
  kav_yerushalmi: { en: "A kav by Jerusalem's measures (Eruvin 83a).", he: 'קב במדות ירושלמיות (עירובין פג.).' },
  kav_tzippori: { en: "A kav by Tzippori's measures (Eruvin 83a).", he: 'קב במדות ציפוריות (עירובין פג.).' },
  issaron: {
    en: 'A tenth of an eifah (Shemos 16:36: "the omer is a tenth of the eifah"): 43.2 beitzim, the measure of dough for challah.',
    he: 'עשירית האיפה ("והעמר עשרית האפה הוא", שמות טז, לו): מג ביצים וחומש, שיעור עיסה לחלה.',
  },
  hin: { en: 'Twelve lugin: three kabin.', he: 'שנים עשר לוג: שלשה קבין.' },
  tarkav: { en: 'Three kabin ("trei v\'kav", two and one); the size of a hin.', he: 'שלשה קבין ("תרי וקב"); כשיעור הין.' },
  seah: { en: 'Six kabin; three to the eifah.', he: 'ששה קבין; שלש סאין באיפה.' },
  seah_yerushalmi: { en: "A se'ah by Jerusalem's measures (Eruvin 83a).", he: 'סאה במדות ירושלמיות (עירובין פג.).' },
  seah_tzippori: { en: "A se'ah by Tzippori's measures (Eruvin 83a).", he: 'סאה במדות ציפוריות (עירובין פג.).' },
  eifah: {
    en: 'Three se\'in; the bas is its size for liquids ("the eifah and the bas shall be one measure", Yechezkel 45:11).',
    he: 'שלש סאין; הבת כמותה ללח ("האיפה והבת תכן אחד יהיה", יחזקאל מה, יא).',
  },
  eifah_yerushalmi: { en: "An eifah by Jerusalem's measures (Eruvin 83a).", he: 'איפה במדות ירושלמיות (עירובין פג.).' },
  eifah_tzippori: { en: "An eifah by Tzippori's measures (Eruvin 83a).", he: 'איפה במדות ציפוריות (עירובין פג.).' },
  lesech: { en: "Half a kor: fifteen se'in (Hoshea 3:2).", he: 'חצי כור: חמש עשרה סאה (הושע ג, ב).' },
  kor: { en: 'Thirty se\'in; the chomer is its size ("ten baths are a chomer", Yechezkel 45:14).', he: 'שלשים סאה; החומר כמותו ("עשרת הבתים חמר", יחזקאל מה, יד).' },

  mesimas: { en: 'Two kontrank, four perutos; two to the isar (Kiddushin 12a).', he: 'שני קונטרנק, ארבע פרוטות; שני מסימסין איסר (קידושין יב.).' },
  perutah: {
    en: 'An eighth of an isar (Kiddushin 12a): the smallest sum of value - for kiddushin, a theft, a loan. By weight: half a barley grain of silver.',
    he: 'אחד משמונה באיסר (קידושין יב.): השוה הקטן - לקידושין, לגזל, להלואה. משקלה חצי שעורה כסף.',
  },
  kontrank: { en: 'Two perutos (Kiddushin 12a).', he: 'שתי פרוטות (קידושין יב.).' },
  isar: { en: 'Two mesimasin, eight perutos; two to the pundyon (Kiddushin 12a).', he: 'שני מסימסין, שמונה פרוטות; שני איסרין פונדיון (קידושין יב.).' },
  pundyon: { en: "Two isarim; two to the ma'ah.", he: 'שני איסרים; שני פונדיונים מעה.' },
  dinar_medinah: { en: 'A dinar of the provinces: an eighth of a Tyrian dinar (Kiddushin 11a: "the silver of the Torah is Tyrian, of the Rabbis, of the province").', he: 'דינר מדינה: שמינית דינר צורי (קידושין יא.: "כל כסף האמור בתורה כסף צורי, ושל דבריהם כסף מדינה").' },
  maah: { en: 'Two pundyonin; six to the dinar.', he: 'שני פונדיונין; שש מעות בדינר.' },
  gerah: {
    en: 'A twentieth of the shekel of the Torah ("twenty gerah is the shekel", Shemos 30:13); Rashi there: a ma\'ah - the shekel was later raised to 24 ma\'os.',
    he: 'אחד מעשרים בשקל של תורה ("עשרים גרה השקל", שמות ל, יג); רש"י שם: מעה, ואחר כך הוסיפו עליו עד עשרים וארבע מעות.',
  },
  istera: { en: 'Half a dinar (the tarpik).', he: 'חצי דינר (טרפעיק).' },
  sela_medinah: { en: 'A sela of the provinces: an eighth of a Tyrian sela.', he: 'סלע מדינה: שמינית סלע צורי.' },
  dinar: { en: "A zuz: six ma'os, 96 barley grains of silver.", he: 'זוז: שש מעות, תשעים ושש שעורות כסף.' },
  shekel: { en: "The shekel of the Talmud: half a sela, two dinarim.", he: 'השקל שבתלמוד: חצי סלע, שני דינרים.' },
  beka: {
    en: 'Half the shekel of the Torah ("a beka a head, half the shekel", Shemos 38:26): the half shekel given to the Mishkan.',
    he: 'מחצית השקל של תורה ("בקע לגלגלת מחצית השקל", שמות לח, כו).',
  },
  sela: {
    en: 'Four dinarim: the shekel of the Torah (shekel hakodesh), of pidyon haben and the like.',
    he: 'ארבעה דינרים: שקל הקודש של תורה, לפדיון הבן וכיוצא בו.',
  },
  dinar_zahav: { en: 'A gold dinar: twenty-five silver dinarim.', he: 'דינר זהב: עשרים וחמשה דינרי כסף.' },
  tartimar: { en: 'Half a maneh.', he: 'חצי מנה.' },
  maneh: { en: 'A hundred dinarim, twenty-five sela\'im (the litra).', he: 'מאה דינרים, עשרים וחמש סלעים (ליטרא).' },
  maneh_kodesh: { en: 'The maneh of the Sanctuary was double (Bechoros 5a).', he: 'מנה של קודש כפול היה (בכורות ה.).' },
  kikar: { en: 'Sixty manim.', he: 'ששים מנה.' },
  kikar_kodesh: {
    en: 'The kikar of the Sanctuary: 3000 shekalim of the Torah, by the count of the half-shekels (Shemos 38:25-26); double the common kikar.',
    he: 'ככר של קודש: שלשת אלפים שקל של תורה, כחשבון מחצית השקל (שמות לח, כה-כו); כפול מן הככר.',
  },

  hiluch_mil: { en: 'The time to walk a mil.', he: 'כדי הילוך מיל.' },
  achilas_pras: { en: 'The time to eat half a loaf (a pras).', he: 'כדי אכילת חצי ככר (פרס).' },
};

export const noteFor = (id, lang = 'en') => (NOTES[id] ? NOTES[id][lang] : null);
