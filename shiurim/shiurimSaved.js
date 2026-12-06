'use strict';
/**
 * The converter's saved and recent conversions (owner, 2026-12-06: favourites, share and history, as
 * Torah Units Converter has): each {id, amount}; saved ones until removed, the recent ones the last 12.
 * Kept on the device (AsyncStorage), like the reader's opinion (shiurimPrefs.js).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { UNITS, MODERN } from './shiurim';

export const SAVED_KEY = 'shiurimSaved.v1';
export const RECENT_KEY = 'shiurimRecent.v1';
const RECENT_MAX = 12;

const state = { saved: [], recent: [] };
let loaded = null;
const listeners = new Set();
const known = e => e && (UNITS[e.id] || MODERN[e.id]) && typeof e.amount === 'number' && isFinite(e.amount);
const same = (a, b) => a.id === b.id && a.amount === b.amount;
const changed = () => listeners.forEach(fn => fn({ ...state }));

export const loadShiurimSaved = () => {
  if (!loaded) {
    loaded = Promise.all([SAVED_KEY, RECENT_KEY].map(k => AsyncStorage.getItem(k).then(v => JSON.parse(v || '[]')).catch(() => [])))
      .then(([saved, recent]) => {
        state.saved = (Array.isArray(saved) ? saved : []).filter(known);
        state.recent = (Array.isArray(recent) ? recent : []).filter(known);
        changed();
        return state;
      });
  }
  return loaded;
};

const store = () => {
  AsyncStorage.setItem(SAVED_KEY, JSON.stringify(state.saved)).catch(() => {});
  AsyncStorage.setItem(RECENT_KEY, JSON.stringify(state.recent)).catch(() => {});
};

export const isSaved = (id, amount) => state.saved.some(e => same(e, { id, amount }));

/** Saved: off if it was on, else on (newest first) */
export const toggleSaved = (id, amount) => {
  const e = { id, amount };
  if (!known(e)) { return; }
  state.saved = isSaved(id, amount) ? state.saved.filter(x => !same(x, e)) : [e, ...state.saved];
  store();
  changed();
};

/** A conversion looked at: first among the recent ones, once */
export const addRecent = (id, amount) => {
  const e = { id, amount };
  if (!known(e)) { return; }
  state.recent = [e, ...state.recent.filter(x => !same(x, e))].slice(0, RECENT_MAX);
  store();
  changed();
};

export const clearRecent = () => {
  state.recent = [];
  store();
  changed();
};

/** {saved, recent}, kept current */
export const useShiurimSaved = () => {
  const [s, setS] = useState({ ...state });
  useEffect(() => {
    listeners.add(setS);
    loadShiurimSaved().then(() => setS({ ...state }));
    return () => listeners.delete(setS);
  }, []);
  return s;
};

export const _resetShiurimSavedForTests = () => {
  state.saved = [];
  state.recent = [];
  loaded = null;
};
