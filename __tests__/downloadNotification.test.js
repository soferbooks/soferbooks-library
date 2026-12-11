// The download notification (downloadNotification.js - owner, 2026-12-11: "Should we add a
// Notification while downloading so it doesn't stop")
jest.mock('../extrasQueue', () => ({isQueueActive: jest.fn(() => false), overallProgress: jest.fn(() => ({done: 0, total: 0})), subscribe: jest.fn()}));
jest.mock('../DownloadControl', () => ({Tracker: {downloadInProgress: jest.fn(() => false), subscribe: jest.fn()}}));

const RN = require('react-native');
const queue = require('../extrasQueue');
const {Tracker} = require('../DownloadControl');
const BackgroundService = require('react-native-background-actions').default;
const strings = require('../LocalizedStrings').default;
const dn = require('../downloadNotification');

beforeEach(() => {
  RN.Platform.OS = 'android';
  Object.defineProperty(RN.Platform, 'Version', {get: () => 34, configurable: true});
  RN.AppState.currentState = 'active';
  jest.spyOn(RN.PermissionsAndroid, 'request').mockResolvedValue('granted');
  BackgroundService._reset();
  jest.clearAllMocks();
  dn._reset();
  queue.isQueueActive.mockReturnValue(false);
  Tracker.downloadInProgress.mockReturnValue(false);
});

test('the text: the other libraries\' books counted, Sefaria\'s with a moving bar', () => {
  const books = dn.notificationText({active: true, extras: true, done: 120, total: 4000});
  expect(books.title).toBe(strings.download.notification_title);
  expect(books.desc).toContain('120');
  expect(books.progress).toEqual({max: 4000, value: 120, indeterminate: false});
  const sefaria = dn.notificationText({active: true, sefaria: true, extras: false, done: 0, total: 0});
  expect(sefaria.desc).toBe(strings.download.notification_sefaria);
  expect(sefaria.progress.indeterminate).toBe(true);
});

test('nothing downloading: no notification', async () => {
  await dn.update();
  expect(BackgroundService.start).not.toHaveBeenCalled();
});

test('a download runs: the service starts once, as "data sync", and asks for notifications on Android 13+', async () => {
  queue.isQueueActive.mockReturnValue(true);
  queue.overallProgress.mockReturnValue({done: 3, total: 10});
  await dn.update();
  await dn.update();
  expect(BackgroundService.start).toHaveBeenCalledTimes(1);
  const options = BackgroundService.start.mock.calls[0][1];
  expect(options.foregroundServiceType).toEqual(['dataSync']);
  expect(options.taskIcon).toEqual({name: 'ic_notification_download', type: 'drawable'});
  expect(options.progressBar).toEqual({max: 10, value: 3, indeterminate: false});
  expect(RN.PermissionsAndroid.request).toHaveBeenCalledWith('android.permission.POST_NOTIFICATIONS');
});

test('not started from the background (Android does not allow it), nor on iOS', async () => {
  Tracker.downloadInProgress.mockReturnValue(true);
  RN.AppState.currentState = 'background';
  await dn.update();
  RN.AppState.currentState = 'active';
  RN.Platform.OS = 'ios';
  dn._reset();
  await dn.update();
  expect(BackgroundService.start).not.toHaveBeenCalled();
});

test('it stops by itself when the downloads are over', async () => {
  jest.useFakeTimers();
  Tracker.downloadInProgress.mockReturnValue(true);
  await dn.update();
  expect(BackgroundService.isRunning()).toBe(true);
  Tracker.downloadInProgress.mockReturnValue(false);
  await jest.advanceTimersByTimeAsync(dn.CHECK_MS + 10);
  expect(BackgroundService.stop).toHaveBeenCalled();
  expect(BackgroundService.isRunning()).toBe(false);
  jest.useRealTimers();
});
