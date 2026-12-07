'use strict';

/**
 * Which passage the connections panel follows while the text is scrolled (TextColumn.updateHighlightedSegment).
 * Owner, 2026-11-30: scrolling verse to verse in Yechezkel with the Targum open felt slow - a verse with its
 * translation is taller than the screen's top part, and the panel stayed on the verse above until that one had
 * all but left the screen (its end within 100 px of the top). It now follows the passage under a reading line a
 * third of the way down the text. Only the few rows on screen are looked at: nothing more per scroll event than
 * before (the 32-bit tablet).
 */

const MIN_LINE = 100;   // (the old threshold, for a very short text area)

/** The line, from the top of the text, under which the followed passage is */
export const readingLineY = height => Math.max(MIN_LINE, (height || 0) / 3);

/**
 * Of the rows on screen (in order), the one the panel follows: the first still half on screen - a tall one only
 * while it still reaches below the reading line. posOf(row) -> {startY, endY} from the top of the text.
 * (Owner, 2026-12-07, Sanhedrin 97b: scrolling went from passage 1 to 4. Once the first row's top left the
 * screen, the row on the reading line was taken, so the short passages above the line were never followed.)
 */
export const followedSegment = (segs, posOf, height) => {
  if (!segs || !segs.length) { return null; }
  const line = readingLineY(height);
  return segs.find(s => {
    const { startY, endY } = posOf(s);
    return endY > Math.min(line, (endY - startY) / 2);
  }) || segs[segs.length - 1];
};
