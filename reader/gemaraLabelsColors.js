'use strict';
/**
 * The colours of the Gemara's labels (reader/gemaraLabels.js) in the three themes: a light tint behind a
 * step's words (a question and its answer, a kushya and its terutz, near in colour), and a darker colour
 * for a sage's name, going round the colours from the zugos to the last amoraim.
 */
export const STEP_COLORS = {
  white: { s: '#E4E4E4', q: '#CFE6FF', a: '#CDF3EE', k: '#FFD3CC', t: '#FFEDB0', p: '#E6D6FA' },
  cream: { s: '#E6DABF', q: '#C9DFF0', a: '#C6E8D8', k: '#F9C9B8', t: '#FADF8E', p: '#E0CDEB' },
  black: { s: '#50504E', q: '#1F4468', a: '#17504A', k: '#6B2E28', t: '#5E4A12', p: '#4C3768' },
};

const LIGHT = {
  Z: '#6B4A2B', T1: '#7A1FA2', T2: '#9C1C86', T3: '#B0174F', T4: '#B3261E', T5: '#A63C00', T6: '#983F00',
  A0: '#8A5200', A1: '#6E5F00', A2: '#4B6B00', A3: '#1B7030', A4: '#00705C', A5: '#006A80', A6: '#0B5CAD', A7: '#3949AB', A8: '#4A4E69',
};
const DARK = {
  Z: '#D7B899', T1: '#D9A6F2', T2: '#F09BDD', T3: '#FF9DBB', T4: '#FFA199', T5: '#FFAB7D', T6: '#FFB374',
  A0: '#FFBE66', A1: '#E6D155', A2: '#BFDD6B', A3: '#8FE09B', A4: '#6FE0C8', A5: '#72D8F0', A6: '#8FC7FF', A7: '#B3BDFF', A8: '#C9CCE0',
};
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
