/**
 * SoferBooks' own OCR editions carry a "Beta" label and a way to correct them (owner, 2026-12-19).
 * SYNTHETIC TEST FIXTURE - not a real text.
 */
import React from 'react';
import { Alert } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { parseCatalog } from '../extras/sofer';
import * as extras from '../extras';
import BetaNote from '../reader/BetaNote';
import strings from '../LocalizedStrings';
import { correctionEmail } from '../reportError';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QUOTES_BOLD_KEY } from '../reader/quoteBoldPrefs';

const book = (title, more = {}) => ({ title, heTitle: 'ספר', file: `${title}.zip`, categories: ['Talmud'], ...more });
const catalog = { format: 1, books: [book('Plain Book')], betaBooks: [book('Hagahot HaBach on Testbook')] };

afterEach(() => { strings.setLanguage('en'); extras._reset(); jest.restoreAllMocks(); });

test('the catalogue: betaBooks are books marked beta; a catalogue without them reads as before', () => {
  const by = Object.fromEntries(parseCatalog(catalog).map(e => [e.title, e]));
  expect(by['Hagahot HaBach on Testbook'].beta).toBe(true);
  expect(by['Plain Book'].beta).toBeUndefined();
  expect(parseCatalog({ format: 1, books: [book('Plain Book')] }).some(e => e.beta)).toBe(false);
});

test('isBeta: by the catalogue; not for a Sefaria book or none', () => {
  const books = Object.fromEntries(parseCatalog(catalog).map(e => [e.title, e]));
  extras._reset({ books });
  expect(extras.isBeta('Hagahot HaBach on Testbook')).toBe(true);
  expect(extras.isBeta('Plain Book')).toBe(false);
  expect(extras.isBeta('Genesis')).toBe(false);
  expect(extras.isBeta(null)).toBe(false);
});

test.each([['en', 'Beta', 'english'], ['he', 'בטא', 'hebrew']])('the label in %s, and Report a mistake', (code, label, interfaceLanguage) => {
  strings.setLanguage(code);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const onReport = jest.fn();
  let tree;
  act(() => { tree = renderer.create(<BetaNote interfaceLanguage={interfaceLanguage} onReport={onReport} />); });
  const text = JSON.stringify(tree.toJSON());
  expect(text).toContain(label);
  expect(text).toContain(strings.beta.invite);
  act(() => { tree.root.findAll(n => n.props.testID === 'beta-note' && n.props.onPress)[0].props.onPress(); });
  const buttons = alert.mock.calls[0][2];
  buttons.find(b => b.text === strings.beta.report).onPress();
  expect(onReport).toHaveBeenCalledTimes(1);
});

test('a report of a whole section goes to SoferBooks, with no empty lines for the text', () => {
  const m = correctionEmail({ ref: 'Hagahot HaBach on Testbook 2a', text: '', version: { librarySource: 'sofer_library', versionTitle: 'V' }, platform: 'android' });
  expect(m.to).toBe('corrections@soferbooks.com');
  expect(m.body).toBe('Hagahot HaBach on Testbook 2a\n\nVersion: V\n\nDescribe the error:');
});

test('bold quotes: off until chosen, and a choice made before is kept', async () => {
  const fresh = async stored => {
    await AsyncStorage.clear();
    if (stored) { await AsyncStorage.setItem(QUOTES_BOLD_KEY, stored); }
    let load;
    jest.isolateModules(() => {
      jest.doMock('@react-native-async-storage/async-storage', () => AsyncStorage);
      load = require('../reader/quoteBoldPrefs').loadQuotesBold;
    });
    return load();
  };
  expect(await fresh(null)).toBe(false);
  expect(await fresh('bold')).toBe(true);
  expect(await fresh('plain')).toBe(false);
});
