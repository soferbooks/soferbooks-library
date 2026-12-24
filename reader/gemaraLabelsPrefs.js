'use strict';
/**
 * The Aa menu's "Gemara labels" (reader/gemaraLabels.js): three switches, all off until turned on - the
 * steps tinted, the sages by generation, the Mishnah / beraisa / memra marked. For every masechta; kept
 * on the device.
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MASECHTOS, VERSION, sages as sagesFile } from '../extras/gemaraLabels';
import { listLabels, placeOf, readPassage, withLabels, wordsOf } from './gemaraLabels';

export const GEMARA_LABELS_KEY = 'gemaraLabels.v1';
export const KINDS = ['steps', 'sages', 'sources'];
const OFF = { steps: false, sages: false, sources: false };

let shown = OFF;
let touched = false;
let loaded = null;
const listeners = new Set();
const tell = () => listeners.forEach(fn => fn(shown));

export const loadGemaraLabels = () => {
  if (!loaded) {
    loaded = AsyncStorage.getItem(GEMARA_LABELS_KEY)
      .then(v => {
        const kept = v && JSON.parse(v);
        if (!kept || touched) { return; }
        shown = Object.fromEntries(KINDS.map(k => [k, !!kept[k]]));
        tell();
      })
      .catch(() => {})
      .then(() => shown);
  }
  return loaded;
};

export const getGemaraLabels = () => shown;

export const setGemaraLabel = (kind, on) => {
  touched = true;
  shown = { ...shown, [kind]: !!on };
  AsyncStorage.setItem(GEMARA_LABELS_KEY, JSON.stringify(shown)).catch(() => {});
  tell();
};

/** The three switches, kept current. `on`: only where there may be labels */
export const useGemaraLabels = (on = true) => {
  const [now, setNow] = useState(shown);
  useEffect(() => {
    if (!on) { return undefined; }
    listeners.add(setNow);
    setNow(shown);
    loadGemaraLabels();
    return () => { listeners.delete(setNow); };
  }, [on]);
  return on ? now : OFF;
};

export const hasGemaraLabels = title => Object.prototype.hasOwnProperty.call(MASECHTOS, title || '');

const _read = new Map();       // the masechtos opened: their lines
const linesOf = title => {
  if (!_read.has(title)) { _read.set(title, MASECHTOS[title]().split('\n')); }
  return _read.get(title);
};
let _sages = null;
/** A sage by his number: {name, code: "A2", generation: "A2 / A4", place: "b" | "e" | "be" | ""} */
export const sageOf = id => {
  _sages = _sages || sagesFile().split('\n');
  const [name, generation, place] = (_sages[id] || '||').split('|');
  return { name, generation, place, code: (/^[ZTA]\d/.exec(generation) || [''])[0] };
};

const labelsOf = (html, ref) => {
  const place = placeOf(ref);
  if (!place || !hasGemaraLabels(place.title)) { return null; }
  return readPassage((linesOf(place.title)[place.amud] || '').split(';')[place.segment], wordsOf(html));
};

/** A passage's Hebrew with the labels switched on drawn in it; as it was where there are none */
export const labelPassage = (html, ref, on) => {
  if (!html || !isShowingLabels(on)) { return html; }
  return withLabels(html, labelsOf(html, ref), on, id => sageOf(id).code);
};

export const isShowingLabels = on => !!(on.steps || on.sages || on.sources);

/** What a report of a mistake in the markup says of it: the labels shown on the passage, and their version */
export const labelsReport = (html, ref) => [...listLabels(html, labelsOf(html, ref), shown, sageOf), `Labels version ${VERSION}`].join('\n');
