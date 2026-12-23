'use strict';
/**
 * Settings > "Words quoted from the text": Bold or Plain (until changed) - the words a commentary quotes
 * from the main text in bold (reader/quoteBold.js), as on the website, where it is a beta that
 * is off unless chosen. Off, none of its work is done: nothing stored is read or downloaded (packs.js), nothing worked
 * out (owner, 2026-12-22: "the app shouldnt have to do the autobold process until a user turns it on").
 * Kept on the device: a reader who had chosen either keeps the choice.
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { subscribeQuoteBases } from './quoteBold';

export const QUOTES_BOLD_KEY = 'quotesBold.v1';

let bold = false;
let loaded = null;
const listeners = new Set();

export const getQuotesBold = () => bold;

export const loadQuotesBold = () => {
  if (!loaded) {
    loaded = AsyncStorage.getItem(QUOTES_BOLD_KEY)
      .then(v => { if (v === 'plain') { bold = false; } else if (v === 'bold') { bold = true; } })
      .catch(() => {});
  }
  // (the setting as it is now, not as it was when first read)
  return loaded.then(() => bold);
};

export const setQuotesBold = on => {
  bold = !!on;
  loaded = Promise.resolve();   // (a choice made before the kept one was read stands)
  AsyncStorage.setItem(QUOTES_BOLD_KEY, bold ? 'bold' : 'plain').catch(() => {});
  listeners.forEach(fn => fn(bold));
};

export const subscribeQuotesBold = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** The setting, kept current when it changes */
export const useQuotesBold = () => {
  const [on, setOn] = useState(getQuotesBold());
  useEffect(() => {
    let alive = true;
    loadQuotesBold().then(v => { if (alive) { setOn(v); } });
    const off = subscribeQuotesBold(setOn);
    return () => { alive = false; off(); };
  }, []);
  return on;
};

/** A number that changes when a supercommentary's commentary has loaded (reader/quoteBold.js noteBaseFor):
 *  its notes are drawn again with their quotes in bold */
export const useQuoteBasesVersion = () => {
  const [v, setV] = useState(0);
  useEffect(() => subscribeQuoteBases(() => setV(x => x + 1)), []);
  return v;
};
