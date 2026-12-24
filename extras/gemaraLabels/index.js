'use strict';
/**
 * The Gemara's labels (reader/gemaraLabels.js), version 1.3. Made by tools/gemara-labels/build.js; not edited by hand.
 * From "The Gemara's labels", Sofer (soferbooks.com), github.com/soferbooks/sofer-texts, CC BY-SA 4.0
 * (https://creativecommons.org/licenses/by-sa/4.0/); changed: made small, and lined up with other editions.
 * Each masechta is read when it is first asked for.
 */
export const VERSION = "1.3";
export const sages = () => require('./sages');
export const MASECHTOS = {
  "Arakhin": () => require("./Arakhin"),
  "Avodah Zarah": () => require("./Avodah Zarah"),
  "Bava Batra": () => require("./Bava Batra"),
  "Bava Kamma": () => require("./Bava Kamma"),
  "Bava Metzia": () => require("./Bava Metzia"),
  "Beitzah": () => require("./Beitzah"),
  "Bekhorot": () => require("./Bekhorot"),
  "Berakhot": () => require("./Berakhot"),
  "Chagigah": () => require("./Chagigah"),
  "Chullin": () => require("./Chullin"),
  "Eruvin": () => require("./Eruvin"),
  "Gittin": () => require("./Gittin"),
  "Horayot": () => require("./Horayot"),
  "Keritot": () => require("./Keritot"),
  "Ketubot": () => require("./Ketubot"),
  "Kiddushin": () => require("./Kiddushin"),
  "Makkot": () => require("./Makkot"),
  "Megillah": () => require("./Megillah"),
  "Meilah": () => require("./Meilah"),
  "Menachot": () => require("./Menachot"),
  "Moed Katan": () => require("./Moed Katan"),
  "Nazir": () => require("./Nazir"),
  "Nedarim": () => require("./Nedarim"),
  "Niddah": () => require("./Niddah"),
  "Pesachim": () => require("./Pesachim"),
  "Rosh Hashanah": () => require("./Rosh Hashanah"),
  "Sanhedrin": () => require("./Sanhedrin"),
  "Shabbat": () => require("./Shabbat"),
  "Shevuot": () => require("./Shevuot"),
  "Sotah": () => require("./Sotah"),
  "Sukkah": () => require("./Sukkah"),
  "Taanit": () => require("./Taanit"),
  "Tamid": () => require("./Tamid"),
  "Temurah": () => require("./Temurah"),
  "Yevamot": () => require("./Yevamot"),
  "Yoma": () => require("./Yoma"),
  "Zevachim": () => require("./Zevachim"),
};
