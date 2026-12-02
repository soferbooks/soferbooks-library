/**
 * SoferBooks' own editions in the Sofer Library (owner, 2026-12-02): Pinot HaMerkavah with its
 * translator's notes and the Insights on it, each a commentary of its own linked to its passages
 * (the English keeps only each note's number); Moreh BeEtzba and
 * Sefer HaHiggayon with our translations. The sample is real: __tests__/fixtures/sofer-editions/
 * own-editions.json, written by Sofer's scripts/library_app/build_sofer_library.py --app-fixture and
 * taken in by scripts/sync-shared.js.
 */
import { entryFor, companionLinksOf } from '../extras/sofer';
import { chooseBooks } from '../extras/catalog';
import { buildIndex } from '../extras/links';

const SAMPLE = require('./fixtures/sofer-editions/own-editions.json');
const PINOT = 'ספר פנות המרכבה';
const INSIGHTS = 'Insights on Pinot HaMerkavah';
const NOTES = 'Notes on Pinot HaMerkavah';
const pinot = SAMPLE.books.find(b => b.title === PINOT);

describe('our editions in the library', () => {
  test('the catalogue entry: shown instead of the other copies, the notes and the Insights with it', () => {
    const e = entryFor(pinot);
    expect(e.preferred).toBe(true);
    expect(e.replaces).toEqual(expect.arrayContaining([PINOT, 'פנות המרכבה', 'Pinot HaMerkavah']));
    expect(e.enTitle).toBe('Pinot HaMerkavah');
    expect(e.companions.map(c => c.title)).toEqual([NOTES, INSIGHTS]);
    for (const c of e.companions) {
      expect(c.base_text_titles).toEqual([PINOT]);
      expect(c.dependence).toBe('Commentary');
    }
  });

  test('ours is used instead of Sefaria\'s and Otzaria\'s copies', () => {
    const toc = [{category: 'Halakhah', contents: [{title: 'Moreh BeEtzba', heTitle: 'מורה באצבע'}]}];
    const catalogs = {
      otzaria: [{source: 'otzaria', id: 'o1', title: PINOT, heTitle: PINOT, categories: ['Kabbalah']}],
      sofer_library: SAMPLE.books.map(entryFor).filter(Boolean),
    };
    const {books, replaced} = chooseBooks(toc, catalogs);
    expect(books[PINOT].source).toBe('sofer_library');
    expect(books['Moreh BeEtzba'].source).toBe('sofer_library');
    expect(replaced['Moreh BeEtzba']).toBe('Moreh BeEtzba');
    expect(Object.values(books).filter(b => b.heTitle === PINOT)).toHaveLength(1);
  });

  test.each([NOTES, INSIGHTS])('each piece of %s is listed among its passage\'s commentaries', title => {
    const metas = SAMPLE.commentaryMeta[title];
    const files = Object.fromEntries(metas.map(m => [`${m.ref}.metadata.json`, m]));
    const entry = entryFor(pinot).companions.find(c => c.title === title);
    const where = companionLinksOf({entry, files});
    expect(where.ownLinks.length).toBeGreaterThan(0);
    expect(where.ownLinks.every(l => l.r === 'base' && l.t.startsWith(`${PINOT}, `))).toBe(true);
    const index = buildIndex([{title, links: where.ownLinks}]);
    const first = where.ownLinks[0];
    const section = first.t.slice(0, first.t.lastIndexOf(':'));
    const onPassage = index.get(section).filter(r => r.anchor === first.t);
    expect(onPassage).toEqual(expect.arrayContaining([expect.objectContaining({other: first.a, commentary: true})]));
    expect(index.commentaries.has(title)).toBe(true);
  });

  test('the English keeps only each note\'s number', () => {
    for (const p of SAMPLE.passages[PINOT]) {
      expect(p.en).toMatch(/<sup>\d+<\/sup>/);
      expect(p.en).not.toMatch(/class="footnote"/);
    }
  });
});
