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
const { NAVY, svg } = require('./mark');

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
