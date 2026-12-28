/**
 * A zip of one of SoferBooks' own releases (soferbooks/soferbooks-library-data; which release: releaseTags.js),
 * downloaded and unpacked into a folder of the library: the Gemara with Rashi inside it (reader/rashiInside.js),
 * the Gemara's labels (reader/gemaraLabelsPrefs.js).
 */
import * as FileSystem from 'expo-file-system/legacy';
import { safeUnzip } from './storage';
import { withRetry } from './downloadPool';

const RELEASES = 'https://github.com/soferbooks/soferbooks-library-data/releases/download';

export async function downloadReleaseZip(release, name, dir) {
  const zip = `${FileSystem.cacheDirectory}${name}.zip`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  try {
    await withRetry(async () => {
      const got = await FileSystem.downloadAsync(`${RELEASES}/${encodeURIComponent(release)}/${encodeURIComponent(name)}.zip`, zip);
      if (got.status !== 200) { throw new Error(`${name}: ${got.status}`); }
    });
    await safeUnzip(zip, dir);
  } finally {
    FileSystem.deleteAsync(zip, { idempotent: true }).catch(() => {});
  }
}
