// Starting a download of one of Sefaria's packages - from Settings (SettingsPage's onPackagePress) and
// from the welcome message's "Download all" (owner, 2026-12-08: "on the first time opening where it
// offers to download books for offline, an option to just download all instead of open settings").
// The COMPLETE LIBRARY package with `withExtras` brings every other library's books too, downloaded
// in the background (fullLibrary.onPackageChosen, extrasQueue.js).
import { Alert } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import strings from './LocalizedStrings';
import {
  PackagesState, Tracker, downloadPackage, isDownloadAllowed, packageFits, lowSpaceNotification, doubleDownload,
} from './DownloadControl';
import { onPackageChosen, FULL_LIBRARY } from './fullLibrary';
import { askForNotification } from './downloadNotification';

export const packageDownloadLock = { locked: false };

/**
 * Choose package `pkgName` and download it. Says so and does nothing when the network setting does not
 * allow it now, when the phone has no room, or when another download is under way. `onChosen` is called
 * once it is chosen (Settings redraws its list). Returns whether it started.
 */
export async function startPackageDownload(pkgName, { withExtras = true, downloadNetworkSetting = 'wifiOnly', onChosen = null } = {}) {
  if (packageDownloadLock.locked || Tracker.downloadInProgress()) {
    doubleDownload();
    return false;
  }
  if (!PackagesState[pkgName]) { console.log('download: no package', pkgName); return false; }
  packageDownloadLock.locked = true;
  try {
    const netState = await NetInfo.fetch();
    if (!isDownloadAllowed(netState, downloadNetworkSetting)) {
      Alert.alert(strings.download.blocked_by_network, strings.download.blocked_by_network_settings_message,
        [{ text: strings.common.ok }]);
      return false;
    }
    // (never start a download the phone has no room for: QA round 14)
    const room = await packageFits(pkgName);
    if (!room.fits) {
      lowSpaceNotification(room.needed);
      return false;
    }
    await PackagesState[pkgName].markAsClicked();
    // (the whole library brings every extra source's books too, downloaded in the background)
    if (withExtras) { onPackageChosen(pkgName).catch(e => console.log('full library: extra sources', e)); }
    await Tracker.startDownloadSession(pkgName);
    if (onChosen) { onChosen(); }
    askForNotification();   // (chosen just now: Android may ask whether to show its notification)
    try {
      await downloadPackage(pkgName, downloadNetworkSetting);
    } catch (e) {
      console.log(e);
    }
    return true;
  } finally {
    packageDownloadLock.locked = false;
  }
}

/** The welcome message's "Download all": Sefaria's complete library and every other library's books */
export const downloadWholeLibrary = downloadNetworkSetting =>
  startPackageDownload(FULL_LIBRARY, { withExtras: true, downloadNetworkSetting });
