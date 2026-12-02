/**
 * The app's icons, drawn from the site's logo (Sofer web/src/components/Logo.tsx Mark: the open sefer with both pages
 * lined, the gold base, the quill and the flourish), in the colours of the site's app icon (web/public/
 * sofer-library-icon.png): on navy, the book white. Owner, 2026-12-02: "can the app logo match our site logo".
 *
 *   node tools/icons/make_app_icons.js <dir with node_modules/@resvg/resvg-js>
 *
 * Writes every Android launcher icon (square, round and the adaptive foreground, each density) and every iOS
 * AppIcon at the size of the file already there (iOS's without alpha: App Store Connect refuses it, so they are
 * flattened onto navy). resvg (MPL-2.0) renders the SVG; PNGs are written as resvg gives them.
 */
const fs = require('fs');
const path = require('path');

const resvgDir = process.argv[2];
if (!resvgDir) { console.error('usage: node make_app_icons.js <dir with @resvg/resvg-js installed>'); process.exit(1); }
const { Resvg } = require(path.join(resvgDir, 'node_modules', '@resvg', 'resvg-js'));

const ROOT = path.resolve(__dirname, '..', '..');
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

const render = (s, size) => new Resvg(s, { fitTo: { mode: 'width', value: size } }).render().asPng();

/** A PNG's width and height (its IHDR) */
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const written = [];
const write = (file, buf) => { fs.writeFileSync(file, buf); written.push(path.relative(ROOT, file)); };

// Android: each density's launcher icons, at the sizes already there
const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
for (const d of fs.readdirSync(RES).filter(n => n.startsWith('mipmap-') && !n.includes('anydpi'))) {
  const dir = path.join(RES, d);
  const pick = (name, ground, frac) => {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) { return; }
    const { w } = pngSize(file);
    write(file, render(svg(w, ground, frac), w));
  };
  pick('ic_launcher.png', 'rounded', 0.70);           // (as the site's app icon)
  pick('ic_launcher_round.png', 'circle', 0.62);
  // (the adaptive icon's front layer, on the navy launcher_background: inside the 66 of 108 the launchers show)
  pick('ic_launcher_foreground.png', 'none', 0.58);
}

// iOS: every AppIcon image at its own size, flattened onto navy (no alpha)
const IOS = path.join(ROOT, 'ios', 'ReaderApp', 'Images.xcassets', 'AppIcon.appiconset');
const rgbFiles = [];
for (const name of fs.readdirSync(IOS).filter(n => n.endsWith('.png'))) {
  const file = path.join(IOS, name);
  const { w } = pngSize(file);
  write(file, render(svg(w, 'square', 0.70), w));
  rgbFiles.push(file);
}
fs.writeFileSync(path.join(__dirname, '.ios-icons-to-flatten.json'), JSON.stringify(rgbFiles));
console.log(written.length, 'icons written');
