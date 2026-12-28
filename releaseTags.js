/**
 * Which release of each of SoferBooks' book collections the app reads (owner, 2026-12-18: "make sure that all text
 * we will do can be added easily").
 *
 * Each collection is a GitHub Release of soferbooks/soferbooks-library-data with a dated tag (the Sofer Library
 * "sofer-library-2026-11-17", Otzaria's books "otzaria-2026-12-07" ...). The app has one built in for each; the
 * nightly library release's manifest.json - which every phone reads (packs.js) - may name newer ones:
 *
 *     "releases": {"sofer-library": "sofer-library-2027-01-05", "otzaria": "otzaria-2027-01-02", ...}
 *
 * so a new release of any of them reaches phones without an app update. Only a tag of that collection's own
 * name is taken (a "sofer-library-..." tag for the Sofer Library), and only from SoferBooks' own repository
 * (the repository is never read from the manifest).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const KINDS = ['sofer-library', 'pninim', 'dicta', 'otzaria', 'wikisource', 'search-db', 'rashi-inside', 'gemara-labels'];
const KEY = 'soferbooksReleaseTags';

let tags = {};
let loaded = null;

const valid = (kind, tag) => typeof tag === 'string' && tag.length < 100 && tag.startsWith(`${kind}-`) && /^[A-Za-z0-9._-]+$/.test(tag);

/** The tags remembered from the last manifest read (once; safe to await often) */
export function loadReleaseTags() {
  if (!loaded) {
    loaded = AsyncStorage.getItem(KEY)
      .then(raw => { const got = raw ? JSON.parse(raw) : {}; tags = { ...got, ...tags }; })
      .catch(() => {});
  }
  return loaded;
}

/** The release to read for `kind`: the newest the manifest named, else the app's own */
export function releaseTag(kind, builtIn) {
  return valid(kind, tags[kind]) ? tags[kind] : builtIn;
}

/** From a manifest just read: the releases it names. Returns the kinds whose release changed. */
export async function rememberReleaseTags(manifest) {
  const named = manifest && manifest.releases && typeof manifest.releases === 'object' ? manifest.releases : null;
  if (!named) { return []; }
  await loadReleaseTags();
  const changed = KINDS.filter(k => valid(k, named[k]) && named[k] !== tags[k]);
  if (!changed.length) { return []; }
  tags = { ...tags, ...Object.fromEntries(changed.map(k => [k, named[k]])) };
  try { await AsyncStorage.setItem(KEY, JSON.stringify(tags)); } catch (e) { /* kept for this session */ }
  return changed;
}

export const _resetReleaseTags = () => { tags = {}; loaded = null; };

loadReleaseTags();
