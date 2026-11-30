'use strict';

import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Where the app opens when tapped from its icon (owner, 2026-11-30: "it always goes to home screen, should we make
 * it that it does that only after it idled or after a certain amount of time?"): back where the reader was when
 * the app was left less than RESUME_WITHIN_MS ago, else the Home page (as before: owner, 2026-11-12).
 * A tab's home-screen shortcut and a sefaria.org link still open their own place.
 */

export const RESUME_WITHIN_MS = 30 * 60 * 1000;   // half an hour away: Home
export const LAST_ACTIVE_KEY = 'lastActiveAt.v1';

/** When the app was last left (ms), or 0 when unknown. Never rejects. */
export const loadLastActive = async () => {
  try {
    const n = Number(await AsyncStorage.getItem(LAST_ACTIVE_KEY));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (e) {
    return 0;
  }
};

/** The app is being left now. Never rejects. */
export const saveLastActive = async (now = Date.now()) => {
  try { await AsyncStorage.setItem(LAST_ACTIVE_KEY, String(now)); } catch (e) {}
};

/**
 * What an icon launch does: 'home' (the Home page), 'stay' (the app was still open on its screen: leave it),
 * or 'tab' (opened afresh: the tab that was being read).
 * @param {number} lastActiveAt  when the app was last left (0: never / unknown)
 * @param {boolean} cold          the app was not running (opened afresh)
 * @param {boolean} hasTab        there is a tab to go back to
 */
export const launchAction = ({ lastActiveAt, now = Date.now(), cold, hasTab }) => {
  const away = lastActiveAt ? now - lastActiveAt : Infinity;
  if (!(away >= 0 && away < RESUME_WITHIN_MS)) { return 'home'; }
  if (!cold) { return 'stay'; }
  return hasTab ? 'tab' : 'home';
};
