/**
 * The app's copies of Sofer's fonts are the current ones (scripts/refresh-fonts.py; owner, 2026-12-17: "Fonts: always
 * the latest"). Run only where SoferShared and Python with fontTools are (not on GitHub).
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const shared = path.join(process.env.SOFER_SHARED || 'C:\\Users\\morde\\SoferShared', 'fonts');
const python = process.platform === 'win32' ? 'python' : 'python3';
const hasFontTools = () => spawnSync(python, ['-c', 'import fontTools'], { encoding: 'utf8' }).status === 0;
const run = fs.existsSync(shared) && hasFontTools() ? test : test.skip;

run("the app's fonts are SoferShared's current ones (else: python scripts/refresh-fonts.py)", () => {
  const got = spawnSync(python, [path.join(__dirname, '..', 'scripts', 'refresh-fonts.py'), '--check'], { encoding: 'utf8' });
  expect(got.stdout).toContain("the app's fonts are the current ones");
}, 120000);
