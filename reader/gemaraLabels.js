'use strict';
/**
 * The Gemara's labels (owner, 2026-12-24: "integrate this in the Aa menu"): what each step of the
 * Gemara does (question, answer, kushya, terutz ...), whose words it is (Mishnah, beraisa, memra) and
 * the sages' generations, drawn in the text of all 37 masechtos of the Bavli.
 *
 * The labels are Sofer's open ones (github.com/soferbooks/sofer-texts, gemara-labels; CC BY-SA 4.0),
 * made small and lined up beforehand with each edition the app shows by tools/gemara-labels/build.js:
 * a file for each masechta (downloaded once: gemaraLabelsPrefs.js), read here. A passage whose words are not the ones
 * the labels were lined up with (its fingerprint differs) is drawn without them: never on wrong words.
 *
 * The file: an amud on a line (the first is 1a), its passages between ";", a passage's editions between
 * "|": fingerprints ("," between them) ":" steps "/" sources "/" sages.
 *   steps, sources: a letter and the word it starts at ("q0a5"); a capital: the program was not sure;
 *     "-" between them: it goes on from the passage before ("m-0")
 *   sages: first word "." how many "." number in the sages' list, "," between them; "?" before one not sure
 */

/** The masechtos of the Bavli: those that have labels */
export const MASECHTOS = new Set([
  'Arakhin', 'Avodah Zarah', 'Bava Batra', 'Bava Kamma', 'Bava Metzia', 'Beitzah', 'Bekhorot', 'Berakhot', 'Chagigah',
  'Chullin', 'Eruvin', 'Gittin', 'Horayot', 'Keritot', 'Ketubot', 'Kiddushin', 'Makkot', 'Megillah', 'Meilah',
  'Menachot', 'Moed Katan', 'Nazir', 'Nedarim', 'Niddah', 'Pesachim', 'Rosh Hashanah', 'Sanhedrin', 'Shabbat',
  'Shevuot', 'Sotah', 'Sukkah', 'Taanit', 'Tamid', 'Temurah', 'Yevamot', 'Yoma', 'Zevachim',
]);

export const STEPS = { s: 'statement', q: 'question', a: 'answer', k: 'kushya', t: 'terutz', p: 'proof' };
export const SOURCES = { m: 'mishnah', b: 'beraisa', e: 'memra', g: 'gemara' };
const SOURCE_NAMES = { m: 'משנה', b: 'ברייתא', e: 'מימרא' };
const NONE = 'z';

const LETTER = /[א-ת]/;
// (Rashi's words inside the Gemara - rashiInside.js - are not the Gemara's: passed over whole, as a tag)
const RASHI = '<span class="rashiWords">[^]*?<\\/span>';
const TAG = new RegExp(`${RASHI}|<[^>]*>`, 'g');
const PIECES = new RegExp(`(${RASHI}|<[^>]*>|[\\s־]+)`);
/** The passage's words, as they are counted here: tags aside, a dash or a mark standing alone is not one */
export const wordsOf = html => String(html || '').replace(TAG, '').split(/[\s־]+/).filter(w => LETTER.test(w));

/** A passage's HTML in pieces, the words numbered as wordsOf's: [{parts: [text or tag], word: its index or -1}] */
export const pieces = html => {
  const out = [];
  let word = null, n = 0;
  const flush = () => {
    if (word) { out.push({ parts: word, word: word.some(p => p[0] !== '<' && LETTER.test(p)) ? n++ : -1 }); }
    word = null;
  };
  for (const part of String(html || '').split(PIECES)) {
    if (!part) { continue; }
    if (/^[\s־]/.test(part)) { flush(); out.push({ parts: [part], word: -1 }); }
    else { (word = word || []).push(part); }
  }
  flush();
  return out;
};

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Three letters that stand for the passage's words: how many, and the letter each opens with */
export const fingerprint = words => {
  let h = words.length;     // (a prime below 62^3: one that 31 divides would forget the first words)
  words.forEach(w => { h = (h * 31 + LETTER.exec(w)[0].charCodeAt(0)) % 238307; });
  return DIGITS[Math.floor(h / 3844)] + DIGITS[Math.floor(h / 62) % 62] + DIGITS[h % 62];
};

const readRuns = text => [...(text || '').matchAll(/([a-zA-Z])(-?)(\d+)/g)]
  .map(m => ({ from: +m[3], code: m[1].toLowerCase(), sure: m[1] === m[1].toLowerCase(), goesOn: !!m[2] }));

/** A passage's labels for the words shown, or null: {steps: [{from, code, sure, goesOn}], sources, sages: [{from, to, id, sure}]} */
export const readPassage = (packed, words) => {
  if (!packed || !words.length) { return null; }
  const print = fingerprint(words);
  for (const edition of packed.split('|')) {
    const at = edition.indexOf(':');
    if (!edition.slice(0, at).split(',').includes(print)) { continue; }
    const [steps, sources, sages] = edition.slice(at + 1).split('/');
    return {
      steps: readRuns(steps),
      sources: readRuns(sources),
      sages: (sages || '').split(',').filter(Boolean).map(s => {
        const sure = s[0] !== '?';
        const [from, count, id] = (sure ? s : s.slice(1)).split('.').map(Number);
        return { from, to: from + count, id, sure };
      }),
    };
  }
  return null;
};

/** "Megillah 2a:5" -> {title, amud, segment} (counted from 0, 1a the first); null for anything else */
export const placeOf = ref => {
  const m = /^(.+) (\d+)([ab]):(\d+)$/.exec(ref || '');
  return m ? { title: m[1], amud: (m[2] - 1) * 2 + (m[3] === 'b' ? 1 : 0), segment: m[4] - 1 } : null;
};

const runAt = (runs, w) => { let r = null; for (const x of runs) { if (x.from > w) { break; } r = x; } return r; };

/**
 * The passage's text with the labels that are switched on drawn in it: `<span class="glStep_q">` on a
 * step's words, `<span class="glSage_A2" data-sage="12">` on a sage's name, `<span class="glSource">` before
 * a Mishnah, beraisa or memra. A step the program was not sure of is `glStep_q0`, drawn fainter (owner,
 * 2026-12-24: "Show it fainter"); a name or a source it was not sure of is left out. `sageCode(id)`: his generation.
 * A tag of the text is never crossed: the spans are closed before it and opened again after it.
 */
export const withLabels = (html, labels, { steps, sages, sources }, sageCode = () => '') => {
  if (!labels || typeof html !== 'string' || !(steps || sages || sources)) { return html; }
  const spansOf = w => {
    const step = steps ? runAt(labels.steps, w) : null;
    const sage = sages ? labels.sages.find(s => s.sure && s.from <= w && w < s.to) : null;
    return [step && step.code !== NONE ? `<span class="glStep_${step.code}${step.sure ? '' : '0'}">` : '',
      sage ? `<span class="glSage_${sageCode(sage.id) || 'none'}" data-sage="${sage.id}">` : ''];
  };
  const all = pieces(html);
  let out = '', step = '', sage = '';
  // (what is open is changed only as far as it must be: a sage's name ends inside his step)
  const to = (nextStep, nextSage) => {
    if (sage && (sage !== nextSage || step !== nextStep)) { out += '</span>'; sage = ''; }
    if (step && step !== nextStep) { out += '</span>'; step = ''; }
    if (nextStep && !step) { out += nextStep; step = nextStep; }
    if (nextSage && !sage) { out += nextSage; sage = nextSage; }
  };
  let last = ['', ''];
  all.forEach((p, i) => {
    let now;
    if (p.word >= 0) {
      now = spansOf(p.word);
      const source = sources ? labels.sources.find(s => s.from === p.word && s.sure && !s.goesOn && SOURCE_NAMES[s.code]) : null;
      if (source) { to('', ''); out += `<span class="glSource">${SOURCE_NAMES[source.code]}\u00a0</span>`; }
      last = now;
    } else {
      // (between two words of one step, or of one name: as they are)
      const next = all.slice(i + 1).find(x => x.word >= 0);
      const after = next ? spansOf(next.word) : ['', ''];
      now = [0, 1].map(k => (last[k] === after[k] ? last[k] : ''));
    }
    p.parts.forEach(part => {
      if (part[0] === '<') { to('', ''); } else { to(now[0], now[1]); }
      out += part;
    });
  });
  to('', '');
  return out;
};

const STEP_TITLES = { s: 'Statement', q: 'Question', a: 'Answer', k: 'Kushya', t: 'Terutz', p: 'Proof' };
const SOURCE_TITLES = { m: 'Mishnah', b: 'Beraisa', e: 'Memra' };
/** The labels a passage shows, a line for each, for a report of a mistake in them ("Kushya (unsure): ...") */
export const listLabels = (html, labels, { steps, sages, sources }, sageOf) => {
  if (!labels) { return []; }
  const words = wordsOf(html);
  const said = (from, to) => {
    const w = words.slice(from, to);
    return (w.length > 12 ? [...w.slice(0, 6), '…', ...w.slice(-4)] : w).join(' ');
  };
  const runs = (list, titles, keep) => list
    .map((r, i) => (titles[r.code] && keep(r) ? `${titles[r.code]}${r.sure ? '' : ' (unsure)'}: ${said(r.from, list[i + 1]?.from)}` : null))
    .filter(Boolean);
  return [
    ...(steps ? runs(labels.steps, STEP_TITLES, () => true) : []),
    ...(sources ? runs(labels.sources, SOURCE_TITLES, r => r.sure) : []),
    ...(sages ? labels.sages.filter(g => g.sure).map(g => {
      const { name, generation, place } = sageOf(g.id);
      return `Sage: ${said(g.from, g.to)} = ${name} (${[generation || 'generation unknown', place.replace('b', 'Bavel ').replace('e', 'Eretz Yisrael').trim()].filter(Boolean).join(', ')})`;
    }) : []),
  ];
};
