import { ourPageOf, _resetForTests, ENGINE_LIST } from '../extras/webReader';

const books = [['kaf-achat', 'כף אחת', 'Kaf Achat', 'More'], ['genesis', 'בראשית', 'Genesis', 'Torah'], ['../bad', 'רע', 'Bad', 'More']];
const realFetch = global.fetch;
beforeEach(() => { _resetForTests(); global.fetch = jest.fn(async () => ({ json: async () => ({ books }) })); });
afterAll(() => { global.fetch = realFetch; });

test('a sefer is found by its Hebrew or its English name, and the list is read once', async () => {
  expect(await ourPageOf(['Kaf Achat'])).toBe('https://soferbooks.github.io/sefer-app/?s=kaf-achat');
  expect(await ourPageOf([null, 'כף אחת'])).toBe('https://soferbooks.github.io/sefer-app/?s=kaf-achat');
  expect(await ourPageOf(['Shuvu Lachem LeOhaleichem', 'שובו לכם לאהליכם'])).toBeNull();
  expect(await ourPageOf(['Bad'])).toBeNull();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toBe(ENGINE_LIST);
});

test('no internet: no page, and it is asked again the next time', async () => {
  const works = global.fetch;
  global.fetch = jest.fn(async () => { throw new Error('no network'); });
  expect(await ourPageOf(['Kaf Achat'])).toBeNull();
  global.fetch = works;
  expect(await ourPageOf(['Kaf Achat'])).toMatch(/kaf-achat$/);
});
