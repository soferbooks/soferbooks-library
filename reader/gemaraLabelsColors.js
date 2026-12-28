'use strict';
/**
 * The colours of the Gemara's labels (reader/gemaraLabels.js) in the three themes: the website's own (Mordy,
 * 2026-12-28: "they should all be the same and align with the website"; Sofer's src/sofer/daf_view.py, COLORS):
 * a light tint behind a step's words, and a strong colour for a sage's name, one for each of five times.
 * The website has neither a cream nor a dark theme. Cream: the same tints, but the grey warmed, which was lost on
 * the page. Dark: 60% of the website's strong colour over our dark page, as the Tzurat HaDaf app does over its own.
 */
const TINTS = { s: '#E7E5E4', q: '#FDE68A', a: '#BBF7D0', k: '#FECACA', t: '#A5F3FC', p: '#DDD6FE' };
export const STEP_COLORS = {
  white: TINTS,
  cream: { ...TINTS, s: '#E3DBCC' },
  black: { s: '#494642', q: '#804619', a: '#216138', k: '#832524', t: '#1D5A6A', p: '#562C96' },
};

const byGeneration = ({ zugos, tannaim, between, early, late }) => ({
  Z: zugos, T1: tannaim, T2: tannaim, T3: tannaim, T4: tannaim, T5: tannaim, T6: tannaim,
  A0: between, A1: early, A2: early, A3: early, A4: late, A5: late, A6: late, A7: late, A8: late,
});
const LIGHT = byGeneration({ zugos: '#BE185D', tannaim: '#1D4ED8', between: '#7E22CE', early: '#15803D', late: '#B45309' });
const DARK = byGeneration({ zugos: '#FBCFE8', tannaim: '#BFDBFE', between: '#E9D5FF', early: '#BBF7D0', late: '#FDE68A' });
/** A generation's colour ("A2", "T4", "Z1"); null when it is not known: the name stays the text's colour */
export const sageColor = (code, themeStr) => {
  const colors = themeStr === 'black' ? DARK : LIGHT;
  return colors[code] || colors[(code || '')[0]] || null;
};
const PAPER = { white: '#FFFFFF', cream: '#FBF4E4', black: '#333331' };     // (the themes' text background)
const half = (a, b) => `#${[1, 3, 5].map(i => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2)
  .toString(16).padStart(2, '0')).join('')}`;
/** A step's tint: "q"; "q0", one the program was not sure of: half as strong */
export const stepColor = (code, themeStr) => {
  const theme = STEP_COLORS[themeStr] ? themeStr : 'white';
  const tint = STEP_COLORS[theme][(code || '')[0]];
  return tint ? (code[1] === '0' ? half(tint, PAPER[theme]) : tint) : null;
};
const STEP_CODES = Object.keys(STEP_COLORS.white).flatMap(c => [c, `${c}0`]);

/* ---------- the Mac's page (reader/MacTextColumn.js): the same colours as its style sheet's variables ---------- */
const CODES = Object.keys(LIGHT).flatMap(c => (c === 'Z' ? ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] : [c]));
export const labelVars = themeStr => Object.fromEntries([
  ...STEP_CODES.map(c => [`--gl-${c}`, stepColor(c, themeStr)]),
  ...CODES.map(c => [`--gl-${c}`, sageColor(c, themeStr)]),
]);
export const labelCss = [
  ...STEP_CODES.map(c => `  .glStep_${c} { background-color: var(--gl-${c}); }`),
  ...CODES.map(c => `  .glSage_${c} { color: var(--gl-${c}); }`),
  '  [data-sage] { cursor: pointer; }',
  '  .glSource { font-size: 0.6em; color: var(--tertiary); -webkit-user-select: none; user-select: none; }',
].join('\n');
