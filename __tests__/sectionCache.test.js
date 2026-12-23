/** The sections kept in memory are limited by weight (sectionCache.js). SYNTHETIC TEST FIXTURE. */
import { keepSection, keptSection, keptWeight, weigh, MAX_ENTRIES, MAX_WEIGHT } from '../sectionCache';

const section = links => ({ sectionRef: 'x', content: [{ he: 'א', text: 'a', links: Array(links).fill({}) }] });

test('a section with many links weighs what it takes', () => {
  expect(weigh(section(12701))).toBeGreaterThan(3e6);
  expect(weigh(section(3))).toBeLessThan(3000);
  expect(weigh([{ links: [Array(100).fill({})] }, 'stem'])).toBeGreaterThan(20000);
  expect(weigh(['אב', 'גד'])).toBeLessThan(200);
});

test('heavy sections: the ones not used for longest go, the limit is held, the newest stay', () => {
  const cache = {};
  const heavy = section(12701);
  const n = Math.ceil(MAX_WEIGHT / weigh(heavy)) + 14;
  for (let i = 0; i < n; i++) { keepSection(cache, `s${i}`, heavy); if (i > 0) { keptSection(cache, 's0'); } }
  expect(cache.s0).toBe(heavy);              // (used all along)
  expect(cache.s1).toBeUndefined();
  expect(cache[`s${n - 1}`]).toBe(heavy);
  expect(keptWeight(cache)).toBeLessThanOrEqual(Math.max(MAX_WEIGHT, 13 * weigh(heavy)));
});

test('many light ones: limited by number, the order of the book kept', () => {
  const cache = {};
  keepSection(cache, 'Book|fileOrder', ['a']);
  for (let i = 0; i < MAX_ENTRIES * 2; i++) { keepSection(cache, `k${i}`, 'x'); }
  expect(Object.keys(cache).length).toBeLessThanOrEqual(MAX_ENTRIES);
  expect(cache['Book|fileOrder']).toEqual(['a']);
});

test('the same key again does not add its weight twice; a new cache starts from nothing', () => {
  const cache = {};
  keepSection(cache, 'a', section(100));
  const w = keptWeight(cache);
  keepSection(cache, 'a', section(100));
  expect(keptWeight(cache)).toBe(w);
  expect(keptWeight({})).toBe(0);
});
