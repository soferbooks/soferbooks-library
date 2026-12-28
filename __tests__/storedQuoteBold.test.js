/**
 * Sofer's stored bold quotes (reader/storedQuoteBold.js; Sofer's docs/STORED_QUOTE_BOLD.md): the words,
 * the guard and the stretches exactly as Sofer's stored_quote_bold.py makes them (the values below were
 * printed by it), and withQuotesBold using a stored entry only when it fits.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { plainWords, guardOf, stretchesFor, applyStretches, storedValue, QUOTEBOLD_DIR } from '../reader/storedQuoteBold';
import { registerSections, withQuotesBold, _resetQuoteBoldForTests, setNoteSources, subscribeQuoteBases } from '../reader/quoteBold';

const flush = () => new Promise(r => setTimeout(r, 0));

describe("the words and the guard, as Sofer's", () => {
  // (Sofer: plain_words / guard of these, 2026-12-08)
  const comment = 'יוצאה<b>שנים</b> אוחזין־בטלית "מתחת"  יד&nbsp;האחד <i>x</i>';
  const base = ['שנים אוחזין בטלית', '', 'זה אומר אני מצאתיה　וזה'];

  test('plain words: tags are spaces; split at exactly Sofer\'s spaces and the maqaf', () => {
    expect(plainWords(comment)).toEqual(['יוצאה', 'שנים', 'אוחזין', 'בטלית', '"מתחת"', 'יד&nbsp;האחד', 'x']);
  });

  test('the guard', () => {
    expect(guardOf(comment, base)).toBe('f5658e54970c');
    expect(guardOf(comment, [...base, null])).toBe('f5658e54970c');   // (a passage that is not a string: "")
    expect(guardOf(`${comment} עוד`, base)).not.toBe('f5658e54970c');
  });

  test('one entry, or a list of entries told apart by the guard', () => {
    const one = ['aaa', [['x', 0]]];
    expect(stretchesFor(one, 'aaa')).toEqual([['x', 0]]);
    expect(stretchesFor(one, 'bbb')).toBeNull();
    const two = [['aaa', [['x', 0]]], ['bbb', [['y', 1]]]];
    expect(stretchesFor(two, 'bbb')).toEqual([['y', 1]]);
    expect(stretchesFor(two, 'ccc')).toBeNull();
    expect(stretchesFor(null, 'aaa')).toBeNull();
  });
});

describe('the stretches made bold', () => {
  test("Sofer's own result back from its stretches (stored_quote_bold.stretches of it)", () => {
    const before = 'אמר <b>רבי</b> יוחנן: "הבית" נפל, הבית נפל';
    const after = 'אמר <b>רבי</b> יוחנן: "<b>הבית</b>" נפל, <b>הבית נפל</b>';
    expect(applyStretches(before, [['הבית', 0], ['הבית נפל', 1]])).toBe(after);
  });

  test('nikud compared as letters only, and kept inside the bold with the last letter', () => {
    expect(applyStretches('וְאָמַר רַבִּי: מִתַּחַת יַד הָאֶחָד.', [['מתחת יד האחד', 0]]))
      .toBe('וְאָמַר רַבִּי: <b>מִתַּחַת יַד הָאֶחָד</b>.');
  });

  test('never across a tag, never again where it is bold, a stretch not found left out', () => {
    expect(applyStretches('<b>שנים אוחזין</b> בטלית זה', [['אוחזין בטלית', 0]])).toBe('<b>שנים אוחזין</b> <b>בטלית</b> זה');
    expect(applyStretches('שנים <i>אוחזין</i> בטלית', [['שנים אוחזין בטלית', 0]]))
      .toBe('<b>שנים</b> <i><b>אוחזין</b></i> <b>בטלית</b>');
    expect(applyStretches('שנים אוחזין', [['בטלית', 0], ['שנים', 1]])).toBe('שנים אוחזין');
  });

  // (found comparing all 3031 of Rashi's and Tosafot's on Bava Metzia with Sofer's own bold, 2026-12-08:
  //  now every one the same)
  test("the stored part of the word, a geresh with it; two stretches side by side stay two", () => {
    expect(applyStretches("וכתיב את ה' אלהיך תירא", [["את ה'", 0]])).toBe("וכתיב <b>את ה'</b> אלהיך תירא");
    expect(applyStretches('על לאו של נשך. בכסף ועל', [['נשך', 0], ['בכסף', 0]])).toBe('על לאו של <b>נשך</b>. <b>בכסף</b> ועל');
  });

  // (owner, 2026-12-16, Rashi on Niddah 4a: "Shammai should be bold, ד no ... Same with כשאינה"; the stretches
  //  as Sofer's test_stored_quote_bold.py has them)
  test("a third item: the comment's own prefix or ending stays plain", () => {
    expect(applyStretches('אלא דשמאי והלל כשאינה מכוסה', [['דשמאי והלל', 0, 'שמאי והלל'], ['כשאינה מכוסה', 0, 'שאינה מכוסה']]))
      .toBe('אלא ד<b>שמאי והלל</b> כ<b>שאינה מכוסה</b>');
    expect(applyStretches('היא תורתו וכל', [['תורתו', 0, 'תורת']])).toBe('היא <b>תורת</b>ו וכל');
    expect(applyStretches('אמר "דשמאי" כן', [['"דשמאי"', 0, 'שמאי']])).toBe('אמר "ד<b>שמאי</b>" כן');
    // (the prefix is the same letter as the word's own first; and a middle only)
    expect(applyStretches('ששמר ובידו', [['ששמר', 0, 'שמר'], ['ובידו', 0, 'ביד']])).toBe('ש<b>שמר</b> ו<b>ביד</b>ו');
  });
  test('a third item where the comment is shown with other nikud than stored: by its letters', () => {
    expect(applyStretches('אֶלָּא דְּשַׁמַּאי וְהִלֵּל.', [['דשמאי והלל', 0, 'שמאי והלל']])).toBe('אֶלָּא דְּ<b>שַׁמַּאי וְהִלֵּל</b>.');
    expect(applyStretches('תּוֹרָתוֹ הִיא', [['תורתו', 0, 'תורת']])).toBe('<b>תּוֹרָת</b>וֹ הִיא');
  });
  test('a third item that does not fit its words is not used', () => {
    expect(applyStretches('דשמאי והלל', [['דשמאי והלל', 0, 'שמאי']])).toBe('<b>דשמאי והלל</b>');
    expect(applyStretches('דשמאי והלל', [['דשמאי והלל', 0, 'רבי והלל']])).toBe('<b>דשמאי והלל</b>');
  });

  test('the n-th place counts overlapping ones', () => {
    expect(applyStretches('א א א ב', [['א א', 1]])).toBe('א <b>א א</b> ב');
  });
});

describe('withQuotesBold uses a stored entry only when it fits', () => {
  const RASHI = 'Rashi on Testbook';
  const passages = ['שנים אוחזין בטלית זה אומר אני מצאתיה', 'וזה אומר אני מצאתיה זה אומר כולה שלי'];
  const raw = 'שנים אוחזין - בטלית זה אומר אני מצאתיה וזה אומר כולה שלי.';
  const file = (comments) => FileSystem.writeAsStringAsync(`${QUOTEBOLD_DIR}/${RASHI}.json`,
    JSON.stringify({ title: RASHI, v: 1, code: 'x', comments }));

  beforeEach(async () => {
    _resetQuoteBoldForTests();
    setNoteSources({ indexOf: () => null, titleForRef: r => (r.startsWith(RASHI) ? RASHI : 'Testbook'), loadComments: async () => [] });
    registerSections(['Testbook 2a'], [passages.map((he, i) => ({ he, segmentNumber: i + 1 }))]);
    await FileSystem.deleteAsync(QUOTEBOLD_DIR, { idempotent: true });
    await FileSystem.makeDirectoryAsync(QUOTEBOLD_DIR, { intermediates: true });
  });

  test('its guard is this comment and this text: its stretches; until its file is read, no quote bold', async () => {
    const guard = guardOf(raw, passages);
    await file({ [`${RASHI} 2a:1:1`]: [guard, [['כולה שלי', 0]]] });
    let drawn = 0;
    const off = subscribeQuoteBases(() => { drawn += 1; });
    const meanwhile = withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw);   // (its file is read now)
    await flush(); await flush();
    expect(drawn).toBeGreaterThan(0);
    off();
    expect(withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw))
      .toBe('שנים אוחזין - בטלית זה אומר אני מצאתיה וזה אומר <b>כולה שלי</b>.');
    expect(meanwhile).toBe(raw);   // (no bold of the app's own)
  });

  test('another text (a Sefaria change) or another comment: no quote bold', async () => {
    await file({ [`${RASHI} 2a:1:1`]: ['000000000000', [['כולה שלי', 0]]] });
    storedValue(RASHI, 'x');
    await flush(); await flush();
    expect(withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw)).toBe(raw);
    expect(withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:2`, raw)).toBe(raw);
  });

  test('no file for the commentary: no quote bold, the dibbur as it is', async () => {
    const shown = `<b>שנים אוחזין</b>${raw.slice('שנים אוחזין'.length)}`;
    withQuotesBold(shown, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw);
    await flush(); await flush();
    expect(withQuotesBold(shown, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw)).toBe(shown);
  });
});

// The case Sofer's session gave (2026-12-08): Rashi on Bava Metzia 6a:13:1 as the phone has it and the
// Gemara it is on (Sefaria's mobile zips of 2026-12-08). Sofer's entry, guard and all (its try-out build
// of "Bava Metzia"): ["907268142f84", [["יוצאה", 1], ["מתחת יד האחד", 0]]] - not חבירו.
test("Rashi on Bava Metzia 6a:13:1: the guard is Sofer's, and its two stretches are bold", async () => {
  const { boldDibbur } = require('../reader/dibbur');
  const comment = "יוצאה מתחת ידו של אחד מהם - יוצאה (לבדו) לפני בית דין מתחת יד האחד שהוא לבדו אחוז בה ולא חבירו:";
  const gemara = ["אָמַר רַב נַחְמָן, תָּא שְׁמַע: בַּמֶּה דְּבָרִים אֲמוּרִים שֶׁשְּׁנֵיהֶם אֲדוּקִין בָּהּ, אֲבָל הָיְתָה טַלִּית יוֹצֵאת מִתַּחַת יָדוֹ שֶׁל אֶחָד מֵהֶן, הַמּוֹצִיא מֵחֲבֵירוֹ עָלָיו הָרְאָיָה. הֵיכִי דָמֵי? אִי נֵימָא כִּדְקָתָנֵי, פְּשִׁיטָא! אֶלָּא שֶׁתְּקָפָהּ אֶחָד בְּפָנֵינוּ.", "לָא, הָכָא בְּמַאי עָסְקִינַן – כְּגוֹן דְּאָתוּ לְקַמַּן כְּדִתְפִיסוּ לַהּ תַּרְוַיְיהוּ, וְאָמְרִינַן לְהוּ: זִילוּ פְּלוּגוּ, וּנְפַקוּ, וַהֲדַר אֲתוֹ כִּי תָּפֵיס לַהּ חַד מִינַּיְיהוּ, הַאי אֲמַר: אוֹדוֹיֵי אוֹדִי לִי. וְהַאי אֲמַר: בִּדְמֵי אֹגַרְתִּי נִיהֲלֵיהּ, דְּאָמְרִינַן לֵיהּ: עַד הַשְׁתָּא חָשְׁדַתְּ לֵיהּ בְּגַזְלָן, וְהַשְׁתָּא מוֹגְרַת לֵיהּ בְּלָא סָהֲדִי."];
  expect(guardOf(comment, gemara)).toBe('907268142f84');
  _resetQuoteBoldForTests();
  const RASHI = 'Rashi on Bava Metzia';
  setNoteSources({ indexOf: () => null, titleForRef: r => (r.startsWith(RASHI) ? RASHI : 'Bava Metzia'), loadComments: async () => [] });
  registerSections(['Bava Metzia 6a'], [gemara.map((he, i) => ({ he, segmentNumber: 13 + i }))]);
  await FileSystem.makeDirectoryAsync(QUOTEBOLD_DIR, { intermediates: true });
  await FileSystem.writeAsStringAsync(`${QUOTEBOLD_DIR}/${RASHI}.json`, JSON.stringify({ title: RASHI, v: 1, code: '9c7a0222b415',
    comments: { [`${RASHI} 6a:13:1`]: ['907268142f84', [['יוצאה', 1], ['מתחת יד האחד', 0]]] } }));
  const shown = boldDibbur(comment);
  withQuotesBold(shown, 'Bava Metzia 6a:13', `${RASHI} 6a:13:1`, comment);
  await flush(); await flush();
  const got = withQuotesBold(shown, 'Bava Metzia 6a:13', `${RASHI} 6a:13:1`, comment);
  expect(got).toContain('- <b>יוצאה</b> (לבדו)');
  expect(got).toContain('<b>מתחת יד האחד</b>');
  expect(got).not.toContain('<b>חבירו');
  expect(got.replace(/<\/?b>/g, '')).toBe(comment);
});
