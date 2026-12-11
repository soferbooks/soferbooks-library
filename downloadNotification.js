// Android: the library's download goes on when the app leaves the screen, with a notification
// saying how far it is (owner, 2026-12-11: "Should we add a Notification while downloading so it
// doesn't stop"). Without it Android stops an app it cannot see, and the download only went on when
// the app was opened again (downloadWatchdog.js).
//
// While either download runs - Sefaria's books (DownloadControl's Tracker) or the other libraries'
// (extrasQueue.js) - a foreground service of the kind "data sync" keeps the app running, its
// notification showing "120 of 4,000 books" with a bar (react-native-background-actions, MIT). It
// stops by itself when both are done or paused. Tapping it opens the app. Android 15 lets such a
// service run 6 hours a day; after that the watchdog goes on when the app is opened, as before.
// iOS has no such service: there the downloads pause off screen and go on when the app is back.
import { Platform, PermissionsAndroid, AppState, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import strings from './LocalizedStrings';

export const CHECK_MS = 3000;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

let BackgroundService = null;
const service = () => {
  if (Platform.OS !== 'android') { return null; }
  if (!BackgroundService) {
    try { BackgroundService = require('react-native-background-actions').default; } catch (e) { return null; }
  }
  return BackgroundService;
};

/** {active, sefaria, extras, done, total}: what is downloading now */
export function downloadState() {
  const queue = require('./extrasQueue');
  const { Tracker } = require('./DownloadControl');
  const sefaria = !!(Tracker && Tracker.downloadInProgress && Tracker.downloadInProgress());
  const extras = !!queue.isQueueActive();
  const p = extras ? queue.overallProgress() : null;
  return { active: sefaria || extras, sefaria, extras, done: p ? p.done : 0, total: p ? p.total : 0 };
}

/** The notification's {title, desc, progress} for a downloadState */
export function notificationText(s) {
  const title = strings.download.notification_title;
  if (s.extras && s.total) {
    return {
      title,
      desc: strings.formatString(strings.download.notification_books,
        { done: s.done.toLocaleString(), total: s.total.toLocaleString() }),
      progress: { max: s.total, value: s.done, indeterminate: false },
    };
  }
  return { title, desc: strings.download.notification_sefaria, progress: { max: 1, value: 0, indeterminate: true } };
}

let starting = false;
let asking = false;
export const ASKED_KEY = 'downloadNotificationAsked';
const PERMISSION = 'android.permission.POST_NOTIFICATIONS';

/**
 * Android 13+ lets the app show notifications only when the reader allows it. Asked only when the
 * reader has just chosen a download, never by itself (owner, 2026-12-11: "Only all when the user
 * selected download and explain why"), once, and first saying why: the notification lets the download
 * go on when the app is left. Without it the download still goes on while the app is open.
 */
export async function askForNotification() {
  if (Platform.OS !== 'android' || Platform.Version < 33 || asking || !service()) { return; }
  asking = true;
  try {
    if (await PermissionsAndroid.check(PERMISSION)) { return; }
    if (await AsyncStorage.getItem(ASKED_KEY)) { return; }
    await AsyncStorage.setItem(ASKED_KEY, 'true');
    await new Promise(resolve => Alert.alert(
      strings.download.notification_why_title,
      strings.download.notification_why_message,
      [
        { text: strings.common.not_now, style: 'cancel', onPress: resolve },
        { text: strings.download.notification_allow, onPress: async () => {
          try { await PermissionsAndroid.request(PERMISSION); } catch (e) { /* not asked */ }
          resolve();
        } },
      ],
      { cancelable: true, onDismiss: resolve },
    ));
  } catch (e) {
    console.log('download notification: not asked', e && e.message);
  } finally {
    asking = false;
  }
}

const task = async () => {
  const bs = service();
  while (bs.isRunning()) {
    const s = downloadState();
    if (!s.active) { break; }
    const t = notificationText(s);
    await bs.updateNotification({ taskTitle: t.title, taskDesc: t.desc, progressBar: t.progress }).catch(() => {});
    await wait(CHECK_MS);
  }
  await bs.stop().catch(() => {});
};

/** Start the notification when a download runs and it is not showing (only from the screen: Android allows no other) */
export async function update() {
  const bs = service();
  if (!bs || starting || bs.isRunning()) { return; }
  if (AppState.currentState !== 'active' || !downloadState().active) { return; }
  starting = true;
  try {
    const t = notificationText(downloadState());
    await bs.start(task, {
      taskName: 'library-download',
      taskTitle: t.title,
      taskDesc: t.desc,
      taskIcon: { name: 'ic_notification_download', type: 'drawable' },
      color: '#18345D',
      progressBar: t.progress,
      foregroundServiceType: ['dataSync'],
    });
  } catch (e) {
    console.log('download notification: not started', e && e.code, e && e.message);
  } finally {
    starting = false;
  }
}

let started = false;
/** Once, at startup: follows both downloads */
export function startDownloadNotification() {
  if (started || !service()) { return; }
  started = true;
  const check = () => { update().catch(() => {}); };
  require('./extrasQueue').subscribe(check);
  const { Tracker } = require('./DownloadControl');
  if (Tracker && Tracker.subscribe) { Tracker.subscribe('downloadNotification', check); }
  AppState.addEventListener('change', s => { if (s === 'active') { check(); } });
  check();
}

export function _reset() { started = false; starting = false; asking = false; BackgroundService = null; }
