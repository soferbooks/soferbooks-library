/**
 * An author's shelf in the search box (owner, 2026-12-09: "the app briefly shows rav ben david's name
 * when i start searching it but then it disappears; when i type it all out and search, it is a
 * regular search and his books are nowhere to be found"). The Sofer Library's "Rabbi Eliezer
 * Ben-David" is a shelf, which Sefaria's Name API does not know: its answer replaced the list.
 */
import { localNameResults, withOwnBooks, shelfForQuery } from '../search/localAutocomplete';

const BD = 'Rabbi Eliezer Ben-David';
const book = t => ({title: t});
beforeEach(() => {
  global.Sefaria = {
    booksDict: {'Shuvu Lachem LeOhaleichem': 1, 'Siach HaShirah on Song of Songs': 1, 'Tzelem Elohim': 1, Genesis: 1},
    index: () => null,
    toc: [
      {category: 'Tanakh', heCategory: 'תנ"ך', contents: [{title: 'Genesis'},
        {category: 'Acharonim on Tanakh', heCategory: 'אחרונים על התנ״ך', contents: [
          {category: BD, heCategory: 'הרב אליעזר בן דוד', contents: [book('Siach HaShirah on Song of Songs')]}]}]},
      {category: 'Jewish Thought', heCategory: 'מחשבת ישראל', contents: [
        {category: BD, heCategory: 'הרב אליעזר בן דוד', contents: [book('Shuvu Lachem LeOhaleichem'), book('Tzelem Elohim')]},
        {category: 'Rabbi David Something', heCategory: 'הרב דוד', contents: [book('Other')]}]},
    ],
  };
});

const shelves = r => r.completion_objects.filter(c => c.type === 'toc').map(c => c.key);

test('while typing: his shelf, once, the one with more of his books, with or without the hyphen or "Rav"', () => {
  for (const q of ['ben', 'ben-david', 'ben david', 'Eliezer Ben David', 'Rav Ben David', 'הרב בן דוד', 'בן דוד']) {
    expect(shelves(localNameResults(q))).toContainEqual(['Jewish Thought', BD]);
    expect(shelves(localNameResults(q))).not.toContainEqual(['Tanakh', 'Acharonim on Tanakh', BD]);
  }
});

test("Sefaria's answer keeps the shelves on the phone it does not name", () => {
  const api = {lang: 'en', completion_objects: [{title: 'Abraham ben David', key: 'x', type: 'ref'}]};
  const got = withOwnBooks('ben david', api, () => false);
  expect(shelves(got)).toEqual([['Jewish Thought', BD]]);
  expect(got.completion_objects.map(c => c.title)).toContain('Abraham ben David');
  // (one the API names already is not added twice)
  const named = {lang: 'en', completion_objects: [{title: BD, key: ['Jewish Thought', BD], type: 'TocCategory'}]};
  expect(withOwnBooks('ben david', named, () => false)).toBe(named);
});

test('searching the whole name opens the shelf; other searches stay searches', () => {
  expect(shelfForQuery(BD)).toEqual(['Jewish Thought', BD]);
  expect(shelfForQuery('rabbi eliezer ben david')).toEqual(['Jewish Thought', BD]);
  expect(shelfForQuery('Rav Ben David')).toEqual(['Jewish Thought', BD]);
  expect(shelfForQuery('הרב אליעזר בן דוד')).toEqual(['Jewish Thought', BD]);
  expect(shelfForQuery('Tanakh')).toEqual(['Tanakh']);
  expect(shelfForQuery('david')).toBeNull();               // (one word: a search)
  expect(shelfForQuery('ben david teshuva')).toBeNull();   // (not all of it the shelf's name)
  expect(shelfForQuery('')).toBeNull();
});
