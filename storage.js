/**
 * The phone's storage, for the downloads (QA round 14: a full-library download filled the disk,
 * Android then cleared the app's cache folder under a book being unzipped, and the unzip crashed
 * the app; a Sefaria bundle unzipped over the books it replaced left them half written).
 *
 *   - Free space (expo-file-system's getFreeDiskStorageAsync): a download starts only when what
 *     it will take, and a margin, fits; the background downloads pause when the phone runs low.
 *   - Work files live in the app's documents folder (WORK_DIR), not its cache folder, which
 *     Android empties when space runs low - under a download that is still using them.
 *   - Every unzip is checked first (the zip is there and not empty) and its failure is an error
 *     the caller handles, never a crash.
 *   - A file is replaced only once its new copy is complete (replaceFile): the old one is kept
 *     until then, and put back if the new one cannot be moved in.
 */
import * as FileSystem from 'expo-file-system/legacy';
import {unzip, extractPrefix, listEntries, getUncompressedSize} from 'react-native-zip-archive';

export const WORK_DIR = `${FileSystem.documentDirectory}work/`;
export const MB = 1e6;
// what must stay free beyond what a download will take (the phone, other apps)
export const MARGIN_BYTES = 300 * MB;
// the background downloads pause when less than this is free
export const LOW_SPACE_BYTES = 400 * MB;

export class LowSpaceError extends Error {
  constructor(needed, free) {
    super(`not enough space: ${Math.round(needed / MB)} MB needed, ${Math.round(free / MB)} MB free`);
    this.name = 'LowSpaceError';
    this.needed = needed;
    this.free = free;
  }
}

export class UnzipError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnzipError';
  }
}

let fakeFree = null;    // (tests)

/** Bytes free on the phone, or null when it cannot be told */
export async function freeBytes() {
  if (fakeFree !== null) { return fakeFree; }
  try {
    if (!FileSystem.getFreeDiskStorageAsync) { return null; }
    const n = await FileSystem.getFreeDiskStorageAsync();
    return typeof n === 'number' && n >= 0 ? n : null;
  } catch (e) {
    return null;
  }
}

/** Whether `bytes` fit with `margin` to spare (true when the free space cannot be told) */
export async function hasRoom(bytes, margin = MARGIN_BYTES) {
  const free = await freeBytes();
  return free === null || free >= (bytes || 0) + margin;
}

/** Throws LowSpaceError when `bytes` and `margin` do not fit */
export async function ensureRoom(bytes, margin = MARGIN_BYTES) {
  const free = await freeBytes();
  if (free !== null && free < (bytes || 0) + margin) { throw new LowSpaceError((bytes || 0) + margin, free); }
  return free;
}

/** A folder for work files (created), under WORK_DIR */
export async function workDir(name) {
  const dir = `${WORK_DIR}${name}/`;
  await FileSystem.makeDirectoryAsync(dir, {intermediates: true}).catch(() => {});
  return dir;
}

/** Delete work files: one folder of WORK_DIR, or all of it */
export async function cleanWork(name = null) {
  await FileSystem.deleteAsync(name ? `${WORK_DIR}${name}/` : WORK_DIR, {idempotent: true}).catch(() => {});
}

/** Unzip `zipPath` into `dest`, after checking it is there and not empty. Throws UnzipError. */
// (the zip library takes a path as it is, without undoing uriName's escapes)
export const plainPath = p => String(p).split('/').map(part => {
  if (!/%(?:3F|23|25)/.test(part)) { return part; }
  try { return decodeURIComponent(part); } catch (e) { return part; }
}).join('/');

export async function safeUnzip(zipPath, dest) {
  let info = null;
  try { info = await FileSystem.getInfoAsync(zipPath); } catch (e) { info = null; }
  if (!info || !info.exists) { throw new UnzipError(`no zip at ${zipPath}`); }
  if (!info.size) { throw new UnzipError(`empty zip at ${zipPath}`); }
  await checkUnpackedSize(zipPath, info.size);
  try {
    return await unzip(plainPath(zipPath), plainPath(dest));
  } catch (e) {
    throw new UnzipError(`could not unzip ${zipPath}: ${(e && e.message) || e}`);
  }
}

// (the books are text: they unzip to a few times the zip, never this many - a zip that would is refused)
export const MAX_UNZIP_RATIO = 50;

/**
 * A zip that would unpack to more than MAX_UNZIP_RATIO times its size, or to more than the phone has
 * free, is refused before anything is written (the security review, 2026-12-06: no limit on the size
 * unzipped). When the size cannot be read (an older library) the unzip goes on as before.
 */
export async function checkUnpackedSize(zipPath, zipBytes) {
  let total = null;
  try {
    if (typeof getUncompressedSize === 'function') { total = await getUncompressedSize(plainPath(zipPath)); }
  } catch (e) { total = null; }
  if (typeof total !== 'number' || !(total >= 0)) { return; }
  if (total > zipBytes * MAX_UNZIP_RATIO) {
    throw new UnzipError(`${zipPath} would unpack to ${Math.round(total / MB)} MB, too much for a ${Math.round(zipBytes / MB)} MB zip`);
  }
  const free = await freeBytes();
  if (free !== null && total > free) { throw new LowSpaceError(total, free); }
}

/** The names of the files in `zipPath` that end with `suffix`, without unpacking any; null when that cannot be told (iPhone). */
export async function safeListEntries(zipPath, suffix) {
  if (typeof listEntries !== 'function') { return null; }
  try { return await listEntries(plainPath(zipPath), suffix); } catch (e) { return null; }
}

/** Extract only entries matching `prefix` from `zipPath` into `dest`, or null if unsupported. */
export async function safeExtractPrefix(zipPath, dest, prefix) {
  if (typeof extractPrefix !== 'function') { return null; }
  let info = null;
  try { info = await FileSystem.getInfoAsync(zipPath); } catch (e) { info = null; }
  if (!info || !info.exists) { throw new UnzipError(`no zip at ${zipPath}`); }
  if (!info.size) { throw new UnzipError(`empty zip at ${zipPath}`); }
  try {
    return await extractPrefix(plainPath(zipPath), plainPath(dest), prefix);
  } catch (e) {
    throw new UnzipError(`could not extract ${prefix} from ${zipPath}: ${(e && e.message) || e}`);
  }
}

/**
 * Put the complete file `from` at `to`: the old copy is moved aside first and deleted only once
 * the new one is in place (put back if the move fails).
 */
/**
 * A file name as part of a file address: one with "?", "#" or "%" is escaped. Without this a book whose title
 * has a "?" ("Will We Have Jewish Grandchildren? ...") was read as an address with a query, so it
 * was never moved into the library and the download retried for ever (tablet, 2026-11-20).
 * The same for a section's file: "..., What is a Praiseworthy Wife?.metadata.json" in Shuvu Lachem
 * LeOhaleichem could not be read, so the sefer never downloaded (owner, 2026-12-15). Such a name is
 * encoded whole: iPhone encodes an address again when only part of it is ("%3F" beside a space).
 */
export const uriName = name => (/[?#%]/.test(String(name)) ? encodeURIComponent(String(name)) : String(name));

export async function replaceFile(from, to) {
  const aside = `${to}.old`;
  let had = false;
  try { had = !!(await FileSystem.getInfoAsync(to)).exists; } catch (e) { had = false; }
  if (had) {
    await FileSystem.deleteAsync(aside, {idempotent: true}).catch(() => {});
    await FileSystem.moveAsync({from: to, to: aside});
  }
  try {
    await FileSystem.moveAsync({from, to});
  } catch (e) {
    if (had) { await FileSystem.moveAsync({from: aside, to}).catch(() => {}); }
    throw e;
  }
  if (had) { await FileSystem.deleteAsync(aside, {idempotent: true}).catch(() => {}); }
}

/** Bytes a file or folder takes (0 when it is not there) */
export async function sizeOf(path) {
  try {
    const info = await FileSystem.getInfoAsync(path, {size: true});
    return (info && info.exists && info.size) || 0;
  } catch (e) {
    return 0;
  }
}

// (tests)
export function _setFreeBytes(n) { fakeFree = n; }
