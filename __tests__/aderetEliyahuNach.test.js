/**
 * Sofer's "Aderet Eliyahu on Nach" (by sefer and pasuk, linked to the pesukim) is shown instead of
 * Dicta's flat "Aderet Eliyahu (nevi'im ketuvim)" (owner via Sofer, 2026-12-08), and only once it is
 * in the Sofer Library's catalogue.
 */
import {chooseBooks} from '../extras/catalog';
import {currentEntry} from '../extras/sofer';

const TOC = [{category: 'Tanakh', heCategory: 'תנ״ך', contents: [
  {title: 'Aderet Eliyahu', heTitle: 'אדרת אליהו', categories: ['Tanakh', 'Acharonim on Tanakh']},
]}];
const DICTAS = {source: 'dicta', id: 'adereteliyahunach', title: "Aderet Eliyahu (nevi'im ketuvim)",
  heTitle: 'אדרת אליהו על נביאים כתובים', categories: ['Tanakh', 'Dicta Library', 'Acharonim']};
const OURS = {source: 'sofer_library', id: 'Aderet Eliyahu on Nach', title: 'Aderet Eliyahu on Nach',
  heTitle: 'אדרת אליהו על נביאים וכתובים', categories: ['Tanakh', 'Acharonim on Tanakh']};

test("ours in the catalogue: Dicta's flat copy is not listed, and Sefaria's Aderet Eliyahu stays", () => {
  const {books, replaced} = chooseBooks(TOC, {dicta: [DICTAS], sofer_library: [currentEntry(OURS)]});
  expect(Object.keys(books)).toEqual(['Aderet Eliyahu on Nach']);
  expect(replaced).toEqual({});
});

test("not yet in the catalogue: Dicta's stays", () => {
  const {books} = chooseBooks(TOC, {dicta: [DICTAS], sofer_library: []});
  expect(Object.keys(books)).toEqual(["Aderet Eliyahu (nevi'im ketuvim)"]);
});

test("a phone that downloaded Dicta's: it gives way to ours", () => {
  const installed = {"Aderet Eliyahu (nevi'im ketuvim)": {source: 'dicta', id: 'adereteliyahunach'}};
  const {books, superseded} = chooseBooks(TOC, {dicta: [DICTAS], sofer_library: [currentEntry(OURS)]}, {installed});
  expect(Object.keys(books)).toEqual(['Aderet Eliyahu on Nach']);
  expect(superseded).toEqual({"Aderet Eliyahu (nevi'im ketuvim)": 'Aderet Eliyahu on Nach'});
});

test('other books are as they were', () => {
  const e = {title: 'Something Else', heTitle: 'משהו'};
  expect(currentEntry(e)).toBe(e);
});
