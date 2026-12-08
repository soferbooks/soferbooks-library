// Keeps the library's downloads going (owner, 2026-12-08: "when the download pauses for some reason,
// it doesnt automatically restart"). Android suspends the app's network when it leaves the screen, a
// connection drops, a server has a hiccup: a download could then sit still, or stop for good, until
// the reader went to Settings. Now, when the app comes back to the screen, when the network comes back,
// and every CHECK_MS while the app is open, both downloads are looked at:
//   Sefaria's books        DownloadControl.keepSefariaGoing (a stalled or failed download resumed)
//   the other libraries'   extrasQueue.ensureRunning (the queue started again if it stopped)
// Neither goes on while the reader paused it or it paused because the phone is out of space.
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';

export const CHECK_MS = 30 * 1000;

let started = false;
let checking = false;

/** Look at both downloads now */
export async function checkDownloads(networkSetting, reason = '') {
  if (checking) { return; }
  checking = true;
  try {
    try { await require('./extrasQueue').ensureRunning(reason); } catch (e) { console.log('download watchdog: queue', e); }
    try { await require('./DownloadControl').keepSefariaGoing(networkSetting, reason); } catch (e) { console.log('download watchdog: Sefaria', e); }
  } finally {
    checking = false;
  }
}

/** Once, at startup: getNetworkSetting() is the reader's Wi-Fi-only setting at the time of each check */
export function startDownloadWatchdog(getNetworkSetting) {
  if (started) { return; }
  started = true;
  const check = reason => { checkDownloads(getNetworkSetting(), reason).catch(() => {}); };
  AppState.addEventListener('change', s => { if (s === 'active') { check('back on screen'); } });
  let wasConnected = true;
  NetInfo.addEventListener(s => {
    const connected = !!(s && s.isConnected);
    if (connected && !wasConnected) { check('network back'); }
    wasConnected = connected;
  });
  setInterval(() => { if (AppState.currentState === 'active') { check('timer'); } }, CHECK_MS);
}

// (tests)
export function _reset() { started = false; checking = false; }
