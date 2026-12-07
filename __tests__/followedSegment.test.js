import { followedSegment, readingLineY } from '../reader/followedSegment';

// Owner, 2026-11-30: scrolling verse to verse with the Targum open, the panel stayed on the verse above for
// too long - it moved on only when that verse had all but left the screen. It now follows the verse under a
// line a third of the way down the text.

const rows = (...spans) => spans.map(([startY, endY], i) => ({ ref: `V ${i + 1}`, pos: { startY, endY } }));
const posOf = r => r.pos;

describe('the passage the panel follows while scrolling', () => {
  test('the reading line: a third of the text height, never less than the old 100 px', () => {
    expect(readingLineY(1200)).toBe(400);
    expect(readingLineY(150)).toBe(100);
    expect(readingLineY(undefined)).toBe(100);
  });
  test('a verse starting below the top keeps the panel', () => {
    expect(followedSegment(rows([20, 900], [900, 1500]), posOf, 1200).ref).toBe('V 1');
  });
  test('once a tall verse has gone up past the reading line, the next one is followed', () => {
    // (verse 1 still fills the top 350 px: under the old rule - its end above 100 px - the panel stayed on it)
    expect(followedSegment(rows([-500, 350], [350, 1100]), posOf, 1200).ref).toBe('V 2');
  });
  test('a verse still covering the reading line stays followed', () => {
    expect(followedSegment(rows([-300, 600], [600, 1400]), posOf, 1200).ref).toBe('V 1');
  });
  test('the last row when every row ends above the line; nothing for no rows', () => {
    expect(followedSegment(rows([-900, -400], [-400, 200]), posOf, 1200).ref).toBe('V 2');
    expect(followedSegment([], posOf, 1200)).toBeNull();
  });
  test('short passages are followed in turn, never skipped (Sanhedrin 97b, owner 2026-12-07)', () => {
    // passage 1 (short) partly above the top, 2 and 3 short, 4 tall: all above the reading line but 4's end
    expect(followedSegment(rows([-20, 40], [40, 100], [100, 160], [160, 900]), posOf, 1200).ref).toBe('V 1');
    expect(followedSegment(rows([-40, 20], [20, 80], [80, 140], [140, 900]), posOf, 1200).ref).toBe('V 2');
    expect(followedSegment(rows([-110, -50], [-50, 10], [10, 70], [70, 800]), posOf, 1200).ref).toBe('V 3');
    // a passage most of whose lines are still on screen, its top line gone, is still the one followed
    expect(followedSegment(rows([-60, 235], [235, 700]), posOf, 1000).ref).toBe('V 1');
  });
  test('scrolling down through rows of any height follows each in order', () => {
    const heights = [60, 60, 300, 40, 900, 50, 50, 500];
    const seen = [];
    for (let y = 0; y < 2000; y += 10) {
      let top = -y;
      const segs = heights.map((h, i) => { const r = { ref: i + 1, pos: { startY: top, endY: top + h } }; top += h; return r; });
      const f = followedSegment(segs.filter(r => r.pos.endY > 0 && r.pos.startY < 1000), posOf, 1000);
      if (f && seen[seen.length - 1] !== f.ref) { seen.push(f.ref); }
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
