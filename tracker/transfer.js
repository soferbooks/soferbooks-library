// The tracker out of the phone and into another (owner, 2026-12-15: "this data should be backed up and have an
// option to export for cross platform usage"): a file of everything, that this app opens on Android and on an
// iPhone, or Excel for any computer; and a file, or a person's own spreadsheet, read in. No account and no
// server: the phone's own share sheet (expo-sharing) and file chooser (expo-document-picker), both MIT.
import * as FileSystem from 'expo-file-system/legacy';
import strings from '../LocalizedStrings';
import { isTracker } from './store';
import { VERSION } from './model';
import { trackName, layerName, isHeb } from './text';
import { readWorkbook, writeWorkbook } from './sheets';

export const KIND = 'soferbooks-torah-tracker';

export const backupText = (state, now = new Date()) => JSON.stringify({ kind: KIND, v: VERSION, exported: now.toISOString(), tracks: state.tracks }, null, 1);

// (no spaces in the name: the iPhone takes the path as a URL)
async function share(name, content, encoding, mimeType, UTI) {
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding });
  await require('expo-sharing').shareAsync(uri, { mimeType, UTI, dialogTitle: name });
}
export const shareBackup = (state, today) => share(`SoferBooks-tracker-${today}.json`, backupText(state), 'utf8', 'application/json', 'public.json');
export function shareExcel(state, today) {
  const text = {
    track: strings.tracker.sheet_track, done: strings.tracker.sheet_done, total: strings.tracker.sheet_total, goal: strings.tracker.sheet_goal,
    per_day: strings.tracker.sheet_per_day, ahead: strings.tracker.sheet_ahead, all_tracks: strings.tracker.sheet_all, day: strings.tracker.sheet_day,
    learning: strings.tracker.sheet_learning, sefer: strings.tracker.sheet_sefer, part: strings.tracker.sheet_part, times: strings.tracker.sheet_times,
  };
  const base64 = writeWorkbook(state.tracks, { text, nameOf: trackName, layerName, today, hebrew: isHeb() });
  return share(`SoferBooks-tracker-${today}.xlsx`, base64, 'base64', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'org.openxmlformats.spreadsheetml.sheet');
}

/** A file's contents: {tracks} of a backup, {sheets} of a spreadsheet, or {unknown: true} */
export function readFile(name, { text, base64 }) {
  if (text !== undefined) {
    let d = null;
    try { d = JSON.parse(text.replace(/^﻿/, '')); } catch (e) { return { unknown: true }; }
    return isTracker(d) ? { tracks: d.tracks, newer: (d.v || 1) > VERSION } : { unknown: true };
  }
  try {
    const again = group => readWorkbook(base64, { file: name, group });      // (read as Gemara or as Mishnah, when it was taken for the other)
    const sheets = again();
    return sheets.length ? { sheets, again } : { unknown: true };
  } catch (e) { return { unknown: true }; }
}

/** Choose a file and read it; null when none was chosen */
export async function pickFile() {
  const picked = await require('expo-document-picker').getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (!picked || picked.canceled || !picked.assets || !picked.assets.length) { return null; }
  const { uri, name = '' } = picked.assets[0];
  const sheet = /\.(xlsx?|xlsm|xlsb|ods|csv|tsv)$/i.test(name);
  const content = await FileSystem.readAsStringAsync(uri, { encoding: sheet ? 'base64' : 'utf8' });
  FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  return { name, ...readFile(name, sheet ? { base64: content } : { text: content }) };
}

const joined = (a = [], b = []) => {
  const seen = new Set(); const out = [];
  for (const m of [...a, ...b]) { const key = m.d || ''; if (!seen.has(key)) { seen.add(key); out.push(m); } }
  // (a date known is better than "before")
  const dated = out.filter(m => m.d).sort((x, y) => (x.d < y.d ? -1 : 1));
  return a.some(m => !m.d) || !dated.length ? out.filter(m => !m.d).concat(dated) : dated;
};
/** Another phone's tracks put with these: the same track has what either learned of it, new ones are added */
export function mergeTracks(state, incoming) {
  const mine = new Map(state.tracks.map(t => [t.id, t]));
  for (const t of incoming) {
    const had = mine.get(t.id);
    if (!had) { mine.set(t.id, t); continue; }
    const [older, newer] = had.start <= t.start ? [had, t] : [t, had];
    if (newer.yearly && older.start !== newer.start) { mine.set(t.id, newer); continue; }      // (a year ahead: its own marks)
    const marks = { ...had.marks };
    for (const [id, layers] of Object.entries(t.marks)) {
      const now = { ...(marks[id] || {}) };
      for (const [l, list] of Object.entries(layers)) { now[l] = joined(now[l], list); }
      marks[id] = now;
    }
    mine.set(t.id, { ...had, marks, refs: { ...t.refs, ...had.refs }, skipped: { ...t.skipped, ...had.skipped }, past: had.past.length >= t.past.length ? had.past : t.past });
  }
  return { ...state, tracks: [...mine.values()] };
}
