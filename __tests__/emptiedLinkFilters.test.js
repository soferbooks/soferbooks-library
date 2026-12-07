import { emptiedLinkFilters } from '../ReaderApp';
import { LinkFilter } from '../Filter';

// Owner, 2026-12-07: the panel sometimes showed the previous passage's commentary. Scrolling onto a passage whose
// links were not loaded yet (or failed to load) left the open commentary's sources as they were.
describe('the open commentary emptied while a passage\'s links load', () => {
  test('the open filter keeps its name but loses the passage before\'s sources', () => {
    const f = new LinkFilter('Steinsaltz', 'ביאור שטיינזלץ', 'Steinsaltz', 'ביאור שטיינזלץ',
      ['Steinsaltz on Sanhedrin 97b:1'], ['ביאור שטיינזלץ על סנהדרין צז ב:א'], 'Commentary');
    const other = new LinkFilter('Rashi', 'רש"י', 'Rashi', 'רש"י', ['Rashi on Sanhedrin 97b:1:1'], [null], 'Commentary');
    const out = emptiedLinkFilters([other, f], 1);
    expect(out[1].name).toBe('Steinsaltz');
    expect(out[1].category).toBe('Commentary');
    expect(out[1].refList).toEqual([]);
    expect(out[0]).toBe(other);
    expect(f.refList).toEqual(['Steinsaltz on Sanhedrin 97b:1']);  // (the old one is not changed)
  });
  test('nothing open, or nothing in it: no change', () => {
    expect(emptiedLinkFilters([], null)).toBeNull();
    expect(emptiedLinkFilters(undefined, 0)).toBeNull();
    expect(emptiedLinkFilters([new LinkFilter('X', 'X', 'X', 'X', [], [], 'Commentary')], 0)).toBeNull();
  });
});
