/** The Gemara's labels (reader/gemaraLabels.js; the files the app downloads: tools/gemara-labels/files): downloaded, read, lined up, drawn */
import fs from 'fs';
import path from 'path';
import * as FileSystem from 'expo-file-system/legacy';
import * as storage from '../storage';
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import renderer, { act } from 'react-test-renderer';
import { MASECHTOS, fingerprint, pieces, placeOf, readPassage, withLabels, wordsOf } from '../reader/gemaraLabels';
import { hasGemaraLabels, labelPassage, sageOf, setGemaraLabel, getGemaraLabels, labelsReport, labelsMissing, GEMARA_LABELS_KEY, LABELS_DIR, _resetGemaraLabels } from '../reader/gemaraLabelsPrefs';
import { GemaraLabelsMenu, describeSage } from '../reader/gemaraLabelsView';
import { STEP_COLORS, sageColor, stepColor } from '../reader/gemaraLabelsColors';
import { markupErrorEmail } from '../reportError';
import { getTheme } from '../StateManager';

const plain = html => html.replace(/<span class="glSource">[^<]*<\/span>/g, '').replace(/<\/?span[^>]*>/g, '');
const ALL = { steps: true, sages: true, sources: true };
const FILES = path.join(__dirname, '../tools/gemara-labels/files');
const file = name => fs.readFileSync(path.join(FILES, `${name}.txt`), 'utf8');
const flush = async () => { for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 0)); } };
const HE = 'אָמַר רַב שֶׁמֶן בַּר אַבָּא אָמַר רַבִּי יוֹחָנָן: אָמַר קְרָא: ״לְקַיֵּים אֵת יְמֵי הַפּוּרִים הָאֵלֶּה בִּזְמַנֵּיהֶם״, זְמַנִּים הַרְבֵּה תִּקְּנוּ לָהֶם.';

// (the release's zip, "unpacked": the files the tests read)
beforeAll(async () => {
  jest.spyOn(storage, 'safeUnzip').mockImplementation(async (zip, dir) => {
    for (const name of ['Megillah', 'Taanit', 'sages']) { await FileSystem.writeAsStringAsync(`${dir}/${name}.txt`, file(name)); }
  });
});
afterAll(() => jest.restoreAllMocks());

describe('the download', () => {
  beforeEach(async () => {
    _resetGemaraLabels();
    await AsyncStorage.clear();
    for (const n of ['Megillah', 'Taanit', 'sages']) { await FileSystem.deleteAsync(`${LABELS_DIR}/${n}.txt`, { idempotent: true }); }
  });

  test('nothing is asked for while the switches are off; then one zip for every masechta', async () => {
    FileSystem.downloadAsync = jest.fn(async () => ({ status: 200 }));
    expect(labelPassage(HE, 'Megillah 2a:8', { steps: false, sages: false, sources: false })).toBe(HE);
    await flush();
    expect(FileSystem.downloadAsync).not.toHaveBeenCalled();
    expect(labelPassage(HE, 'Megillah 2a:8', ALL)).toBe(HE);      // (while it comes)
    labelPassage(HE, 'Taanit 2a:1', ALL);
    await flush();
    expect(FileSystem.downloadAsync).toHaveBeenCalledTimes(1);
    expect(FileSystem.downloadAsync.mock.calls[0][0]).toMatch(/\/gemara-labels-[\d-]+\/gemara-labels\.zip$/);
    expect(labelPassage(HE, 'Megillah 2a:8', ALL)).toContain('glStep_a');
    // (the app opened again, without the internet)
    _resetGemaraLabels();
    labelPassage(HE, 'Megillah 2a:8', ALL);
    await flush();
    expect(FileSystem.downloadAsync).toHaveBeenCalledTimes(1);
    expect(labelPassage(HE, 'Megillah 2a:8', ALL)).toContain('glStep_a');
  });

  test('no internet: the text as it is, not asked again at every passage; the switch asks again', async () => {
    FileSystem.downloadAsync = jest.fn(async () => ({ status: 404 }));
    labelPassage(HE, 'Megillah 2a:8', ALL);
    // (tried a few times, a little apart: downloadPool.js withRetry)
    for (let i = 0; i < 400 && !labelsMissing('Megillah'); i++) { await new Promise(r => setTimeout(r, 20)); }
    const asked = FileSystem.downloadAsync.mock.calls.length;
    expect(labelsMissing('Megillah')).toBe(true);
    expect(labelPassage(HE, 'Megillah 2a:8', ALL)).toBe(HE);
    await flush();
    expect(FileSystem.downloadAsync).toHaveBeenCalledTimes(asked);
    let menu;
    act(() => { setGemaraLabel('steps', true); });
    labelPassage(HE, 'Megillah 2a:8', ALL);
    for (let i = 0; i < 400 && !labelsMissing('Megillah'); i++) { await new Promise(r => setTimeout(r, 20)); }
    act(() => { menu = renderer.create(<GemaraLabelsMenu title="Megillah" theme={getTheme('white')} themeStr="white" interfaceLanguage="english" />); });
    expect(JSON.stringify(menu.toJSON())).toContain('Connect to the internet');
    act(() => menu.unmount());
    FileSystem.downloadAsync = jest.fn(async () => ({ status: 200 }));
    setGemaraLabel('steps', false);
    labelPassage(HE, 'Megillah 2a:8', ALL);
    await flush();
    expect(labelsMissing('Megillah')).toBe(false);
    expect(labelPassage(HE, 'Megillah 2a:8', ALL)).toContain('glStep_a');
  }, 15000);
});

/** With the files here, as after the first time */
const withFiles = async () => {
  FileSystem.downloadAsync = jest.fn(async () => ({ status: 200 }));
  labelPassage(HE, 'Megillah 2a:8', ALL);
  await flush();
};
const passage = words => ({ words, print: fingerprint(words) });

describe('a passage', () => {
  const html = 'אָמַר רַבָּה: <b>מַאי</b> טַעְמָא? — דִּכְתִיב';
  const { print } = passage(wordsOf(html));
  const packed = `${print}:s0q2A4/e0/1.1.0`;

  test('its words are counted without tags, dashes or nikud', () => {
    expect(wordsOf(html)).toHaveLength(5);
    expect(pieces(html).filter(p => p.word >= 0).map(p => p.word)).toEqual([0, 1, 2, 3, 4]);
    expect(pieces(html).map(p => p.parts.join('')).join('')).toBe(html);
  });

  test('drawn: the steps, the sage inside his step, the source before it; the unsure step fainter', () => {
    const got = withLabels(html, readPassage(packed, wordsOf(html)), ALL, () => 'A3');
    expect(got).toBe('<span class="glSource">מימרא\u00a0</span><span class="glStep_s">אָמַר <span class="glSage_A3" data-sage="0">רַבָּה:</span></span> '
      + '<b><span class="glStep_q">מַאי</span></b><span class="glStep_q"> טַעְמָא?</span> — <span class="glStep_a0">דִּכְתִיב</span>');
    expect(plain(got)).toBe(html);
  });

  test('other words: no labels', () => {
    expect(readPassage(packed, wordsOf('אמר רבא מאי טעמא דכתיב'))).not.toBeNull();       // (the same first letters)
    expect(readPassage(packed, wordsOf('אמר ליה רבה מאי טעמא דכתיב'))).toBeNull();
    expect(withLabels(html, null, ALL)).toBe(html);
  });

  test('the fingerprint sees every word of a long passage', () => {
    const words = Array(60).fill('אבא');
    words.forEach((_, i) => {
      expect(fingerprint(words.map((w, j) => (i === j ? 'בבא' : w)))).not.toBe(fingerprint(words));
    });
  });

  test('a source that goes on from the passage before is not named again', () => {
    expect(withLabels(html, readPassage(`${print}:/m-0/`, wordsOf(html)), ALL)).toBe(html);
  });
});

describe('the files', () => {
  test('all 37 masechtos, each passage readable, its places inside it', () => {
    expect(fs.readdirSync(FILES).map(f => f.slice(0, -4)).filter(f => f !== 'sages').sort()).toEqual([...MASECHTOS].sort());
    expect(MASECHTOS.size).toBe(37);
    const bad = [];
    for (const title of MASECHTOS) {
      file(title).split('\n').forEach((amud, a) => amud.split(';').forEach((p, s) => {
        if (p && !/^[0-9a-zA-Z]{3}(,[0-9a-zA-Z]{3})*:([sqaktpzSQAKTP]-?\d+)*\/([mbegzMBEG]-?\d+)*\/(\??\d+\.\d+\.\d+(,|(?=\||$)))*(\|[0-9a-zA-Z]{3}.*)?$/.test(p)) { bad.push(`${title} ${a} ${s}: ${p.slice(0, 80)}`); }
      }));
    }
    expect(bad).toEqual([]);
  });

  test('only a masechta of the Bavli has them', () => {
    expect(hasGemaraLabels('Megillah')).toBe(true);
    expect(hasGemaraLabels('Rashi on Megillah')).toBe(false);
    expect(hasGemaraLabels('Mishnah Megillah')).toBe(false);
    expect(hasGemaraLabels(undefined)).toBe(false);
    expect(placeOf('Bava Metzia 2b:3')).toEqual({ title: 'Bava Metzia', amud: 3, segment: 2 });
    expect(placeOf('Rashi on Megillah 2a:5:1')).toBeNull();
  });

  test('a passage of Megillah as the app has it (William Davidson, with nikud)', async () => {
    await withFiles();
    const he = 'אָמַר רַב שֶׁמֶן בַּר אַבָּא אָמַר רַבִּי יוֹחָנָן: אָמַר קְרָא: ״לְקַיֵּים אֵת יְמֵי הַפּוּרִים הָאֵלֶּה בִּזְמַנֵּיהֶם״, זְמַנִּים הַרְבֵּה תִּקְּנוּ לָהֶם.';
    const got = labelPassage(he, 'Megillah 2a:8', ALL);
    expect(got).toContain('<span class="glStep_a">');
    expect(got).toContain('מימרא');
    const ids = [...got.matchAll(/data-sage="(\d+)"/g)].map(m => sageOf(+m[1]));
    expect(ids.map(x => x.name)).toEqual(['רב שמן בר אבא', 'רבי יוחנן']);
    expect(ids[1]).toMatchObject({ code: 'A2', place: 'e' });
    expect(plain(got)).toBe(he);
    expect(labelPassage(he, 'Megillah 2a:8', { steps: false, sages: false, sources: false })).toBe(he);
  });
});

describe('the Aa menu', () => {
  beforeAll(withFiles);
  const menu = title => {
    let tree;
    act(() => { tree = renderer.create(<GemaraLabelsMenu title={title} theme={getTheme('white')} themeStr="white" interfaceLanguage="english" />); });
    return tree;
  };
  test('off at first; a switch is kept, and shows its key', async () => {
    expect(getGemaraLabels()).toEqual({ steps: false, sages: false, sources: false });
    const tree = menu('Megillah');
    expect(JSON.stringify(tree.toJSON())).not.toContain('Kushya');
    await act(async () => { setGemaraLabel('steps', true); });
    expect(JSON.stringify(tree.toJSON())).toContain('Kushya');
    expect(JSON.stringify(tree.toJSON())).toContain('Computer generated');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(GEMARA_LABELS_KEY, JSON.stringify({ steps: true, sages: false, sources: false }));
    await act(async () => { setGemaraLabel('steps', false); });
  });
  test('a report of a mistake in the markup: the passage and the labels it shows, to SoferBooks', async () => {
    const he = 'אָמַר רַב שֶׁמֶן בַּר אַבָּא אָמַר רַבִּי יוֹחָנָן: אָמַר קְרָא: ״לְקַיֵּים אֵת יְמֵי הַפּוּרִים הָאֵלֶּה בִּזְמַנֵּיהֶם״, זְמַנִּים הַרְבֵּה תִּקְּנוּ לָהֶם.';
    await act(async () => { setGemaraLabel('steps', true); setGemaraLabel('sages', true); });
    const labels = labelsReport(he, 'Megillah 2a:8');
    expect(labels).toMatch(/^Answer: .*…/);
    expect(labels).toContain('= רבי יוחנן (A2, Eretz Yisrael)');
    expect(labels).not.toContain('Memra');       // (that switch is off)
    expect(labels).toMatch(/\nLabels version [\d.]+$/);
    const e = markupErrorEmail({ ref: 'Megillah 2a:8', labels, platform: 'android' });
    expect(e.to).toBe('corrections@soferbooks.com');
    expect(e.body.startsWith('Megillah 2a:8\n\nAnswer')).toBe(true);
    expect(e.body.endsWith('Describe the error:')).toBe(true);
    expect(labelsReport(undefined, 'Genesis 1:1')).toMatch(/^Labels version/);
    await act(async () => { setGemaraLabel('steps', false); setGemaraLabel('sages', false); });
  });
  test('not on another sefer', () => { expect(menu('Genesis').toJSON()).toBeNull(); });

  test('who a sage is', () => {
    const [version, ...lines] = file('sages').split('\n');
    expect(version).toMatch(/^[\d.]+$/);
    const say = row => describeSage(lines.indexOf(row));
    expect(say('רבי יוחנן|A2|e')).toBe('רבי יוחנן\nAmora, generation 2, Eretz Yisrael');
    const by = g => describeSage(lines.findIndex(l => l.split('|')[1] === g)).split('\n')[1];
    expect(by('A2-A3')).toMatch(/^Amora, generation 2\u20133(,|$)/);
    expect(by('A2 / A4')).toMatch(/^Amora, generation 2 or 4(,|$)/);
    expect(by('T5-A1')).toMatch(/^Tanna, generation 5 or Amora, generation 1(,|$)/);
    lines.forEach((l, i) => { if (/^[ZTA]/.test(l.split('|')[1])) { expect(sageColor(sageOf(i).code, 'white')).toBeTruthy(); } expect(describeSage(i)).not.toMatch(/undefined|\[object|\{/); });
  });
});

/** WCAG contrast of two colours */
const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('the colours are the website\'s: six steps, and five times of the sages', () => {
  expect(STEP_COLORS.white).toEqual({ s: '#E7E5E4', q: '#FDE68A', a: '#BBF7D0', k: '#FECACA', t: '#A5F3FC', p: '#DDD6FE' });
  const names = theme => ['Z1', 'Z5', 'T1', 'T6', 'A0', 'A1', 'A3', 'A4', 'A8'].map(g => sageColor(g, theme));
  expect(names('white')).toEqual(['#BE185D', '#BE185D', '#1D4ED8', '#1D4ED8', '#7E22CE', '#15803D', '#15803D', '#B45309', '#B45309']);
  expect(names('black')).toEqual(['#FBCFE8', '#FBCFE8', '#BFDBFE', '#BFDBFE', '#E9D5FF', '#BBF7D0', '#BBF7D0', '#FDE68A', '#FDE68A']);
});
test('the text and the names can be read on every tint, in the three themes', () => {
  const ink = { white: '#000000', cream: '#000000', black: '#FFFFFF' };
  const weak = [];
  for (const [theme, tints] of Object.entries(STEP_COLORS)) {
    for (const code of Object.keys(tints).flatMap(c => [c, `${c}0`])) {
      const tint = stepColor(code, theme);
      if (contrast(ink[theme], tint) < 7) { weak.push(`${theme} ${code}`); }
      for (const g of ['Z1', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']) {
        const c = contrast(sageColor(g, theme), tint);
        // (the website's own pairs: green and brown names on the kushya's red are the lowest, 3.47)
        if (c < 3.4) { weak.push(`${theme} ${code} ${g} ${c.toFixed(1)}`); }
      }
    }
  }
  expect(weak).toEqual([]);
});
