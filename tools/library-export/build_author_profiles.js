/**
 * The authors' profiles (owner, 2026-12-09: "can u build author data and profiles for them based of
 * public info"). Needs the internet; run after build_authors.js:
 *
 *   node tools\library-export\build_author_profiles.js
 *
 * - Sefaria's authors (search/authors.json): Sefaria's own author pages (its topics API): the other
 *   names they are known by, a short life in English and Hebrew, when and where born and died, the
 *   period. (The app shows Sefaria's book descriptions the same
 *   way: owner 2026-11-10, everything Sefaria offers.)
 * - Dicta's authors (its catalogue's names): the Sefaria author with the same name, when there is one
 *   (so his books from both are listed together).
 * - Every other author (no profile on Sefaria): SoferBooks' own short profile, in the same manner as
 *   Sefaria's, written from public sources and checked against them (owner, 2026-12-09: "dont use wiki
 *   links. write out author profiles similar to the short sefaria ones"):
 *   tools/library-export/author_profiles_written.json {key: {about: {en, he}, born, died, period}}.
 *   Authors with none written are left without a profile (their name, years and books only).
 *
 * Writes:
 *   search/authors.json        [slug, en, he, books, other names, born, died] (names searched; years shown)
 *   search/authorAliases.json  {Dicta's author name: slug}
 *   search/authorProfiles.json {key: {about: {en, he}, born: {year, place}, died: {year, place},
 *                                period: {en, he}, source: 'sefaria' | 'soferbooks'}}
 *   tools/library-export/authors_to_write.json  the authors still without a profile, with what is
 *                                known of them (their names, their books, Dicta's printing details)
 *                              (read only when a profile is opened)
 */
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', '..', 'search');
const UA = {'User-Agent': 'SoferBooks-Library-app-build (github.com/soferbooks/soferbooks-library)'};
const DICTA_CATALOG = 'https://raw.githubusercontent.com/Dicta-Israel-Center-for-Text-Analysis/Dicta-Library-Download/main/books.json';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// (answers kept between runs, so a run again asks only what failed: SOFER_AUTHOR_CACHE, else the temp folder)
const CACHE = process.env.SOFER_AUTHOR_CACHE || path.join(require('os').tmpdir(), 'soferbooks-author-cache');
fs.mkdirSync(CACHE, {recursive: true});
const cacheFile = url => path.join(CACHE, `${require('crypto').createHash('md5').update(url).digest('hex')}.json`);
async function getJson(url, tries = 6) {
  const f = cacheFile(url);
  if (fs.existsSync(f)) { return JSON.parse(fs.readFileSync(f, 'utf8')).body; }
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, {headers: UA, signal: AbortSignal.timeout(30000)});
      if (r.status === 404) { fs.writeFileSync(f, JSON.stringify({body: null})); return null; }
      if (r.status === 429) {
        const wait = Number(r.headers.get('retry-after')) || 5 * (i + 1);
        throw Object.assign(new Error('HTTP 429'), {wait: wait * 1000});
      }
      if (!r.ok) { throw new Error(`HTTP ${r.status}`); }
      const body = await r.json();
      fs.writeFileSync(f, JSON.stringify({body}));
      return body;
    } catch (e) {
      if (i + 1 >= tries) { console.log('failed', url, e.message); return null; }
      await sleep(e.wait || 1000 * (i + 1));
    }
  }
}
async function mapLimit(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({length: n}, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

// (as search/names.js compares names)
const plain = s => String(s || '').toLowerCase().replace(/["'`׳״‘’“”]/g, '')
  .replace(/[-־_]+/g, ' ').replace(/\s+/g, ' ').trim();
const TITLES = /^(?:rav|rabbi|r|harav|rebbe|הרב|רב|רבי|ר|הגאון|מרן|רבינו|רבנו)\s+/;
const bare = s => { let x = plain(s); for (let y = x.replace(TITLES, ''); y !== x; y = x.replace(TITLES, '')) { x = y; } return x; };
const stripBrackets = s => String(s || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
const clean = s => String(s || '').replace(/\r/g, '').trim();

function profileOf(topic) {
  const p = topic.properties || {};
  const v = k => (p[k] && p[k].value !== undefined && p[k].value !== '' ? p[k].value : null);
  const tp = topic.timePeriod || null;
  const out = {source: 'sefaria'};
  const about = {en: clean(topic.description && topic.description.en), he: clean(topic.description && topic.description.he)};
  if (about.en || about.he) { out.about = about; }
  const born = {year: v('birthYear'), place: v('birthPlace')};
  const died = {year: v('deathYear'), place: v('deathPlace')};
  if (born.year !== null || born.place) { out.born = born; }
  if (died.year !== null || died.place) { out.died = died; }
  if (tp && tp.name && (tp.name.en || tp.name.he)) { out.period = {en: tp.name.en || '', he: tp.name.he || ''}; }
  return out;
}

(async () => {
  const data = JSON.parse(fs.readFileSync(path.join(OUT, 'authors.json'), 'utf8'));
  const authors = data.authors.map(a => a.slice(0, 4));
  const topics = await mapLimit(authors, 6, ([slug]) =>
    getJson(`https://www.sefaria.org/api/topics/${encodeURIComponent(slug)}?with_links=0&with_refs=0&annotate_time_period=1`));
  const profiles = {};
  const byName = {};    // plain name -> slug
  authors.forEach((a, i) => {
    const t = topics[i];
    const names = new Set([a[1], a[2]].filter(Boolean));
    if (t) {
      profiles[a[0]] = profileOf(t);
      for (const x of t.titles || []) { if (x && x.text) { names.add(x.text); } }
    }
    const others = [...names].filter(n => n !== a[1] && n !== a[2]);
    const pr = profiles[a[0]] || {};
    a.push(others, pr.born ? pr.born.year : null, pr.died ? pr.died.year : null);
    for (const n of names) {
      for (const k of [plain(n), bare(n)]) { if (k && k.length > 2) { (byName[k] = byName[k] || new Set()).add(a[0]); } }
    }
  });
  console.log(`Sefaria: ${Object.keys(profiles).length} of ${authors.length} profiles`);

  // Dicta's authors
  const dicta = (await getJson(DICTA_CATALOG)) || [];
  const dictaNames = [...new Set(dicta.map(b => clean(b.author)).filter(Boolean))].sort();
  const aliases = {};
  let wiki = 0;
  const unmatched = [];
  for (const name of dictaNames) {
    // its whole name, or the names it gives in brackets ("(הגר"א; הגאון מולינה)"), each one Sefaria author's only
    const tries = [stripBrackets(name), ...(name.match(/\(([^)]*)\)/g) || []).flatMap(m => m.slice(1, -1).split(/[;,]/))];
    let slug = null;
    for (const t of tries) {
      const hit = byName[bare(t)] || byName[plain(t)];
      if (hit && hit.size === 1) { slug = [...hit][0]; break; }
    }
    if (slug) { aliases[name] = slug; continue; }
    unmatched.push(name);
  }
  console.log(`Dicta: ${dictaNames.length} authors; ${Object.keys(aliases).length} are Sefaria's`);

  // (a profile with no life in it is none: Sefaria's author pages without a description)
  for (const [k, p] of Object.entries(profiles)) { if (!p.about) { delete profiles[k]; } }
  const written = JSON.parse(fs.readFileSync(path.join(__dirname, 'author_profiles_written.json'), 'utf8'));
  for (const [k, p] of Object.entries(written)) {
    if (k.startsWith('_') || !p || !p.about) { continue; }
    profiles[k] = {...(profiles[k] || {}), ...p, source: 'soferbooks'};
  }
  // the ones still to write, with what is known of them
  const toWrite = {};
  authors.forEach(a => {
    if (profiles[a[0]]) { return; }
    toWrite[a[0]] = {en: a[1], he: a[2], others: a[4], born: a[5], died: a[6], books: a[3].slice(0, 12)};
  });
  for (const name of unmatched) {
    const key = `extra:${name}`;
    if (profiles[key]) { continue; }
    const books = dicta.filter(b => clean(b.author) === name);
    toWrite[key] = {he: name, en: clean(books[0] && books[0].authorEnglish),
      books: books.slice(0, 12).map(b => ({he: clean(b.displayName), en: clean(b.displayNameEnglish),
        printed: [clean(b.printLocationEnglish), b.printYear || ''].filter(Boolean).join(' ')}))};
  }
  fs.writeFileSync(path.join(__dirname, 'authors_to_write.json'), `${JSON.stringify(toWrite, null, 1)}
`);
  console.log(`profiles: ${Object.keys(profiles).length}; still to write: ${Object.keys(toWrite).length}`);

  fs.writeFileSync(path.join(OUT, 'authors.json'), `${JSON.stringify({v: 2, authors})}\n`);
  fs.writeFileSync(path.join(OUT, 'authorAliases.json'), `${JSON.stringify(aliases, null, 0)}\n`);
  fs.writeFileSync(path.join(OUT, 'authorProfiles.json'), `${JSON.stringify(profiles)}\n`);
  for (const f of ['authors.json', 'authorAliases.json', 'authorProfiles.json']) {
    console.log(f, fs.statSync(path.join(OUT, f)).size);
  }
})();
