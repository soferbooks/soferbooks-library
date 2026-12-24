'use strict';
/**
 * Makes extras/gemaraLabels/ from Sofer's open Gemara labels (reader/gemaraLabels.js tells the form):
 *     node tools/gemara-labels/build.js
 * The labels' places are words of the Wikisource Talmud Bavli; each edition the app shows has the same
 * passages but not the same words (abbreviations written out, pesukim's places left out), so the words of
 * each passage are lined up (extras/wordmatch.js's rules). A step whose first word cannot be placed is
 * left out, and the step before it from there on.
 * Reads: sofer-texts/gemara-labels (LABELS) and the library's Bavli (SOFER_LIBRARY), both only read.
 */
const fs = require('fs');
const path = require('path');
const { wordsOf, fingerprint, STEPS, SOURCES } = require('../../reader/gemaraLabels.js');
const { key, sameKey, alike, spell, ABBR, MARKS } = require('../../extras/wordmatch.js');

const LABELS = process.env.LABELS || 'C:/Users/morde/Projects/sofer-texts/gemara-labels';
const BAVLI = path.join(process.env.SOFER_LIBRARY || 'C:/Users/morde/SoferShared/library', 'sefaria-export/json/Talmud/Bavli');
const OUT = path.join(__dirname, '../../extras/gemaraLabels');
const OWN = 'Wikisource Talmud Bavli';
const EDITIONS = ['merged', 'William Davidson Edition - Vocalized Aramaic', 'William Davidson Edition - Aramaic', OWN];

const codeOf = names => Object.fromEntries(Object.entries(names).map(([c, n]) => [n, c]));
const STEP = codeOf(STEPS), SOURCE = codeOf(SOURCES);
const SAID = /^[ודשהכ]{0,3}(אמר|אמרי|אמרו|ליה|לה|להו)$/;
const NOT_WORD = new RegExp(`[^א-ת${MARKS}"'׳״]`, 'g');
const keysOf = words => words.map(w => key(w.replace(NOT_WORD, '')));
const amudOf = daf => { const m = /^(\d+)([ab])$/.exec(daf); return (m[1] - 1) * 2 + (m[2] === 'b' ? 1 : 0); };

/** For each word of `a`: [its first word in `b`, the one after its last, is it the same word], or null */
const lineUp = (a, b) => {
  const n = a.length, m = b.length, W = m + 1;
  const best = new Float32Array((n + 1) * W), move = new Array((n + 1) * W);
  for (let i = n; i >= 0; i--) {
    for (let j = m; j >= 0; j--) {
      const at = i * W + j;
      let top = -1, how = null;
      const take = (score, di, dj, sure) => { if (score > top) { top = score; how = [di, dj, sure]; } };
      if (i < n && j < m) {
        const x = a[i], y = b[j];
        let c;
        if (x === y) { take(3 + best[at + W + 1], 1, 1, true); }
        else if (sameKey(x, y)) { take(2.8 + best[at + W + 1], 1, 1, true); }
        else {
          if (x.startsWith(ABBR) && (c = spell(x.slice(1), b, j))) { take(3 + best[at + W + c], 1, c, true); }
          if (y.startsWith(ABBR) && (c = spell(y.slice(1), a, i))) { take(3 + best[at + c * W + 1], c, 1, true); }
          if (alike(x, y)) { take(1.5 + best[at + W + 1], 1, 1, true); }
          take(0.1 + best[at + W + 1], 1, 1, false);
        }
      }
      if (i < n) { take(best[at + W], 1, 0, false); }
      if (j < m) { take(best[at + 1], 0, 1, false); }
      best[at] = Math.max(top, 0);
      move[at] = how;
    }
  }
  const to = new Array(n).fill(null);
  for (let i = 0, j = 0; i < n || j < m;) {
    const [di, dj, sure] = move[i * W + j];
    if (di && dj) { for (let k = 0; k < di; k++) { to[i + k] = [j, j + dj, sure]; } }
    i += di; j += dj;
  }
  return to;
};
const starts = to => w => {
  if (w === 0) { return 0; }
  if (to[w] && to[w][2] && !(to[w - 1] && to[w - 1][0] === to[w][0])) { return to[w][0]; }
  return to[w - 1] && to[w - 1][2] && !(to[w] && to[w][0] === to[w - 1][0]) ? to[w - 1][1] : -1;
};

const sageIds = new Map(), sageList = [];
const sageId = s => {
  const place = (s.place_of_sage || []).map(p => (p === 'bavel' ? 'b' : 'e')).join('');
  const row = [s.sage, s.generation || '', place];
  const id = row.join('|');
  if (!sageIds.has(id)) { sageIds.set(id, sageList.length); sageList.push(id); }
  return sageIds.get(id);
};

const stats = { steps: 0, lost: 0, sages: 0, sagesLost: 0, passages: 0, prints: 0 };
const write = (name, body) => fs.writeFileSync(path.join(OUT, `${name}.js`), body);

const titles = fs.readdirSync(LABELS).filter(f => f.endsWith('.json') && f !== 'sages.json').map(f => f.slice(0, -5));
let version = '';
fs.mkdirSync(OUT, { recursive: true });
for (const title of titles) {
  const labels = JSON.parse(fs.readFileSync(path.join(LABELS, `${title}.json`)));
  version = labels.version;
  const seder = fs.readdirSync(BAVLI).find(s => fs.existsSync(path.join(BAVLI, s, title, 'Hebrew', 'merged.json')));
  const texts = EDITIONS.map(e => JSON.parse(fs.readFileSync(path.join(BAVLI, seder, title, 'Hebrew', `${e}.json`))).text);
  const own = texts[EDITIONS.indexOf(OWN)].map(amud => amud.map(wordsOf));

  // each passage's labels, by its own words
  const at = own.map(amud => amud.map(() => ({ steps: [], sources: [], sages: [] })));
  const run = (list, codes, field, what) => list.forEach(l => {
    const [d1, s1, w1] = l.from.split(':'), [d2, s2, w2] = l.to.split(':');
    const last = [amudOf(d2), s2 - 1];
    let a = amudOf(d1), s = s1 - 1, w = w1 - 1;
    const code = codes[l[what]];
    if (!code) { throw new Error(`${title} ${l.from}: ${l[what]}`); }
    let goesOn = '';
    for (;;) {
      if (own[a] && s < own[a].length) {
        const ends = a === last[0] && s === last[1] ? +w2 : own[a][s].length;
        if (own[a][s].length) { at[a][s][field].push({ from: w, to: ends, code: (l.sure ? code : code.toUpperCase()) + goesOn }); goesOn = '-'; }
      }
      if (a > last[0] || (a === last[0] && s >= last[1])) { break; }
      w = 0; s++;
      if (s >= (own[a] || []).length) { a++; s = 0; }
    }
  });
  for (const perek of labels.perakim) {
    run(perek.types, STEP, 'steps', 'type');
    run(perek.sources, SOURCE, 'sources', 'source');
    for (const l of perek.sages) {
      const [d1, s1, w1] = l.from.split(':'), [d2, s2, w2] = l.to.split(':');
      if (d1 !== d2 || s1 !== s2) { continue; }
      at[amudOf(d1)][s1 - 1].sages.push({ from: w1 - 1, to: +w2, id: sageId(l), sure: !!l.sure });
    }
  }

  const runsOf = (runs, start, count) => {
    const cuts = [];
    runs.slice().sort((x, y) => x.from - y.from).forEach((r, i, all) => {
      const from = start(r.from);
      stats.steps++;
      if (from < 0) { stats.lost++; }
      if (from < 0) {      // (its first word not placed: nothing from the step before it on)
        const before = start(Math.max(0, r.from - 1));
        const prev = cuts[cuts.length - 1];
        if (prev && before >= 0) { cuts.push([Math.max(before, prev[0]), 'z']); } else if (prev) { prev[1] = 'z'; }
        return;
      }
      cuts.push([from, r.code]);
      if (!all[i + 1] || all[i + 1].from > r.to) {
        const end = start(r.to);
        if (r.to < count) { cuts.push([end < 0 ? from : end, 'z']); }
      }
    });
    const by = new Map(cuts);      // (two at one word: the later)
    return [...by].sort((x, y) => x[0] - y[0]).map(([w, c]) => c + w).join('').replace(/^z-?0(?=\D|$)/, '');
  };

  const lines = own.map((amud, a) => amud.map((words, s) => {
    const l = at[a][s];
    if (!words.length || !(l.steps.length || l.sources.length || l.sages.length)) { return ''; }
    stats.passages++;
    const ownKeys = keysOf(words);
    const editions = new Map(), seen = new Set();
    texts.forEach(text => {
      const shown = wordsOf((text[a] || [])[s]);
      if (!shown.length) { return; }
      const print = fingerprint(shown);
      if (seen.has(print)) { return; }
      seen.add(print);
      const same = shown.length === words.length && text === texts[EDITIONS.indexOf(OWN)];
      const to = same ? words.map((_, i) => [i, i + 1, true]) : lineUp(ownKeys, keysOf(shown));
      const start = w => (w >= words.length ? shown.length : starts(to)(w));
      const sages = l.sages.map(g => {
        stats.sages++;
        const from = to[g.from], end = to[g.to - 1];
        if (!from || !end || !from[2] || !end[2] || end[1] <= from[0]) { stats.sagesLost++; return ''; }
        // (א"ר written out: the אמר is not part of the name)
        let first = from[0];
        while (first < end[1] - 1 && SAID.test(shown[first].replace(/[^א-ת]/g, ''))) { first++; }
        return `${g.sure ? '' : '?'}${first}.${end[1] - first}.${g.id}`;
      }).filter(Boolean).join(',');
      const data = `${runsOf(l.steps, start, words.length)}/${runsOf(l.sources, start, words.length)}/${sages}`;
      editions.set(data, [...(editions.get(data) || []), print]);
      stats.prints++;
    });
    return [...editions].map(([data, prints]) => `${prints.join(',')}:${data}`).join('|');
  }).join(';'));
  write(title, `module.exports = ${JSON.stringify(lines.join('\n'))};\n`);
}
write('sages', `module.exports = ${JSON.stringify(sageList.join('\n'))};\n`);
write('index', `'use strict';
/**
 * The Gemara's labels (reader/gemaraLabels.js), version ${version}. Made by tools/gemara-labels/build.js; not edited by hand.
 * From "The Gemara's labels", Sofer (soferbooks.com), github.com/soferbooks/sofer-texts, CC BY-SA 4.0
 * (https://creativecommons.org/licenses/by-sa/4.0/); changed: made small, and lined up with other editions.
 * Each masechta is read when it is first asked for.
 */
export const VERSION = ${JSON.stringify(version)};
export const sages = () => require('./sages');
export const MASECHTOS = {
${titles.map(t => `  ${JSON.stringify(t)}: () => require(${JSON.stringify(`./${t}`)}),`).join('\n')}
};
`);
const size = fs.readdirSync(OUT).reduce((n, f) => n + fs.statSync(path.join(OUT, f)).size, 0);
console.log(stats, `${sageList.length} sages, ${(size / 1e6).toFixed(2)} MB`);
