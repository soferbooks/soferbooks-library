// The tracker out of the phone and into another (owner, 2026-12-15: "this data should be backed up and have an
// option to export for cross platform usage"): a file of everything, that this app opens on Android and on an
// iPhone, or Excel for any computer; and a file, or a person's own spreadsheet, read in. No account and no
// server: the phone's own share sheet (expo-sharing) and file chooser (expo-document-picker), both MIT.
import * as FileSystem from 'expo-file-system/legacy';
import strings from '../LocalizedStrings';
import { isTracker } from './store';
import { VERSION } from './model';
import { trackName, usualName, layerName, isHeb, groupName, mefareshId } from './text';
import { GROUPS, groupOfScope } from './structure';
import { scopeOf, shelfNamed, titleNamed } from './library';
import { readTables, readWorkbook, writeWorkbook } from './sheets';

export const KIND = 'soferbooks-torah-tracker';

export const backupText = (state, now = new Date()) => JSON.stringify({ kind: KIND, v: VERSION, exported: now.toISOString(), tracks: state.tracks }, null, 1);

// (no spaces in the name: the iPhone takes the path as a URL)
async function share(name, content, encoding, mimeType, UTI) {
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding });
  await require('expo-sharing').shareAsync(uri, { mimeType, UTI, dialogTitle: name });
}
export const shareBackup = (state, today) => share(`SoferBooks-tracker-${today}.json`, backupText(state), 'utf8', 'application/json', 'public.json');
export function excelText(state, today) {
  const text = {
    track: strings.tracker.sheet_track, done: strings.tracker.sheet_done, total: strings.tracker.sheet_total, goal: strings.tracker.sheet_goal,
    per_day: strings.tracker.sheet_per_day, ahead: strings.tracker.sheet_ahead, all_tracks: strings.tracker.sheet_all, day: strings.tracker.sheet_day,
    learning: strings.tracker.sheet_learning, sefer: strings.tracker.sheet_sefer, part: strings.tracker.sheet_part, times: strings.tracker.sheet_times,
    type: strings.tracker.sheet_type, learned: strings.tracker.sheet_learned, limud: strings.tracker.sheet_limud, all: strings.tracker.all,
    other: strings.tracker.kind_other, groups: Object.fromEntries(GROUPS.map(g => [g, groupName(g)])),
  };
  return writeWorkbook(state.tracks, { text, nameOf: trackName, layerName, today, hebrew: isHeb() });
}
export const shareExcel = (state, today) => share(`SoferBooks-tracker-${today}.xlsx`, excelText(state, today), 'base64', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'org.openxmlformats.spreadsheetml.sheet');

/** A sefer named in a table, on the shelf its type names: the library's own, when it has it */
const sefer = (name, type) => {
  const shelf = shelfNamed(type);
  const title = titleNamed(name, shelf);
  const x = title ? scopeOf(title) : {};
  return x.name ? x : { name, ...(shelf ? { cat: shelf } : {}) };
};

/** A file's contents: {tracks} of a backup, {sheets} of a spreadsheet, or {unknown: true} */
export function readFile(name, { text, base64 }, today) {
  if (text !== undefined) {
    let d = null;
    try { d = JSON.parse(text.replace(/^﻿/, '')); } catch (e) { return { unknown: true }; }
    return isTracker(d) ? { tracks: d.tracks, newer: (d.v || 1) > VERSION } : { unknown: true };
  }
  try {
    // (one of the app's own tables: what it holds is known)
    const tables = readTables(base64, today, mefareshId, sefer);
    if (tables.length) {
      const unread = tables.flatMap(x => x.track.unread || []);
      return { tracks: tables.map(({ name: title, track: { unread: _, ...t } }) => ({ ...t, name: [usualName(t), usualName(t).slice(0, 27)].includes(title) ? '' : title })), table: true, unread };
    }
    const again = group => readWorkbook(base64, { file: name, group });      // (read as Gemara or as Mishnah, when it was taken for the other)
    const sheets = again();
    return sheets.length ? { sheets, again } : { unknown: true };
  } catch (e) { return { unknown: true }; }
}

/** Choose a file and read it; null when none was chosen */
export async function pickFile(today) {
  const picked = await require('expo-document-picker').getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (!picked || picked.canceled || !picked.assets || !picked.assets.length) { return null; }
  const { uri, name = '' } = picked.assets[0];
  const sheet = /\.(xlsx?|xlsm|xlsb|ods|csv|tsv)$/i.test(name);
  const content = await FileSystem.readAsStringAsync(uri, { encoding: sheet ? 'base64' : 'utf8' });
  FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  return { name, ...readFile(name, sheet ? { base64: content } : { text: content }, today) };
}

/** A Google Sheet's link -> where Google gives it as an Excel file; null for any other address */
export function googleSheetFile(link) {
  const m = /^\s*(?:https?:\/\/)?docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/(e\/)?([\w-]{20,})/i.exec(String(link || ''));
  if (!m) { return null; }
  return m[1] ? `https://docs.google.com/spreadsheets/d/e/${m[2]}/pub?output=xlsx` : `https://docs.google.com/spreadsheets/d/${m[2]}/export?format=xlsx`;
}
/**
 * A Google Sheet, read by its link (owner, 2026-12-15: "have it be able to import from a google sheet"): one that
 * anyone with the link may see. {locked: true} when Google asks for a sign-in instead, {wrongLink: true}.
 */
export async function readGoogleSheet(link, today) {
  const url = googleSheetFile(link);
  if (!url) { return { wrongLink: true }; }
  const path = `${FileSystem.cacheDirectory}google-sheet.xlsx`;
  try {
    const { status } = await FileSystem.downloadAsync(url, path);
    const content = status === 200 ? await FileSystem.readAsStringAsync(path, { encoding: 'base64' }) : '';
    // (an Excel file is a zip, "PK"; the sign-in page is not)
    if (status === 200 && content.startsWith('UEs')) { return { name: '', ...readFile('', { base64: content }, today) }; }
    if (status === 200 || [401, 403, 404, 410].includes(status)) { return { locked: true }; }
    throw new Error(`Google Sheets: ${status}`);
  } finally { FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {}); }
}

/** Tracks of a table have no id: each is the one here of the same name, if there is one */
export const sameAsHere = (state, tracks) => tracks.map(t => {
  const here = state.tracks.find(x => x.kind === t.kind && trackName(x) === trackName(t) && (t.kind === 'yomi' ? x.yomi === t.yomi : (x.unit === t.unit || !groupOfScope(t.scope))));
  return here ? { ...t, id: here.id, start: here.start } : t;
});

const joined = (a = [], b = []) => {
  const seen = new Set(); const out = [];
  for (const m of [...a, ...b]) { const key = m.d || ''; if (!seen.has(key)) { seen.add(key); out.push(m); } }
  // (a date known is better than "before")
  const dated = out.filter(m => m.d).sort((x, y) => (x.d < y.d ? -1 : 1));
  return a.some(m => !m.d) || !dated.length ? out.filter(m => !m.d).concat(dated) : dated;
};
/** Another phone's tracks put with these: the same track has what either learned of it, new ones are added */
export function mergeTracks(state, incoming) {
  const joinRounds = (a = {}, b = {}) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])]
    .map(k => [k, (a[k] || []).length >= (b[k] || []).length ? a[k] : b[k]]));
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
    mine.set(t.id, { ...had, marks, refs: { ...t.refs, ...had.refs }, skipped: { ...t.skipped, ...had.skipped }, past: had.past.length >= t.past.length ? had.past : t.past,
      // (each sefer's earlier rounds: whichever copy has more of them)
      rounds: joinRounds(had.rounds, t.rounds) });
  }
  return { ...state, tracks: [...mine.values()] };
}
