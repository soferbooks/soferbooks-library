/**
 * extras/wordmatch.js gives Sofer's own answers (src/sofer/wordmatch.py): the pairs and abbreviations in
 * Sofer's tests/fixtures/wordmatch_pairs.json, Python's answers saved (216 real word pairs, 19 spellings).
 * The fixture is Sofer's: take a new one in from there, never edit it here (2026-12-06, the efficiency
 * check: loose placement and the app's placement must agree).
 */
import { key, same, sameKey, alike, spell, tokens, matchAt, ALT } from '../extras/wordmatch';

const DOC = require('./fixtures/wordmatch_pairs.json');

describe("Sofer's wordmatch answers", () => {
  test.each(DOC.pairs.map(p => [`${p.a}~${p.b}`, p]))('%s', (_, p) => {
    const ka = key(p.a), kb = key(p.b);
    expect([ka, kb]).toEqual([p.key_a, p.key_b]);
    expect(same(p.a, p.b)).toBe(p.same);
    expect(sameKey(ka, kb)).toBe(p.same_key);
    expect(alike(ka, kb)).toBe(p.alike);
  });

  test.each(DOC.spell.map(s => [`${s.letters}:${s.words.join(' ')}@${s.start}`, s]))('%s', (_, s) => {
    expect(spell(s.letters, s.words.map(key), s.start)).toBe(s.count);
  });
});

describe('ktiv and kri, tokens, matchAt (as Sofer)', () => {
  const kq = 'ויאמר <span class="mam-kq"><span class="mam-kq-k">(וירדתי)</span> <span class="mam-kq-q">[וירדת]</span></span> אל־העיר';
  test('a ktiv and its kri one word, a maqaf a space', () => {
    expect(tokens(kq)).toEqual(['ויאמר', `וירדתי${ALT}וירדת`, 'אל', 'העיר']);
  });
  test('either spelling matches', () => {
    const t = tokens(kq).map(key);
    expect(sameKey(key('וירדת'), t[1])).toBe(true);
    expect(sameKey(key('וירדתי'), t[1])).toBe(true);
    expect(matchAt(['וירדת', 'אל'].map(key), t, 1)).toBe(3);
  });
  test('final א and ה the same', () => {
    expect(same('מילתא', 'מילתה')).toBe(true);
    expect(same('ומילתא', 'מילתה')).toBe(true);
    expect(same('בא', 'בה')).toBe(false);
  });
  test('an abbreviation on either side', () => {
    const text = ['אמר', 'הקדוש', 'ברוך', 'הוא', 'למשה'].map(key);
    expect(matchAt(['אמר', 'הקב"ה'].map(key), text, 0)).toBe(4);
    expect(matchAt(['אמר', 'משה'].map(key), text, 0)).toBe(null);
  });
});
