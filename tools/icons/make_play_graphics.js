/**
 * Google Play's icon and feature graphic, drawn as the app's own icons and the site are (owner, 2026-12-08: "can u
 * make them same as the actual site"): the site's logo mark (mark.js) on navy, and in the feature graphic beside it
 * the name in Cinzel, the site's logo lettering (SIL OFL), as the site's header has SOFER with its tagline.
 *
 *   node tools/icons/make_play_graphics.js <dir with node_modules/@resvg/resvg-js> <Cinzel .ttf>
 *
 * Writes play-store/graphics/icon-512.png (512 x 512, the whole square navy: Play rounds its corners itself) and
 * play-store/graphics/feature-graphic-1024x500.png. resvg (MPL-2.0) renders them.
 */
const fs = require('fs');
const path = require('path');
const { NAVY, GOLD, WHITE, MARK, MARK_W, MARK_CX, MARK_CY, svg } = require('./mark');

const [resvgDir, cinzel] = process.argv.slice(2);
if (!resvgDir || !cinzel) {
  console.error('usage: node make_play_graphics.js <dir with @resvg/resvg-js installed> <Cinzel .ttf>');
  process.exit(1);
}
const { Resvg } = require(path.join(resvgDir, 'node_modules', '@resvg', 'resvg-js'));
const OUT = path.resolve(__dirname, '..', '..', 'play-store', 'graphics');

const render = (s, width) => new Resvg(s, {
  fitTo: { mode: 'width', value: width },
  font: { fontFiles: [cinzel], loadSystemFonts: false, defaultFontFamily: 'Cinzel' },
}).render().asPng();

// The icon: as the app's launcher icon, on the whole square
fs.writeFileSync(path.join(OUT, 'icon-512.png'), render(svg(512, 'square', 0.70), 512));

// The feature graphic: the mark on the left, the name beside it - SOFERBOOKS in white, LIBRARY in gold, the
// tagline under them (as the site's header: the name, the tagline in gold, spaced)
const W = 1024;
const H = 500;
const markW = 330;
const k = markW / MARK_W;
const mx = 70;
const tx = mx + markW / 2 - MARK_CX * k;
const ty = H / 2 - MARK_CY * k;
const textX = mx + markW + 50;
const feature = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${NAVY}"/>
  <g transform="translate(${tx} ${ty}) scale(${k})">${MARK}</g>
  <text x="${textX}" y="222" font-family="Cinzel" font-weight="700" font-size="64" letter-spacing="2.5" fill="${WHITE}">SOFERBOOKS</text>
  <text x="${textX}" y="296" font-family="Cinzel" font-weight="700" font-size="64" letter-spacing="2.5" fill="${GOLD}">LIBRARY</text>
  <text x="${textX + 2}" y="346" font-family="Cinzel" font-weight="600" font-size="22" letter-spacing="5" fill="${GOLD}">JEWISH TEXTS, OFFLINE</text>
</svg>`;
fs.writeFileSync(path.join(OUT, 'feature-graphic-1024x500.png'), render(feature, W));
console.log('written: icon-512.png, feature-graphic-1024x500.png');
