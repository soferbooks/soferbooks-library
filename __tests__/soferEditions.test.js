/**
 * SoferBooks' own editions in the Sofer Library (owner, 2026-12-02): Pinot HaMerkavah with our English
 * and checked Hebrew, and its translator's notes and the Insights on it as ONE commentary of its own
 * ("Notes and Insights on Pinot HaMerkavah"), a book of the catalogue linked to each passage - read as
 * every Sofer Library book's own links are (extras/sofer.js linksOf), so apps from before this change
 * show it too; Moreh BeEtzba and Sefer HaHiggayon with our translations. The sample is real:
 * __tests__/fixtures/sofer-editions/own-editions.json, written by Sofer's
 * scripts/library_app/build_sofer_library.py --app-fixture and taken in by scripts/sync-shared.js.
 */
import { entryFor, linksOf } from '../extras/sofer';
import { chooseBooks } from '../extras/catalog';
import { buildIndex } from '../extras/links';

const SAMPLE = require('./fixtures/sofer-editions/own-editions.json');
const PINOT = 'ספר פנות המרכבה';
const NOTES = 'Notes and Insights on Pinot HaMerkavah';
const pinot = SAMPLE.books.find(b => b.title === PINOT);
const notes = SAMPLE.books.find(b => b.title === NOTES);

describe('our editions in the library', () => {
  test('the catalogue entry: shown instead of the other copies', () => {
    const e = entryFor(pinot);
    expect(e.preferred).toBe(true);
    expect(e.replaces).toEqual(expect.arrayContaining([PINOT, 'פנות המרכבה', 'Pinot HaMerkavah']));
    expect(e.enTitle).toBe('Pinot HaMerkavah');
  });

  test('the notes and insights: one commentary of its own on the book', () => {
    const e = entryFor(notes);
    expect(e.base_text_titles).toEqual([PINOT]);
    expect(e.dependence).toBe('Commentary');
    expect(e.categories).toEqual(entryFor(pinot).categories);
  });

  test('ours is used instead of Sefaria\'s and Otzaria\'s copies', () => {
    const toc = [{category: 'Halakhah', contents: [{title: 'Moreh BeEtzba', heTitle: 'מורה באצבע'}]}];
    const catalogs = {
      otzaria: [{source: 'otzaria', id: 'o1', title: PINOT, heTitle: PINOT, categories: ['Kabbalah']}],
      sofer_library: SAMPLE.books.map(entryFor).filter(Boolean),
    };
    const {books, replaced} = chooseBooks(toc, catalogs);
    expect(books[PINOT].source).toBe('sofer_library');
    expect(books[NOTES].source).toBe('sofer_library');
    expect(books['Moreh BeEtzba'].source).toBe('sofer_library');
    expect(replaced['Moreh BeEtzba']).toBe('Moreh BeEtzba');
    expect(Object.values(books).filter(b => b.heTitle === PINOT)).toHaveLength(1);
  });

  test('each note and insight is listed among its passage\'s commentaries', () => {
    const metas = SAMPLE.commentaryMeta[NOTES];
    const files = Object.fromEntries(metas.map(m => [`${m.ref}.metadata.json`, m]));
    const where = linksOf(entryFor(notes), {book: {files}});
    expect(where.ownLinks.length).toBeGreaterThan(0);
    expect(where.ownLinks.every(l => l.r === 'base' && l.t.startsWith(`${PINOT}, `))).toBe(true);
    const index = buildIndex([{title: NOTES, links: where.ownLinks}]);
    const first = where.ownLinks[0];
    const section = first.t.slice(0, first.t.lastIndexOf(':'));
    expect(index.get(section).filter(r => r.anchor === first.t))
      .toEqual(expect.arrayContaining([expect.objectContaining({other: first.a, commentary: true})]));
    expect(index.commentaries.has(NOTES)).toBe(true);
  });

  // Moreh Nevuchim (owner, 2026-12-02: "moreh nevukhim part 2 is completed and should be in app with footnotes"): ours
  // under Sefaria's own title, its notes and insights a commentary whose chapter files hold their sections
  test('Moreh Nevuchim: ours is used instead of Sefaria\'s Guide for the Perplexed', () => {
    const MOREH = 'Guide for the Perplexed';
    const e = entryFor(SAMPLE.books.find(b => b.title === MOREH));
    expect(e.preferred).toBe(true);
    expect(e.replaces).toEqual(expect.arrayContaining([MOREH, 'מורה נבוכים']));
    const toc = [{category: 'Jewish Thought', contents: [{title: MOREH, heTitle: 'מורה נבוכים'}]}];
    const {books, replaced} = chooseBooks(toc, {sofer_library: SAMPLE.books.map(entryFor).filter(Boolean)});
    expect(books[MOREH].source).toBe('sofer_library');
    expect(replaced[MOREH]).toBe(MOREH);
  });

  test('Moreh Nevuchim: each note and insight is listed among its passage\'s commentaries', () => {
    const MNOTES = 'Notes and Insights on Moreh Nevuchim';
    const docs = SAMPLE.commentaryMeta[MNOTES];
    expect(docs.some(d => d.sections)).toBe(true);
    const files = Object.fromEntries(docs.map(d => [`${d.ref}.metadata.json`, d]));
    const where = linksOf(entryFor(SAMPLE.books.find(b => b.title === MNOTES)), {book: {files}});
    expect(where.ownLinks.length).toBeGreaterThan(0);
    expect(where.ownLinks.every(l => l.r === 'base' && l.t.startsWith('Guide for the Perplexed, '))).toBe(true);
    const index = buildIndex([{title: MNOTES, links: where.ownLinks}]);
    const first = where.ownLinks[0];
    const section = first.t.slice(0, first.t.lastIndexOf(':'));
    expect(index.get(section).filter(r => r.anchor === first.t))
      .toEqual(expect.arrayContaining([expect.objectContaining({other: first.a, commentary: true})]));
  });

  test('the English has no notes or note numbers in it', () => {
    expect(SAMPLE.passages[PINOT].length).toBeGreaterThan(0);
    for (const p of SAMPLE.passages[PINOT]) {
      expect(p.en).not.toMatch(/<sup|class="footnote"|data-sofer-note/);
    }
  });
});
