/**
 * The words a commentary quotes from the text, bold (reader/quoteBold.js; owner, 2026-12-06): Sofer's own
 * tests (C:\Users\morde\Sofer\tests\test_quote_bold.py) and the app's reading of the main text.
 * SYNTHETIC TEST FIXTURE - not a real text (short made-up passages).
 */
import { boldQuotes, plainWords, registerSections, baseFor, withQuotesBold, _resetQuoteBoldForTests } from '../reader/quoteBold';
import { boldDibbur } from '../reader/dibbur';
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import TestContextWrapper from '../TestContextWrapper';
import InlineCommentary, { loadCommentText, _clearInlineCommentaryCache } from '../reader/InlineCommentary';
import { setQuotesBold } from '../reader/quoteBoldPrefs';

const TEXT = ['וַיֹּאמֶר אֱלֹהִים יְהִי אוֹר וַיְהִי אוֹר',
  'וַיַּרְא אֱלֹהִים אֶת הָאוֹר כִּי טוֹב וַיַּבְדֵּל אֱלֹהִים בֵּין הָאוֹר וּבֵין הַחֹשֶׁךְ',
  'וַיִּקְרָא אֱלֹהִים לָאוֹר יוֹם וְלַחֹשֶׁךְ קָרָא לָיְלָה'];
const words = list => list.flatMap(plainWords);
// (as the app shows a comment: its dibbur hamaschil made bold first, then the quotes)
const show = (comment, base) => boldQuotes(boldDibbur(comment), base).html;

beforeEach(() => _resetQuoteBoldForTests());

test('a quote of its passage is bold, the dibbur hamaschil bold as before', () => {
  const html = show('ויקרא. פירוש שקרא שמו כמו שכתוב לאור יום ולחשך קרא לילה וכך הוא.', words(TEXT));
  expect(html.startsWith('<b>ויקרא.</b>')).toBe(true);
  expect(html).toContain('<b>לאור יום ולחשך קרא לילה</b>');
});

test('a quote of a passage before it counts, and spelling and prefixes do not matter', () => {
  // (Rashi going back to an earlier pasuk; full spelling, a ו prefix)
  expect(show('ויקרא. עוד פירוש על מה שנאמר למעלה וירא אלוהים את האור כי טוב שהוא טוב.', words(TEXT)))
    .toContain('<b>וירא אלוהים את האור כי טוב</b>');
});

test('common words and short runs are not quotes, nor text far away', () => {
  const comment = 'אמר כי לא הוא כך. ועוד אף על פי כן. ויבדל אלהים בין';
  expect(boldQuotes(comment, words([TEXT[0]])).html).not.toContain('<b>');
  // (far: a passage seven before is not looked at)
  registerSections(['Gen 1'], [['ויבדל אלהים בין', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', TEXT[0]].map((he, i) => ({ he, segmentNumber: i + 1 }))]);
  expect(withQuotesBold(comment, 'Gen 1:8')).not.toContain('<b>');
});

test('marked words and references are left alone', () => {
  const html = boldQuotes('<b>וירא אלהים.</b> כתוב (וירא אלהים את האור) כי טוב.', words(TEXT)).html;
  expect(html).not.toContain('(<b>');
  expect(html).not.toContain('</b>)');
  expect(html.startsWith('<b>וירא אלהים.</b>')).toBe(true);
  // (a word in another tag: never made bold; a run never crosses a tag)
  expect(boldQuotes('<i>וירא אלהים את האור</i>', words(TEXT)).html).toBe('<i>וירא אלהים את האור</i>');
  expect(boldQuotes('וירא אלהים <small>x</small> את האור כי טוב', words(TEXT)).html)
    .toBe('<b>וירא אלהים</b> <small>x</small> <b>את האור כי טוב</b>');
});

test('וגו׳ and וכו׳ are never part of a quote', () => {
  expect(boldQuotes('כתוב וירא אלהים את האור וגו׳ שם', words(TEXT)).html).toBe('כתוב <b>וירא אלהים את האור</b> וגו׳ שם');
});

test('the Gemara looks at the whole amud', () => {
  const amud = ['מאימתי קורין את שמע בערבין', 'א', 'ב', 'ג', 'ד', 'ה', 'ו'];
  registerSections(['Berakhot 2a'], [amud.map((he, i) => ({ he, segmentNumber: i + 1 }))]);
  expect(withQuotesBold('ו. והא דתני מאימתי קורין את שמע בערבין ברישא.', 'Berakhot 2a:7'))
    .toContain('<b>מאימתי קורין את שמע בערבין</b>');
});

test('the main text: three passages before (from the chapter before too) and one after; new text, new answer', () => {
  const ch1 = [{ he: 'בראשית ברא אלהים את השמים', segmentNumber: 1 }, { he: 'והארץ היתה תהו ובהו', segmentNumber: 2 }];
  const ch2 = [{ he: 'ויכלו השמים והארץ וכל צבאם', segmentNumber: 1 }, { he: 'ויכל אלהים ביום השביעי', segmentNumber: 2 }];
  registerSections(['Gen 1', 'Gen 2'], [ch1, ch2]);
  expect(baseFor('Gen 2:1')).toEqual(words([ch1[0].he, ch1[1].he, ch2[0].he, ch2[1].he]));
  expect(withQuotesBold('פירוש והארץ היתה תהו', 'Gen 2:1')).toBe('פירוש <b>והארץ היתה תהו</b>');
  expect(baseFor('Gen 3:1')).toBeNull();
  expect(withQuotesBold('והארץ היתה תהו', 'Gen 3:1')).toBe('והארץ היתה תהו');   // (not loaded: as it is)
  // (a library update fixes a word of the text: the comment is worked out again from the new text)
  registerSections(['Gen 1', 'Gen 2'], [[ch1[0], { he: 'והארץ היתה שממה', segmentNumber: 2 }], ch2]);
  expect(withQuotesBold('פירוש והארץ היתה תהו', 'Gen 2:1')).toBe('פירוש והארץ היתה תהו');
});

describe('shown under the passage, and Settings\' Bold / Plain', () => {
  const boldTexts = inst => inst.root.findAllByType(Text)
    .filter(t => t.props.style && [].concat(t.props.style).some(s => s && s.fontWeight === 'bold'))
    .map(t => [].concat(t.props.children).join(''));

  test('the quote is bold with the dibbur; Plain: only the dibbur', async () => {
    _clearInlineCommentaryCache();
    registerSections(['Gen 1'], [TEXT.map((he, i) => ({ he, segmentNumber: i + 1 }))]);
    const ref = 'Rashi on Gen 1:3:1';
    const links = [{ sourceRef: ref, anchorRef: 'Gen 1:3', category: 'Commentary', collectiveTitle: 'Rashi' }];
    await loadCommentText(ref, async () => ({ result: { he: 'ויקרא. פירוש שקרא שמו כמו שכתוב לאור יום ולחשך קרא לילה וכך הוא.', en: '' } }));
    let inst;
    act(() => { inst = renderer.create(<TestContextWrapper child={InlineCommentary} childProps={{ links, sourceKey: 'Rashi' }} />); });
    await act(async () => {});
    expect(boldTexts(inst)).toEqual(['ויקרא.', 'לאור יום ולחשך קרא לילה']);
    act(() => setQuotesBold(false));
    expect(boldTexts(inst)).toEqual(['ויקרא.']);
    act(() => setQuotesBold(true));
    act(() => inst.unmount());
  });
});
