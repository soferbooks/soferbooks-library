'use strict';

import PropTypes from 'prop-types';
import URL from 'url-parse';
import React from 'react';
import { parseTabShortcutUrl } from './tabs/tabShortcuts';

// First path segments of sefaria.org pages the app does not show (DeepLinkRouter hands them to the browser)
export const WEB_ONLY_PAGES = [
  'sheets', 'sheet', 'collections', 'groups', 'community', 'profile', 'people', 'my', 'settings',
  'notifications', 'updates', 'calendars', 'visualizations', 'translations', 'about', 'donate',
  'dedicate', 'help', 'jobs', 'team', 'terms', 'privacy-policy', 'contact', 'educators', 'mobile',
  'products', 'static', 'ai', 'word-by-word', 'daf-yomi', 'torah-tab', 'remote-learning',
  'apis', 'developers', 'api',
];

/**
 * The link SplashActivity hands the app when it was launched from its icon (no other link):
 * the app opens on the Home page, also when it was still running with a book open (owner,
 * 2026-11-12: "Open always to homepage when clicking the app"). The tabs stay as they were.
 */
export const APP_HOME_URL = 'soferbooks://home';
export const isAppHomeUrl = url => typeof url === 'string' && /^soferbooks:\/\/home\/?(?:[?#].*)?$/i.test(url);

class DeepLinkRouter extends React.PureComponent {
  static propTypes = {
    openNav:                 PropTypes.func.isRequired,
    onAppIconLaunch:         PropTypes.func,   // (the app's icon tapped: Home, or back to the reading)
    openMenu:                PropTypes.func.isRequired,
    openRef:                 PropTypes.func.isRequired,
    openUri:                 PropTypes.func.isRequired,
    openRefInNewTab:         PropTypes.func,  // links from outside the app open their passage in a new tab
    openTabShortcut:         PropTypes.func,  // a pinned tab's home-screen shortcut: soferbooks://tab/<id>
    openTextTocDirectly:     PropTypes.func.isRequired,
    openSearch:              PropTypes.func.isRequired,
    setSearchOptions:        PropTypes.func.isRequired,
    setTextLanguage:         PropTypes.func.isRequired,
    setNavigationCategories: PropTypes.func.isRequired,
  };
  constructor(props) {
    super(props);
    const routes = [
      ['^$', props.openNav],
      ['^texts$', props.openNav],
      ['^texts/(saved|history)$', this.openHistory],  // one local Saved/History page
      ['^texts/(.+)?$', this.openCats, ['cats']],
      ['^search$', this.openSearch],
      ['^topics(/.*)?$', this.catchAll],  // no Topics pages in SoferBooks: open them on the web
      // Sefaria's own pages (sheets, profiles, collections, static pages ...): not in the app, and
      // not book titles either, so straight to the browser without a title lookup
      [`^(${WEB_ONLY_PAGES.join('|')})(/.*)?$`, this.catchAll],
      // login/register/logout are browser-session/CSRF-bound auth flows the app can't
      // complete in-app, so they must exit to the browser via catchAll rather than fall
      // into the tref route below and get treated as a text title lookup. Sefaria-Project's
      // apple_app_site_association view excludes these same paths (and /accounts/*, /_allauth/*,
      // /password/reset*) from the iOS universal-links file for the same reason -- keep this
      // list in sync with that exclusion list.
      ['^(login|register|logout)$', this.catchAll],
      ['^([^/]+)$', this.openRef, ['tref']],  // NOTE: if any static page matches a title, it will try to be opened in the app. In this case, we'll need to explicitly list the route above this route.
      ['^.*$', this.catchAll],
    ];
    this._routes = routes.map(([ regex, funcOrObj, namedCaptureGroups ]) => new Route({regex, funcOrObj, namedCaptureGroups}));
  }
  openHistory = () => {
    this.props.openMenu('history');
  };
  openCats = ({ cats }) => {
    cats = cats.split('/');
    this.props.openNav();
    this.props.setNavigationCategories(cats);
  };
  openRef = ({ tref, ven, vhe, version, aliyot, lang, url, fromOutside }) => {
    // wrapper for openRef to convert url params to function params
    // TODO handle sheet ref case
    let { ref, title } = Sefaria.urlToRef(tref);
    if (!title && Sefaria.shomer?.hiddenBookForRef(ref)) {
      // content filter: say the book is hidden rather than sending the reader to the website
      this.props.openRef(ref, "deep link");
      return;
    }
    if (!title) {
      Sefaria.api.name(ref, true).then(results => {   // look for alt title in ref
          const matches = results.completion_objects.filter(obj => obj.type === 'ref' && ref.includes(obj.title));
          if (matches.length > 0) {
            ref = ref.replace(matches[0].title, matches[0].key);
            this.openStandardRef(ref, aliyot, ven, vhe, lang, fromOutside);
          }
          else {
            this.catchAll({ url }); /* can't find an alt title, so just open site */
          }
      }).catch(err => {
        this.catchAll({url});
      });
    }
    else if (ref === title) {
      // book table of contents
      this.props.openTextTocDirectly(title);
    } else {
      // standard ref
      this.openStandardRef(ref, aliyot, ven, vhe, lang, fromOutside);
    }
  };
  openStandardRef = (ref, aliyot, ven, vhe, lang, fromOutside = false) => {
    const enableAliyot = !!aliyot && aliyot.length > 0 && aliyot !== '0';
    // remove version language prefix if it exists; sefaria.org writes the spaces in a version title as _
    ven = ven?.replace(/^[a-z]+\|/, '').replace(/_/g, ' ');
    vhe = vhe?.replace(/^[a-z]+\|/, '').replace(/_/g, ' ');
    const versions = { en: ven, he: vhe };
    const longLang = Sefaria.util.shortLangToLong(lang);
    if (longLang) {
      this.props.setTextLanguage(longLang, null, true);
    }
    if (fromOutside && this.props.openRefInNewTab) {
      // a sefaria.org link tapped in another app: the passage opens in a new tab, and the
      // reader's open tabs stay where they were
      this.props.openRefInNewTab(ref, (ven || vhe) ? versions : null);
      return;
    }
    this.props.openRef(ref, 'deep link', versions, true, enableAliyot);
  }
  openSearch = ({ q, tab, tvar, tsort, svar, ssort }) => {
    // TODO: implement tab, svar and ssort
    const isExact = !!tvar && tvar.length > 0 && tvar === '0';
    tsort = tsort || 'relevance';
    tab = tab || 'text';
    this.props.setSearchOptions(tab, tsort, isExact, () => { this.props.openSearch(tab, q); });
  };
  catchAll = ({ url }) => {
    // runs in case no route can handle this url
    if (url?.startsWith('/')) { url = Sefaria.api._baseHost.replace(/\/$/, '') + url; }
    this.props.openUri(url);
  };
  route = (url, fromOutside=false) => {
    if (isAppHomeUrl(url)) {
      // launched from the app's icon (SplashActivity), never the browser: the Home page, or back where the
      // reader was when it was left only a little while ago (onAppIconLaunch: reader/launchResume.js)
      if (this.props.onAppIconLaunch) { this.props.onAppIconLaunch(); } else { this.props.openNav(false); }
      return;
    }
    const tabShortcut = parseTabShortcutUrl(url);
    if (tabShortcut) {
      // a home-screen shortcut of a pinned tab (tabs/tabShortcuts.js): never goes to the browser
      if (this.props.openTabShortcut) { this.props.openTabShortcut(tabShortcut); }
      return;
    }
    const u = new URL(url, Sefaria.api._baseHost, true);
    let { pathname, query, host, hostname } = u;
    // (the whole host: "evil-sefaria.org.x" is not sefaria.org - the security review, 2026-12-06)
    if (!/^(?:www\.)?sefaria\.org(?:\.il)?$/i.test(hostname || '')) {
      // this is not a sefaria URL. Route to browser
      this.catchAll({ url });
      return;
    }
    const BROWSER_ONLY_QUERY_KEYS = ['set-language-cookie', 'no_applink'];
    if (BROWSER_ONLY_QUERY_KEYS.some((key) => key in query)) {
      // Query markers meaning "this navigation must complete on the web".
      // set-language-cookie: cross-domain interface-language switch.
      // no_applink: post-login landing (and any other hop WebSessionRedirectMiddleware marks).
      // Android App Links claim these hosts wholesale, so the OS has already opened the
      // app; catchAll → openUri (InAppBrowser / Custom Tabs) holds the browser session.
      this.catchAll({ url });
      return;
    }
    pathname = pathname.replace(/[\/\?]$/, '');  // remove trailing ? or /
    pathname = pathname.replace(/^[\/]/, '');  // remove initial /
    pathname = decodeURIComponent(pathname);
    // es6 dict comprehension to decode query values
    query = Object.entries(query).reduce((obj, [k, v]) => { obj[k] = decodeURIComponent(v); return obj; }, {});
    for (let r of this._routes) {
      if (r.apply({ pathname, query, url }, fromOutside)) { break; }
    }
  };
  render() { return null; }
}

class Route {
  constructor({ regex, funcOrObj, namedCaptureGroups }) {
    this.regex = regex;
    this.funcOrObj = funcOrObj;
    this.namedCaptureGroups = namedCaptureGroups || [];
  }
  getNamedCaptureGroups = match => {
    const groups = {};
    for (let groupNum = 0; groupNum < this.namedCaptureGroups.length; groupNum++) {
      if (!!match[groupNum+1]) {
        const groupName = this.namedCaptureGroups[groupNum];
        groups[groupName] = match[groupNum+1];
      }
    }
    return groups;
  };
  apply = ({ pathname, query, url }, fromOutside) => {
    const m = pathname.match(this.regex);
    if (m) {
      const groups = this.getNamedCaptureGroups(m);
      let func = this.funcOrObj;
      if (typeof func !=='function') {
        const key = fromOutside ? 'fromOutside' : 'fromInside';
        func = func[key];
      }
      func({ ...groups, ...query, url, fromOutside });
      return true;
    }
    return false;
  };
}

export default DeepLinkRouter;
