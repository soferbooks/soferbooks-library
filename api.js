'use strict';

import { onlineText } from './reader/onlineMarks';
import {
  Alert
} from 'react-native';
import 'abortcontroller-polyfill';

import strings from './LocalizedStrings';
import LinkContent from './LinkContent';
import * as shomer from './shomer';
import { isEnglishTranslation } from './translationLanguage';
import { USER_AGENT } from './userAgent';

var Api = {
  /*
  takes responses from text and links api and returns json in the format of iOS json
  */
  _baseHost: 'https://www.sefaria.org/',
  _textCache: {}, //in memory cache for API data
  _bulkText: {},
  _parashaNextRead: {},
  _linkCache: {},
  _nameCache: {},
  _related: {},
  _versions: {},
  _translateVersions: {},
  _indexDetails: {},
  _lexiconCache: {},
  _currentRequests: {}, // object to remember current request in order to abort. keyed by apiType
  
  _textCacheKey: function(ref, context, versions) {
    return `${ref}|${context}${(!!versions ? (!!versions.en ? `|en:${versions.en}` : "") + (!!versions.he ? `|he:${versions.he}` : "")  : "")}`;
  },
  textCache: function(ref, context, versions, value) {
    const key = Sefaria.api._textCacheKey(ref, context, versions);
    if (value) {
      //setting
      if (!(key in Sefaria.api._textCache)) { Sefaria.api._textCache[key] = value; }
    } else {
      //getting
      return Sefaria.api._textCache[key];
    }
  },
  _toMobileFormat: function(textResponse, ref) {
    /**
     * Convert format of API response to the format used by the mobile app.
     * This makes it conform to the same format as the offline export.
     */
      let to_pad, pad_length;
      if (textResponse.text.length < textResponse.he.length) {
        to_pad = textResponse.text;
        pad_length = textResponse.he.length;
      } else{
        to_pad = textResponse.he;
        pad_length = textResponse.text.length;
      }
      while (to_pad.length < pad_length) {
        to_pad.push("");
      }

      let offset = textResponse?.index_offsets_by_depth?.[textResponse.textDepth] || 0;
      offset = (Array.isArray(offset)) ? offset[0] : offset;
      let content = textResponse.text.map((en,i) => ({
        "segmentNumber": ""+(i+1+offset),
        "he": textResponse.he[i],
        "text": en,
      }));

      //check merged version title
      let isFirst, sourceSet;
      if (!textResponse.versionTitle && textResponse.sources) {
        textResponse.versionTitle = "Merged from ";
        sourceSet = new Set(textResponse.sources);
        isFirst = true;
        for (let source of sourceSet) {
          if (!isFirst) textResponse.versionTitle += ", ";
          textResponse.versionTitle += source;
          isFirst = false;
        }
      }
      if (!textResponse.heVersionTitle && textResponse.heSources) {
        textResponse.heVersionTitle = "Merged from ";
        sourceSet = new Set(textResponse.heSources);
        isFirst = true;
        for (let source of sourceSet) {
          if (!isFirst) textResponse.heVersionTitle += ", ";
          textResponse.heVersionTitle += source;
          isFirst = false;
        }
      }

      return {
        "versionTitle": textResponse.versionTitle,
        "heVersionTitle": textResponse.heVersionTitle,
        "versionTitleInHebrew": textResponse.versionTitleInHebrew,  // (an edition's Hebrew name)
        "heVersionTitleInHebrew": textResponse.heVersionTitleInHebrew,
        "versionNotes": textResponse.versionNotes,
        "heVersionNotes": textResponse.heVersionNotes,
        "license": textResponse.license,
        "heLicense": textResponse.heLicense,
        "versionSource": textResponse.versionSource,
        "heVersionSource": textResponse.heVersionSource,
        "requestedRef": ref,
        "isSectionLevel": ref === textResponse.sectionRef,
        "heTitleVariants": textResponse.heTitleVariants,
        "heTitle": textResponse.heTitle,
        "heRef": textResponse.heRef,
        "toSections": textResponse.toSections,
        "sectionRef": textResponse.sectionRef,
        "heSectionRef": textResponse.heSectionRef, // doesn't actually appear in offline files
        "lengths": textResponse.length,
        "next": textResponse.next,
        "content": content,
        // the editions that have this section (offline files list them the same way): a section an
        // edition lacks is shown from another, and says so (reader/editionNotes.js)
        "versions": Array.isArray(textResponse.versions) ?
          textResponse.versions.map(v => ({versionTitle: v.versionTitle, language: v.language})) : undefined,
        "book": textResponse.book,
        "prev": textResponse.prev,
        "textDepth": textResponse.textDepth,
        "sectionNames": textResponse.sectionNames,
        "sections": textResponse.sections,
        "isComplex": textResponse.isComplex,
        "titleVariants": textResponse.titleVariants,
        "categories": textResponse.categories,
        "ref": textResponse.sectionRef,
        "type": textResponse.type,
        "addressTypes": textResponse.addressTypes,
        "length": textResponse.length,
        "indexTitle": textResponse.indexTitle,
        "heIndexTitle": textResponse.heIndexTitle,
        "alts": textResponse.alts,
        "order": textResponse.order,
        "nonExistantVersions": textResponse.nonExistantVersions,
      };
  },
  /*
  apiType: string `oneOf(["text","links","index"])`. passing undefined gets the standard Reader URL.
  context is a required param if apiType == 'text'. o/w it's ignored
  */
  _sanitizeURL: function(url) {
    return encodeURIComponent(url.replace(/ /g, "_"));
  },
  _toURL: function(ref, useHTTPS, apiType, urlify, extra_args) {
    let url = Sefaria.api._baseHost;

    let urlSuffix = '';
    if (apiType) {
      switch (apiType) {
        case "text":
          const { context, versions, stripItags } = extra_args;
          url += 'api/texts/';
          urlSuffix = `?context=${context === true ? 1 : 0}&commentary=0`;
          if (versions) {
            // Patch: We disregard the version if it's not a string to deal with the change of structure around the move to RTL
            // TODO: Add an analytics event to track when a version is an object
            if (typeof versions.en === 'string') {
              urlSuffix += `&ven=${this._sanitizeURL(versions.en)}`;
            }
            if (versions.he && typeof versions.he === 'string') {
              urlSuffix += `&vhe=${this._sanitizeURL(versions.he)}`;
            }
          }
          if (stripItags) {
            urlSuffix += `&stripItags=1`;
          }
          break;
        case 'translations':
          url += 'api/v3/texts/';
          urlSuffix = '?version=translation|all&return_format=strip_only_footnotes';
          break;
        case "links":
          url += 'api/links/';
          urlSuffix = '?with_text=0';
          break;
        case "index":
          url += 'api/v2/index/';
          urlSuffix = '?with_content_counts=1';
          break;
        case "versions":
          url += "api/texts/versions/";
          break;
        case "related":
          url += "api/related/";
          break;
        case "name":
          url += "api/name/";
          break;
        case "bulktext":
          const { paramStr } = extra_args;
          url += "api/bulktext/";
          urlSuffix = paramStr;
          break;
        case "parashaNextRead":
          url += "api/calendars/next-read/";
          // Israel or outside Israel (the setting, learningSchedules/calendarLocation.js)
          if (extra_args && typeof extra_args.diaspora === 'boolean') { urlSuffix = `?diaspora=${extra_args.diaspora ? 1 : 0}`; }
          break;
        case "lexicon":
          const { words } = extra_args;
          url += `api/words/${encodeURIComponent(words)}?never_split=1`;
          ref = ref ? `&lookup_ref=${ref}`:""
          break;
        default:
          console.error("You passed invalid type: ",apiType," into _toURL()");
          break;
      }
    }
    if (urlify) {
      ref = Sefaria.refToUrl(ref);
    }
    url += ref + urlSuffix;
    return url;
  },
  _text: function(ref, extra_args, failSilently=false) {
    return new Promise((resolve, reject)=>{
      Sefaria.api._request(ref,'text', true, extra_args, failSilently)
      .then(data => {
        if (extra_args.context) {
          data = {...data, text: onlineText(data.text), he: onlineText(data.he)};
          resolve({textContent: Sefaria.api._toMobileFormat(data, ref)});
        } else {
          const en_text = (data.text instanceof Array) ? data.text.join(' ') : data.text;
          const he_text = (data.he   instanceof Array) ? data.he.join(' ')   : data.he;
          const result = new LinkContent(en_text, he_text, data.sectionRef);
          // which English version the server picked, so the content filter can check it
          result.versionTitle = data.versionTitle || null;
          // (an edition asked for that Sefaria has not: offlineOnline.loadTextPreferred asks for the next)
          result.nonExistantVersions = data.nonExistantVersions || null;
          result.versionSource = data.versionSource || null;
          // a text merged from several English versions has no versionTitle, only `sources`
          result.versionSources = Array.isArray(data.sources) ? [...new Set(data.sources.flat(Infinity))] : null;
          resolve({
            "fromAPI": true,
            "result": result,
          });
        }
      }).catch(error => reject(error));
    });
  },
  textApi: async function(ref, context, versions, failSilently=false) {
    const cacheValue = Sefaria.api.textCache(ref, context, versions);
    if (cacheValue) {
      // Don't check the API cahce until we've checked for a local file, because the API
      // cache may be left in a state with text but without links.
      return cacheValue;
    }
    // (the text being read keeps the commentaries' marks, as a downloaded book has them: reader/onlineMarks.js)
    return Sefaria.api._text(ref, { context, versions, stripItags: !context }, failSilently);
  },
  translations: async function(ref) {
    return Sefaria.api._request(ref,'translations', true);
  },
  processTextApiData: function(ref, context, versions, data) {
    Sefaria.api.textCache(ref, context, versions, data);
    Sefaria.cacheVersionInfoOldFormat(data);
  },
  links: function(ref) {
    return new Promise((resolve, reject) => {
      if (ref in Sefaria.api._linkCache) {
        resolve(Sefaria.api._linkCache[ref]);
      } else {
        Sefaria.api._request(ref,'links', true, {}, true)
        .then((response)=>{
          Sefaria.api._linkCache[ref] = response;
          resolve(response);
        })
        .catch((error)=>{
          console.log("Links API error:",ref, error);
        });
      }
    });
  },
  _textandlinks: function(ref) {
    var checkResolve = function(resolve) {
      if (numResponses == 2) {
        //console.log("ALL Done ");
        resolve({"text": textResponse, "links": linksResponse, "ref": ref});
      }
    }

    var numResponses = 0;
    var textResponse = null;
    var linksResponse = null;
    return new Promise(function(resolve,reject) {
      Sefaria.api._request(ref,'text', true, {context: true})
      .then((response)=>{
        numResponses += 1;
        textResponse = response;
        checkResolve(resolve);
      });
      Sefaria.api._request(ref,'links', true, {})
      .then((response)=>{
        numResponses += 1;
        linksResponse = response;
        checkResolve(resolve);
      });

    });
  },
  getCachedVersions: function(ref) {
    const refUpOne = Sefaria.refUpOne(ref);
    const cached = Sefaria.api._versions[ref] || Sefaria.api._versions[refUpOne];
    if (!!cached) {
      return cached;
    }
  },
  versions: function(ref, failSilently) {
    return new Promise((resolve, reject) => {
      const cached = Sefaria.api.getCachedVersions(ref);
      if (!!cached) { resolve(cached); return; }
      Sefaria.api._request(ref, 'versions', true, {}, failSilently)
        .then(response => {
          const defaultLangsFound = {};
          for (let v of response) {
            // mark the first version in every language as default for that language
            // (never a German, French ... one filed under 'en': translationLanguage.js)
            if (!defaultLangsFound[v.language] && (v.language !== 'en' || isEnglishTranslation(v))) {
              defaultLangsFound[v.language] = true;
              v.default = true;
            }
            Sefaria.api._translateVersions[v.versionTitle] = {
              en: v.versionTitle,
              he: !!v.versionTitleInHebrew ? v.versionTitleInHebrew : v.versionTitle,
              lang: v.language,
            };
          }
          Sefaria.cacheVersionsAvailableBySection(ref,
              response.map(v => ({versionTitle: v.versionTitle, language: v.language}))
          );
          Sefaria.api._versions[ref] = response;
          resolve(response);
        })
        .catch((error)=>{
          console.log("Versions API error:",ref, error);
          reject();
        });
    });
  },
  name: function(name, failSilently) {
    Sefaria.api._abortRequestType('name');
    return new Promise((resolve, reject) => {
      const cached = Sefaria.api._nameCache[name];
      if (!!cached) { resolve(cached); return; }
      Sefaria.api._request(encodeURIComponent(name), 'name', false, {}, failSilently)
        .then(response => {
          Sefaria.api._nameCache[name] = response;
          resolve(response);
        })
        .catch(error=>{
          console.log("Name API error:", name, error);
          reject();
        });
    });
  },
  lexicon: async function(words, ref) {
    // Returns Promise which resolve to a list of lexicon entries for the given words
    ref = typeof ref !== "undefined" ? ref : null;
    words = typeof words !== "undefined" ? words : "";
    if (words.length <= 0) { return Promise.resolve([]); }

    const key = ref ? words + "|" + ref : words;
    const cached = Sefaria.api._lexiconCache[key];
    if (!!cached) { return cached; }
    try{
      return await Sefaria.api._request(ref, 'lexicon', true, { words }, true);
    } catch (error) {
      console.log("Lexicon API error:", words, ref);
      throw error;
    }
  },








  related: async function(ref) {
    //await Sefaria.api._abortRequestType('related');  doesn't seem necessary and causes many failed related calls when sections are small
    try {
      return await Sefaria.api._request(ref, 'related', true, {}, true);
    } catch(error) {
      console.log("related API error:", error, ref);
      throw error;
    }
  },

  getParashaNextRead: async function(parasha, diaspora = true) {
    // diaspora: outside Israel (the setting, global state `calendarLocation`)
    const key = `${diaspora ? 1 : 0}|${parasha}`;
    const cached = Sefaria.api._parashaNextRead[key];
    if (!!cached) { return cached; }
    try {
      const response = await Sefaria.api._request(parasha, 'parashaNextRead', false, {diaspora: !!diaspora}, true);
      Sefaria.api._parashaNextRead[key] = response;
      return response;
    } catch(error) {
      console.log("parashaNextRead API error:", error, parasha);
      throw error;
    }
  },

  getBulkText: function(refs, asSizedString=false, minChar=null, maxChar=null) {
    if (refs.length === 0) { return Promise.resolve({}); }

    const MAX_URL_LENGTH = 3800;
    const hostStr = `${Sefaria.api._baseHost}/api/bulktext/`;

    let paramStr = '';
    for (let [paramKey, paramVal] of Object.entries({asSizedString, minChar, maxChar})) {
      paramStr = !!paramVal ? paramStr + `&${paramKey}=${paramVal}` : paramStr;
    }
    paramStr = paramStr.replace(/&/,'?');

    // Split into multipe requests if URL length goes above limit
    let refStrs = [""];
    refs.map(ref => {
      let last = refStrs[refStrs.length-1];
      if (encodeURI(`${hostStr}${last}|${ref}${paramStr}`).length > MAX_URL_LENGTH) {
        refStrs.push(ref)
      } else {
        refStrs[refStrs.length-1] += last.length ? `|${ref}` : ref;
      }
    });

    let promises = refStrs.map(async (refStr) => {
      const cached = Sefaria.api._bulkText[refStr+paramStr];
      if (!!cached) { return cached; }
      const response = await Sefaria.api._request(refStr, 'bulktext', false, {paramStr}, true);
      Sefaria.api._bulkText[refStr+paramStr] = response;
      return response;
    });

    // content filter: the bulktext API does not say which translation it used
    return Promise.all(promises).then(results => shomer.stripPreviewEnglish(Object.assign({}, ...results)));
  },



  isACaseVariant: function(query, data) {
    // Check if query is just an improper capitalization of something that otherwise would be a ref
    // query: string
    // data: dictionary, as returned by /api/name
    return (!(data["is_ref"]) &&
          data["completions"] &&
          data["completions"].length &&
          data["completions"][0] != query &&
          data["completions"][0].toLowerCase().replace('״','"') == query.slice(0, data["completions"][0].length).toLowerCase().replace('״','"') &&
          data["completions"][0] != query.slice(0, data["completions"][0].length))
  },
  repairCaseVariant: function(query, data) {
    // Used when isACaseVariant() is true to prepare the alternative
    return data["completions"][0] + query.slice(data["completions"][0].length);
  },

  versionLanguage: function(versionTitle) {
    // given a versionTitle, return the language of the version
    return Sefaria.api._translateVersions[versionTitle]["lang"]
  },

  _abortRequestType: async function(apiType) {
    const controller = Sefaria.api._currentRequests[apiType];
    if (controller) {
      controller.abort();
      Sefaria.api._currentRequests[apiType] = null;
      await Sefaria.util.timeoutPromise(100);
    }
  },
  urlFormEncode: function(data) {
    return Object.entries(data).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value || '')}`).join('&');
  },
  urlFormDecode: function(data) {
    return data.split('&').reduce((obj, entry) => {
      const [key, value] = entry.split('=').map(decodeURIComponent);
      obj[key] = value;
      return obj;
    }, {});
  },

/*
failSilently - if true, dont display a message if api call fails
*/
  _request: async function(ref, apiType, urlify, extra_args, failSilently) {
    const controller = new AbortController();
    const signal = controller.signal;
    const headers = { 'User-Agent': USER_AGENT };
    Sefaria.api._currentRequests[apiType] = controller;
    const url = Sefaria.api._toURL(ref, true, apiType, urlify, extra_args);
    return new Promise(function(resolve, reject) {
      fetch(url, {method: 'GET', signal, headers })
      .then(function(response) {
        if (response.status >= 200 && response.status < 300) {
          return response;
        } else {
          console.log('response code error', response);
          reject(response.statusText);
        }
      })
      .then(response => response.json())
      .then(json => {
        if ("error" in json) {
          if (!failSilently) {
            Alert.alert(
              strings.errors.text_unavailable,
              strings.errors.text_unavailable_from_web_message,
              [{text: strings.common.ok, onPress: () => { reject("Return to Nav"); } }]);
          } else {
            reject("Return to Nav");
          }
        } else {
          Sefaria.api._currentRequests[apiType] = null;
          resolve(json);
        }
      })
      .catch((response)=>{
        console.log("API ERROR", response, url);
        if (failSilently) {
          reject("Return to Nav");
        } else {
          Alert.alert(
            strings.errors.no_internet,
            strings.errors.no_internet_message,
            [
              {text: strings.common.cancel, onPress: () => { reject("Return to Nav"); }, style: 'cancel' },
              {text: strings.common.try_again, onPress: () => {
                Sefaria.api._request(ref,apiType, urlify, extra_args,failSilently).then(resolve);
              }}
            ]
          );
        }
      });
    });
  }
};

module.exports = Api;
