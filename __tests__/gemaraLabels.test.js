/** The Gemara's labels (reader/gemaraLabels.js, extras/gemaraLabels): read, lined up, drawn */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import renderer, { act } from 'react-test-renderer';
import { fingerprint, pieces, placeOf, readPassage, withLabels, wordsOf } from '../reader/gemaraLabels';
import { hasGemaraLabels, labelPassage, sageOf, setGemaraLabel, getGemaraLabels, labelsReport, GEMARA_LABELS_KEY } from '../reader/gemaraLabelsPrefs';
import { MASECHTOS } from '../extras/gemaraLabels';
import { GemaraLabelsMenu, describeSage } from '../reader/gemaraLabelsView';
import { STEP_COLORS, sageColor, stepColor } from '../reader/gemaraLabelsColors';
import { markupErrorEmail } from '../reportError';
import { getTheme } from '../StateManager';

const plain = html => html.replace(/<span class="glSource">[^<]*<\/span>/g, '').replace(/<\/?span[^>]*>/g, '');
const ALL = { steps: true, sages: true, sources: true };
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
    expect(Object.keys(MASECHTOS)).toHaveLength(37);
    const bad = [];
    for (const [title, read] of Object.entries(MASECHTOS)) {
      read().split('\n').forEach((amud, a) => amud.split(';').forEach((p, s) => {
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

  test('a passage of Megillah as the app has it (William Davidson, with nikud)', () => {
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
    const lines = require('../extras/gemaraLabels/sages').split('\n');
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
test('the text and the names can be read on every tint, in the three themes', () => {
  const ink = { white: '#000000', cream: '#000000', black: '#FFFFFF' };
  const weak = [];
  for (const [theme, tints] of Object.entries(STEP_COLORS)) {
    for (const code of Object.keys(tints).flatMap(c => [c, `${c}0`])) {
      const tint = stepColor(code, theme);
      if (contrast(ink[theme], tint) < 7) { weak.push(`${theme} ${code}`); }
      for (const g of ['Z1', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']) {
        const c = contrast(sageColor(g, theme), tint);
        if (c < 4) { weak.push(`${theme} ${code} ${g} ${c.toFixed(1)}`); }
      }
    }
  }
  expect(weak).toEqual([]);
});
