'use strict';
/**
 * The Aa menu's "Gemara labels" (reader/gemaraLabels.js): three switches, all off until turned on - the
 * steps tinted, the sages by generation, the Mishnah / beraisa / memra marked. For every masechta; kept
 * on the device.
 *
 * The labels themselves are not in the app (owner, 2026-12-27: a smaller download): one zip of all 37 masechtos,
 * about a megabyte, is downloaded when a switch is first on over a Gemara, and is then here without the internet.
 * Newer ones come by the nightly manifest (releaseTags.js), with no app update.
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { loadReleaseTags, releaseTag } from '../releaseTags';
import { downloadReleaseZip } from '../releaseFiles';
import { MASECHTOS, listLabels, placeOf, readPassage, withLabels, wordsOf } from './gemaraLabels';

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
  _failed.clear();       // (asked for again)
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

export const hasGemaraLabels = title => MASECHTOS.has(title);

/* ---- the files ---- */

export const LABELS_DIR = `${FileSystem.documentDirectory}library/_gemara_labels`;
export const LABELS_TAG = 'gemara-labels-2026-12-28';      // (the release the app starts with)
const RELEASE_KEY = 'gemaraLabelsRelease.v1';
const AGAIN = 60 * 1000;       // after a download that failed: not asked again at every passage drawn

const _read = new Map();       // the masechtos opened: their lines, or null while they are read
const _failed = new Map();     // those that could not be: when
let _sages = null;             // [the labels' version, each sage]
let _here = null;              // the files' folder made ready: once each time the app is open, so all are of one release

const read = name => FileSystem.readAsStringAsync(`${LABELS_DIR}/${name}.txt`).then(t => t.split('\n'));

const makeReady = async () => {
  await loadReleaseTags();
  const release = releaseTag('gemara-labels', LABELS_TAG);
  // (sages.txt is the last in the zip: with it, all are here. Files with no release noted were put here: SuperSofer)
  const { exists } = await FileSystem.getInfoAsync(`${LABELS_DIR}/sages.txt`);
  const from = await AsyncStorage.getItem(RELEASE_KEY).catch(() => null);
  if (!exists || (from && from !== release)) {
    try {
      await downloadReleaseZip(release, 'gemara-labels', LABELS_DIR);
      await AsyncStorage.setItem(RELEASE_KEY, release).catch(() => {});
    } catch (e) {
      if (!exists) { throw e; }        // (no connection: those that are here)
    }
  }
  _sages = await read('sages');
};

const load = async title => {
  try {
    _here = _here || makeReady();
    await _here;
    _read.set(title, await read(title));
  } catch (e) {
    console.log('gemaraLabels:', String((e && e.message) || e));
    _here = null;
    _read.delete(title);
    _failed.set(title, Date.now());
  }
  shown = { ...shown };        // (what is on the screen is drawn again)
  tell();
};

/** The masechta's lines; null while they are read or downloaded, and when they cannot be */
const linesOf = title => {
  if (!_read.has(title) && !(Date.now() - _failed.get(title) < AGAIN)) {
    _failed.delete(title);
    _read.set(title, null);
    load(title);
  }
  return _read.get(title) || null;
};
/** Its labels could not be downloaded (said in the Aa menu) */
export const labelsMissing = title => _failed.has(title);

/** A sage by his number: {name, code: "A2", generation: "A2 / A4", place: "b" | "e" | "be" | ""} */
export const sageOf = id => {
  const [name, generation, place] = ((_sages || [])[id + 1] || '||').split('|');
  return { name, generation, place, code: (/^[ZTA]\d/.exec(generation) || [''])[0] };
};

const labelsOf = (html, ref) => {
  const place = placeOf(ref);
  if (!place || !hasGemaraLabels(place.title)) { return null; }
  const lines = linesOf(place.title);
  return lines && readPassage((lines[place.amud] || '').split(';')[place.segment], wordsOf(html));
};

/** A passage's Hebrew with the labels switched on drawn in it; as it was where there are none */
export const labelPassage = (html, ref, on) => {
  if (!html || !isShowingLabels(on)) { return html; }
  return withLabels(html, labelsOf(html, ref), on, id => sageOf(id).code);
};

export const isShowingLabels = on => !!(on.steps || on.sages || on.sources);

/** What a report of a mistake in the markup says of it: the labels shown on the passage, and their version */
export const labelsReport = (html, ref) => [...listLabels(html, labelsOf(html, ref), shown, sageOf), `Labels version ${_sages ? _sages[0] : '?'}`].join('\n');

export const _resetGemaraLabels = () => { _read.clear(); _failed.clear(); _sages = null; _here = null; };
