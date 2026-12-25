/**
 * learningSchedules/data/aliyot.json: the seven aliyot of each parsha, and of two read together, from
 * @hebcal/leyning (BSD-2-Clause, https://github.com/hebcal/hebcal-leyning). Not a dependency of the app:
 *   npm pack @hebcal/leyning && tar xzf *.tgz, then
 *   node learningSchedules/tools/buildAliyot.mjs <package/dist/esm/aliyot.json.js>
 * Keys: the parsha's place in chokDay.js PARSHIOT_EN ("11"), two together "21+22".
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const BOOKS = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy'];
const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aliyot-')), 'aliyot.mjs');
fs.copyFileSync(process.argv[2], copy);
const table = (await import(pathToFileURL(copy))).default;
const out = {};
for (const x of Object.values(table)) {
  const key = x.combined ? `${x.num1 - 1}+${x.num2 - 1}` : String(x.num - 1);
  out[key] = [1, 2, 3, 4, 5, 6, 7].map(n => `${BOOKS[x.book - 1]} ${x.fullkriyah[n].slice(0, 2).join('-')}`);   // (a third entry is a note: "some sources use ...")
}
const lines = Object.entries(out).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'aliyot.json'), `{\n${lines.join(',\n')}\n}\n`);
console.log(lines.length);
