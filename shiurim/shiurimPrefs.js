'use strict';
/**
 * The reader's own shiurim opinion (Settings > Shiurim): shown first wherever measures are shown.
 * R' Chaim Naeh until chosen. Kept on the device (AsyncStorage), like the other reading settings.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OPINIONS, DEFAULT_OPINION } from './shiurim';

export const SHIURIM_OPINION_KEY = 'shiurimOpinion.v1';

let opinion = DEFAULT_OPINION;
let loaded = null;
const listeners = new Set();

export const getShiurimOpinion = () => opinion;

export const loadShiurimOpinion = () => {
  if (!loaded) {
    loaded = AsyncStorage.getItem(SHIURIM_OPINION_KEY)
      .then(v => { if (OPINIONS.some(o => o.id === v)) { opinion = v; } })
      .catch(() => {})
      .then(() => opinion);
  }
  return loaded;
};

export const setShiurimOpinion = id => {
  if (!OPINIONS.some(o => o.id === id)) { return; }
  opinion = id;
  AsyncStorage.setItem(SHIURIM_OPINION_KEY, id).catch(() => {});
  listeners.forEach(fn => fn(id));
};

export const subscribeShiurimOpinion = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
