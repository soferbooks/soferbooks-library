/**
 * The site's logo mark (Sofer web/src/components/Logo.tsx Mark: the open sefer with both pages lined, the gold
 * base, the quill and the flourish) in the colours of the site's app icon (web/public/sofer-library-icon.png):
 * on navy, the book white. Shared by make_app_icons.js (the app's icons) and make_play_graphics.js (Google Play's).
 */
const NAVY = '#1F3366';
const GOLD = '#C49A3C';
const WHITE = '#FFFFFF';

// The site's Mark (viewBox 0 0 230 190) with its colours for a navy ground: navy -> white, the ground -> navy
const MARK = `
  <defs><linearGradient id="feather" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${GOLD}"/><stop offset="1" stop-color="${WHITE}"/></linearGradient></defs>
  <path d="M18 40 C50 26 86 28 112 42 L112 132 C86 120 52 118 18 128 Z" fill="${WHITE}"/>
  <path d="M118 42 C144 28 180 26 212 40 L212 128 C178 118 144 120 118 132 Z" fill="none" stroke="${WHITE}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M8 50 L8 140 C42 130 82 132 112 146 L118 146 C148 132 188 130 222 140 L222 50" fill="none" stroke="${GOLD}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M34 56 C56 50 78 52 98 60 M34 74 C56 68 78 70 98 78 M34 92 C56 86 78 88 98 96 M34 110 C56 104 78 106 98 114" fill="none" stroke="${NAVY}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
  <path d="M132 60 C152 52 174 50 198 56 M132 78 C152 70 174 68 198 74 M132 96 C152 88 174 86 198 92 M132 114 C150 107 166 105 182 108" fill="none" stroke="${WHITE}" stroke-width="4" stroke-linecap="round"/>
  <path d="M214 70 C186 92 160 124 140 160 L148 164 C164 128 188 98 214 70 Z" fill="url(#feather)"/>
  <path d="M214 70 C190 98 166 130 144 162" fill="none" stroke="${NAVY}" stroke-width="1.5" opacity="0.7"/>
  <path d="M140 160 L148 164 L139 176 Z" fill="${WHITE}"/>
  <path d="M60 174 C90 160 112 182 138 176" fill="none" stroke="${WHITE}" stroke-width="4" stroke-linecap="round"/>`;
// (the drawing's extent: x 8..222, y 26..182)
const MARK_W = 214;
const MARK_CX = 115;
const MARK_CY = 104;


/** An icon `size` px: ground 'square' | 'rounded' | 'circle' | 'none', the mark `frac` of its width */
function svg(size, ground, frac) {
  const k = (frac * size) / MARK_W;
  const tx = size / 2 - MARK_CX * k;
  const ty = size / 2 - MARK_CY * k;
  const bg = ground === 'square' ? `<rect width="${size}" height="${size}" fill="${NAVY}"/>`
    : ground === 'rounded' ? `<rect width="${size}" height="${size}" rx="${size * 0.2}" fill="${NAVY}"/>`
    : ground === 'circle' ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${NAVY}"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${bg}`
    + `<g transform="translate(${tx} ${ty}) scale(${k})">${MARK}</g></svg>`;
}

module.exports = { NAVY, GOLD, WHITE, MARK, MARK_W, MARK_CX, MARK_CY, svg };
