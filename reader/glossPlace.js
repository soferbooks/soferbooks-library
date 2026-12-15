'use strict';
/**
 * The place of a printed gloss in a text that has no marks of its own for it: the Bach's corrections and
 * the Gilyon HaShas on the Gemara, which the Vilna Shas marks on their words (owner, 2026-12-15: "When
 * traditionally they do like the bach, put them in"). As Sofer's glosses.py places them for print: the
 * gloss opens with the words it is on ("גמ' והדר פשטי ליה מברייתא", its correction in bold), and those
 * words are looked for in the passage by extras/wordmatch.js's rules. Unlike print, which must put a
 * gloss somewhere, one whose words are not found, or are found in two places, gets no mark here.
 *
 * Which commentaries: only these, by name. Rashi, Tosafos and the other rishonim, and the acharonim
 * printed by dibbur, are not marked in the Gemara and so are not here.
 */
import { tokens, key, sameKey, NIKUD } from '../extras/wordmatch';

const GLOSSES = [/^הגהות הב["״]ח/, /^Hagahot HaBach/i, /^גליון הש["״]ס/, /^Gilyon HaShas/i];
export const isPrintedGloss = source => !!source
  && [source.collectiveTitle, source.textTitle, source.heTitle].some(t => t && GLOSSES.some(re => re.test(t)));

const Q = '["\'׳״]';
const LABEL = /^\s*\(([א-ת]{1,3})\)\s*/;
// on Rashi's, Tosafos' or another gloss' words, not the Gemara's
const ELSEWHERE = new RegExp(`^\\s*(?:ב?רש${Q}י|ב?פרש${Q}י|ב?תוס(?:פות)?|ב?ד${Q}ה|בא${Q}ד|ב?הגה|ב?הרי${Q}ף|ב?רא${Q}ש|ב?ר${Q}[נח]|ב?גליון)`);
const LEAD = new RegExp(`^\\s*(?:ב?(?:גמ(?:רא)?|מתני(?:תין)?|משנה)|שם)(?:${Q}|(?=[\\s.,:]))[\\s.,:]*`);
const STOP = new RegExp(`ו?כו${Q}|וגו${Q}|נ${Q}ב|כצ${Q}ל|תא${Q}מ|הס${Q}ד|צ${Q}ל|[.:()\\[\\]]`);
const MAX_WORDS = 14;

/** A gloss as {label, words: [{k, bold}]}: the words it is on; null when it is on another commentary */
export const readGloss = html => {
  const runs = [];
  let bold = 0;
  for (const part of String(html || '').replace(NIKUD, '').split(/(<[^>]*>)/)) {
    const tag = /^<(\/?)(\w+)/.exec(part);
    if (tag) { if (/^(b|strong)$/i.test(tag[2])) { bold = Math.max(0, bold + (tag[1] ? -1 : 1)); } continue; }
    if (part) { runs.push([part, bold > 0]); }
  }
  let text = runs.map(r => r[0]).join('');
  const flags = runs.flatMap(([t, b]) => Array(t.length).fill(b));
  let at = 0;
  const label = LABEL.exec(text);
  if (label) { at = label[0].length; }
  if (ELSEWHERE.test(text.slice(at))) { return null; }
  for (let m = LEAD.exec(text.slice(at)); m && m[0]; m = LEAD.exec(text.slice(at))) { at += m[0].length; }
  if (ELSEWHERE.test(text.slice(at))) { return null; }
  const stop = STOP.exec(text.slice(at));
  text = text.slice(0, stop ? at + stop.index : text.length);
  const words = [];
  for (const m of text.slice(at).matchAll(/[^\s־]+/g)) {
    const w = tokens(m[0])[0];
    if (w) { words.push({ k: key(w), bold: !!flags[at + m.index] }); }
    if (words.length >= MAX_WORDS) { break; }
  }
  return { label: label ? label[1] : '', words };
};

/**
 * The word of the passage (its index among the passage's `keys`) a gloss goes after, or -1. The longest
 * run of the gloss's words that the passage has, two words at least (or all of a one-word gloss), in one
 * place only. The mark goes after the corrected word - in the passage it may be missing or otherwise -
 * or, for a gloss that corrects nothing, after the words quoted.
 */
export const placeGloss = (gloss, keys) => {
  if (!gloss || !gloss.words.length) { return -1; }
  const w = gloss.words;
  let best = 0, where = [];
  for (let p = 0; p < keys.length; p++) {
    for (let q = 0; q < w.length; q++) {
      if (p && q && sameKey(w[q - 1].k, keys[p - 1])) { continue; }    // (within a run already seen)
      let n = 0;
      while (p + n < keys.length && q + n < w.length && sameKey(w[q + n].k, keys[p + n])) { n++; }
      if (n > best) { best = n; where = [[p, q]]; } else if (n && n === best) { where.push([p, q]); }
    }
  }
  if (best < Math.min(2, w.length) || where.length !== 1) { return -1; }
  if (w.length === 1 && w[0].k.length < 3) { return -1; }
  const [p, q] = where[0];
  const last = p + best - 1;
  const allBold = w.every(x => x.bold);
  const fixed = allBold ? -1 : w.reduce((at, x, i) => (x.bold && (at < 0 || w[i - 1].bold) ? i : at), -1);
  if (fixed < 0) { return last; }
  return Math.max(p, Math.min(last + (fixed >= q + best ? 1 : 0), p + fixed - q, keys.length - 1));
};

/** `html` with `marks` ([{word, html}]) put in after their words (counted as tokens() counts them) */
export const insertAfterWords = (html, marks) => {
  if (!marks.length) { return html; }
  const by = new Map();
  for (const m of marks) { by.set(m.word, (by.get(m.word) || '') + m.html); }
  let n = -1;
  let out = '';
  for (const part of html.split(/(<[^>]*>)/)) {
    if (part.startsWith('<')) { out += part; continue; }
    out += part.replace(/[^\s־]+/g, w => {
      const count = tokens(w).length;
      if (!count) { return w; }
      let add = '';
      for (let i = 0; i < count; i++) { n++; add += by.get(n) || ''; }
      return w + add;
    });
  }
  return out;
};
