import AsyncStorage from '@react-native-async-storage/async-storage';
import DeepLinkRouter, { APP_HOME_URL } from '../DeepLinkRouter';
import { launchAction, loadLastActive, saveLastActive, RESUME_WITHIN_MS } from '../reader/launchResume';

// Owner, 2026-11-30: the app's icon opens Home only after the app has been left a while; back to the
// reading when it was left a little while ago.

describe('where the app icon opens', () => {
  const now = 1_000_000_000_000;
  test('left a little while ago: as it was (still running) or the tab being read (opened afresh)', () => {
    expect(launchAction({ lastActiveAt: now - 5 * 60 * 1000, now, cold: false, hasTab: true })).toBe('stay');
    expect(launchAction({ lastActiveAt: now - 5 * 60 * 1000, now, cold: true, hasTab: true })).toBe('tab');
    expect(launchAction({ lastActiveAt: now - 5 * 60 * 1000, now, cold: true, hasTab: false })).toBe('home');
  });
  test('left long ago, or never known: Home', () => {
    expect(launchAction({ lastActiveAt: now - RESUME_WITHIN_MS, now, cold: false, hasTab: true })).toBe('home');
    expect(launchAction({ lastActiveAt: now - 3 * 3600 * 1000, now, cold: true, hasTab: true })).toBe('home');
    expect(launchAction({ lastActiveAt: 0, now, cold: true, hasTab: true })).toBe('home');
    // (a clock set back: not "a little while ago")
    expect(launchAction({ lastActiveAt: now + 60000, now, cold: true, hasTab: true })).toBe('home');
  });
  test('the time it was left is kept for the next start', async () => {
    await AsyncStorage.clear?.();
    expect(await loadLastActive()).toBe(0);
    await saveLastActive(now);
    expect(await loadLastActive()).toBe(now);
  });
  test('the router hands an icon launch to the reader to decide', () => {
    const props = { openNav: jest.fn(), onAppIconLaunch: jest.fn(), openMenu: jest.fn(), openRef: jest.fn(), openUri: jest.fn(),
      openRefInNewTab: jest.fn(), openTabShortcut: jest.fn(), openTextTocDirectly: jest.fn(), openSearch: jest.fn(),
      setSearchOptions: jest.fn(), setTextLanguage: jest.fn(), setNavigationCategories: jest.fn() };
    new DeepLinkRouter(props).route(APP_HOME_URL, true);
    expect(props.onAppIconLaunch).toHaveBeenCalledTimes(1);
    expect(props.openNav).not.toHaveBeenCalled();
  });
});
