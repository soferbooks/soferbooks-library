// A chapter's name only on its first section (owner, 2026-12-14: "I would want it not to say chapter
// one by every heading within the chapter")
import {headingAfter, sharedHeadingPrefix} from '../reader/sectionHeading';

const he = t => [{text: t, lang: 'he', primary: true}];
const index = {schema: {nodes: [
  {key: 'S1', heTitle: 'הקדמה', titles: he('הקדמה')},
  {key: 'S2', heTitle: 'פרק א - קבלת התורה – בבית היהודי', titles: he('פרק א - קבלת התורה – בבית היהודי'), nodes: [
    {key: 'S1', heTitle: 'שובו לכם לאהליכם'}, {key: 'S2', heTitle: 'הנסיון הגדול'}]},
  {key: 'S10', heTitle: 'לא תנאף, ועוד', titles: he('לא תנאף, ועוד'), nodes: [
    {key: 'S1', heTitle: 'אהבה ואחווה'}, {key: 'S2', heTitle: 'שלום ורעות'}]},
]}};
const T = 'Shuvu Lachem LeOhaleichem';
const ch1 = 'פרק א - קבלת התורה – בבית היהודי';

test('inside a chapter: only the section\'s own name', () => {
  expect(headingAfter(`${ch1}, הנסיון הגדול`, index, T, `${T}, S2, S2`, `${T}, S2, S1`, true)).toBe('הנסיון הגדול');
});

test('a chapter\'s first section, and the first read, keep the whole heading', () => {
  expect(headingAfter(`${ch1}, שובו לכם לאהליכם`, index, T, `${T}, S2, S1`, `${T}, S1`, true)).toBe(`${ch1}, שובו לכם לאהליכם`);
  expect(headingAfter(`${ch1}, הנסיון הגדול`, index, T, `${T}, S2, S2`, null, true)).toBe(`${ch1}, הנסיון הגדול`);
});

test('a chapter name with a comma of its own is taken off whole', () => {
  expect(headingAfter('לא תנאף, ועוד, שלום ורעות', index, T, `${T}, S10, S2`, `${T}, S10, S1`, true)).toBe('שלום ורעות');
});

test('books without chapters inside chapters are as before', () => {
  expect(sharedHeadingPrefix({schema: {nodes: []}}, 'Genesis', 'Genesis 2', 'Genesis 1', false)).toBe('');
  expect(headingAfter('2', null, 'Genesis', 'Genesis 2', 'Genesis 1', false)).toBe('2');
  expect(headingAfter('הקדמה', index, T, `${T}, S1`, null, true)).toBe('הקדמה');
});
