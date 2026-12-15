'use strict';
/**
 * Settings > "Note numbers in the text": Shown (the default) or Hidden - the numbers of the open
 * commentary's notes in the main text (reader/noteNumbers.js; owner, 2026-12-15: "Have option to turn off
 * in settings"). Kept on the device.
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const NOTE_NUMBERS_KEY = 'noteNumbers.v1';

let shown = true;
let loaded = null;
const listeners = new Set();

export const getNoteNumbers = () => shown;

export const loadNoteNumbers = () => {
  if (!loaded) {
    loaded = AsyncStorage.getItem(NOTE_NUMBERS_KEY)
      .then(v => { if (v === 'hidden' && shown) { shown = false; listeners.forEach(fn => fn(shown)); } })
      .catch(() => {})
      .then(() => shown);
  }
  return loaded;
};

export const setNoteNumbers = on => {
  shown = !!on;
  AsyncStorage.setItem(NOTE_NUMBERS_KEY, shown ? 'shown' : 'hidden').catch(() => {});
  listeners.forEach(fn => fn(shown));
};

export const subscribeNoteNumbers = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** The setting, kept current when it changes */
export const useNoteNumbers = () => {
  const [on, setOn] = useState(getNoteNumbers());
  useEffect(() => {
    const off = subscribeNoteNumbers(setOn);
    loadNoteNumbers().then(setOn);
    return off;
  }, []);
  return on;
};
