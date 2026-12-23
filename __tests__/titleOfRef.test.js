/**
 * The book a ref is of (Sefaria.textTitleForRef) is asked for every link of a section, 12,701 in Genesis 1: quick,
 * and the same answers as looking letter by letter. SYNTHETIC TEST FIXTURE.
 */
import '../sefaria';
import { loadLinksOffline } from '../offline';
import { oncePerLinks } from '../reader/inlineCommentaryPrefs';

const use = titles => { Sefaria.booksDict = Object.fromEntries(titles.map(t => [t, 1])); };
const title = ref => Sefaria.textTitleForRef(ref);

test('the longest name the ref begins with', () => {
  use(['Genesis', 'Rashi on Genesis', 'Shulchan Arukh', 'Shulchan Arukh, Orach Chayim', 'Psalm 151', 'Psalm 15', "Be'er Heitev", 'בראשית']);
  expect(title('Genesis')).toBe('Genesis');
  expect(title('Rashi on Genesis 1:1:1')).toBe('Rashi on Genesis');
  expect(title('Rashi on Genesis 1:1:2')).toBe('Rashi on Genesis');
  expect(title('Shulchan Arukh, Orach Chayim 1:1')).toBe('Shulchan Arukh, Orach Chayim');
  expect(title('Shulchan Arukh, Even HaEzer 1:1')).toBe('Shulchan Arukh');
  expect(title('Psalm 151:2')).toBe('Psalm 151');
  expect(title('Psalm 15:2')).toBe('Psalm 15');
  expect(title("Be'er Heitev 3:4-5")).toBe("Be'er Heitev");
  expect(title('בראשית א:א')).toBe('בראשית');
  expect(title('Berakhot 2a:3')).toBeNull();
  expect(title('Genesis')).toBe('Genesis');
  expect(title('')).toBeNull();
  expect(title(null)).toBeNull();
});

test('a name with a colon, or that is only part of a word', () => {
  use(['Sefer', 'Sefer: Part B', 'Ruth']);
  expect(title('Sefer: Part B 1:2')).toBe('Sefer: Part B');
  expect(title('Sefer 1:2')).toBe('Sefer');
  expect(title('Ruthless 1:2')).toBeNull();
});

test('the library changing: the answers kept are not used', () => {
  use(['Tur', 'Rashi']);
  expect(title('Tur Prisha 1:1')).toBe('Tur');
  use(['Tur', 'Tur Prisha']);
  expect(title('Tur Prisha 1:1')).toBe('Tur Prisha');
  delete Sefaria.booksDict['Tur Prisha'];
  expect(title('Tur Prisha 1:1')).toBe('Tur');
});

test('the links of a downloaded section, in order, each with its book', async () => {
  use(['Genesis', 'Rashi on Genesis']);
  Sefaria._jsonSectionData = {'Genesis 1|metadata': [{links: [[{sourceRef: 'Rashi on Genesis 1:1:1', category: 'Commentary'}], null,
    [{sourceRef: 'Genesis 5:1', category: 'Tanakh', sourceHeRef: 'x'}]]}, 'Genesis 1']};
  const {links} = await loadLinksOffline('Genesis 1');
  expect(links.map(l => [l.anchorRef, l.index_title, l.sourceRef])).toEqual([
    ['Genesis 1:1', 'Rashi on Genesis', 'Rashi on Genesis 1:1:1'], ['Genesis 1:3', 'Genesis', 'Genesis 5:1']]);
});

test('a list made of the links is made once for the same links', () => {
  const make = jest.fn(() => []);
  const list = oncePerLinks(make);
  const links = {};
  expect(list(links)).toBe(list(links));
  list(undefined); list(null);
  expect(make).toHaveBeenCalledTimes(2);
  list({});
  expect(make).toHaveBeenCalledTimes(3);
});
