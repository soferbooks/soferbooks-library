/**
 * The words of the text a comment explains, bold (reader/quoteBold.js): the text a comment is compared with, a
 * supercommentary's commentary, and only Sofer's stored bold ever shown (owner, 2026-12-27).
 * SYNTHETIC TEST FIXTURE - not a real text (short made-up passages).
 */
import * as FileSystem from 'expo-file-system/legacy';
import { registerSections, baseFor, withQuotesBold, _resetQuoteBoldForTests, setNoteSources, subscribeQuoteBases } from '../reader/quoteBold';
import { guardOf, QUOTEBOLD_DIR } from '../reader/storedQuoteBold';
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import TestContextWrapper from '../TestContextWrapper';
import InlineCommentary, { loadCommentText, _clearInlineCommentaryCache } from '../reader/InlineCommentary';
import { setQuotesBold } from '../reader/quoteBoldPrefs';

const TEXT = ['וַיֹּאמֶר אֱלֹהִים יְהִי אוֹר וַיְהִי אוֹר',
  'וַיַּרְא אֱלֹהִים אֶת הָאוֹר כִּי טוֹב וַיַּבְדֵּל אֱלֹהִים בֵּין הָאוֹר וּבֵין הַחֹשֶׁךְ',
  'וַיִּקְרָא אֱלֹהִים לָאוֹר יוֹם וְלַחֹשֶׁךְ קָרָא לָיְלָה'];
const segments = list => list.map((he, i) => ({ he, segmentNumber: i + 1 }));
const flush = () => new Promise(r => setTimeout(r, 0));
const store = async (title, comments) => {
  await FileSystem.makeDirectoryAsync(QUOTEBOLD_DIR, { intermediates: true });
  await FileSystem.writeAsStringAsync(`${QUOTEBOLD_DIR}/${title}.json`, JSON.stringify({ title, v: 1, code: 'x', comments }));
};

beforeEach(async () => {
  _resetQuoteBoldForTests();
  setQuotesBold(true);   // (off until the reader turns it on)
  await FileSystem.deleteAsync(QUOTEBOLD_DIR, { idempotent: true });
});

test('the main text: on Tanach two pesukim before (from the chapter before too) and one after; elsewhere its own and the next', () => {
  const ch1 = segments(['בראשית ברא אלהים את השמים', 'והארץ היתה תהו ובהו']);
  const ch2 = segments(['ויכלו השמים והארץ וכל צבאם', 'ויכל אלהים ביום השביעי', 'ויברך אלהים את יום השביעי']);
  registerSections(['Gen 1', 'Gen 2'], [ch1, ch2], { tanach: true });
  expect(baseFor('Gen 2:1').htmls).toEqual([ch1[0].he, ch1[1].he, ch2[0].he, ch2[1].he]);
  expect(baseFor('Gen 3:1')).toBeNull();
  // (the last pasuk of a chapter: the next chapter's first, when it is loaded)
  expect(baseFor('Gen 1:2').htmls).toEqual([ch1[0].he, ch1[1].he, ch2[0].he]);
  // (a library update fixes a word of the text: the new text)
  registerSections(['Gen 1', 'Gen 2'], [[ch1[0], { he: 'והים היה שממה', segmentNumber: 2 }], ch2], { tanach: true });
  expect(baseFor('Gen 2:1').htmls[1]).toBe('והים היה שממה');
  // (not Tanach: its own passage and the next only)
  _resetQuoteBoldForTests();
  registerSections(['Avot 1'], [ch2]);
  expect(baseFor('Avot 1:2').htmls).toEqual([ch2[1].he, ch2[2].he]);
});

test("a supercommentary under the pasuk: its stored bold is for its commentary's comments there and on the next, once they have come", async () => {
  const INDEX = {
    'Siftei Chakhamim': { base_text_titles: [{ en: 'Rashi on Genesis' }] },
    'Rashi on Genesis': { base_text_titles: ['Genesis'] },
  };
  const rashi = 'ויאמר. אמר הקדוש ברוך הוא שיהיה אור גדול בעולם.';
  const asked = [];
  setNoteSources({
    indexOf: t => INDEX[t],
    titleForRef: r => [...Object.keys(INDEX), 'Genesis'].find(t => r.startsWith(t)),
    loadComments: async ref => { asked.push(ref); return ref === 'Rashi on Genesis 1:3' ? [rashi] : []; },
  });
  registerSections(['Genesis 1'], [segments(TEXT)]);
  const note = 'ויאמר. קשה לו למה כתב שיהיה אור גדול ולא אור סתם.';
  const ref = 'Siftei Chakhamim, Genesis 1:3:1';
  await store('Siftei Chakhamim', { [ref]: [guardOf(note, [rashi]), [['שיהיה אור גדול', 0]]] });
  let drawn = 0;
  const off = subscribeQuoteBases(() => { drawn += 1; });
  expect(withQuotesBold(note, 'Genesis 1:3', ref, note)).toBe(note);   // (its commentary loading)
  await flush();
  expect(drawn).toBe(1);
  expect(asked).toEqual(['Rashi on Genesis 1:3', 'Rashi on Genesis 1:4']);
  expect(withQuotesBold(note, 'Genesis 1:3', ref, note)).toBe(note);   // (its stored bold being read)
  await flush(); await flush();
  expect(drawn).toBe(2);
  expect(withQuotesBold(note, 'Genesis 1:3', ref, note)).toContain('<b>שיהיה אור גדול</b>');
  off();
});

describe('shown under the passage, and Settings\' Bold / Plain', () => {
  const boldTexts = inst => inst.root.findAllByType(Text)
    .filter(t => t.props.style && [].concat(t.props.style).some(s => s && s.fontWeight === 'bold'))
    .map(t => [].concat(t.props.children).join(''));

  test('the quote is bold with the dibbur; Plain: only the dibbur', async () => {
    _clearInlineCommentaryCache();
    registerSections(['Gen 1'], [segments(TEXT)]);
    const ref = 'Rashi on Gen 1:3:1';
    const links = [{ sourceRef: ref, anchorRef: 'Gen 1:3', category: 'Commentary', collectiveTitle: 'Rashi' }];
    const raw = 'ויקרא. פירוש שקרא שמו כמו שכתוב לאור יום ולחשך קרא לילה וכך הוא.';
    setNoteSources({ indexOf: () => null, titleForRef: r => (r.startsWith('Rashi') ? 'Rashi on Gen' : 'Gen'), loadComments: async () => [] });
    await store('Rashi on Gen', { [ref]: [guardOf(raw, [TEXT[2]]), [['לאור יום ולחשך קרא לילה', 0]]] });
    await loadCommentText(ref, async () => ({ result: { he: raw, en: '' } }));
    let inst;
    act(() => { inst = renderer.create(<TestContextWrapper child={InlineCommentary} childProps={{ links, sourceKey: 'Rashi' }} />); });
    await act(async () => { await flush(); await flush(); });
    expect(boldTexts(inst)).toEqual(['ויקרא.', 'לאור יום ולחשך קרא לילה']);
    act(() => setQuotesBold(false));
    expect(boldTexts(inst)).toEqual(['ויקרא.']);
    act(() => setQuotesBold(true));
    act(() => inst.unmount());
  });
});
