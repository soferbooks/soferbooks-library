'use strict';
/**
 * The Gemara with Rashi inside it: two versions of 36 masechtos of the Bavli in which Rashi's words stand between the
 * Gemara's own (owner, 2026-12-27: "2 options, vilna classic with vilna classic rashi. and corrected gemara with
 * corrected rashi"; "the gemara with rashi inline should be an alternate version of the gemara").
 *
 * They are listed and opened as any other version of the masechta (offlineOnline.js: loadVersions, loadText). The
 * section is loaded as always and its Hebrew taken from the masechta's file, whose passages are the same ones; an amud
 * the file has not (tools/rashi-inside/build.py leaves out one that does not fit) stays as it was, and the reader says
 * so as for every version. A masechta's file (about 300 KB) is downloaded when first opened and kept, from a release of
 * its own, "rashi-inside-<date>", named by the nightly manifest (releaseTags.js). Until one is named, and with no file
 * here, the versions are not listed.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { releaseTag, loadReleaseTags } from '../releaseTags';
import { downloadReleaseZip } from '../releaseFiles';
import { MASECHTOS } from './gemaraLabels';

const FILES_KEY = 'rashiInsideFiles.v1';      // {file name: the release it came from}
export const INSIDE_DIR = `${FileSystem.documentDirectory}library/_rashi_inside`;
const KEEP = 3;                               // masechtos kept in memory

// (the owner's name for it, 2026-12-28: "rashi inline (call it that)". The titles are kept in history, tabs and saved
//  places: `was`, the name they had until then, still opens them)
const version = (id, en, he, credit) => ({
  id, was: `Gemara with Rashi inside it, ${en}`, versionTitle: `Rashi Inline, ${en}`, versionTitleInHebrew: `רש״י בפנים, ${he}`, language: 'he', isPrimary: true,
  versionSource: 'https://soferbooks.com', license: 'CC-BY-SA', soferEdition: true, credit,
});
export const INSIDE_VERSIONS = [
  version('vilna', 'Vilna', 'וילנא', {
    en: 'Beta. Punctuation: computer generated. Gemara: Hebrew Wikisource. Rashi: Vilna edition.',
    he: 'גרסת בטא. הפיסוק נוצר במחשב. הגמרא: ויקיטקסט. רש״י: דפוס וילנא.' }),
  version('corrected', 'corrected', 'מתוקן', {
    en: 'Beta. Punctuation, and nikud on Rashi: computer generated. Gemara: Dicta, with nikud. Rashi: Vilna edition, corrected by Sofer.',
    he: 'גרסת בטא. הפיסוק, והניקוד ברש״י, נוצרו במחשב. הגמרא: דיקטה, עם ניקוד. רש״י: דפוס וילנא, בתיקוני סופר.' }),
];

/** The masechtos that have it: the Bavli's, but for Tamid (its commentary is the Mefaresh) */
export const canHaveRashiInside = title => MASECHTOS.has(title) && title !== 'Tamid';
/** 'vilna' or 'corrected' for one of these versions of `title`, else null */
export const insideIdOf = (title, versionTitle) => {
  const v = versionTitle && canHaveRashiInside(title) && INSIDE_VERSIONS.find(x => x.versionTitle === versionTitle || x.was === versionTitle);
  return v ? v.id : null;
};
/** The versions asked for ({en, he}), one of these saved under its former name given its name of now */
export const namedNow = versions => {
  const v = versions && versions.he && INSIDE_VERSIONS.find(x => x.was === versions.he);
  return v ? { ...versions, he: v.versionTitle } : versions;
};

const tag = () => releaseTag('rashi-inside', null);
const fileName = (title, id) => `${title.replace(/ /g, '_')}.${id}`;
const pathOf = name => `${INSIDE_DIR}/${name}.json`;

/** As the versions API gives them */
export const insideVersionObjects = () => INSIDE_VERSIONS.map(({ id, was, ...v }) => v);  // eslint-disable-line no-unused-vars

/** These versions, to list with the masechta's others ([] when there are none for it) */
export async function insideVersions(title) {
  if (!canHaveRashiInside(title)) { return []; }
  await loadReleaseTags();
  const here = tag() || (await FileSystem.getInfoAsync(INSIDE_DIR)).exists;   // (files here with no release named: SuperSofer)
  return here ? insideVersionObjects() : [];
}

const readFile = async name => {
  const info = await FileSystem.getInfoAsync(pathOf(name));
  if (!info.exists) { return null; }
  try {
    const data = JSON.parse(await FileSystem.readAsStringAsync(pathOf(name)));
    return data && data.amudim ? data : null;
  } catch (e) { return null; }                // (a file cut short: downloaded again)
};

const releasesOf = async () => {
  try { return JSON.parse(await AsyncStorage.getItem(FILES_KEY)) || {}; } catch (e) { return {}; }
};

async function download(name, release) {
  await downloadReleaseZip(release, name, INSIDE_DIR);
  await AsyncStorage.setItem(FILES_KEY, JSON.stringify({ ...await releasesOf(), [name]: release })).catch(() => {});
}

const _files = new Map();                     // file name -> Promise of its data

const load = async name => {
  await loadReleaseTags();
  const release = tag();
  const data = await readFile(name);
  const from = (await releasesOf())[name];
  if (!release || (data && (!from || from === release))) { return data; }
  try {
    await download(name, release);
    return await readFile(name);
  } catch (e) {
    console.log('rashiInside:', String((e && e.message) || e));
    return data;                              // (no connection: the one that is here)
  }
};

/** The masechta's file, downloaded when it is not here, or null */
export function insideFile(title, id) {
  const name = fileName(title, id);
  if (!_files.has(name)) {
    const reading = load(name).catch(() => null).then(data => {
      if (!data) { _files.delete(name); }     // (asked again the next time)
      return data;
    });
    _files.set(name, reading);
    if (_files.size > KEEP) { _files.delete(_files.keys().next().value); }
  }
  return _files.get(name);
}

const drawn = line => `<span class="rashiInside">${line.replace(/<span class="r">/g, '<span class="rashiWords">')}</span>`;
export const isRashiInside = html => typeof html === 'string' && html.startsWith('<span class="rashiInside">');
/**
 * The version of these that a section on the screen is in (its segments, and the versions asked for), or null. Told by
 * the text itself: the record of what each section was loaded in (Sefaria._currVersionsBySection) is one for the whole
 * app, and a line of the same amud loaded for a panel puts its own edition there (Sanhedrin 91a, 2026-12-28: "this
 * section is not in ..." over a section that was).
 */
export const insideOnScreen = (segments, versions) => {
  const he = (namedNow(versions) || {}).he;
  return (he && Array.isArray(segments) && segments.some(s => s && isRashiInside(s.he)) && INSIDE_VERSIONS.find(v => v.versionTitle === he)) || null;
};

const PLACE = /^.+ (\d+[ab])(?::(\d+)(?:-(\d+))?)?$/;

/** What loadText gives ({textContent} a section, {result} a passage alone), its Hebrew from the version `id`; as it was where that has none */
export async function withRashiInside(ref, title, id, data) {
  const content = data && data.textContent;
  const place = PLACE.exec((content && content.sectionRef) || ref);
  if (!place || (!content && !(data && data.result))) { return data; }
  const file = await insideFile(title, id);
  const lines = file && file.amudim[place[1]];
  if (!lines) { return data; }
  const v = INSIDE_VERSIONS.find(x => x.id === id);
  if (content) {
    return { ...data, textContent: { ...content,
      content: content.content.map(seg => (lines[seg.segmentNumber - 1] ? { ...seg, he: drawn(lines[seg.segmentNumber - 1]) } : seg)),
      heVersionTitle: v.versionTitle, heVersionTitleInHebrew: v.versionTitleInHebrew, heVersionSource: v.versionSource, heLicense: v.license } };
  }
  const from = place[2] ? place[2] - 1 : 0;
  const some = lines.slice(from, place[2] ? Number(place[3] || place[2]) : undefined).filter(Boolean);
  if (!some.length) { return data; }
  const result = Object.assign(Object.create(Object.getPrototypeOf(data.result)), data.result, { he: some.map(drawn).join(' ') });
  delete result.heParts;
  return { ...data, result };
}

// (the Gemara around Rashi is in the font the reader has for the Hebrew, as every text: owner, 2026-12-28)
export const RASHI_FONT = 'MekorotRashi';
// (of the Gemara's letters: the look the owner approved was 0.84 beside Vilna Sofer; Frank Sofer's letters are taller, 0.566 of
//  the size where those are 0.517, so there 0.92 is the same proportion)
export const rashiSize = hebrewFont => (hebrewFont === 'FrankSofer' ? 0.92 : 0.84);

export const _resetRashiInside = () => { _files.clear(); };
