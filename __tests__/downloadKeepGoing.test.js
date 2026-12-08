/**
 * Owner, 2026-12-08: "when the download pauses for some reason, it doesnt automatically restart".
 * Sefaria's part (DownloadControl.keepSefariaGoing) and the watchdog that calls it and the queue
 * (downloadWatchdog.js); the queue's own part is in fullLibrary.test.js ("the download goes on by itself").
 */
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { Tracker, BooksState, PackagesState, keepSefariaGoing } from '../DownloadControl';
import * as watchdog from '../downloadWatchdog';
import * as queue from '../extrasQueue';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { fetch: jest.fn(async () => ({ type: 'none', isConnected: false })), addEventListener: jest.fn(() => () => {}) },
}));

const NOW = 10 * 60 * 60 * 1000;
const STALL = 2 * 60 * 1000;

const fakeDownload = () => ({ pauseAsync: jest.fn(async () => ({ url: 'u', fileUri: 'f', options: {}, resumeData: 'r' })) });

beforeEach(() => {
  Tracker.currentDownload = null;
  Tracker.downloadSavable = null;
  Tracker.pausedBy = null;
  Tracker.recoverLock = false;
  Tracker._postDownloading = false;
  Tracker._downloadSession = null;
  Tracker.resumeArgs = { networkSetting: 'wifiOnly', downloadBuffer: [][Symbol.iterator]() };
  Tracker.lastActivityAt = NOW;
  NetInfo.fetch.mockImplementation(async () => ({ type: 'none', isConnected: false }));
});

describe("Sefaria's download keeps going", () => {
  test('a download still moving is left alone', async () => {
    Tracker.currentDownload = fakeDownload();
    expect(await keepSefariaGoing('wifiOnly', 'test', NOW + STALL - 1000)).toBe('');
    expect(Tracker.currentDownload.pauseAsync).not.toHaveBeenCalled();
  });

  test('a download with no progress for two minutes is paused and resumed from where it was', async () => {
    const d = fakeDownload();
    Tracker.currentDownload = d;
    Tracker._downloadSession = { downloadActive: true };
    expect(await keepSefariaGoing('wifiOnly', 'test', NOW + STALL + 1000)).toBe('resumed');
    expect(d.pauseAsync).toHaveBeenCalled();
    expect(Tracker.downloadSavable).toMatchObject({ url: 'u' });   // (kept: resumed when the network allows)
    expect(NetInfo.fetch).toHaveBeenCalled();                     // (downloadRecover asked the network)
  });

  test('a download that failed and waits is resumed', async () => {
    Tracker._downloadSession = { downloadActive: false };
    Tracker.downloadSavable = { url: 'u' };
    expect(await keepSefariaGoing('wifiOnly', 'test', NOW + 1000)).toBe('resumed');
  });

  test('a session waiting for the server to make its bundle is not "stuck" for ten minutes', async () => {
    await Tracker.startDownloadSession('Update');
    const started = Tracker.lastActivityAt;
    expect(started).toBeGreaterThan(NOW);                      // (a session just begun counts as activity)
    expect(await keepSefariaGoing('wifiOnly', 'test', started + 3 * 60 * 1000)).toBe('');
    expect(Tracker._downloadSession).toBeTruthy();
  });

  test('not while the reader paused it, or it paused for space, or a bundle is unzipping', async () => {
    Tracker.currentDownload = fakeDownload();
    for (const set of [() => { Tracker.pausedBy = 'user'; }, () => { Tracker.pausedBy = 'low_space'; },
      () => { Tracker._postDownloading = true; }]) {
      Tracker.pausedBy = null; Tracker._postDownloading = false;
      set();
      expect(await keepSefariaGoing('wifiOnly', 'test', NOW + 10 * STALL)).toBe('');
    }
    expect(Tracker.currentDownload.pauseAsync).not.toHaveBeenCalled();
  });

  test('no download, but books chosen and not on the phone: downloaded again (at most every five minutes)', async () => {
    const had = PackagesState['COMPLETE LIBRARY'];
    PackagesState['COMPLETE LIBRARY'] = { clicked: true };
    BooksState['Test Book A'] = { desired: true, localLastUpdated: null };
    try {
      expect(await keepSefariaGoing('wifiOnly', 'test', NOW)).toBe('restarted');
      expect(await keepSefariaGoing('wifiOnly', 'test', NOW + 60 * 1000)).toBe('');
      BooksState['Test Book A'].localLastUpdated = new Date();
      expect(await keepSefariaGoing('wifiOnly', 'test', NOW + 10 * 60 * 1000)).toBe('');   // (all there)
    } finally {
      delete BooksState['Test Book A'];
      if (had) { PackagesState['COMPLETE LIBRARY'] = had; } else { delete PackagesState['COMPLETE LIBRARY']; }
    }
  });
});

describe('the watchdog', () => {
  test('looks at both downloads when the app comes back to the screen', async () => {
    const q = jest.spyOn(queue, 'ensureRunning').mockResolvedValue(false);
    const listeners = [];
    const add = jest.spyOn(AppState, 'addEventListener').mockImplementation((e, fn) => { listeners.push(fn); return { remove() {} }; });
    jest.useFakeTimers();
    try {
      watchdog._reset();
      watchdog.startDownloadWatchdog(() => 'wifiOnly');
      expect(listeners).toHaveLength(1);
      listeners[0]('active');
      jest.useRealTimers();
      await new Promise(r => setTimeout(r, 0));
      expect(q).toHaveBeenCalledWith('back on screen');
    } finally {
      jest.useRealTimers();
      q.mockRestore(); add.mockRestore();
    }
  });
});
