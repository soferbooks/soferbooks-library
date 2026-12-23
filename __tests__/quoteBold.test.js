/**
 * The words of the text a comment explains, bold (reader/quoteBold.js; owner, 2026-12-06 / 2026-12-07): Sofer's
 * own tests (C:\Users\morde\Sofer\tests\test_quote_bold.py, to f59230e2) and the app's reading of the main text.
 * SYNTHETIC TEST FIXTURE - not a real text (short made-up passages).
 */
import { boldQuotes, plainWords, textWords, strictOf, rare, isGrammarian, registerSections, baseFor, withQuotesBold, _resetQuoteBoldForTests, setNoteSources, subscribeQuoteBases } from '../reader/quoteBold';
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
const words = list => textWords(list);
const count = (html, s) => html.split(s).length - 1;

/** As Sofer's apply: the passages `units` (a chapter, or an amud), the comments on passage `n` (from 1), each
 *  shown as the app shows it - its dibbur hamaschil made bold first, then the words it explains */
const apply = (units, n, comments, { tanach = false, sec = tanach ? 'Genesis 1' : 'Berakhot 2a', commentary = 'Rashi' } = {}) => {
  registerSections([sec], [units.map((he, i) => ({ he, segmentNumber: i + 1 }))], { tanach });
  return comments.map((c, i) => withQuotesBold(boldDibbur(c), `${sec}:${n}`, `${commentary} on ${sec}:${n}:${i + 1}`));
};

beforeEach(() => { _resetQuoteBoldForTests(); setQuotesBold(true); });   // (off until the reader turns it on)

test('a quote of its passage is bold, the dibbur hamaschil bold as before', () => {
  const [html] = apply(TEXT, 3, ['ויקרא. פירוש שקרא שמו כמו שכתוב לאור יום ולחשך קרא לילה וכך הוא.']);
  expect(html.startsWith('<b>ויקרא.</b>')).toBe(true);
  expect(html).toContain('<b>לאור יום ולחשך קרא לילה</b>');
});

test('on Tanach going back a pasuk to explain it again counts, and spelling and prefixes do not matter', () => {
  const comment = 'ויקרא. עוד פירוש על מה שנאמר למעלה וירא אלוהים את האור כי טוב שהוא טוב.';
  expect(apply(TEXT, 3, [comment], { tanach: true })[0]).toContain('<b>וירא אלוהים את האור כי טוב</b>');
  _resetQuoteBoldForTests();
  expect(apply(TEXT, 3, [comment])[0]).not.toContain('<b>וירא');   // (not Tanach: only its own line and the next)
});

test('far text is never bold', () => {
  const far = ['ויבדל אלהים בין', 'שלום', 'שלום', 'שלום', 'שלום', 'שלום', 'שלום', TEXT[0]];
  const [html] = apply(far, 8, ['אמר כי לא הוא כך. ועוד אף על פי כן. ויבדל בין']);
  expect(html).not.toContain('<b>ויבדל');
  expect(html).not.toContain('<b>בין');
});

test('marked words and references are left alone', () => {
  const html = boldQuotes('<b>וירא אלהים.</b> כתוב (וירא אלהים את האור) כי טוב.', words(TEXT)).html;
  expect(html).not.toContain('(<b>');
  expect(html).not.toContain('</b>)');
  expect(html.startsWith('<b>וירא אלהים.</b>')).toBe(true);
  // (a word in another tag: never made bold)
  expect(boldQuotes('<i>וירא אלהים את האור</i>', words(TEXT)).html).toBe('<i>וירא אלהים את האור</i>');
});

test('וגו׳ and וכו׳ are never part of a quote', () => {
  expect(boldQuotes('כתוב וירא אלהים את האור וגו׳ שם', words(TEXT)).html).toBe('כתוב <b>וירא אלהים את האור</b> וגו׳ שם');
});

test('the Gemara elsewhere on the amud is not bold (owner, 2026-12-07: "I only wanted on THIS Gemara")', () => {
  const amud = ['מאימתי קורין את שמע בערבין', 'א', 'ב', 'ג', 'ד', 'ה', 'משעה שהכהנים נכנסים'];
  const [html] = apply(amud, 7, ['משעה. והא דתני מאימתי קורין את שמע בערבין ברישא, שהכהנים נכנסים לאכול.']);
  expect(html).not.toContain('<b>מאימתי');
  expect(html).toContain('<b>שהכהנים נכנסים</b>');
});

test('the words it explains in order, one or several, its explanation between them plain (Makkos 13a)', () => {
  const [html] = apply(['אַלְמָנָה וּגְרוּשָׁה חַיָּיבִין עָלֶיהָ מִשּׁוּם שְׁנֵי שֵׁמוֹת'], 1,
    ['אלמנה וגרושה - שנתאלמנה מאיש אחד ונתגרשה מאיש אחר חייבין עליה שתי מלקות משום שני שמות משום שתי אזהרות:'],
    { sec: 'Makkot 13a' });
  expect(html.startsWith('<b>אלמנה וגרושה</b> - שנתאלמנה')).toBe(true);
  expect(html).toContain('<b>חייבין עליה</b> שתי מלקות <b>משום שני שמות</b> משום שתי');
});

test('the main text: on Tanach two pesukim before (from the chapter before too) and one after; elsewhere its own and the next; new text, new answer', () => {
  const ch1 = [{ he: 'בראשית ברא אלהים את השמים', segmentNumber: 1 }, { he: 'והארץ היתה תהו ובהו', segmentNumber: 2 }];
  const ch2 = [{ he: 'ויכלו השמים והארץ וכל צבאם', segmentNumber: 1 }, { he: 'ויכל אלהים ביום השביעי', segmentNumber: 2 },
    { he: 'ויברך אלהים את יום השביעי', segmentNumber: 3 }];
  registerSections(['Gen 1', 'Gen 2'], [ch1, ch2], { tanach: true });
  const base = baseFor('Gen 2:1');
  expect([...base.words]).toEqual([...words([ch1[0].he, ch1[1].he, ch2[0].he, ch2[1].he])]);
  expect(base.own).toEqual([9, 14]);
  expect(withQuotesBold('פירוש והארץ היתה תהו', 'Gen 2:1')).toBe('פירוש <b>והארץ היתה תהו</b>');
  expect(baseFor('Gen 3:1')).toBeNull();
  expect(withQuotesBold('והארץ היתה תהו', 'Gen 3:1')).toBe('והארץ היתה תהו');   // (not loaded: as it is)
  // (the last pasuk of a chapter: the next chapter's first, when it is loaded)
  expect([...baseFor('Gen 1:2').words]).toEqual([...words([ch1[0].he, ch1[1].he, ch2[0].he])]);
  // (a library update fixes a word of the text: the comment is worked out again from the new text)
  registerSections(['Gen 1', 'Gen 2'], [[ch1[0], { he: 'והים היה שממה', segmentNumber: 2 }], ch2], { tanach: true });
  expect(withQuotesBold('פירוש והארץ היתה תהו', 'Gen 2:1')).toBe('פירוש והארץ היתה תהו');
  // (not Tanach: its own passage and the next only)
  _resetQuoteBoldForTests();
  registerSections(['Avot 1'], [ch2]);
  expect([...baseFor('Avot 1:2').words]).toEqual([...words([ch2[1].he, ch2[2].he])]);
});

test('two words are a quote', () => {
  expect(apply(TEXT, 3, ['ויקרא. כלומר ולחשך קרא כך.'])[0]).toContain('<b>ולחשך קרא</b>');
});

const PASUK = ['אַשְׁרֵי הָאִישׁ אֲשֶׁר כִּי אִם בְּתוֹרַת יְהוָה חֶפְצוֹ וּבְתוֹרָתוֹ יֶהְגֶּה יוֹמָם'];

test('one word of its own pasuk in order is bold, but not a word before', () => {
  const [html] = apply(PASUK, 1, ['בתורת. ומשעמל בה היא נקראת תורתו וכל יומם וגם האיש.'], { tanach: true });
  expect(html).toContain('<b>תורתו</b>');
  expect(html).toContain('<b>יומם</b>');
  expect(html).not.toContain('<b>האיש</b>');   // (before the words it is explaining)
});

test('a little word alone only as the very next word', () => {
  expect(apply(PASUK, 1, ['אשרי. כלומר אם טוב לו.'], { tanach: true })[0]).not.toContain('<b>אם</b>');
});

test('the words quoting another pasuk after its reference are not bold', () => {
  const [html] = apply(PASUK, 1, ['אשרי. כמו שנאמר (ישעיהו לג יח) לבך יהגה אימה: ועוד יהגה בה.'], { tanach: true });
  expect(html).toContain('לבך יהגה אימה');   // (Yeshayahu's, not this pasuk's)
  expect(html).toContain('ועוד <b>יהגה</b>');
});

test('a word cut by a tag is never bolded in half', () => {
  expect(apply(TEXT, 2, ['וירא. כמו ויבדל אל<i>ה</i>ים בין.'])[0]).not.toContain('<b>אל</b>');
});

test("the Tanach's shva na and dagesh chazak marks are part of the word", () => {
  // (U+05C8 / U+05C9 inside the Masorah's words: the word was cut in two at them, its quote missed)
  const pasuk = ['וַיִּקְרָא אֱלֹהִים לָאוֹר יוֹם וְ׈לַחֹשֶׁךְ קָרָא לָיְלָה'];
  expect(boldQuotes('פירוש ולחשך קרא לילה', words(pasuk)).html).toBe('פירוש <b>ולחשך קרא לילה</b>');
});

test('Tanach from the reader: a book whose categories start with Tanakh may go back', () => {
  const comment = '<b>ויקרא.</b> עוד על וירא אלהים את האור כי טוב';
  registerSections(['Psalms 1'], [TEXT.map((he, i) => ({ he, segmentNumber: i + 1 }))], { tanach: true });
  expect(withQuotesBold(comment, 'Psalms 1:3')).toContain('<b>וירא אלהים את האור כי טוב</b>');
  _resetQuoteBoldForTests();
  registerSections(['Avot 1'], [TEXT.map((he, i) => ({ he, segmentNumber: i + 1 }))]);
  expect(withQuotesBold(comment, 'Avot 1:3')).toBe(comment);
});

test('the Name however written is part of a quote', () => {
  expect(apply(PASUK, 1, ["אשרי. בתחלה נקראת תורת ה' ואחר כך תורתו."], { tanach: true })[0]).toContain("<b>תורת ה'</b>");
});

test('a quote goes on past one word left out, but never past a stop', () => {
  expect(apply(TEXT, 2, ['וירא. ועוד וירא אלהים האור כי טוב שהוא טוב.'])[0]).toContain('<b>וירא אלהים האור כי טוב</b>');
  _resetQuoteBoldForTests();
  expect(apply(TEXT, 2, ['וירא. ועוד וירא אלהים: האור כי טוב.'])[0]).not.toContain('<b>וירא אלהים האור');
});

const GEMARA = ['אמר רבי יוחנן משום רבי שמעון בן יוחי כל העוסק בתורה בלילה הקדוש ברוך הוא מושך עליו חוט של חסד'];

test('an abbreviation quotes the words it stands for', () => {
  const [html] = apply(GEMARA, 1, ['פירוש. והא דא"ר יוחנן משום רשב"י כל העוסק בתורה, ושהקב"ה מושך עליו.']);
  expect(html).toContain('<b>דא"ר יוחנן משום רשב"י כל העוסק בתורה</b>');
  expect(html).toContain('<b>ושהקב"ה מושך עליו</b>');
});

test("words written out quote the text's abbreviation", () => {
  expect(apply(['א"ר יוחנן כל העוסק בתורה בלילה'], 1, ['פירוש. מה שאמר רבי יוחנן כל העוסק בתורה בלילה.'])[0])
    .toContain('<b>שאמר רבי יוחנן כל העוסק בתורה בלילה</b>');
});

test("ר' with a geresh is רבי", () => {
  expect(apply(GEMARA, 1, ["פירוש. כדאמר ר' יוחנן משום ר' שמעון בן יוחי."])[0]).toContain("<b>ר' יוחנן משום ר' שמעון בן יוחי</b>");
});

test('a quote ends at a stop or a quotation mark even when the text goes on', () => {
  const [html] = apply(TEXT, 2, ['פירוש. כמו שכתוב "וירא אלהים את האור" כי טוב.']);
  expect(html).toContain('"<b>וירא אלהים את האור</b>"');
  _resetQuoteBoldForTests();
  const [d] = apply(TEXT, 1, ['פירוש. ויאמר אלהים יהי. אור ויהי אור.']);
  expect(d + html).not.toMatch(/<b>[^<]*[."][^<]*<\/b>/);   // (never a bold across them)
});

test('one word match for everything (extras/wordmatch.js, Sofer wordmatch.py): a prefix before ו / י, the Name', () => {
  expect(same('ויש', 'יש') && same('יש', 'ויש') && same('ויאמר', 'יאמר')).toBe(true);
  expect(same('ויש', 'אש')).toBe(false);
  expect(same('יְהוָה', "ה'") && same('אלוקים', 'אלהים') && same("ר'", 'רבי')).toBe(true);
  expect(same("ד'", 'יהוה')).toBe(false);   // (ד' is no longer the Name: the pieces of ד"ה)
  expect(same('היו', "ה'") || same('הוי', 'יהוה')).toBe(false);   // (only as written so)
  expect(same('מילתא', 'מילתה') && same('ומילתא', 'מילתה')).toBe(true);
  expect(same('מילתא', 'מילתו')).toBe(false);
});

test('a supercommentary bolds what it explains of its commentary', () => {
  const rashi = words(['ויאמר. אמר הקדוש ברוך הוא שיהיה אור גדול בעולם.']);
  expect(boldQuotes(boldDibbur('ויאמר. קשה לו למה כתב שיהיה אור גדול ולא אור סתם.'), rashi).html).toContain('<b>שיהיה אור גדול</b>');
});

test("a supercommentary under the pasuk: compared with its commentary's comments there and on the next, once they have come", async () => {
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
  expect(asked).toEqual(['Rashi on Genesis 1:3', 'Rashi on Genesis 1:4']);
  expect(withQuotesBold(boldDibbur(note), 'Genesis 1:3', 'Siftei Chakhamim, Genesis 1:3:1')).toContain('<b>שיהיה אור גדול</b>');
  // (a commentary on the pasuk itself: compared with the pasuk, as before)
  expect(withQuotesBold('פירוש לאור יום ולחשך', 'Genesis 1:3', 'Mizrachi, Genesis 1:3:1')).toBe('פירוש <b>לאור יום ולחשך</b>');
  off();
});

test('a comment opening with its verse number and bold words keeps its quote', () => {
  const html = '<sofer-verse>(יד)</sofer-verse><b>ויאמר אל יודע.</b> מוסב על ותקם בטרם יכיר הוא זרז לקום';
  expect(boldQuotes(html, plainWords('וַתָּקׇם בְּטֶרֶם יַכִּיר אִישׁ')).html).toContain('<b>ותקם בטרם יכיר</b>');
});

test('a frequent word in full spelling is not rare', () => {
  expect(rare('נותן')).toBe(false);
  expect(rare('למלוך')).toBe(false);
  expect(rare('מפנינים')).toBe(true);
});

test('the same quote bold once in a comment', () => {
  const html = boldQuotes('<b>ויהי.</b> ואלקנה אהב את חנה ועוד אמרה חנה לפני המקום', plainWords('וּלְחַנָּה יִתֵּן מָנָה'),
    { tanach: true, baseStrict: new Set([strictOf('לחנה'), strictOf('חנה')]) }).html;
  expect(count(html, '<b>')).toBeLessThanOrEqual(2);
});

const VAYIKRA = plainWords('וַיִּקְרָא אֶל מֹשֶׁה וַיְדַבֵּר יְהוָה אֵלָיו מֵאֹהֶל מוֹעֵד');

test('a second explanation goes through the words again, and they are bold again', () => {
  expect(count(boldQuotes("<b>ויקרא.</b> לכל דברות קדמה קריאה. וידבר ה' אליו מאהל מועד, שהקול נפסק. "
    + "ד\"א וידבר ה' אליו מאהל מועד, למעט את המזבח", VAYIKRA, { tanach: true }).html, '<b>וידבר')).toBe(2);
  expect(count(boldQuotes("<b>ויקרא.</b> וידבר ה' אליו מאהל מועד, שהקול נפסק. ושוב וידבר ה' אליו מאהל מועד",
    VAYIKRA, { tanach: true }).html, '<b>וידבר')).toBe(1);
});

test('ואפשר is no second explanation', () => {
  expect(count(boldQuotes("<b>ויקרא.</b> וידבר ה' אליו מאהל מועד, שהקול נפסק. ואפשר כי וידבר ה' אליו מאהל מועד",
    VAYIKRA, { tanach: true }).html, '<b>וידבר')).toBe(1);
});

test("a midrash's reference blocks nothing, and a reference is never bold", () => {
  const base = plainWords('וְהִנֵּה שְׁלֹשָׁה אֲנָשִׁים נִצָּבִים עָלָיו');
  expect(boldQuotes('<b>וירא.</b> אמרו (ב"ר מח ו) והנה שלשה אנשים באו', base, { tanach: true }).html)
    .toContain('<b>והנה שלשה אנשים</b>');
  const html = boldQuotes('<b>וירא.</b> כמו (ישעיה לא ה) שלשה אנשים', base, { tanach: true }).html;
  expect(html.split('</b>').slice(1).join('</b>')).not.toContain('<b>');
});

test('a name and a joining word at the end are no quote', () => {
  const base = plainWords('בֶּן זוֹמָא אוֹמֵר אֵיזֶהוּ חָכָם הַלּוֹמֵד מִכָּל אָדָם');
  expect(count(boldQuotes('<b>איזהו.</b> והלכה כבן זומא', base).html, '<b>')).toBe(1);
  expect(boldQuotes('<b>איזהו.</b> הלומד מכל אדם ולא מאחד', base).html).toContain('<b>הלומד מכל אדם</b>');
});

test('a quote of another pasuk before or after its reference is not bold', () => {
  const base = plainWords('וְאָבִיו שָׁמַר אֶת הַדָּבָר וַתְּדַבֵּר לִבְנֵי יִשְׂרָאֵל');
  expect(boldQuotes('<b>ועלי.</b> כמו (בראשית לז יא): שמר את הדבר', base, { tanach: true }).html).not.toContain('<b>שמר');
  const html = boldQuotes('<b>ועלי.</b> וכן ותגיד לבני ישראל (שמות יט ג) עיין שם', base, { tanach: true }).html;
  expect(html).not.toContain('<b>לבני');
  expect(html).not.toContain('<b>ותגיד');
});

test("an editor's note and a joining word at the end are never bold", () => {
  const html = boldQuotes('<b>ב"ה.</b> [*בית הלל אומרים מפסוק] והשאור ולא כלום', plainWords('בית הלל אומרים שאור ולא חמץ')).html;
  expect((html.match(/<b>(.*?)<\/b>/g) || []).slice(1).join('')).not.toContain('בית הלל');
});

test("a grammarian's comparison: fewer than three words of the text after it are another pasuk", () => {
  const base = plainWords('וַיְהִי אִישׁ אֶחָד מִן הָרָמָתַיִם צוֹפִים מֵהַר אֶפְרָיִם וּשְׁמוֹ אֶלְקָנָה בֶּן יְרֹחָם');
  expect(isGrammarian('Radak on I Samuel 1:1:1')).toBe(true);
  expect(isGrammarian('Rashi on I Samuel 1:1:1')).toBe(false);
  expect(boldQuotes('<b>צופים.</b> כמו מהר אפרים. ושם הוא', base, { tanach: true }).html).not.toContain('<b>מהר אפרים');
  expect(boldQuotes('<b>צופים.</b> מגזרת מהר אפרים. ושם', base, { tanach: true, grammarian: true }).html).not.toContain('<b>מהר');
  expect(boldQuotes('<b>צופים.</b> מגזרת מהר אפרים. ושם', base, { tanach: true }).html).toContain('<b>מהר אפרים</b>');
});

test('a ktiv and its kri in the text: a quote of either', () => {
  const base = plainWords('כי <span class="mam-kq"><span class="mam-kq-k">(וירדתי)</span> <span class="mam-kq-q">[וְיָרַדְתְּ]</span></span> הַגֹּרֶן שמה');
  expect(boldQuotes('<b>ושמת.</b> וירדתי הגורן שמה', base).html).toContain('<b>וירדתי הגורן שמה</b>');
  expect(boldQuotes('<b>ושמת.</b> וירדת הגורן שמה', base).html).toContain('<b>וירדת הגורן שמה</b>');
});

/* ---- Sofer's tests of 2026-12-07 (5e3a2453 to f59230e2) ---- */

test('a little word alone is never bold, and a word after a direction mark is part of its abbreviation', () => {
  // (Metzudas David on Tehillim 1:4 "כי מכאובים"; 1:6 "ב״‎ה": not the Name)
  const [html] = apply(PASUK, 1, ['אשרי. האיש כי טוב לו ב״\u200eה.'], { tanach: true });
  expect(html).not.toContain('<b>כי</b>');
  expect(html).not.toContain('<b>ה</b>');
});

test("a word alone long after the last bold is the comment's own speech", () => {
  expect(apply(PASUK, 1, ['אשרי. טעם רב מאד בזה ענין גדול מכל צד ופנים שונים חפצו.'], { tanach: true })[0]).not.toContain('<b>חפצו</b>');
  _resetQuoteBoldForTests();
  expect(apply(PASUK, 1, ['אשרי. טעם רב חפצו.'], { tanach: true })[0]).toContain('<b>חפצו</b>');
});

test('a quote of another pasuk right before its reference is not bold without a word opening it; a parsha is no word of the text', () => {
  // (Rashi on Yeshayahu 1:2 "משה אמר האזינו השמים ותשמע הארץ (דברים לב א)"; "בפ' האזינו")
  const [html] = apply(['שִׁמְעוּ שָׁמַיִם וְהַאֲזִינִי אֶרֶץ כִּי יְהוָה דִּבֵּר'], 1,
    ["שמעו שמים. משה אמר האזינו השמים ותשמע הארץ (דברים לב א) ושנו בפ' האזיני."], { tanach: true });
  expect(html).not.toContain('<b>השמים</b>');
  expect(html).not.toContain('<b>האזיני</b>');
});

test('on the Gemara the words after a reference to another daf are not bold', () => {
  // (Tosafos on Bava Metzia 3a "בפרק הבית והעלייה (לקמן דף קיח.) הבטה בהפקר קני")
  expect(apply(['זה אומר אני מצאתיה ובראיה בעלמא לא קני'], 1,
    ['אני מצאתיה - והא דאמרינן בפרק הבית (לקמן דף קיח.) הבטה בהפקר קני היינו כשעשה מעשה:'])[0]).not.toContain('<b>קני</b>');
});

test('a quote in quotation marks before a reference to another daf is not bold', () => {
  // (Tosafos on Kiddushin 2a: 'כמו: "האשה שהלכה" (יבמות קיד:)')
  expect(apply(['מתני׳ האשה נקנית בשלוש דרכים'], 1, ['האשה נקנית - הכא תני בה"א. כמו: "האשה שהלכה" (יבמות קיד:), ושאר.'])[0])
    .not.toContain('"<b>האשה</b>');
});

test('a phrase in quotation marks from another place is not bold, nor a little word after the opening words', () => {
  // (Ramban on Bamidbar 13:2 '"נשלחה אנשים לפנינו"'; Rashi 13:20 "היש בה עץ. אם יש בהם": not the next pasuk's אם)
  const [a, b] = apply(['שְׁלַח לְךָ אֲנָשִׁים וְיָתֻרוּ הֲיֵשׁ בָּהּ עֵץ', 'אִם אַיִן'], 1,
    ['<b>שלח לך.</b> כמו שבאו ואמרו "נשלחה אנשים לפנינו" ולכן.', '<b>היש בה עץ.</b> אם יש בהם אדם כשר:'], { tanach: true });
  expect(a).not.toContain('<b>אנשים</b>');
  expect(b).not.toContain('<b>אם</b>');
});

test("a word with another ending is not the text's word (round 10)", () => {
  // (the key leaves ו / י out: Bartenura's "ושפך לו רבו" is not the mishnah's "אמר לו רבי")
  const [html] = apply(['אמר לו רבי יהושע הואיל ואין הגשמים אלא סימן קללה'], 1,
    ['אמר לו. משל לעבד שבא למזוג כוס ושפך לו רבו קיתון על פניו.'], { sec: 'Taanit 1' });
  expect(html).not.toContain('<b>לו רבו</b>');
  expect(html).not.toContain('<b>רבו</b>');
});

test('the comments on one passage start each after the one before (Sofer apply: after)', () => {
  // (the same opening words twice in the passage: after a comment on the words between, the second time -
  //  so the word before it is no word it explains; alone, the first time, and that word is bold)
  const line = ['קורין שמע בבית ונשאר כוכב קורין שמע בבית שוב'];
  const [, two] = apply(line, 1, ['<b>ונשאר כוכב</b> הוא', '<b>קורין שמע</b> ונשאר']);
  expect(two).toBe('<b>קורין שמע</b> ונשאר');
  _resetQuoteBoldForTests();
  expect(apply(line, 1, ['<b>קורין שמע</b> ונשאר'])[0]).toBe('<b>קורין שמע</b> <b>ונשאר</b>');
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
