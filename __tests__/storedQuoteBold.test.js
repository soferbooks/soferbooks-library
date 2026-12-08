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

  test('its guard is this comment and this text: its stretches, and nothing worked out here', async () => {
    const guard = guardOf(raw, passages);
    await file({ [`${RASHI} 2a:1:1`]: [guard, [['כולה שלי', 0]]] });
    let drawn = 0;
    const off = subscribeQuoteBases(() => { drawn += 1; });
    const ported = withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw);   // (its file is read now)
    await flush(); await flush();
    expect(drawn).toBeGreaterThan(0);
    off();
    expect(withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw))
      .toBe('שנים אוחזין - בטלית זה אומר אני מצאתיה וזה אומר <b>כולה שלי</b>.');
    expect(ported).not.toBe(raw);   // (meanwhile: the app's own)
  });

  test('another text (a Sefaria change) or another comment: the app works it out itself', async () => {
    await file({ [`${RASHI} 2a:1:1`]: ['000000000000', [['כולה שלי', 0]]] });
    storedValue(RASHI, 'x');
    await flush(); await flush();
    const got = withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw);
    expect(got).not.toContain('<b>כולה שלי</b>');
    expect(got).toContain('<b>');   // (its own bold)
    expect(withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:2`, raw)).toBe(got);
  });

  test('no file for the commentary: as before', async () => {
    const before = withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:1`);
    await flush();
    expect(withQuotesBold(raw, 'Testbook 2a:1', `${RASHI} 2a:1:1`, raw)).toBe(before);
  });
});
