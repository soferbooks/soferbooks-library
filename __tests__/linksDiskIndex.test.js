import * as links from '../extras/links';

const link = (a, t, r = 'commentary') => ({ a, ah: a, t, th: t, r });

test('the links index is kept on the phone: made, a downloaded book added to it, made again after a deletion', async () => {
  links._reset();
  await links.saveLinks('Book A', { links: [link('Genesis 1:1', 'Book A, S1:1')] });
  let map = await links.sectionIndex(['Book A'], 'Genesis 1');
  expect(map.get('Genesis 1').map(r => r.other)).toEqual(['Book A, S1:1']);

  // a book downloaded since: added to the index, not a whole rebuild
  await links.saveLinks('Book B', { links: [link('Genesis 1:2', 'Book B, S1:3')] });
  map = await links.sectionIndex(['Book A', 'Book B'], 'Genesis 1');
  expect(map.get('Genesis 1').map(r => r.other).sort()).toEqual(['Book A, S1:1', 'Book B, S1:3']);
  // both ends: the extra book's own section has its link back to Genesis
  map = await links.sectionIndex(['Book A', 'Book B'], 'Book B, S1');
  expect(map.get('Book B, S1').map(r => r.other)).toEqual(['Genesis 1:2']);
  expect([...links.commentaryTitles()]).toEqual([]);

  // a book deleted: made again without it
  await links.removeLinks('Book A');
  map = await links.sectionIndex(['Book B'], 'Genesis 1');
  expect(map.get('Genesis 1').map(r => r.other)).toEqual(['Book B, S1:3']);
});

test('a deleted book\'s records come out of the index alone (no rebuild: 20 minutes on the 32-bit tablet)', async () => {
  links._reset();
  await links.saveLinks('Book A', { title: 'Book A', links: [link('Genesis 1:1', 'Book A, S1:1', 'base')] });
  await links.saveLinks('Book B', { title: 'Book B', links: [link('Genesis 1:1', 'Book B, S1:3', 'base')] });
  let map = await links.sectionIndex(['Book A', 'Book B'], 'Genesis 1');
  expect(map.get('Genesis 1').map(r => r.other).sort()).toEqual(['Book A, S1:1', 'Book B, S1:3']);

  await links.removeLinks('Book A');
  map = await links.sectionIndex(['Book B'], 'Genesis 1');
  expect(map.get('Genesis 1').map(r => r.other)).toEqual(['Book B, S1:3']);
  // (taken out of the index as it was: no whole rebuild; the deleted book no longer a commentary)
  expect(links._lastIndexWork()).toBe('incremental');
  expect([...links.commentaryTitles()]).toEqual(['Book B']);
  // the book's own section: its records gone too
  map = await links.sectionIndex(['Book B'], 'Book A, S1');
  expect(map.get('Book A, S1')).toEqual([]);
});

test('an updated book\'s records replace its earlier ones in the index (no whole rebuild)', async () => {
  links._reset();
  await links.saveLinks('Book C', { title: 'Book C', links: [link('Exodus 2:1', 'Book C, S1:1', 'base')] });
  let map = await links.sectionIndex(['Book C'], 'Exodus 2');
  expect(map.get('Exodus 2').map(r => r.anchor)).toEqual(['Exodus 2:1']);

  // the book updated: its passage now on Exodus 2:5
  await links.saveLinks('Book C', { title: 'Book C', links: [link('Exodus 2:5', 'Book C, S1:1', 'base')] });
  map = await links.sectionIndex(['Book C'], 'Exodus 2');
  expect(map.get('Exodus 2').map(r => r.anchor)).toEqual(['Exodus 2:5']);
  expect(links._lastIndexWork()).toBe('incremental');
});

test('the books\' summaries: what the obvious connections need, without reading every links file', async () => {
  links._resetSummary();
  await links.saveLinks('Book D', { title: 'Book D', heTitle: 'ספר ד על בראשית', secs: [['Book D, S1', 'x']], inferredOn: 'Genesis' });
  const s = await links.summariesFor(['Book D', 'Not Downloaded']);
  expect(s).toEqual({ 'Book D': { heTitle: 'ספר ד על בראשית', secs: true, inferredOn: 'Genesis', v: 2 } });
  await links.removeLinks('Book D');
  expect(await links.summariesFor(['Book D'])).toEqual({});
});

test('a section is kept in its book\'s file', () => {
  expect(links.shardOf('Niddah 2b')).toBe('Niddah');
  expect(links.shardOf('Shulchan Arukh, Orach Chayim 447')).toBe('Shulchan Arukh, Orach Chayim');
  expect(links.shardOf('Book B, S1')).toBe('Book B');
});

test('a book\'s links changing moves the generation on (the sections\' links kept until then are dropped)', async () => {
  const before = links.linksGeneration();
  await links.saveLinks('Book E', { title: 'Book E', links: [link('Genesis 3:1', 'Book E, S1:1')] });
  expect(links.linksGeneration()).toBeGreaterThan(before);
  const mid = links.linksGeneration();
  await links.removeLinks('Book E');
  expect(links.linksGeneration()).toBeGreaterThan(mid);
});

// (owner, 2026-12-08: Kitzur Hadar Zekenim "doesn't show the verses as a connection" - downloaded during
//  Download all, while the index was being made with the books then on the phone)
test('a book downloaded while the index is being made is in it when asked for', async () => {
  links._reset();
  await links.saveLinks('Book F', { title: 'Book F', links: [link('Leviticus 1:1', 'Book F, S1:1', 'base')] });
  const first = links.sectionIndex(['Book F'], 'Leviticus 1');          // (the index being made)
  await links.saveLinks('Book G', { title: 'Book G', links: [link('Numbers 1:1', 'Book G, S1:1', 'base')] });
  const second = links.sectionIndex(['Book F', 'Book G'], 'Numbers 1');  // (asked meanwhile, with the new book)
  expect((await first).get('Leviticus 1').map(r => r.other)).toEqual(['Book F, S1:1']);
  expect((await second).get('Numbers 1').map(r => r.other)).toEqual(['Book G, S1:1']);
  // the new book's own section too
  expect((await links.sectionIndex(['Book F', 'Book G'], 'Book G, S1')).get('Book G, S1').map(r => r.other)).toEqual(['Numbers 1:1']);
});
