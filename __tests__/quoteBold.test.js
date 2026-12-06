/**
 * The words a commentary quotes from the text, bold (reader/quoteBold.js; owner, 2026-12-06): Sofer's own
 * tests (C:\Users\morde\Sofer\tests\test_quote_bold.py) and the app's reading of the main text.
 * SYNTHETIC TEST FIXTURE - not a real text (short made-up passages).
 */
import { boldQuotes, plainWords, strictWords, registerSections, baseFor, withQuotesBold, _resetQuoteBoldForTests, setNoteSources, subscribeQuoteBases } from '../reader/quoteBold';
import { boldDibbur } from '../reader/dibbur';
import { same } from '../extras/wordmatch';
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
  expect(baseFor('Gen 2:1').words).toEqual(words([ch1[0].he, ch1[1].he, ch2[0].he, ch2[1].he]));
  expect(withQuotesBold('פירוש והארץ היתה תהו', 'Gen 2:1')).toBe('פירוש <b>והארץ היתה תהו</b>');
  expect(baseFor('Gen 3:1')).toBeNull();
  expect(withQuotesBold('והארץ היתה תהו', 'Gen 3:1')).toBe('והארץ היתה תהו');   // (not loaded: as it is)
  // (a library update fixes a word of the text: the comment is worked out again from the new text)
  registerSections(['Gen 1', 'Gen 2'], [[ch1[0], { he: 'והים היה שממה', segmentNumber: 2 }], ch2]);
  expect(withQuotesBold('פירוש והארץ היתה תהו', 'Gen 2:1')).toBe('פירוש והארץ היתה תהו');
});

// ---- Sofer 377d1656 (owner, 2026-12-06): two words, one rare word on Tanach, another pasuk's words ----

const PASUK = ['אַשְׁרֵי הָאִישׁ אֲשֶׁר כִּי אִם בְּתוֹרַת יְהוָה חֶפְצוֹ וּבְתוֹרָתוֹ יֶהְגֶּה יוֹמָם'];
const showTanach = (comment, list) => boldQuotes(boldDibbur(comment), words(list), { tanach: true, baseStrict: new Set(list.flatMap(strictWords)) }).html;

test('two words are a quote', () => {
  expect(show('ויקרא. כלומר ולחשך קרא כך.', words(TEXT))).toContain('<b>ולחשך קרא</b>');
});

test('on Tanach one rare word is a quote, but an everyday word is not', () => {
  const html = showTanach('אשרי. ומשעמל בה היא נקראת תורתו וכל יומם.', PASUK);
  expect(html).toContain('<b>תורתו</b>');
  expect(html).not.toContain('<b>יומם</b>');
});

test('one word alone needs Tanach and the same ending', () => {
  expect(show('אשרי. נקראת תורתו.', words(PASUK))).not.toContain('<b>תורתו');   // (not Tanach)
  expect(showTanach('אשרי. זה החפץ.', PASUK)).toBe('<b>אשרי.</b> זה החפץ.');       // (חפצו is not החפץ)
});

test("the words quoting another pasuk after its reference are not bold", () => {
  const html = showTanach('אשרי. כמו שנאמר (ישעיהו לג יח) לבך יהגה אימה: ועוד יהגה בה.', PASUK);
  expect(html).toContain('לבך יהגה אימה');
  expect(html).toContain('ועוד <b>יהגה</b>');
});

test('a word cut by a tag is never bolded in half', () => {
  expect(show('וירא. כמו ויבדל אל<i>ה</i>ים בין.', words(TEXT))).not.toContain('<b>אל</b>');
});

test("the Tanach's shva na and dagesh chazak marks are part of the word", () => {
  // (U+05C8 / U+05C9 inside the Masorah's words: the word was cut in two at them, its quote missed)
  const pasuk = ['וַיִּקְרָא אֱלֹהִים לָאוֹר יוֹם וְ׈לַחֹשֶׁךְ קָרָא לָיְלָה'];
  expect(show('פירוש ולחשך קרא לילה', words(pasuk))).toBe('פירוש <b>ולחשך קרא לילה</b>');
});

test("Tanach from the reader: a book whose categories start with Tanakh", () => {
  registerSections(['Psalms 1'], [PASUK.map((he, i) => ({ he, segmentNumber: i + 1 }))], { tanach: true });
  expect(withQuotesBold('נקראת תורתו', 'Psalms 1:1')).toBe('נקראת <b>תורתו</b>');
  _resetQuoteBoldForTests();
  registerSections(['Avot 1'], [PASUK.map((he, i) => ({ he, segmentNumber: i + 1 }))]);
  expect(withQuotesBold('נקראת תורתו', 'Avot 1:1')).toBe('נקראת תורתו');
});

// ---- Sofer d4694a18 (owner, 2026-12-06): the Name, abbreviations, a word left out or changed ----

test('the Name however written is part of a quote', () => {
  expect(showTanach("אשרי. בתחלה נקראת תורת ה' ואחר כך תורתו.", PASUK)).toContain("<b>תורת ה'</b>");
});

test('a quote goes on past one word left out or changed, but never past a stop', () => {
  expect(show('וירא. ועוד וירא אלהים האור כי טוב שהוא טוב.', words(TEXT))).toContain('<b>וירא אלהים האור כי טוב</b>');
  expect(show('וירא. ועוד וירא אלהים את האורה כי טוב שהוא טוב.', words(TEXT))).toContain('<b>וירא אלהים את האורה כי טוב</b>');
  expect(show('וירא. ועוד וירא אלהים: האור כי טוב.', words(TEXT))).not.toContain('<b>וירא אלהים האור');
});

const GEMARA = ['אמר רבי יוחנן משום רבי שמעון בן יוחי כל העוסק בתורה בלילה הקדוש ברוך הוא מושך עליו חוט של חסד'];

test('an abbreviation quotes the words it stands for', () => {
  const html = show('פירוש. והא דא"ר יוחנן משום רשב"י כל העוסק בתורה, ושהקב"ה מושך עליו.', words(GEMARA));
  expect(html).toContain('<b>דא"ר יוחנן משום רשב"י כל העוסק בתורה</b>');
  expect(html).toContain('<b>ושהקב"ה מושך עליו</b>');
});

test("words written out quote the text's abbreviation", () => {
  expect(show('פירוש. מה שאמר רבי יוחנן כל העוסק בתורה בלילה.', words(['א"ר יוחנן כל העוסק בתורה בלילה'])))
    .toContain('<b>שאמר רבי יוחנן כל העוסק בתורה בלילה</b>');
});

test("ר' with a geresh is רבי", () => {
  expect(show("פירוש. כדאמר ר' יוחנן משום ר' שמעון בן יוחי.", words(GEMARA))).toContain("<b>ר' יוחנן משום ר' שמעון בן יוחי</b>");
});

test('quotation marks stay outside the bold, and a quote never runs past them', () => {
  expect(show('פירוש. כמו שכתוב "וירא אלהים את האור" כי טוב.', words(TEXT))).toContain('"<b>וירא אלהים את האור</b>"');
  // (nor past one word changed, when a quotation mark is between)
  expect(show('פירוש. כמו שכתוב "וירא אלהים" אות האור כי טוב.', words(TEXT))).toContain('"וירא אלהים" <b>אות האור כי טוב</b>');
});

test('a quote ends at a stop even when the text goes on (Sofer 69a1728e)', () => {
  expect(show('פירוש. ויאמר אלהים יהי. אור ויהי אור.', words(TEXT))).not.toMatch(/<b>[^<]*\.[^<]*<\/b>/);
});

test('one word match for everything (extras/wordmatch.js, Sofer wordmatch.py): a prefix before ו / י, the Name', () => {
  expect(same('ויש', 'יש') && same('יש', 'ויש') && same('ויאמר', 'יאמר')).toBe(true);
  expect(same('ויש', 'אש')).toBe(false);
  expect(same('יְהוָה', "ה'") && same('אלוקים', 'אלהים') && same("ר'", 'רבי')).toBe(true);
  expect(same("ד'", 'יהוה')).toBe(false);   // (ד' is no longer the Name: the pieces of ד"ה)
});

test('a supercommentary bolds what it quotes from its commentary', () => {
  const rashi = words(['ויאמר. אמר הקדוש ברוך הוא שיהיה אור גדול בעולם.']);
  expect(show('ויאמר. קשה לו למה כתב שיהיה אור גדול ולא אור סתם.', rashi)).toContain('<b>שיהיה אור גדול</b>');
});

test("a supercommentary under the pasuk: compared with its commentary's comments there, once they have come", async () => {
  const INDEX = {
    'Siftei Chakhamim': { base_text_titles: [{ en: 'Rashi on Genesis' }] },
    'Rashi on Genesis': { base_text_titles: ['Genesis'] },
    Mizrachi: { base_text_titles: ['Genesis'] },
  };
  const asked = [];
  setNoteSources({
    indexOf: t => INDEX[t],
    titleForRef: r => [...Object.keys(INDEX), 'Genesis'].find(t => r.startsWith(t)),
    loadComments: async ref => { asked.push(ref); return ref === 'Rashi on Genesis 1:3' ? ['ויאמר. אמר הקדוש ברוך הוא שיהיה אור גדול בעולם.'] : []; },
  });
  registerSections(['Genesis 1'], [TEXT.map((he, i) => ({ he, segmentNumber: i + 1 }))]);
  const note = 'ויאמר. קשה לו למה כתב שיהיה אור גדול ולא אור סתם.';
  let drawn = 0;
  const off = subscribeQuoteBases(() => { drawn += 1; });
  expect(withQuotesBold(note, 'Genesis 1:3', 'Siftei Chakhamim, Genesis 1:3:1')).toBe(note);   // (loading)
  await new Promise(r => setTimeout(r, 0));
  expect(drawn).toBe(1);
  expect(asked).toEqual(['Rashi on Genesis 1:2', 'Rashi on Genesis 1:3', 'Rashi on Genesis 1:4']);
  expect(withQuotesBold(note, 'Genesis 1:3', 'Siftei Chakhamim, Genesis 1:3:1')).toContain('<b>שיהיה אור גדול</b>');
  // (a commentary on the pasuk itself: compared with the pasuk, as before)
  expect(withQuotesBold('פירוש לאור יום ולחשך', 'Genesis 1:3', 'Mizrachi, Genesis 1:3:1')).toBe('פירוש <b>לאור יום ולחשך</b>');
  off();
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
