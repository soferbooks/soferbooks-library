// A verse's closing "{פ}<br>" drew an empty line under it in the verse-by-verse view
// (owner, 2026-12-10: "Why big gap after פ like Yehezkel 31.14")
jest.mock('../sefaria', () => ({}));
import { stripTrailingBreaks } from '../TextRange';

test('the line break at the end of a verse goes', () => {
  const v = 'אֶל־י֥וֹרְדֵי בֽוֹר׃&nbsp;<span class="mam-spi-pe">{פ}</span><br>';
  expect(stripTrailingBreaks(v)).toBe('אֶל־י֥וֹרְדֵי בֽוֹר׃&nbsp;<span class="mam-spi-pe">{פ}</span>');
  expect(stripTrailingBreaks('א<br/> <br>&nbsp;')).toBe('א');
});

test('a line break inside the verse stays', () => {
  expect(stripTrailingBreaks('א<br>ב')).toBe('א<br>ב');
  expect(stripTrailingBreaks(undefined)).toBe(undefined);
});
