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
import { Platform, PermissionsAndroid, AppState } from 'react-native';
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
let asked = false;

// Android 13+ asks the reader once whether the app may show notifications (without it the download
// still goes on; the notification is only not shown)
async function askPermission() {
  if (asked) { return; }
  asked = true;
  if (Platform.Version >= 33) {
    try { await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS'); } catch (e) { /* not asked */ }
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
    await askPermission();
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

export function _reset() { started = false; starting = false; asked = false; BackgroundService = null; }
