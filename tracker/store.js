// The tracker's file on the phone (Documents/tracker/tracker.json), and who is told when it changes. Written
// beside itself and then moved, with the last good copy of an earlier day kept, so that a phone that stops
// in the middle does not lose what was learned. The phone's own backup takes this folder
// (android/app/src/main/res/xml/backup_rules.xml; on iOS all of Documents).
import * as FileSystem from 'expo-file-system/legacy';
import { emptyState, rollOver, VERSION } from './model';
import { iso } from './dates';

const DIR = () => `${FileSystem.documentDirectory}tracker/`;
export const FILE = () => `${DIR()}tracker.json`;
export const KEPT = () => `${DIR()}tracker-before.json`;

let state = emptyState();
let loading = null;
let writing = Promise.resolve();
let keptOn = null;
let readable = true;
const listeners = new Set();

export const today = () => iso(new Date());
export const getState = () => state;
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const tell = () => { for (const fn of [...listeners]) { try { fn(state); } catch (e) { console.log('tracker: listener', e); } } };

export const isTracker = d => !!d && Array.isArray(d.tracks) && d.tracks.every(t => t && t.id && t.marks && Array.isArray(t.scope) && Array.isArray(t.layers));
const read = async file => {
  const info = await FileSystem.getInfoAsync(file);
  if (!info || !info.exists) { return null; }
  const d = JSON.parse(await FileSystem.readAsStringAsync(file));
  if (!isTracker(d)) { throw new Error('not a tracker file'); }
  return d;
};

export function load() {
  if (!loading) {
    loading = (async () => {
      let found = null;
      try { found = await read(FILE()); } catch (e) {
        console.log('tracker: the file could not be read', e);
        try { found = await read(KEPT()); } catch (e2) { console.log('tracker: nor the one kept', e2); }
        // (never written over when neither can be read: put aside)
        if (!found) {
          try { await FileSystem.moveAsync({ from: FILE(), to: `${DIR()}tracker-unreadable-${Date.now()}.json` }); } catch (e3) { readable = false; }
        }
      }
      state = found || emptyState();
      refreshDay();
      tell();
      return state;
    })();
  }
  return loading;
}

function save() {
  if (!readable) { return writing; }
  const text = JSON.stringify({ ...state, v: VERSION, saved: new Date().toISOString() });
  writing = writing.then(async () => {
    await FileSystem.makeDirectoryAsync(DIR(), { intermediates: true }).catch(() => {});
    const day = today();
    if (keptOn !== day) {
      const now = await FileSystem.getInfoAsync(FILE());
      if (now && now.exists) {
        await FileSystem.deleteAsync(KEPT(), { idempotent: true });
        await FileSystem.copyAsync({ from: FILE(), to: KEPT() });
      }
      keptOn = day;
    }
    await FileSystem.writeAsStringAsync(`${FILE()}.new`, text);
    await FileSystem.deleteAsync(FILE(), { idempotent: true });
    await FileSystem.moveAsync({ from: `${FILE()}.new`, to: FILE() });
  }).catch(e => console.log('tracker: not saved', e));
  return writing;
}

/** Change what is kept: `fn(state)` gives the new one */
export async function update(fn) {
  await load();
  const next = fn(state);
  if (next === state) { return state; }
  state = next;
  tell();
  await save();
  return state;
}

/** A new day: the yearly tracks whose day passed begin again */
export function refreshDay() {
  const next = rollOver(state, today());
  if (next !== state) { state = next; tell(); save(); }
}

export function _reset() { state = emptyState(); loading = null; writing = Promise.resolve(); keptOn = null; readable = true; listeners.clear(); }
