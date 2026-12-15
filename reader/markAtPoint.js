'use strict';
/**
 * Which of the open commentary's numbers was tapped. A number is a few points wide, less than a finger,
 * so it has no press of its own: the passage's lines as they were laid out (onTextLayout) give each
 * number's place, worked out from the letters before it, and the nearest one within a finger's reach is
 * meant.
 */
export const NARROW = '\u202F';    // (on both sides of a number, reader/NoteMark.js: how it is known in a line's text)
export const REACH = 20;

const MARK = /\u202F[^\u202F]+\u202F/g;
const NO_WIDTH = /[֑-ׇֽֿׁׂׅׄ​-‏‪-‮⁠-⁩\n]/;
const widthOf = c => (NO_WIDTH.test(c) ? 0 : c === NARROW ? 0.1 : /[\sויןז'"׳״.,:;()[\]il|]/.test(c) ? 0.5 : 1);
const measure = s => [...s].reduce((sum, c) => sum + widthOf(c), 0);
const spaces = s => (s.match(/[  ]/g) || []).length;

/** [{index, x, y, height}]: the numbers' middles. `lines`: onTextLayout's; `width`: the text's box */
export const markPlaces = (lines, { width, hebrew, justified }) => {
  const places = [];
  (lines || []).forEach((line, n) => {
    const text = String(line.text || '');
    const found = [...text.matchAll(MARK)];
    if (!found.length) { return; }
    const body = text.replace(/[  \n]+$/, '');
    // (a justified line is stretched to the box, but for a paragraph's last. Its spaces' share of that is
    //  not told apart: a few points at most, within the reach)
    const stretched = justified && width > 0 && n < lines.length - 1 && !/\n$/.test(text);
    const left = stretched ? 0 : line.x;
    const full = stretched ? width : line.width;
    const unit = full / (measure(body) || 1);
    found.forEach(m => {
      const along = (measure(text.slice(0, m.index)) + measure(m[0]) * 0.3) * unit;
      places.push({ index: places.length, x: hebrew ? left + full - along : left + along, y: line.y, height: line.height });
    });
  });
  return places;
};

/** The index (in the passage) of the number at a point, or -1 */
export const markAtPoint = (lines, point, box, reach = REACH) => {
  const places = markPlaces(lines, box);
  if (Number.isFinite(box.count) && places.length !== box.count) { return -1; }   // (not this passage's lines)
  let best = -1;
  let least = reach;
  places.forEach(p => {
    if (point.y < p.y - 4 || point.y > p.y + p.height + 4) { return; }
    const away = Math.abs(point.x - p.x) + (point.y < p.y || point.y > p.y + p.height ? 4 : 0);
    if (away <= least) { least = away; best = p.index; }
  });
  return best;
};

const SUP = /<sup class="noteNumber" data-(note|ref)="([^"]*)"/g;
/** The numbers drawn in a passage's html, in order: {note} | {ref} */
export const marksOf = html => (typeof html !== 'string' || !html.includes('noteNumber') ? []
  : [...html.matchAll(SUP)].map(([, kind, value]) => (kind === 'ref'
    ? { ref: value.replace(/&quot;/g, '"').replace(/&amp;/g, '&') } : { note: parseInt(value, 10) })));
