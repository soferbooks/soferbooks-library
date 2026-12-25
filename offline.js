import { Platform } from 'react-native';
import md5 from 'md5';
import * as FileSystem from 'expo-file-system/legacy';
import { keepSection, keptSection, weigh } from './sectionCache';
import { safeUnzip as unzip, safeExtractPrefix, safeListEntries, uriName } from './storage';   // (checks the zip first; fails as an error, never a crash)
import LinkContent from './LinkContent';
import {ERRORS} from "./errors";
import {loadJSONFile} from "./DownloadControl";
import {fileExists} from './DownloadControl';
import * as shomer from './shomer';
import {isEnglishTranslation, preferredEnglishVersion} from './translationLanguage';
import {applyCorrections} from './corrections';
import {indexWithEditions, sectionVersionsWithEditions, editionSectionPath, readEditionSection} from './soferEditions';
import {defaultAlias, withoutDefault, orderStems, sectionsOfFile} from './reader/sectionOrder';
import {needsCounts, withCountsFromRefs, sectionStemOf} from './contentCounts';

/*
PUBLIC INTERFACE
 */

export const loadTextOffline = async function(ref, versions, fallbackOnDefaultVersions) {
    const sectionData = await loadOfflineSectionCompat(ref, versions, fallbackOnDefaultVersions);
    const {textContent, links} = processFileData(ref, sectionData);
    return {textContent, links};
};

export const getAllTranslationsOffline = async function (ref) {
    // versions are list of all versions
    const versions = getOfflineVersionObjectsAvailable(ref);
    if (!versions || !versions.length) {
        // nothing known yet (or the book's index could not be read): not "0 translations"
        return;
    }

    const translations = {versions: []};
    const missingVersions = [];
    for (let version of versions) {
        if (!version.isSource) {
            try {
                // this will return 2 versions. it's a waste but due cache it seems not so problematic
                const {textContent} = await loadTextOffline(ref,{[version.language]: version.versionTitle}, false);
                if (textContent.missingLangs?.includes(version.language)) {
                    missingVersions.push(version);
                    continue;
                }
                const copiedVersion = {...version};
                const desired_attr = (version.direction === 'rtl') ? 'he' : 'text';
                copiedVersion.text = textContent.content.map(e => e[desired_attr]);
                translations.versions.push(copiedVersion);
            } catch (error) {
                return;
            }
        }
    }
    return {translations, missingVersions};
}

/**
 * Loads the index file for a given reference from offline storage.
 * This function handles title extraction, unzipping if needed, and error handling.
 * 
 * @param {string} ref - The reference for which to load the index. Can be a broken ref (used in crashlytics) or title.
 * @returns {Promise<object|null>} - The full index object if successful, null if the index couldn't be loaded.
 */
export const loadTextIndexOffline = async function(ref) {
    let title = Sefaria.textTitleForRef(ref);
    
    try {
        if (!await ensureTitleUnzipped(title)) {
            return null;
        }
        
        let index = await _loadJSON(_indexJSONPath(title));
        if (!index) {
            console.error('loadTextIndexOffline returned null/undefined for', title);
            return null;
        }
        if (!index.schema) {
            console.error('No schema field on index when loading with loadTextIndexOffline for', title);
            return null;
        }
        // (a book in parts whose index has no chapters listed: worked out from its files - contentCounts.js)
        if (needsCounts(index.schema, title)) {
            try {
                if (!_countedSchemas[title]) { _countedSchemas[title] = withCountsFromRefs(index.schema, title, await sectionRefsOnDisk(title)); }
                index.schema = _countedSchemas[title];
            } catch (e) {
                console.log('the chapters of', title, 'could not be worked out', e);
            }
        }
        // (Sofer's own editions of the book, after Sefaria's: soferEditions.js)
        try { index = await indexWithEditions(index, title); } catch (e) { /* Sefaria's alone */ }
        return index;
    } catch (err) {
        console.error('Error loading offline index. Message:', err);
        return null;
    }
};

// (each book's schema with the chapters worked out, once a session; a book deleted or updated starts a
//  new session's worth of files, so this is kept only for the session)
const _countedSchemas = {};
export const _forgetCountedSchemas = () => { for (const k of Object.keys(_countedSchemas)) { delete _countedSchemas[k]; } };

/** The refs of the sections of `title` on the phone: its section files' names, and the sections inside them */
async function sectionRefsOnDisk(title) {
    const zipPath = _zipSourcePath(title);
    if (await fileExists(zipPath)) { await _unzip(zipPath); }
    const names = await FileSystem.readDirectoryAsync(FileSystem.documentDirectory);
    const refs = [];
    for (const name of names) {
        const stem = sectionStemOf(name, title);
        if (!stem) { continue; }
        let data = null;
        try { data = await _loadJSON(_JSONMetadataPath(stem)); } catch (e) { data = null; }
        const inside = data && data.sections && typeof data.sections === 'object' ? Object.keys(data.sections) : [];
        if (inside.length) { refs.push(...inside); } else { refs.push(stem); }
    }
    return refs;
}

export const getOfflineVersionObjectsAvailable = function(ref) {
    /**
     * Returns known versions available for `ref` that are stored in index file of `ref`s index
     */
    const title = Sefaria.textTitleForRef(ref);
    const basicVersionObjects = Sefaria._versionsAvailableBySection[ref];
    if (!basicVersionObjects) { return; }
    const fullVersionObjects = basicVersionObjects.map(({versionTitle, language}) => {
        return Sefaria.getVersionObject(versionTitle, language, title);
    }).filter(versionObject => !!versionObject);
    return fullVersionObjects;
};

export const loadOfflineSectionMetadataCompat = async function(ref) {
    /**
     * v6 compatibility code
     */
    let metadata, fileNameStem;
    try {
        [metadata, fileNameStem] = await loadOfflineSectionMetadataWithCache(ref);
        return metadata;
    } catch(error) {
        if (error === ERRORS.OFFLINE_LIBRARY_NOT_COMPATIBLE_WITH_V7) {
            const compatData = await loadOfflineSectionV6(ref);
            return {links: compatData.content.map(segment => segment.links)};
        }
        throw error;
    }
};

export const loadLinksOffline = async function(ref) {
    // mimic response of links API so that addLinksToText() will work independent of data source
    const metadata = await loadOfflineSectionMetadataCompat(ref);
    if (!metadata || !Array.isArray(metadata.links)) { throw ERRORS.CANT_GET_SECTION_FROM_DATA; }
    const linkList = [];
    metadata.links.forEach((segmentLinks, segNum) => {
        for (const link of segmentLinks || []) {
            const index_title = Sefaria.textTitleForRef(link.sourceRef);
            const collectiveTitle = Sefaria.collectiveTitlesDict[index_title];
            const category = link.category ? link.category : Sefaria.primaryCategoryForTitle(index_title);
            const sourceHeRef = link.sourceHeRef || (Sefaria.toHeSegmentRef && Sefaria.toHeSegmentRef(null, link.sourceRef)) || link.sourceRef;
            linkList.push({
                sourceRef: link.sourceRef,
                sourceHeRef,
                index_title,
                collectiveTitle: category === "Commentary" ? collectiveTitle : undefined,
                category,
                anchorRef: `${ref}:${segNum+1}`,
                sourceHasEn: link.sourceHasEn,
            });
        }
    });
    return {links: linkList};
};

export const openFileInSources = async function(filename) {
    const isIOS = Platform.OS === 'ios';
    let fileData;
    let useLib = false;
    const libPath = `${FileSystem.documentDirectory}/library/${filename}`;
    const sourcePath = isIOS ? encodeURI(`${FileSystem.bundleDirectory}/sources/${filename}`) : `${FileSystem.bundleDirectory}sources/${filename}`;
    const libExists = await fileExists(libPath);
    if (libExists) {
        // check date of each file and choose latest
        const libStats = await FileSystem.getInfoAsync(libPath);
        useLib = libStats.modificationTime * 1000 > Sefaria.lastAppUpdateTime;
    }
    if (useLib) {
        fileData = await _loadJSON(libPath);
    } else {
        fileData = await _loadJSON(sourcePath);
    }
    return fileData;
};

/**
    * Returns true if we have an unpacked JSON or a ZIP for this book.
    * 
    * @param {string}  ref  – ref for which we will check if the title exists offline
    * @returns {boolean} - If the book exists as a json or zip true, else false
 */
export async function offlineTitleExists(ref) {
    const title = Sefaria.textTitleForRef(ref);
    const indexJsonPath = _indexJSONPath(title);
    
    // If the JSON is already unpacked, great.
    if (await fileExists(indexJsonPath)) {
        return true;
    };
    
    const indexZipPath = _zipSourcePath(title);
    // Otherwise, check for a ZIP we could unzip on‑demand.
    return await fileExists(indexZipPath);
};

export const textFromRefData = function(data) {
    // Returns a dictionary of the form {en: "", he: "", sectionRef: ""} that includes a single string with
    // Hebrew and English for `data.requestedRef` found in `data` as returned from loadText().
    // sectionRef is so that we know which file / api call to make to open this text
    // `data.requestedRef` may be either section or segment level or ranged ref.
    if (data.isSectionLevel) {
        let enText = "", heText = "";
        for (let i = 0; i < data.content.length; i++) {
            let item = data.content[i];
            if (typeof item.text === "string") enText += item.text + " ";
            if (typeof item.he === "string") heText += item.he + " ";
        }
        const result = new LinkContent(enText, heText, data.sectionRef);
        // (an edition's notes of one paragraph, one by one: each is shown with its number - reader/noteMarks.js)
        const heParts = data.content.map(item => item.he).filter(he => typeof he === 'string' && he);
        if (heParts.length > 1) { result.heParts = heParts; }
        return result;
    } else {
        let segmentNumber = data.requestedRef.slice(data.ref.length+1);
        let toSegmentNumber = -1;
        let dashIndex = segmentNumber.indexOf("-");
        if (dashIndex !== -1) {
            toSegmentNumber = parseInt(segmentNumber.slice(dashIndex+1));
            segmentNumber = parseInt(segmentNumber.slice(0, dashIndex));
        } else { segmentNumber = parseInt(segmentNumber); }
        let enText = "";
        let heText = "";
        for (let i = 0; i < data.content.length; i++) {
            let item = data.content[i];
            const currSegNum = parseInt(item.segmentNumber);
            if (currSegNum >= segmentNumber && (toSegmentNumber === -1 || currSegNum <= toSegmentNumber)) {
                if (typeof item.text === "string") enText += item.text + " ";
                if (typeof item.he === "string") heText += item.he + " ";
                if (toSegmentNumber === -1) {
                    break; //not a ranged ref
                }
            }
        }
        return new LinkContent(enText, heText, data.sectionRef);
    }
};

/*
PRIVATE INTERFACE
 */

const shouldLoadFromApi = function() {
    // there is currently one case where we load from API even if the index is downloaded
    // 1) debugNoLibrary is true
    return Sefaria.debugNoLibrary;
};

const getSectionFromJsonData = function(ref, data) {
    /**
     * works on either metadata files or objects returned from loadOfflineSection()
     */
    if (data && data.sections) {
        // If the data file represents multiple sections, pick the appropriate one to return
        const refUpOne = Sefaria.refUpOne(ref);

        // for malformed URLs that we can possibly correct
        const refWColon = Sefaria.refMissingColon(ref);
        const refWColonUpOne = Sefaria.refMissingColon(refUpOne);
        const possibleRefs = [ref, refUpOne, refWColon, refWColonUpOne];
        for (let tempRef of possibleRefs) {
            if (data.sections[tempRef]) {
                return data.sections[tempRef];
            }
        }
        // a ref above the file's sections ("Kaf HaChayim ... 300" in a book whose sections are
        // "... 300:1", "... 300:2"): its first section (QA round 14: the whole file was returned,
        // a "section" with no book or ref, and the reader then crashed on its contents page)
        for (const prefix of [ref, refUpOne].filter(Boolean)) {
            const first = Object.keys(data.sections).find(k => k.startsWith(`${prefix}:`) || k.startsWith(`${prefix} `));
            if (first) { return data.sections[first]; }
        }
        return null;
    }
    return data;
};

const populateMissingVersions = function(currVersions, allVersions, categories = null) {
    // given currVersions and a list of versions sorted by priority,
    // make sure both "en" and "he" versions are populated, falling back on default
    // (categories: the book's, for the owner's order of English translations - translationLanguage.js)
    for (let lang of ["en", "he"]) {
        if (currVersions[lang]) { continue; }
        const defaultVersion = lang === 'en' && categories
            ? preferredEnglishVersion(allVersions, {categories, isHidden: v => shomer.isVersionHidden(v)})
            : getDefaultVersionForLang(allVersions, lang);
        if (!defaultVersion) { continue; }
        currVersions[lang] = defaultVersion.versionTitle;
    }
    return currVersions;
};

export const getDefaultVersionForLang = function(allVersions, lang) {
    /**
     * default is first version with `lang`
     * assumption is versions are sorted in priority order, as returned by VersionSet()
     */
    // content filter: the default is the first version the reader's filter does not hide.
    // The English line only ever gets a version really in English: Sefaria files German,
    // French ... under 'en' too (translationLanguage.js); with none, the section is Hebrew only.
    return (allVersions || []).find(v => v.language === lang && !shomer.isVersionHidden(v) &&
        (lang !== 'en' || isEnglishTranslation(v)));
};

const getOfflineSectionKey = function(ref, versions) {
    return `${ref}|${Object.entries(versions).join(',')}`;
};

const loadOfflineSectionCompat = async function(ref, versions, fallbackOnDefaultVersions=true) {
    /**
     * v6 compatibility code
     */
    try {
        return await loadOfflineSection(ref, versions, fallbackOnDefaultVersions);
    } catch(error) {
        if (error === ERRORS.OFFLINE_LIBRARY_NOT_COMPATIBLE_WITH_V7) {
            return await loadOfflineSectionV6(ref, versions);
        } else if (error === ERRORS.MISSING_OFFLINE_DATA) {
            // rethrow to indicate we should try an API call
            throw error;
        }
        // (anything else - a book's files unreadable - was swallowed, and the reader then failed
        //  on an empty section: offlineOnline.loadText decides what to do instead)
        throw error;
    }
};

const loadOfflineSectionV6 = async function(ref, versions) {
    /**
     * v6 compatibility code
     */
    var fileNameStem = ref.split(":")[0];
    var bookRefStem  = Sefaria.textTitleForRef(ref);
    //if you want to open a specific version, there is no json file. force an api call instead
    const loadFromApi = shouldLoadFromApi(versions) || Sefaria.util.objectHasNonNullValues(versions);
    if (loadFromApi) { throw ERRORS.MISSING_OFFLINE_DATA; }
    var jsonPath = _JSONSourcePath(fileNameStem);
    var zipPath  = _zipSourcePath(bookRefStem);
    // Pull data from in memory cache if available
    if (jsonPath in Sefaria._jsonData) {
        return Sefaria._jsonData[jsonPath];
    }

    const preResolve = jsonData => {
        const sectionData = getSectionFromJsonData(ref, jsonData);
        if (!(jsonPath in Sefaria._jsonData)) {
            Sefaria._jsonData[jsonPath] = sectionData;
        }
        return sectionData;
    };
    let data;
    try {
        data = await _loadJSON(jsonPath);
        return preResolve(data);
    } catch (e) {
        const exists = await fileExists(zipPath);
        if (exists) {
            if (await stemsInZip(zipPath)) { throw ERRORS.MISSING_OFFLINE_DATA; }      // (a zip of version 7: looked in already)
            await _unzip(zipPath);
            try {
                data = await _loadJSON(jsonPath);
                return preResolve(data);
            } catch (e2) {
                // Now that the file is unzipped, if there was an error assume we have a depth 1 or 3 text
                var depth1FilenameStem = fileNameStem.substr(0, fileNameStem.lastIndexOf(" "));
                var depth1JSONPath = _JSONSourcePath(depth1FilenameStem);
                try {
                    data = await _loadJSON(depth1JSONPath);
                    return preResolve(data);
                } catch (e3) {
                    throw ERRORS.MISSING_OFFLINE_DATA;
                }
            }
        } else {
            throw ERRORS.MISSING_OFFLINE_DATA;
        }
    }
};

const loadOfflineSection = async function(ref, versions, fallbackOnDefaultVersions=true) {
    /**
     * ref can be a segment or section ref, and it will load the section
     */
    versions = versions || {};
    if (shouldLoadFromApi()) {
        throw ERRORS.MISSING_OFFLINE_DATA;
    }
    const offlineSectionKey = getOfflineSectionKey(ref, versions);
    const sectionKey = ref.includes(':') && Sefaria.refUpOne ? getOfflineSectionKey(Sefaria.refUpOne(ref), versions) : null;
    const cached = keptSection(Sefaria._jsonSectionData, offlineSectionKey) || (sectionKey && keptSection(Sefaria._jsonSectionData, sectionKey));
    if (cached) {
        return {
            ...cached,
            content: Array.isArray(cached.content) ? cached.content.map(seg => ({...seg})) : [],
        };
    }
    let [metadata, fileNameStem] = await loadOfflineSectionMetadataWithCache(ref);
    if (!metadata || !metadata.sectionRef) {
        // (not a section of this file: read it elsewhere - Sefaria's API - rather than show nothing)
        throw ERRORS.MISSING_OFFLINE_DATA;
    }
    // (Sofer's own editions that have this section, after Sefaria's versions: soferEditions.js)
    try {
        const withEds = await sectionVersionsWithEditions(metadata.versions, metadata.indexTitle || _titleForStem(fileNameStem),
            fileNameStem, _sectionFileName);
        if (withEds !== metadata.versions) { metadata = {...metadata, versions: withEds}; }
    } catch (e) { /* Sefaria's alone */ }
    const textByLang = await loadOfflineSectionByVersions(versions, metadata.versions, metadata.sectionRef, fileNameStem,
        fallbackOnDefaultVersions, metadata._fileSectionRef || metadata.sectionRef);
    let segmentOffset = 0;
    try { segmentOffset = await segmentOffsetForSection(metadata.sectionRef, metadata.indexTitle); } catch (e) { segmentOffset = 0; }
    const full = createFullSectionObject(metadata, textByLang, Object.keys(versions), offlineSectionKey, segmentOffset);
    delete full._fileSectionRef;
    if (!full.next || !full.prev) {
        try {
            Object.assign(full, await neighboursAcrossFiles(full, fileNameStem));
        } catch (e) {
            console.log('offline: the sections around', ref, e);
        }
    }
    if (full.sectionRef) {
        setSectionCache(getOfflineSectionKey(full.sectionRef, versions), full);
    }
    return {
        ...full,
        content: Array.isArray(full.content) ? full.content.map(seg => ({...seg})) : [],
    };
};

/**
 * The section before and after `section` when its file does not name them (it is the first or
 * last of its file, and the file was made without them: the Sofer Library's books, QA round 14 -
 * reading stopped at the end of every section). From the book's files in the schema's order
 * (reader/sectionOrder.js): the last section of the file before, the first of the file after.
 * Only the missing ones are given: {prev?, next?}.
 */
const neighboursAcrossFiles = async function(section, fileNameStem) {
    const title = section.indexTitle || Sefaria.textTitleForRef(section.sectionRef);
    if (!title) { return {}; }
    const order = await sectionFileOrder(title);
    const at = order.indexOf(fileNameStem);
    if (at < 0) { return {}; }
    const inFile = async stem => {
        const read = async () => sectionsOfFile(await _loadJSON(_JSONMetadataPath(stem))).map(r => withoutDefault(r, title));
        try { return await read(); } catch (e) { /* not unpacked yet */ }
        try {
            if (!(await _extractPrefix(_zipSourcePath(title), `${stem}.metadata.`))) { return []; }
            return await read();
        } catch (e) { return []; }
    };
    const out = {};
    if (!section.next && at + 1 < order.length) {
        const refs = await inFile(order[at + 1]);
        if (refs.length) { out.next = refs[0]; }
    }
    if (!section.prev && at > 0) {
        const refs = await inFile(order[at - 1]);
        if (refs.length) { out.prev = refs[refs.length - 1]; }
    }
    return out;
};

/**
 * The stems of a book's section files, in reading order (kept until the book changes). From the names in its zip:
 * opening a book's first section unpacked the whole book for them (Bereishis: 1,743 files, 8 s on a tablet).
 */
const sectionFileOrder = async function(title) {
    const key = `${title}|fileOrder`;
    if (Sefaria._jsonSectionData[key]) { return Sefaria._jsonSectionData[key]; }
    const suffix = '.metadata.json';
    const zipped = await fileExists(_zipSourcePath(title));
    let inZip = zipped ? await safeListEntries(_zipSourcePath(title), suffix) : null;
    if (inZip && inZip.length && !(await fileExists(_indexJSONPath(title)))) {
        try { await _extractPrefix(_zipSourcePath(title), `${title}_index.json`); } catch (e) { inZip = null; }
    }
    if (!(inZip && inZip.length) && !Sefaria._jsonSectionData[`${title}|fullyUnzipped`] && zipped) {
        try {
            await _unzip(_zipSourcePath(title));
            Sefaria._jsonSectionData[`${title}|fullyUnzipped`] = true;
        } catch (e) { /* use whatever sections are unpacked */ }
    }
    const index = await _loadJSON(_indexJSONPath(title));
    const decodeEntry = n => { try { return decodeURIComponent(n); } catch (e) { return n; } };
    const names = (inZip && inZip.length ? inZip : (await FileSystem.readDirectoryAsync(FileSystem.documentDirectory)).map(decodeEntry))
        .filter(n => n.endsWith(suffix) && n.startsWith(title))
        .map(n => n.slice(0, -suffix.length))
        .filter(stem => stem === title || stem.startsWith(`${title} `) || stem.startsWith(`${title},`));
    // (only the files the schema places: another book whose title starts with this one's is not read on into)
    const order = orderStems(index, names, {includeUnplaced: false});
    Sefaria._jsonSectionData[key] = order;
    return order;
};

const loadOfflineSectionByVersions = async function(selectedVersions, allVersions, ref, fileNameStem, fallbackOnDefaultVersions=true, fileRef=ref) {
    // (fileRef: the section as its files name it, when that is not as the reader names it - a
    //  default node's files, loadDefaultNodeMetadata)
    const textByLang = {};
    let defaultVersions = {};
    // content filter: a hidden version asked for (e.g. from history) falls back on the default
    selectedVersions = Object.fromEntries(Object.entries(selectedVersions).filter(([lang, vtitle]) =>
        !shomer.isVersionHidden((allVersions || []).find(v => v.versionTitle === vtitle && v.language === lang) || {versionTitle: vtitle})));
    // (the English picked by itself: the owner's order; Sefaria's first is the fallback below when
    //  that one's file is not on the phone)
    let categories = null;
    try { categories = Sefaria.categoriesForTitle(Sefaria.textTitleForRef(ref)); } catch (e) { categories = null; }
    selectedVersions = populateMissingVersions(selectedVersions, allVersions, categories);
    if (fallbackOnDefaultVersions) {
        defaultVersions = populateMissingVersions({}, allVersions);
    }
    const loadedVersions = {};  // actual versions that were loaded, taking into account falling back on default version
    let versionLoadError;
    for (let [lang, vtitle] of Object.entries(selectedVersions)) {
        let versionText, loadedVTitle;
        try {
            [versionText, loadedVTitle] = await loadOfflineSectionByVersionWithCacheAndFallback(fileNameStem, lang, vtitle, defaultVersions[lang]);
        } catch (error) {
            versionLoadError = error;
            textByLang[lang] = [];
            continue;
        }
        loadedVersions[lang] = loadedVTitle;
        // versionText may be depth-3. extract depth-2 if necessary.
        textByLang[lang] = getSectionFromJsonData(fileRef, versionText) || [];
    }
    if (Object.keys(textByLang).length === 0 && versionLoadError) {
        // if no versions were loaded successfully, throw.
        // else, assume some content is better than none.
        throw versionLoadError;
    }
    Sefaria.cacheCurrVersionsBySection(loadedVersions, ref);
    return textByLang;
};

/**
 * Where a section's segments start counting, as Sefaria numbers them: a book whose schema gives
 * index_offsets_by_depth counts its segments on through the chapter (the Zohar: "Achrei Mot 31"
 * starts at paragraph 190, not 1) - api.js does the same for a section read online. Without it the
 * Chok's Zohar ranges ("Zohar, Achrei Mot 31:192-32:201") were not found on the phone, and a
 * passage's connections were on the wrong paragraph. 0 when the book has none.
 */
export const segmentOffsetOf = (index, sectionRef) => {
    try {
        if (!index || !index.schema || !sectionRef || !index.title) { return 0; }
        let rest = sectionRef.startsWith(index.title) ? sectionRef.slice(index.title.length) : null;
        if (rest === null) { return 0; }
        let node = index.schema;
        rest = rest.replace(/^,?\s*/, '');
        // (down the schema's named nodes: "Achrei Mot 31" -> the node "Achrei Mot", "31")
        while (node.nodes) {
            const named = node.nodes
                .filter(n => n.title && (rest === n.title || rest.startsWith(`${n.title} `) || rest.startsWith(`${n.title},`)))
                .sort((a, b) => b.title.length - a.title.length)[0];
            const next = named || node.nodes.find(n => n.key === 'default' || n.default);
            if (!next) { return 0; }
            if (named) { rest = rest.slice(named.title.length).replace(/^,?\s*/, ''); }
            node = next;
        }
        const byDepth = node.index_offsets_by_depth;
        const depth = node.depth;
        if (!byDepth || !depth || !byDepth[String(depth)]) { return 0; }
        const address = rest.split(/[\s:.]+/).filter(Boolean).map(a => parseInt(a, 10));
        let at = byDepth[String(depth)];
        for (let d = 0; d < depth - 1; d++) {
            if (!Array.isArray(at) || !(address[d] >= 1)) { return 0; }
            at = at[address[d] - 1];
        }
        return Number.isInteger(at) ? at : 0;
    } catch (e) {
        return 0;
    }
};

const segmentOffsetForSection = async (sectionRef, title) => {
    title = title || Sefaria.textTitleForRef(sectionRef);
    if (!title) { return 0; }
    const key = `${title}|segmentIndex`;
    if (Sefaria._jsonSectionData[key] === undefined) {
        let index = null;
        try { index = await _loadJSON(_indexJSONPath(title)); } catch (e) { index = null; }
        // (only what is needed kept: the whole index of a large book is not held for this)
        Sefaria._jsonSectionData[key] = index && JSON.stringify(index.schema || {}).includes('index_offsets_by_depth')
            ? { title: index.title || title, schema: index.schema } : null;
    }
    return segmentOffsetOf(Sefaria._jsonSectionData[key], sectionRef);
};

const createFullSectionObject = (metadata, textByLang, requestedLangs, cacheKey, segmentOffset = 0) => {
    /**
     * Given metadata file and text for each version, combine them into a full section object which is used by the reader
     */
    const fullSection = {...metadata};
    delete fullSection.links;
    fullSection.content = [];
    const sectionLen = Math.max(...Object.values(textByLang).map(x => x.length))
    for (let i = 0; i < sectionLen; i++) {
        fullSection.content.push({
            segmentNumber: i+1+segmentOffset+"",
            links: metadata.links?.[i] || [],
            text: textByLang?.en?.[i] || "",
            he: textByLang?.he?.[i] || "",
        });
    }
    requestedLangs.forEach(lang => {
        if (!textByLang[lang].length) {
            (fullSection.missingLangs ||= []).push(lang);
        }
    });
    if (cacheKey) {
        setSectionCache(cacheKey, fullSection);
    }
    return fullSection;
};

const loadOfflineSectionByVersionWithCacheAndFallback = async function(fileNameStem, lang, vtitle, defaultVTitle) {
    /**
     * tries to load `vtitle`. If it fails, falls back on default and if that fails, throws an error that this version
     * isn't offline
     * if defaultVTitle is falsy, only try to load `vtitle` and if that fails throw error
     */
    try {
        return [await loadOfflineSectionByVersionWithCache(fileNameStem, lang, vtitle), vtitle];
    } catch(error) {
        if (!defaultVTitle) {
            throw ERRORS.MISSING_OFFLINE_DATA;
        }
        try {
            return [await loadOfflineSectionByVersionWithCache(fileNameStem, lang, defaultVTitle), defaultVTitle];
        } catch(error) {
            throw ERRORS.MISSING_OFFLINE_DATA;
        }
    }
};

/**
 * The text of one segment as the search index names it (searchDb.js): the section, its number in it (0: the section
 * is the whole of it), language and version. Sofer's corrections are applied, as when it is read. Only the section's
 * own files are taken out of the book. null: not on the phone. `isIt(text)`: where the book counts its segments on
 * from the section before (segmentOffsetOf), the one it says yes to.
 */
export const segmentTextOffline = async function({sectionRef, n, lang, version}, isIt = () => true) {
    try {
        const [metadata, stem] = await loadOfflineSectionMetadataWithCache(sectionRef);
        const data = await loadOfflineSectionByVersionWithCache(stem, lang, version);
        const section = getSectionFromJsonData(metadata._fileSectionRef || metadata.sectionRef || sectionRef, data);
        const units = Array.isArray(section) ? section : section ? [section] : [];
        if (!n) { return units.length ? units : null; }
        const offset = await segmentOffsetForSection(metadata.sectionRef || sectionRef, metadata.indexTitle).catch(() => 0);
        const found = [...new Set([n - 1 - offset, n - 1])].map(i => units[i]).filter(Boolean);
        return found.find(isIt) || found[0] || null;
    } catch (e) {
        return null;
    }
};

const setSectionCache = (key, value) => {
    keepSection(Sefaria._jsonSectionData, key, value);   // (limited by weight: sectionCache.js)
};

const loadOfflineSectionByVersionWithCache = async function(fileNameStem, lang, vtitle) {
    const key = `${fileNameStem}|${lang}|${vtitle}`;
    const cached = keptSection(Sefaria._jsonSectionData, key);
    if (cached) { return cached; }
    const text = await loadOfflineSectionByVersion(fileNameStem, lang, vtitle);
    setSectionCache(key, text);
    return text;
};

const loadOfflineSectionByVersion = async function(fileNameStem, lang, vtitle) {
    /**
     * Assumption is zip file was already unzipped in loading of metadata
     * We also already know the fileNameStem from loading of metadata
     */
    const title = _titleForStem(fileNameStem);
    // (one of Sofer's own editions: read from its own folder - soferEditions.js)
    const editionPath = await editionSectionPath(title, vtitle, lang, _sectionFileName(fileNameStem, vtitle, lang)).catch(() => null);
    const data = editionPath ? await readEditionSection(editionPath) : await _loadJSON(_JSONSectionPath(fileNameStem, vtitle, lang));
    if (editionPath && !data) { throw ERRORS.MISSING_OFFLINE_DATA; }
    // Sofer's text corrections (corrections.js), re-applied on every read, so they hold
    // after each download and update of the book
    return await applyCorrections(title, _sectionFileName(fileNameStem, vtitle, lang), data);
};

const _titleForStem = function(fileNameStem) {
    try {
        return Sefaria.textTitleForRef(fileNameStem);
    } catch (e) {
        return null;
    }
};

const loadOfflineSectionMetadataWithCache = async function(ref) {
    const key = `${ref}|metadata`;
    const upOneKey = ref.includes(':') && Sefaria.refUpOne ? `${Sefaria.refUpOne(ref)}|metadata` : null;
    const cached = keptSection(Sefaria._jsonSectionData, key) || (upOneKey && keptSection(Sefaria._jsonSectionData, upOneKey));
    if (cached) { return cached; }
    let metadata;
    try {
        metadata = await loadOfflineSectionMetadata(ref);
    } catch(error) {
        throw ERRORS.OFFLINE_LIBRARY_NOT_COMPATIBLE_WITH_V7;
    }
    setSectionCache(key, metadata);
    if (metadata && metadata[0] && metadata[0].sectionRef) {
        setSectionCache(`${metadata[0].sectionRef}|metadata`, metadata);
    }
    return metadata;
};

const cacheStemSections = (jsonData, stem) => {
    if (jsonData && jsonData.sections && stem) {
        const cache = Sefaria._jsonSectionData;
        const sections = Object.entries(jsonData.sections);
        keepSection(cache, `${stem}|stemMetadata`, jsonData.sections, sections.reduce((n, [, v]) => n + weigh(v), 0));
        for (const [secKey, secVal] of sections) {
            keepSection(cache, `${secKey}|metadata`, [secVal, stem], 0);   // (part of the file's, just kept)
        }
    }
};

/**
 * The sections a sefer's zip has files for (a Set of their stems), read from its list without unpacking it; null when that
 * cannot be told (iPhone; a zip of version 6). A section it has not - a commentary looked for by the daf, "Rashi on X 2a", in
 * a sefer whose sections are named otherwise - had the whole sefer unpacked twice each time (the Efodi: 8 times, 8 seconds).
 */
const _zipStems = new Map();     // zip -> {stamp, stems}: the last sefarim looked in
const stemsInZip = async function(zipPath) {
    let info = null;
    try { info = await FileSystem.getInfoAsync(zipPath); } catch (e) { return null; }
    const stamp = `${info && info.modificationTime}|${info && info.size}`;      // (a sefer updated meanwhile is read again)
    const kept = _zipStems.get(zipPath);
    if (kept && kept.stamp === stamp) { return kept.stems; }
    const suffix = '.metadata.json';
    const names = await safeListEntries(zipPath, suffix);
    if (!names || !names.length) { return null; }
    const stems = new Set();
    for (const n of names) {
        const stem = n.slice(0, -suffix.length);
        stems.add(stem);
        try { stems.add(decodeURIComponent(stem)); } catch (e) { /* its own name has a "%" */ }
    }
    _zipStems.set(zipPath, {stamp, stems});
    if (_zipStems.size > 30) { _zipStems.delete(_zipStems.keys().next().value); }
    return stems;
};

const loadOfflineSectionMetadata = async function(ref) {
    const fileNameStem = ref.split(":")[0];
    const bookRefStem  = Sefaria.textTitleForRef(ref);
    const jsonPath = _JSONMetadataPath(fileNameStem);
    const zipPath  = _zipSourcePath(bookRefStem);
    const preResolve = (jsonData, stem = fileNameStem) => {
        cacheStemSections(jsonData, stem);
        const sectionData = getSectionFromJsonData(ref, jsonData);
        if (!sectionData) { throw ERRORS.CANT_GET_SECTION_FROM_DATA; }
        return sectionData;
    };

    try {
        return [preResolve(await _loadJSON(jsonPath)), fileNameStem];
    } catch (e) {
        const exists = await fileExists(zipPath);
        if (exists) {
            const depth1FilenameStem = fileNameStem.substring(0, fileNameStem.lastIndexOf(" "));
            const depth1JSONPath = _JSONMetadataPath(depth1FilenameStem);
            try {
                const count = await _extractPrefix(zipPath, `${fileNameStem}.`);
                if (count && count > 0) {
                    return [preResolve(await _loadJSON(jsonPath)), fileNameStem];
                }
            } catch (eSel) { /* fall back below */ }
            if (depth1FilenameStem) {
                try {
                    const count1 = await _extractPrefix(zipPath, `${depth1FilenameStem}.`);
                    if (count1 && count1 > 0) {
                        return [preResolve(await _loadJSON(depth1JSONPath), depth1FilenameStem), depth1FilenameStem];
                    }
                } catch (eSel1) { /* fall back below */ }
            }
            const stems = await stemsInZip(zipPath);
            if (stems && ![fileNameStem, depth1FilenameStem].some(stem => stem &&
                    (stems.has(stem) || stems.has(defaultAlias(stem, bookRefStem))))) {
                throw ERRORS.MISSING_OFFLINE_DATA;      // (not in it: nothing to unpack)
            }
            await _unzip(zipPath);
            try {
                return [preResolve(await _loadJSON(jsonPath)), fileNameStem];
            } catch (e2) {
                // Now that the file is unzipped, if there was an error assume we have a depth 1 or 3 text
                try {
                    return [preResolve(await _loadJSON(depth1JSONPath), depth1FilenameStem), depth1FilenameStem];
                } catch (e3) {
                    // a book whose default node's files say "<title>, default 1" for "<title> 1"
                    // (the Sofer Library's Beit Yosef, Orach Chayim: QA round 14)
                    const found = await loadDefaultNodeMetadata(ref, bookRefStem, [fileNameStem, depth1FilenameStem]);
                    if (found) { return found; }
                    throw ERRORS.MISSING_OFFLINE_DATA;
                }
            }
        } else {
            const depth1FilenameStem = fileNameStem.substring(0, fileNameStem.lastIndexOf(" "));
            if (depth1FilenameStem) {
                try {
                    return [preResolve(await _loadJSON(_JSONMetadataPath(depth1FilenameStem)), depth1FilenameStem), depth1FilenameStem];
                } catch (eDepth1) { /* fall through */ }
            }
            const found = await loadDefaultNodeMetadata(ref, bookRefStem, [fileNameStem, depth1FilenameStem].filter(Boolean));
            if (found) { return found; }
            throw ERRORS.MISSING_OFFLINE_DATA;
        }
    }
};

/**
 * Warm all sections belonging to a commentary chapter/daf (`commSectionRef`, e.g.
 * "Rashi on Genesis 1" or "Rashi on Niddah 2a") into Sefaria._jsonSectionData so every verse
 * in the chapter opens immediately, and return `{ chars, nextRef }`.
 */
export async function warmOfflineCommentaryChapter(commSectionRef) {
    if (!commSectionRef) { return { chars: 0, nextRef: null }; }
    const hasColon = commSectionRef.includes(':');
    const chapterStem = hasColon ? commSectionRef.split(':')[0] : commSectionRef;
    const countContentChars = content => (Array.isArray(content)
        ? content.reduce((sum, seg) => sum + ((seg && typeof seg.he === 'string' ? seg.he.length : 0) + (seg && typeof seg.text === 'string' ? seg.text.length : 0)), 0)
        : 0);
    const getStemMeta = () => {
        if (!Sefaria._jsonSectionData) { return null; }
        const direct = Sefaria._jsonSectionData[`${commSectionRef}|stemMetadata`] ||
            (hasColon ? Sefaria._jsonSectionData[`${chapterStem}|stemMetadata`] : null);
        if (direct) { return direct; }
        const title = Sefaria.textTitleForRef && Sefaria.textTitleForRef(commSectionRef);
        const byTitle = title && Sefaria._jsonSectionData[`${title}|stemMetadata`];
        if (!byTitle) { return null; }
        const prefix = `${commSectionRef}:`;
        const chapterPrefix = `${chapterStem}:`;
        const entries = Object.entries(byTitle).filter(([k]) =>
            k === commSectionRef || k.startsWith(prefix) || (hasColon && k.startsWith(chapterPrefix)));
        return entries.length ? Object.fromEntries(entries) : null;
    };
    let firstResult = null;
    try {
        firstResult = await loadTextOffline(hasColon ? commSectionRef : `${commSectionRef}:1`, {}, true);
    } catch (e) {
        const stemMeta = getStemMeta();
        const firstKey = stemMeta && Object.keys(stemMeta)[0];
        if (firstKey) {
            try { firstResult = await loadTextOffline(firstKey, {}, true); } catch (e2) { firstResult = null; }
        } else if (!hasColon) {
            try { firstResult = await loadTextOffline(commSectionRef, {}, true); } catch (e3) { firstResult = null; }
        }
    }
    const stemMeta = getStemMeta();
    if (!stemMeta) {
        if (!firstResult || !firstResult.textContent) { return { chars: 0, nextRef: null }; }
        const rawNext = firstResult.textContent.next || null;
        const nextSection = hasColon ? rawNext : (rawNext && rawNext.includes(':') ? rawNext.split(':')[0] : rawNext);
        return {
            chars: countContentChars(firstResult.textContent.content),
            nextRef: nextSection && nextSection !== commSectionRef ? nextSection : null,
        };
    }
    let chars = 0;
    let lastNext = null;
    for (const secKey of Object.keys(stemMeta)) {
        const meta = stemMeta[secKey];
        if (meta && meta.next) { lastNext = meta.next; }
        try {
            const res = await loadTextOffline(secKey, {}, true);
            if (res && res.textContent) {
                chars += countContentChars(res.textContent.content);
                if (res.textContent.next) { lastNext = res.textContent.next; }
            }
        } catch (e) { /* skip missing/empty verse */ }
    }
    const nextSection = hasColon ? lastNext : (lastNext && lastNext.includes(':') ? lastNext.split(':')[0] : lastNext);
    const nextRef = nextSection && nextSection !== commSectionRef ? nextSection : null;
    return { chars, nextRef };
}

/**
 * The section `ref` from the files of the book's default node named "<title>, default ..." -
 * [section, the file's stem] with the section's refs as the reader names them, or null.
 */
const loadDefaultNodeMetadata = async function(ref, title, stems) {
    const aliasRef = defaultAlias(ref, title);
    if (!aliasRef) { return null; }
    for (const stem of stems) {
        const aliasStem = defaultAlias(stem, title);
        if (!aliasStem) { continue; }
        let data;
        try { data = await _loadJSON(_JSONMetadataPath(aliasStem)); } catch (e) { continue; }
        const section = getSectionFromJsonData(aliasRef, data);
        if (!section || !section.sectionRef) { continue; }
        const clean = {...section, _fileSectionRef: section.sectionRef};
        for (const k of ['ref', 'sectionRef', 'prev', 'next']) { clean[k] = withoutDefault(section[k], title); }
        return [clean, aliasStem];
    }
    return null;
};

const _unzipsInFlight = {};
let _zipQueue = Promise.resolve();
const serializeZipOp = fn => {
    const next = _zipQueue.catch(() => {}).then(fn);
    _zipQueue = next;
    return next;
};
const _unzip = function(zipSourcePath) {
    /**
     * One unzip of a book at a time: opening a section unzips the book for its metadata while
     * textToc unzips it for its _index.json; two concurrent unzips into the same folder can
     * leave a half-written file for the other reader to parse. Also waits for the startup
     * cleanup of the last session's files (sefaria.js deleteUnzippedFiles), which could
     * otherwise delete what was just unpacked.
     */
    if (!_unzipsInFlight[zipSourcePath]) {
        const cleanup = (typeof Sefaria !== 'undefined' && Sefaria.util && Sefaria.util.unzippedCleanup) || Promise.resolve();
        _unzipsInFlight[zipSourcePath] = serializeZipOp(() =>
            Promise.resolve(cleanup).catch(() => {})
                .then(() => unzip(zipSourcePath, FileSystem.documentDirectory))
        ).finally(() => { delete _unzipsInFlight[zipSourcePath]; });
    }
    return _unzipsInFlight[zipSourcePath];
};

const _extractPrefix = function(zipSourcePath, prefix) {
    const key = `${zipSourcePath}|${prefix}`;
    if (!_unzipsInFlight[key]) {
        const cleanup = (typeof Sefaria !== 'undefined' && Sefaria.util && Sefaria.util.unzippedCleanup) || Promise.resolve();
        _unzipsInFlight[key] = serializeZipOp(() =>
            Promise.resolve(cleanup).catch(() => {})
                .then(() => safeExtractPrefix(zipSourcePath, FileSystem.documentDirectory, prefix))
        ).finally(() => { delete _unzipsInFlight[key]; });
    }
    return _unzipsInFlight[key];
};

const _loadJSON = function(JSONSourcePath) {
    return loadJSONFile(JSONSourcePath)
};

const _JSONMetadataPath = function(sectionRef) {
    /**
     * Return the file path for a section file that contains the metadata for sectionRef
     */
    return _JSONSourcePath(`${sectionRef}.metadata`);
};

const _sectionFileName = function(sectionRef, vtitle, lang) {
    const vtitleHash = md5(vtitle).substring(0, 8);  // version title hash only uses the first 8 chars which is unique enough
    return `${sectionRef}.${vtitleHash}.${lang}`;
};

const _JSONSectionPath = function(sectionRef, vtitle, lang) {
    /**
     * Return the file path for a section file that contains data for a given section / vtitle / lang triplet
     */
    return _JSONSourcePath(_sectionFileName(sectionRef, vtitle, lang));
};

// (a title with "?", "#" or "%" escaped in the address: storage.uriName)
const _JSONSourcePath = function(fileName) {
    return (FileSystem.documentDirectory + "/" + uriName(fileName) + ".json");
};

const _indexJSONPath = function(fileName) {
    return FileSystem.documentDirectory + "/" + uriName(fileName) + "_index.json";
};

const _zipSourcePath = function(fileName) {
    return (FileSystem.documentDirectory + "/library/" + uriName(fileName) + ".zip");
};

const processFileData = function(ref, textContent) {
    // (the links are given as the file has them: the reader's come from loadLinksOffline. Each one's book was
    //  worked out here too and never used, for every section opened or made ready)
    const links = [];
    textContent.content.forEach(segment => {
        links.push(segment?.links);
        delete segment.links;
    });
    textContent.requestedRef   = ref;
    textContent.isSectionLevel = (ref === textContent.sectionRef);
    Sefaria.cacheVersionsAvailableBySection(textContent.sectionRef, textContent.versions);
    return {textContent, links};
};

/**
* Checks if a book's index JSON exists or the unzip was successful, false otherwise
* @param {string} title - The title of the book to check
* @returns {boolean} - True if the book exists offline, false otherwise
*/
async function ensureTitleUnzipped(title) {

    const titleIsOffline = await offlineTitleExists(title);
    if (!titleIsOffline) {
        return false; // Title Doesn't exist offline
    }

    // Already unpacked: do not unpack it again over a file another load may be reading
    if (await fileExists(_indexJSONPath(title))) {
        return true;
    }

    // Check for the zip file
    const zipPath = _zipSourcePath(title);
    const zipExists = await fileExists(zipPath);

    if (zipExists) {
        try {
            const count = await _extractPrefix(zipPath, `${title}_index.json`);
            if (!count || !(await fileExists(_indexJSONPath(title)))) {
                await _unzip(zipPath);
            }
        } catch (error) {
            console.error(`Error unzipping ${zipPath}:`, error);
            return false;
        }
    }
    // Verify that the index file now exists after unzipping if it wasn't already unzipped
    if( await fileExists(_indexJSONPath(title))){
        return true;
    } else {
        throw new Error(`File was unzipped but index JSON was not found for ${title}`);
    };
    
};
