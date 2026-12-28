'use strict';
import PropTypes from 'prop-types';
import React, { useCallback, useEffect } from 'react';
import {
  View,
  Text,
  SectionList,
  RefreshControl,
  Dimensions,
  AppState,
  Image,
  Platform,
  TouchableOpacity,
} from 'react-native';
import {ViewPropTypes} from 'deprecated-react-native-prop-types';
import {ErrorBoundaryFallbackComponent} from "./ErrorBoundaryFallbackComponent";
import { WebView } from 'react-native-webview';
import styles, { SCROLL_PADDING_BOTTOM_FRACTION, makeScrollViewLayoutHandler } from './Styles.js';
import TextRange from './TextRange';
import TextRangeContinuous from './TextRangeContinuous';
import TextHeightMeasurer from './TextHeightMeasurer';
import InlineCommentary from './reader/InlineCommentary';
import { linkSourceKey } from './reader/inlineCommentaryPrefs';
import { noteOffset } from './reader/noteMarks';
import { isCommentaryBook } from './reader/dibbur';
import { commentaryTitles } from './extras/links';
import { refHasSectionKeys } from './extras/schema7';
import { createAnchor, isAnchorActive, anchorCorrection, renderedIndexRange, pickVisibleAnchor, ANCHOR_MAX_SEEKS, ANCHOR_TOP_INSET } from './reader/scrollAnchor';
import { VOCALIZATION } from './VocalizationEnum';
import { stringPair } from './LocalizedStrings';
import ScheduleEndMarker from './learningSchedules/ScheduleEndMarker';
import { SeferEnd } from './tracker/SeferEnd';
import EditionNote from './reader/EditionNote';
import BetaNote from './reader/BetaNote';
import { isBeta } from './extras';
import { editionNotesFor, editionNotesKey, sectionsAreChapters } from './reader/editionNotes';
import isMac from './isMac';
import MacTextColumn from './reader/MacTextColumn';
const ViewPort  = Dimensions.get('window');
import { followedSegment } from './reader/followedSegment';
import { tapScrollBy } from './reader/panelLayout';

import {
  LoadingView,
  HebrewInEnglishText,
} from './Misc.js';
import { GlobalStateContext } from './StateManager';
import { ErrorBoundary } from "react-error-boundary";
import { headingAfter } from './reader/sectionHeading';

const ROW_TYPES = {
  SEGMENT: 1,
  ALIYA: 2,
  PARASHA: 3,
  SHEET_COMMENT: 4,
  SHEET_OUTSIDE_TEXT: 5,
  SHEET_OUTSIDE_BI_TEXT: 6,
  SHEET_MEDIA: 7,
  SHEET_MORE: 8,
};

// (about a screen of text: the rows drawn at first - _initialRows)
const INITIAL_CHARS = 2500;

class TextColumn extends React.PureComponent {
  static contextType = GlobalStateContext;
  static whyDidYouRender = true;
  static propTypes = {
    showToast:          PropTypes.func,
    textToc:            PropTypes.object,
    theme:              PropTypes.object.isRequired,
    themeStr:           PropTypes.string,
    fontSize:           PropTypes.number.isRequired,
    data:               PropTypes.oneOfType([PropTypes.array, PropTypes.object]),  // can be object in the case of sheets
    relatedBySectionRef:PropTypes.object,
    sectionArray:       PropTypes.array,
    sectionHeArray:     PropTypes.array,
    offsetRef:          PropTypes.string,
    segmentRef:         PropTypes.string,
    segmentIndexRef:    PropTypes.number,
    textTitle:          PropTypes.string,
    heTitle:            PropTypes.string,
    heRef:              PropTypes.string,
    textFlow:           PropTypes.oneOf(["segmented","continuous"]),
    textLanguage:       PropTypes.oneOf(["hebrew","english","bilingual"]),
    interfaceLanguage:  PropTypes.oneOf(["hebrew","english"]),
    updateData:         PropTypes.func,
    updateTitle:        PropTypes.func,
    textSegmentPressed: PropTypes.func,
    textListVisible:    PropTypes.bool,
    panelOpenFlex:      PropTypes.number,   // the panel's share of the reader once open (tapScrollBy)
    next:               PropTypes.string,
    scheduleEnd:        PropTypes.object,   /* the day's schedule, when its last reading is loaded */
    prev:               PropTypes.string,
    loadingTextTail:    PropTypes.bool,
    loadingTextHead:    PropTypes.bool,
    linksLoaded:        PropTypes.array,
    showAliyot:         PropTypes.bool.isRequired,
    handleOpenURL:       PropTypes.func.isRequired,
    shareCurrentSegment:PropTypes.func.isRequired,
    getDisplayedText:   PropTypes.func.isRequired,
    biLayout:           PropTypes.oneOf(["stacked", "sidebyside", "sidebysiderev"]),
    textUnavailableAlert: PropTypes.func.isRequired,
    vowelToggleAvailable: PropTypes.oneOf([VOCALIZATION.TAAMIM_AND_NIKKUD, VOCALIZATION.NIKKUD, VOCALIZATION.NONE]),
    noteSource:         PropTypes.object,  // the open commentary whose numbers are drawn in the text (reader/noteMarks.js)
    inlineNotes:        PropTypes.bool,    // ... it is the one under each passage, not the panel's
    onNotePress:        PropTypes.func,
    inlineCommentary:   PropTypes.string,  // "show under each passage": source key (reader/inlineCommentaryPrefs.js) or null
    nakdan:             PropTypes.bool,    // nikud by computer (Dicta) for texts without nikud (reader/nakdanPrefs.js)
    readingEditions:    PropTypes.object,  // {en, he}: the editions being read (reader/editionNotes.js)
    // {ref, inset}: where offsetRef's passage was on screen (getScrollPlace), to reopen a tab - or go
    // back to a page - exactly where it was, not just at its passage. Used only when ref is offsetRef.
    offsetPlace:        PropTypes.object,
  };

  constructor(props) {
    super(props);
    this.currentY = 0; // for measuring scroll speed
    this.rowRefs = {}; //hash table of currently loaded row refs.
    this.rowYHash = {};
    this._openParts = new Set();  // the closed parts of a Chok's page the reader opened
    this.dataSourceHash = {};
    this.backupItemLayoutList = []; // backup for race condition when itemLayoutList is set to null but SectionList still thinks it exists so it tries to call getItemLayout()
    this.onTopReaching = false; // true when measuring heights for infinite scroll up
    const macMode = isMac() && !props.isSheet;
    // (no jump to the section's first passage: it is shown first anyway - and the jump draws every
    //  passage of the section to measure it, 3 to 13 s for the siddur's Shacharit, 383 long
    //  paragraphs, on the 32-bit tablet - 2026-11-22)
    const jump = !!props.offsetRef && !this._isFirstPassage(props);
    let {dataSource, componentsToMeasure, jumpInfoMap} = macMode
      ? { dataSource: [], componentsToMeasure: [], jumpInfoMap: new Map() }
      : this.generateDataSource(props, jump);
    this.measuringHeights = !macMode && jump;
    this.state = {
      nextDataSource: dataSource,
      dataSource: jump ? [] : dataSource,
      jumpInfoMap,
      componentsToMeasure,
      jumpState: { // if jumping is true, then look at jumpState when allHeightsMeasuredCallback is called
        jumping: jump,
        targetRef: this._standardizeOffsetRef(props.offsetRef) || null,
        viewPosition: 0.1,
        animated: false,
      },
      // Height of the list's own viewport, measured via onLayout. Used to size the
      // bottom padding relative to this panel rather than the full window.
      scrollViewHeight: ViewPort.height,
    };
    this._onScrollViewLayout = makeScrollViewLayoutHandler(this);
    // keeping the opened passage in place while the list settles (see reader/scrollAnchor.js)
    this._anchor = null;
    this._cellY = {};             // ref -> y of the rendered cell in the list content
    this._mountedCells = new Set();
    this._reanchorScheduled = false;
  }
  componentDidMount() {
    this._isMounted = true;
    if (!(isMac() && !this.props.isSheet) && this.props.data.length > 0 && this.state.dataSource.length === 0) {
      // sometimes when going back to textcolumn, constructor isn't run and props.data is not in sync with state.dataSource
      // manually perform update
      this.performUpdate(this.props);
    }
  }
  componentWillUnmount() {
    this._isMounted = false;
    this._anchor = null;
  }

  /* ---------- anchoring the opened passage (reader/scrollAnchor.js) ---------- */

  _anchorActive = () => {
    if (this._anchor && !isAnchorActive(this._anchor)) { this._releaseAnchor(); }
    return !!this._anchor;
  };

  /**
   * Where the reader is, to the pixel: the passage at the top of the screen (the reader's
   * segmentRef when on screen) and its top's offset from the top of the list (negative when the
   * passage, long commentary under it and all, started above the screen). Null if not known.
   */
  getScrollPlace = () => {
    if (!this._isMounted) { return null; }
    if (isMac() && !this.props.isSheet) {
      return this._macColumnRef ? this._macColumnRef.getScrollPlace() : null;
    }
    if (this.state.jumpState.jumping) { return null; }
    const cells = [];
    for (const ref of this._mountedCells) {
      if (typeof this._cellY[ref] === 'number') { cells.push({ ref, y: this._cellY[ref] }); }
    }
    return pickVisibleAnchor(cells, this.currentY, this.state.scrollViewHeight, this.props.segmentRef);
  };

  /** The inset to jump `targetRef` to: its saved place (offsetPlace), else the usual one. */
  _jumpInset = targetRef => {
    const place = this.props.offsetPlace;
    return place && place.ref === targetRef && typeof place.inset === 'number' ? place.inset : ANCHOR_TOP_INSET;
  };

  /** The user took over (scrolled or tapped): stop correcting, resume normal place tracking. */
  _releaseAnchor = () => {
    if (!this._anchor) { return; }
    this._anchor = null;
    if (this.viewableSectionData) { this.updateTitle(this.viewableSectionData); }
  };

  _scheduleReanchor = () => {
    if (this._reanchorScheduled || !this._anchor) { return; }
    this._reanchorScheduled = true;
    requestAnimationFrame(() => {
      this._reanchorScheduled = false;
      this._reanchor();
    });
  };

  _reanchor = () => {
    // (itemLayoutList is set while the initial jump is still scrolling to its measured offset)
    if (!this._isMounted || !this._anchorActive() || !this.sectionListRef || this.state.jumpState.jumping || this.state.itemLayoutList) { return; }
    if (this._seekWait) { return; }  // a seek step is waiting for the cells at its offset to render
    const ref = this._anchor.ref;
    const rendered = this._mountedCells.has(ref);
    const correction = anchorCorrection({
      cellY: rendered && typeof this._cellY[ref] === 'number' ? this._cellY[ref] : null,
      currentY: this.currentY,
      targetIndex: this.state.jumpInfoMap ? this.state.jumpInfoMap.get(ref) : undefined,
      renderedRange: renderedIndexRange(this._mountedCells, this.state.jumpInfoMap),
      viewportHeight: this.state.scrollViewHeight,
      inset: this._anchor.inset,
      renderedSpan: this._renderedSpan(),
    });
    if (!correction) { return; }
    if (correction.seek) {
      if (++this._anchor.seeks > ANCHOR_MAX_SEEKS) { this._releaseAnchor(); return; }
      this._seekWait = true;
      // look again once the cells around the new offset have rendered
      setTimeout(() => { this._seekWait = false; this._scheduleReanchor(); }, 60);
    }
    this.currentY = correction.offset;
    try {
      this.sectionListRef._wrapperListRef._listRef.scrollToOffset({ offset: correction.offset, animated: false });
    } catch (e) {
      this._releaseAnchor();
    }
  };

  /** [min, max] y of the rendered cells, or null */
  _renderedSpan = () => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const ref of this._mountedCells) {
      const y = this._cellY[ref];
      if (typeof y !== 'number') { continue; }
      if (y < lo) { lo = y; }
      if (y > hi) { hi = y; }
    }
    return lo === Infinity ? null : [lo, hi];
  };

  _onScrollBeginDrag = () => { this._tapHold = false; this._releaseAnchor(); };

  /**
   * A display change (language, commentary under each passage, font size, layout) is about to
   * change the height of every row: keep the passage now at the top of the screen where it is,
   * instead of leaving the scroll offset where it was (which slid the text by whole verses).
   */
  _anchorVisiblePassage = () => {
    if (this._anchorActive() || this.state.jumpState.jumping || this.state.itemLayoutList) { return; }
    const cells = [];
    for (const ref of this._mountedCells) {
      if (typeof this._cellY[ref] === 'number') { cells.push({ ref, y: this._cellY[ref] }); }
    }
    const current = this.props.segmentRef || this._standardizeOffsetRef(this.props.offsetRef);
    const picked = pickVisibleAnchor(cells, this.currentY, this.state.scrollViewHeight, current);
    if (!picked) { return; }
    this._anchor = createAnchor(picked.ref, Date.now(), picked.inset);
    this._scheduleReanchor();
  };
  /**
   * The rows drawn at first: about a screen and a half of text, at most 10 - the siddur's long
   * paragraphs took 2-3 s to lay out ten of on the 32-bit tablet, two of which fill the screen
   * (2026-11-22). Read when the list is first drawn (a tab's list is drawn anew when shown).
   */
  _initialRows = () => {
    const rows = (this.state.dataSource && this.state.dataSource[0] && this.state.dataSource[0].data) || [];
    let chars = 0;
    let n = 0;
    for (const r of rows) {
      const c = r && r.data && r.data.content;
      chars += c ? String(c.he || '').length + String(c.text || '').length : 80;
      n += 1;
      if (n >= 10 || chars > INITIAL_CHARS) { break; }
    }
    return Math.max(3, n);
  };

  generateDataSource = (props, gonnaJump) => {
    // Returns data representing sections and rows to be passed into ListView.DataSource.cloneWithSectionsAndRows
    // Takes `props` as an argument so it can generate data with `nextProps`.
    const canHaveAliyot = Sefaria.canHaveAliyot(props.textTitle);
    const showAliyot = canHaveAliyot && props.showAliyot;
    const parashaDict = !!props.textToc && canHaveAliyot ? this._getParashaDict(props.textToc.alts.Parasha.nodes) : {};
    let data = props.data;
    let relatedBySectionRef = props.relatedBySectionRef;
    let dataSource = [];

    let offsetRef = this._standardizeOffsetRef(props.offsetRef);
    let segmentGenerator;
    if (props.isSheet) {
      segmentGenerator = () => null;
      const sheetRef = `Sheet ${props.sheetMeta.sheetID}`;
      dataSource.push({
        ref: sheetRef,
        heRef: `דף ${props.data.id}`,
        sectionIndex: 0,
        data: props.data[0].map((source, segmentNumber) => {
          let type = null;
          const sheetNodeRef = `${sheetRef}:${segmentNumber}`;
          const highlightedWordID = props.highlightedWordSegmentRef === sheetNodeRef && props.highlightedWordID;
          // (a passage's links, for what is shown under it - the Chok LeYisrael page's Onkelos)
          const related = props.sheetInlineFor && relatedBySectionRef && relatedBySectionRef[props.sectionArray[0]]
            ? relatedBySectionRef[props.sectionArray[0]][segmentNumber] : null;
          const highlight = props.textListVisible && props.segmentRef == sheetNodeRef;
          const row = {
            ref: sheetNodeRef,
            data: {
              content: source,
              sectionIndex: 0,
              rowIndex: segmentNumber,
              highlight,
              highlightedWordID,
              related,
            },
            changeString: `${sheetNodeRef}|${highlight ? 1 : 0}|${related ? 1 : 0}|${props.fontSize}|${props.textLanguage}`,
          };
          if (source.type === 'ref')                { type = ROW_TYPES.SEGMENT; }
          else if (source.type === 'comment')       { type = ROW_TYPES.SHEET_COMMENT; }
          else if (source.type === 'outsideText')   { type = ROW_TYPES.SHEET_OUTSIDE_TEXT; }
          else if (source.type === 'outsideBiText') { type = ROW_TYPES.SHEET_OUTSIDE_BI_TEXT; }
          else if (source.type === 'media')         { type = ROW_TYPES.SHEET_MEDIA; }
          // (a part of the Chok's page that opens with a tap, and its rows: closed, they are drawn as nothing,
          //  so every row keeps its place and its links - learningSchedules/chokPlan.js)
          else if (source.type === 'more')          { type = ROW_TYPES.SHEET_MORE; row.changeString += `|${this._openParts.has(source.id) ? 1 : 0}`; }
          // (the Chok LeYisrael page's aliyah markers, as the Chumash draws them: learningSchedules/chokSheet.js)
          //  (kept as a row when the Aa menu's Aliyot is off, drawn as nothing: the rows' places stay the links')
          else if (source.type === 'aliya')         {
            type = ROW_TYPES.ALIYA;
            row.data = { he: source.he, en: source.en };
            row.changeString += `|aliya|${props.showAliyot ? 1 : 0}`;
          }
          row.type = type;
          if (source.under) {
            row.closed = !this._openParts.has(source.under);
            row.changeString += `|${row.closed ? 'closed' : 'open'}`;
          }
          return row;
        }),
        changeString: sheetRef,
      });
    }
    else if (props.textFlow == 'continuous' && Sefaria.canBeContinuous(props.textTitle)) {
      let highlight = null;
      for (let sectionIndex = 0; sectionIndex < data.length; sectionIndex++) {
        let rows = [];
        let rowID = props.sectionArray[sectionIndex];
        let rowData = {
          sectionIndex: sectionIndex,
          segmentData: [],
        };

        for (let i = 0; i < data[sectionIndex].length; i++) {
          if (!data[sectionIndex][i].text && !data[sectionIndex][i].he) { continue; } // Skip empty segments
          const segmentRef = props.sectionArray[sectionIndex] + ":" + data[sectionIndex][i].segmentNumber;

          let segmentData = {
            segmentNumber: i,
            ref: segmentRef,
            content: data[sectionIndex][i],
            highlight: offsetRef == segmentRef || (props.textListVisible && props.segmentRef == segmentRef)
          }
          highlight = segmentData.highlight ? i : highlight;
          rowData.segmentData.push(segmentData);
        }
        const changeString = rowID;
        rows.push({ref: rowID + "|content", data: rowData, changeString: changeString + "|content" });
        dataSource.push({ref: props.sectionArray[sectionIndex], heRef: props.sectionHeArray[sectionIndex], data: rows, sectionIndex, changeString});
      }
      segmentGenerator = this.renderContinuousRow;
    }

    else { // segmented
      for (let sectionIndex = 0; sectionIndex < data.length; sectionIndex++) {
        let rows = [];
        const sectionRef = props.sectionArray[sectionIndex];
        const isComm = this.isCommentary();
        const sectionHasExplicitBold = isComm && data[sectionIndex].filter(s => s && typeof s.he === 'string' && /<(?:b|strong)\b/i.test(s.he)).length >= 2;
        const isEmpty = seg => !seg.text && !seg.he;
        // (the first segment is kept, even empty, only when the whole section is: a book of notes
        //  on another book, laid out like it, has no blank first row where that paragraph has none)
        const keepFirst = data[sectionIndex].every(isEmpty);
        for (let segmentIndex = 0; segmentIndex < data[sectionIndex].length; segmentIndex++) {
          if ((segmentIndex !== 0 || !keepFirst) && isEmpty(data[sectionIndex][segmentIndex])) { continue; } // Skip empty segments
          let rowID = props.sectionArray[sectionIndex] + ":" + data[sectionIndex][segmentIndex].segmentNumber;
          const relatedObj = relatedBySectionRef?.[sectionRef]?.[segmentIndex];
          const aliya = parashaDict[rowID];
          if (!!aliya && (aliya.type !== ROW_TYPES.ALIYA || showAliyot)) {
            //insert aliya
            rows.push(aliya);
          }
          const rowContent = data[sectionIndex][segmentIndex];
          const highlight = offsetRef === rowID || (props.textListVisible && props.segmentRef === rowID);
          const highlightedWordID = props.highlightedWordSegmentRef === rowID && props.highlightedWordID;
          const changeString = `${rowID}|${sectionIndex}|${relatedObj?.links?.length}|${highlight}|${this.props.fontSize}|${highlightedWordID}|${sectionHasExplicitBold}`;
          let rowData = this.dataSourceHash[changeString];
          if (!rowData) {
            rowData = {
              content: rowContent, // Store data in `content` so that we can manipulate other fields without manipulating the original data
              related: relatedObj,
              sectionIndex,
              rowIndex: segmentIndex,
              highlight,
              highlightedWordID,
              noAutoDibbur: sectionHasExplicitBold,
            };
            this.dataSourceHash[changeString] = rowData;           
          } else {
            // in the case where you loaded a previous section, this sectionIndex is no longer valid
            // always update when pulling from cache just in case
            rowData.sectionIndex = sectionIndex;
            rowData.noAutoDibbur = sectionHasExplicitBold;
          }
          // excluding b/c they don't change height: props.themeStr, props.linksLoaded[sectionIndex]
          //rowData.changeString += rowData.highlight ? "|highlight" : "";
          rows.push({ref: rowID, data: rowData, changeString, type: ROW_TYPES.SEGMENT});
        }
        dataSource.push({ref: sectionRef, heRef: props.sectionHeArray[sectionIndex], data: rows, sectionIndex: sectionIndex, changeString: `${props.sectionArray[sectionIndex]}|${this.props.fontSize}|${this.props.textLanguage}`});
      }
      segmentGenerator = this.renderSegmentedRow;
    }
    if (!props.isSheet && props.readingEditions) {
      // a section shown from another edition than the one being read says so (reader/editionNotes.js)
      for (const section of dataSource) {
        section.editionNotes = editionNotesFor(section.ref, props.readingEditions, props.textLanguage, props.data[section.sectionIndex]);
        if (section.editionNotes.length) { section.changeString += `|${editionNotesKey(section.editionNotes)}`; }
      }
    }
    const jumpInfoMap = this.updateJumpInfoMap(dataSource);
    //console.log(sections);
    const componentsToMeasure = [];
    if (gonnaJump) {
      for (let section of dataSource) {
        componentsToMeasure.push({ref: section.ref, id: section.ref, generator: this.renderSectionHeader, param: {section: section}})
        for (let segment of section.data) {
          const generator = segment.type === ROW_TYPES.SEGMENT ? segmentGenerator : this.renderAliyaMarker;
          componentsToMeasure.push({ref: segment.ref, id: segment.ref, generator, param: {item: segment}});
        }
      }

    }
    return {dataSource, componentsToMeasure, jumpInfoMap};

  };

  _getParashaDict = nodes => {
    // Listed one id per line rather than built from an ordinal: the unused-id guard in
    // i18n.test.js finds ids by scanning source for the literal string, so an assembled id
    // would read to it as seven dead entries in the table.
    const aliyaNames = [
      stringPair('reader.aliyah_first'),
      stringPair('reader.aliyah_second'),
      stringPair('reader.aliyah_third'),
      stringPair('reader.aliyah_fourth'),
      stringPair('reader.aliyah_fifth'),
      stringPair('reader.aliyah_sixth'),
      stringPair('reader.aliyah_seventh'),
    ];
    const parashaDict = {};
    for (let n of nodes) {
      for (let i = 0; i < n.refs.length; i++) {
        const r = n.refs[i];
        const dashIndex = r.lastIndexOf("-");
        parashaDict[r.slice(0,dashIndex)] = i === 0 ?
          {data: {en: n.title, he: n.heTitle}, ref: `${n.title}|parasha`, type: ROW_TYPES.PARASHA, changeString: `${n.title}|parasha|${this.props.fontSize}|${this.props.textLanguage}`} :
          {data: aliyaNames[i], ref: `${n.title}|${aliyaNames[i].en}|aliya`,type: ROW_TYPES.ALIYA, changeString: `${n.title}|${aliyaNames[i].en}|aliya|${this.props.fontSize}|${this.props.textLanguage}`};
      }
    }
    return parashaDict;
  };

  /** Whether offsetRef is the first passage of the first section shown (no jump needed) */
  _isFirstPassage = props => {
    if (props.isSheet || !props.offsetRef || !Array.isArray(props.data) || !Array.isArray(props.data[0])) { return false; }
    const first = props.data[0].find(seg => seg && (seg.text || seg.he));
    const sectionRef = props.sectionArray && props.sectionArray[0];
    if (!first || !sectionRef) { return false; }
    return this._standardizeOffsetRef(props.offsetRef) === this._standardizeOffsetRef(`${sectionRef}:${first.segmentNumber}`);
  };

  _standardizeOffsetRef = (ref) => {
    // Since the code for setting this.rowRefs assumes we can construct a ref by adding ":" + segment index,
    // we generate weird refs internally for depth 1 texts like "Sefer HaBahir:2"
    // This functions returns that weird format for depth1 texts by assuming that `ref`
    // is segment level (which offsetRefs must be), so absense of ":" means it is depth 1.
    if (ref && ref.indexOf(":") == -1 ) {
      var lastSpace = ref.lastIndexOf(" ");
      var ref = ref.substring(0, lastSpace) + ":" + ref.substring(lastSpace+1, ref.length);
    }
    return ref;
  };

  textSegmentPressed = (section, segment, segmentRef, onlyOpen) => {
    this._releaseAnchor();  // the user chose a segment
    // (the passage tapped stays the one: the panel opening, and the scroll that brings the passage
    //  up, moved the reader's place on to the passage then at the top - often the one before, whose
    //  connections then opened - owner, 2026-11-22. Reading on, by hand, follows the top again.)
    this._tapHold = true;
    if (!this.props.textListVisible) {
      if (this.props.textFlow === 'continuous') {
        const targetY = this.rowYHash[segmentRef] + this.state.itemLayoutList[this.state.jumpInfoMap.get(this.props.sectionArray[section])].offset;
        if (targetY) {
          this.sectionListRef.scrollToOffset({
            animated: false,
            offset: targetY,
          });
        } else {
          console.log("target Y is no good :(", segmentRef);
        }
      } else {
        // (moved only when the opening panel would cover it, and then to right under the top bar -
        //  by its measured place, not scrollToLocation, which on the phone left it lower down)
        const by = this.rowYHash[segmentRef] ? tapScrollBy(this.getSegScrollPos(segmentRef), this.state.scrollViewHeight, this.props.panelOpenFlex) : null;
        if (by != null && this.sectionListRef) {
          this.sectionListRef._wrapperListRef._listRef.scrollToOffset({ animated: false, offset: this.currentY + by });
        }

      }

    } else {
      this.props.setHighlightedWord(null);
    }
    this.props.textSegmentPressed(section, segment, segmentRef, true, onlyOpen);
  };

  inlineSectionHeader = (ref) => {
    // Returns a string to be used as an inline section header for `ref`.
    const safeRef = String(ref || '');
    const heTitle = Sefaria.index(this.props.textTitle)?.heTitle;
    const esc = s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');  // "ארחות חיים (כתר ראש)"
    const trimmer = new RegExp("^(" + esc(this.props.textTitle) + "|" + esc(heTitle) + "),? ");
    return safeRef.replace(trimmer, '');
  };

  componentDidUpdate(prevProps, prevState) {
    if (isMac() && !this.props.isSheet) { return; }
    if (this.props.textLanguage !== prevProps.textLanguage ||
        this.props.inlineCommentary !== prevProps.inlineCommentary ||
        (this.props.noteSource !== prevProps.noteSource && this.props.textListVisible === prevProps.textListVisible) ||
        this.props.nakdan !== prevProps.nakdan ||
        this.props.fontSize !== prevProps.fontSize ||
        this.props.biLayout !== prevProps.biLayout) {
      this._anchorVisiblePassage();
    }
    if (this.props.data.length !== prevProps.data.length ||
        this.props.textFlow !== prevProps.textFlow ||
        this.props.textLanguage !== prevProps.textLanguage ||
        this.props.textListVisible !== prevProps.textListVisible ||
        this.props.segmentIndexRef !== prevProps.segmentIndexRef ||
        this.props.segmentRef !== prevProps.segmentRef ||
        //this.props.themeStr !== prevProps.themeStr ||
        this.props.linksLoaded !== prevProps.linksLoaded ||
        this.props.relatedBySectionRef !== prevProps.relatedBySectionRef ||
        this.props.textToc !== prevProps.textToc ||
        this.props.readingEditions !== prevProps.readingEditions ||
        (this.props.sheet && this.props.sheet.id) !== (prevProps.sheet && prevProps.sheet.id) ||
        this.props.showAliyot !== prevProps.showAliyot ||
        this.props.highlightedWordID !== prevProps.highlightedWordID ||
        this.props.highlightedWordSegmentRef !== prevProps.highlightedWordSegmentRef) {
      // Only update dataSource when a change has occurred that will result in different data
      //TODO how to optimize this function when fontSize is changing?
      this.performUpdate(prevProps);
    }
  }
  performUpdate(prevProps) {
    let {dataSource, componentsToMeasure, jumpInfoMap} = this.generateDataSource(this.props, this.state.jumpState.jumping);
    if (this.props.data.length !== prevProps.data.length && this.state.jumpState.jumping) {
      this.measuringHeights = true;
      this.setState({nextDataSource: dataSource, componentsToMeasure, jumpInfoMap});
    } else {
      this.setState({dataSource, jumpInfoMap}, ()=> { if (this.measuringHeights) { this.raceCondition = true; }});
    }
  }
  updateHighlightedSegmentContinuous = (secData) => {
    for (let i = 0; i < secData.sections.length; i++) {
      let sectionIndex = secData.indexes[i];
      const secLayout = this.state.itemLayoutList && this.state.itemLayoutList[this.state.jumpInfoMap.get(this.props.sectionArray[sectionIndex])];
      if (!secLayout) { continue; }
      const sectionOffset = secLayout.offset;
      for (let j = 0; j < this.state.dataSource[sectionIndex].data[0].data.segmentData.length; j++) {
        let segment = this.state.dataSource[sectionIndex].data[0].data.segmentData[j];
        if (this.rowYHash[segment.ref] + sectionOffset - this.currentY > -20) {
          if (this._tapHold) { return; }
          this.props.textSegmentPressed(sectionIndex, segment.segmentNumber, segment.ref);
          return;
        }
      }
    }
  };

  getViewableSectionData = (viewableItems) => {
    let secData = {
      indexes: [],
      sections: [],
      sectionRefs: [],
    }
    let currSec;
    for (let seg of viewableItems) {
      if (!seg || !seg.item) { continue; }
      if (seg.item.type === ROW_TYPES.ALIYA || seg.item.type === ROW_TYPES.PARASHA || seg.item.type === ROW_TYPES.SHEET_MORE || seg.item.closed) { continue }
      if (seg.item.type === undefined) {
        // apparently segments with item.type === undefined are sections. who knew?
        secData.sectionRefs.push(seg.item.ref);

      }
      else if (!seg.section) { continue; }
      else if (currSec !== seg.section.sectionIndex) {
        currSec = seg.section.sectionIndex;
        secData.indexes.push(currSec);
        secData.sections.push([seg.item]);
      } else {
        secData.sections[secData.sections.length-1].push(seg.item);
      }
    }
    return secData;
  };

  setHighlight = (sectionIndex, segmentIndex, ref) => {
    if (this._tapHold) { return; }
    //console.log("VISIBLE", allVisibleRows, "TO LOAD", segmentToLoad,"Seg Ind Ref",this.props.segmentIndexRef);
    if (sectionIndex !== this.props.sectionIndexRef || segmentIndex !== this.props.segmentIndexRef || ref !== this.props.segmentRef) {
      this.props.textSegmentPressed(sectionIndex, segmentIndex, ref);
    }
  };

  getSegScrollPos = ref => {
    const entry = this.rowYHash[ref];
    if (!entry) { return { startY: 0, endY: 999999 }; }
    const { y, height } = entry;
    const startY = y - this.currentY;
    const endY = (y + height) - this.currentY;
    return { startY, endY };
  }

  updateHighlightedSegment = secData => {
    if (secData.sections.length > 0 && secData.sections[0].length > 0) {
        // the passage the panel follows: the one under a reading line a third of the way down (reader/followedSegment.js)
        const segs = [];
        for (const section of secData.sections) {
          // (a sheet's own text rows too, as before - the aliyah and parasha markers are left out already)
          for (const item of section) { if (item && item.ref && item.data) { segs.push(item); } }
        }
        const seg = followedSegment(segs, s => this.getSegScrollPos(s.ref), this.state.scrollViewHeight);
        if (!seg) { return; }
        this.setHighlight(seg.data.sectionIndex, seg.data.rowIndex, seg.ref);
    } else {
      console.log("secData is zero", secData);
    }
  };

  updateTitle = (secData) => {
    if (secData.indexes.length == 0) {
      return;
    }
    // update title
    let biggerSection = secData.sections.length >= 2 && secData.sections[1].length > secData.sections[0].length ? secData.indexes[1] : secData.indexes[0];
    let enTitle = this.props.sectionArray[biggerSection];
    let heTitle = this.props.sectionHeArray[biggerSection];

    if (enTitle !== this.props.textReference) {
      this.props.updateTitle(enTitle, heTitle, biggerSection);
    }
  };

  handleScroll = (e) => {
    this.currentY = e.nativeEvent.contentOffset.y;
    if (this._anchorActive()) {
      // the list is still settling around the opened passage: these scrolls are ours, not reading
      this._scheduleReanchor();
      return;
    }
    if (this.viewableSectionData) {
      if (this.props.textFlow === 'continuous') {
        this.updateHighlightedSegmentContinuous(this.viewableSectionData);
      } else {
        this.updateHighlightedSegment(this.viewableSectionData);
      }
    }
  };

  handleScrollEnd = () => {
    if (this._anchorActive() || !this.viewableSectionData) { return; }
    this.updateTitle(this.viewableSectionData);
    if (this.props.textFlow === 'continuous') {
      this.updateHighlightedSegmentContinuous(this.viewableSectionData);
    } else {
      this.updateHighlightedSegment(this.viewableSectionData);
    }
  };

  onTopReached = () => {
    if (this.props.loadingTextHead === true || !this.props.prev || this.state.jumpState.jumping || !!this.props.sheet) {
      //already loading tail, or nothing above
      return;
    }
    this.onTopReaching = true;
    this.setState({
      jumpState: {
        jumping: true,
        targetRef: this.props.textReference,
        viewPosition: 0.1,
        animated: false,
      }
    });
    this.props.updateData("prev");
  };

  onEndReached = () => {
    if (this.props.loadingTextTail == true) {
      //already loading tail
      return;
    }
    this.props.updateData("next");
  };

  sectionsCoverScreen = (startSectionInd, endSectionInd) => {
    // return true if there is enough space between the `startSectionInd` and `endSectionInd` to at least fill the screen.
    if (this.state.dataSource.length <= 1 || !this.state.itemLayoutList) {
      return false;
    }
    const startSec = this.state.dataSource[startSectionInd]?.data;
    const endSec = this.state.dataSource[endSectionInd]?.data;
    if (!startSec?.length || !endSec?.length) {
      return false;
    }
    const startSegRef = startSec[0].ref;
    const endSegRef = endSec[endSec.length - 1].ref;
    const firstSeg = this.state.itemLayoutList[this.state.jumpInfoMap.get(startSegRef)];
    const lastSeg = this.state.itemLayoutList[this.state.jumpInfoMap.get(endSegRef)];
    if (!firstSeg || !lastSeg) {
      return false;
    }
    return (lastSeg.offset + lastSeg.length - firstSeg.offset) > ViewPort.height;
  };

  onViewableItemsChanged = ({viewableItems, changed}) => {
    this._latestViewableItems = viewableItems;
    let secData = this.getViewableSectionData(viewableItems);
    this.viewableSectionData = secData;
    if (this._anchorActive() || this.state.jumpState.jumping) { return; }  // title follows the passage once the list has settled
    this.updateTitle(secData);
    if (this.props.textFlow === 'continuous') {
      this.updateHighlightedSegmentContinuous(secData);
    } else {
      this.updateHighlightedSegment(secData);
    }
  };

  /******************
  RENDER
  *******************/

  togglePart = id => {
    this._releaseAnchor();
    if (this._openParts.has(id)) { this._openParts.delete(id); } else { this._openParts.add(id); }
    this.performUpdate(this.props);
  };

  renderMore = ({ item }) => {
    const { id, he } = item.data.content;
    const open = this._openParts.has(id);
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={he}
        testID={`chok-more-${id}`}
        onPress={() => this.togglePart(id)}
        style={[dayStyles.more, this.props.theme.lighterGreyBorder]}
      >
        <Text style={[dayStyles.moreText, this.props.theme.secondaryText]}>{he}</Text>
        <Text style={[dayStyles.moreMark, this.props.theme.secondaryText]}>{open ? '\u2212' : '+'}</Text>
      </TouchableOpacity>
    );
  };

  renderRow = ({ item }) => {
    if (item.closed) { return null; }
    if (item.type === ROW_TYPES.SHEET_MORE) { return this.renderMore({ item }); }
    if (
      item.type === ROW_TYPES.SEGMENT ||
      item.type === ROW_TYPES.SHEET_COMMENT ||
      item.type === ROW_TYPES.SHEET_OUTSIDE_TEXT ||
      item.type === ROW_TYPES.SHEET_OUTSIDE_BI_TEXT
    ) {
      return (this.props.textFlow == 'continuous' && Sefaria.canBeContinuous(this.props.textTitle)) ?
        this.renderContinuousRow({ item }) :
        this.renderSegmentedRow({ item });
    } else if (item.type === ROW_TYPES.SHEET_MEDIA) {
      return this.renderSheetMedia({ item });
    } else {
      return this.renderAliyaMarker({ item });
    }
  };

  renderContinuousRow = ({ item }) => {
    // In continuous case, rowData represent an entire section of text
    const sectionRef = item.ref.replace("|content","");
    return (
      <TextRangeContinuous
        theme={this.props.theme}
        themeStr={this.props.themeStr}
        fontSize={this.props.fontSize}
        rowData={item.data}
        sectionRef={sectionRef}
        textLanguage={this.props.textLanguage}
        showSegmentNumbers={Sefaria.showSegmentNumbers(this.props.textTitle)}
        textSegmentPressed={this.textSegmentPressed}
        setRowRef={this.setSegmentRowRef}
        setRowRefInitY={this.setRowRefInitY}
        boldDibbur={this.isCommentary()}
      />
    );
  };

  // a commentary (its dibbur hamaschil shown bold: reader/dibbur.js)
  isCommentary = () => !this.props.isSheet && isCommentaryBook(this.props.textTitle, commentaryTitles());

  setSegmentRowRef = (key, ref) => { this.rowRefs[key] = ref; };

  setRowRefInitY = (key, y) => { this.rowYHash[key] = y; };

  renderSegmentedRow = ({ item }) => {
    // In segmented case, rowData represents a segments of text
    return (
      <View style={{ width: '100%' }}>
        <TextRange
          displayRef={item.type === ROW_TYPES.SEGMENT && this.props.isSheet}
          showToast={this.props.showToast}
          rowData={item.data}
          segmentRef={item.ref}
          showSegmentNumbers={Sefaria.showSegmentNumbers(this.props.textTitle) && !item.data.content?.again}
          textSegmentPressed={this.textSegmentPressed}
          setRowRef={this.setSegmentRowRef}
          setRowRefInitY={this.setRowRefInitY}
          handleOpenURL={this.props.handleOpenURL}
          setDictionaryLookup={this.props.setDictionaryLookup}
          shareCurrentSegment={this.props.shareCurrentSegment}
          getDisplayedText={this.props.getDisplayedText}
          vowelToggleAvailable={this.props.vowelToggleAvailable}
          isSheet={this.props.isSheet}
          setHighlightedWord={this.props.setHighlightedWord}
          nakdan={!!this.props.nakdan}
          boldDibbur={this.isCommentary() && !item.data?.noAutoDibbur}
          inlineCommentary={this.props.inlineCommentary && item.type === ROW_TYPES.SEGMENT && !this.props.isSheet ? this.props.inlineCommentary : null}
          noteSource={this.props.isSheet ? null : this.props.noteSource}
          noteOffset={this.props.noteSource && !this.props.isSheet ? noteOffset(this.props.data[item.data.sectionIndex], this.props.noteSource, item.data.rowIndex) : 0}
          inlineNotes={!!this.props.inlineNotes}
          onNotePress={this.props.onNotePress}
          commentaryNakdan={!!this.props.commentaryNakdan}
          reportCommentaryError={this.props.reportCommentaryError}
          // (a sheet's targum under its verse - the Chok's Onkelos - inside the verse's highlight, as the
          //  reader's commentary under a passage is: owner, 2026-12-04)
          renderBelow={this.props.isSheet && this.props.sheetInlineFor && item.type === ROW_TYPES.SEGMENT && (item.data.content.targum || item.data.related?.links) ?
            this.renderSheetInline : null}
        />
      </View>
    );
  };

  renderSheetInline = item => {
    // (Shnayim Mikra: the Onkelos of the pasuk, known without its links - learningSchedules/shnayimMikra.js)
    const own = item.data.content.targum;
    if (own) { return <InlineCommentary links={own} sourceKey={own[0].collectiveTitle} nakdan={false} asText inside />; }
    // (the source as the links name it: "Onkelos", or the book's own title "Onkelos Genesis" offline)
    // (the names the targum may have, in order: ["Onkelos"], or the Prophets' and Writings' targums)
    const wants = [].concat(this.props.sheetInlineFor(item.data.content) || []);
    const links = (item.data.related && item.data.related.links) || [];
    const keys = links.map(linkSourceKey);
    let key = null;
    for (const want of wants) {
      key = keys.find(k => k && (k === want || k.startsWith(`${want} `)));
      if (key) { break; }
    }
    // (the targum as the printed Chok sets it: under its verse, smaller, in the text's own colour,
    //  no line between them - owner, 2026-11-22)
    return key ? <InlineCommentary links={links} sourceKey={key} nakdan={false} asText inside /> : null;
  };

  renderSheetMedia = ({ item }) => {
    return (
      <SheetMedia
        theme={this.props.theme}
        url={item.data.content.url}
      />
    );
  };

  renderSectionHeader = ({ section, props }) => {
    if (!props) {
      props = this.props;
    }
    if (props.isSheet) { return null; }

    const isHeb = Sefaria.util.get_menu_language(props.interfaceLanguage, props.textLanguage) == "hebrew";
    // an extra book's sections are named by keys in English ("S1"): their Hebrew names instead
    const keyed = !isHeb && refHasSectionKeys(section.ref) && !!section.heRef;
    // (the chapter's name only on its first section: reader/sectionHeading.js)
    const prevRef = props.sectionArray && section.sectionIndex > 0 ? props.sectionArray[section.sectionIndex - 1] : null;
    const title = headingAfter(
      isHeb || keyed ? this.inlineSectionHeader(section.heRef) : this.inlineSectionHeader(section.ref),
      props.textToc || Sefaria.index(props.textTitle), props.textTitle, section.ref, prevRef, isHeb || keyed);
    const header = (
      <TextHeader
        title={title}
        isHebrew={isHeb || keyed}
        theme={props.theme}
        outerStyle={styles.sectionHeaderBorder}
      />
    );
    // (SoferBooks' own OCR editions: "Beta", and the way to correct them - reader/BetaNote.js)
    const beta = isBeta(props.textTitle);
    if (!beta && (!section.editionNotes || !section.editionNotes.length)) { return header; }
    return (
      <View>
        {header}
        {beta ? <BetaNote theme={props.theme} interfaceLanguage={props.interfaceLanguage}
          onReport={props.reportCommentaryError ? () => props.reportCommentaryError(section.ref, '') : null} /> : null}
        <EditionNote
          notes={section.editionNotes}
          interfaceLanguage={props.interfaceLanguage}
          chapters={sectionsAreChapters(props.textToc || Sefaria.index(props.textTitle))}
          theme={props.theme}
        />
      </View>
    );
  };

  renderAliyaMarker = ({ item }) => {
    if (this.props.isSheet && (item.type !== ROW_TYPES.ALIYA || !this.props.showAliyot)) { return null; }
    const isHeb = Sefaria.util.get_menu_language(this.props.interfaceLanguage, this.props.textLanguage) == "hebrew";
    return (
      <TextHeader
        title={isHeb ? item.data.he : item.data.en}
        isHebrew={isHeb}
        itemType={item.type}
        theme={this.props.theme}
        outerStyle={styles.aliyaHeader}
        withExtraTextStyle
      />
    );
  };

  renderListHeader = () => {
    if (this.props.isSheet) {
      return (
        <View>
          {this.renderSheetTitle()}
          {/* (a Chok day: no second line naming Chok again - owner, 2026-12-18: "theres too much in the chok on top. remove the second chok") */}
          {this.props.sheetMeta.days ? null : <Text style={[styles.sheetAuthor, this.props.theme.tertiaryText]}>{this.props.sheetMeta.ownerName}</Text>}
          {this.renderSheetDays()}
        </View>
      )
    }
    return null;
  }

  // The title; on a Chok day, the week before and after as small arrows beside it (owner, 2026-12-18: "have a way to
  // put next week and last week somewhere that it doesnt take a whole line, maybe buttons without the words")
  renderSheetTitle = () => {
    // (a Chok day: the bar above already says Chok LeYisrael - only the parsha and the day here)
    const text = this.props.sheetMeta.days ? String(this.props.sheetMeta.title || '').replace(/^[^·]*·\s*/, '') : this.props.sheetMeta.title;
    const title = <Text style={[styles.sheetTitle, this.props.theme.text, dayStyles.title]}><HebrewInEnglishText text={text} stylesHe={[styles.heInEn]} stylesEn={[]}/></Text>;
    const nav = (this.props.sheetMeta.days && this.props.openSheetDay && this.props.sheetMeta.nav) || null;
    if (!nav || (!nav.prev && !nav.next)) { return title; }
    const he = this.props.interfaceLanguage === 'hebrew';
    const arrow = (ref, glyph, label) => (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={!ref}
        hitSlop={10}
        onPress={() => this.props.openSheetDay(ref)}
        style={[dayStyles.arrow, this.props.theme.lighterGreyBorder, ref ? null : dayStyles.off]}
      >
        <Text style={[dayStyles.arrowText, this.props.theme.text]}>{glyph}</Text>
      </TouchableOpacity>
    );
    // (the week before on the right, as the days go right to left)
    return (
      <View style={dayStyles.titleRow}>
        {arrow(nav.next, '‹', he ? 'שבוע הבא' : 'Next week')}
        {title}
        {arrow(nav.prev, '›', he ? 'שבוע קודם' : 'Last week')}
      </View>
    );
  };

  // the week's days (Chok LeYisrael: the day page's sheetMeta.days), to open another; and today's, when this is not it
  renderSheetDays = () => {
    const days = this.props.sheetMeta && this.props.sheetMeta.days;
    if (!days || !days.length || !this.props.openSheetDay) { return null; }
    const nav = this.props.sheetMeta.nav || {};
    const he = this.props.interfaceLanguage === 'hebrew';
    return (
      <View style={dayStyles.row}>
        {days.map(d => this.renderDayButton(d.key, () => { if (!d.active) { this.props.openSheetDay(d.ref); } }, d.he, d.active))}
        {nav.today ? this.renderDayButton('today', () => this.props.openSheetDay(nav.today), he ? 'היום' : 'Today', false) : null}
      </View>
    );
  };

  renderDayButton = (key, onPress, label, active) => (
      <TouchableOpacity
        key={key}
        accessibilityRole="button"
        accessibilityState={{ selected: !!active }}
        onPress={onPress}
        style={[styles.choiceButton, styles.boxShadow, this.props.theme.mainTextPanel, this.props.theme.lighterGreyBorder, dayStyles.day, active ? styles.choiceButtonActive : null]}
      >
        <Text style={[dayStyles.label, this.props.theme.text, active ? dayStyles.activeLabel : null]}>{label}</Text>
      </TouchableOpacity>
  );

  renderListFooter = () => {
    if (this.props.isSheet) {
      // (Shnayim Mikra: the aliyah after this one, at the end of it)
      const following = this.props.openSheetDay && this.props.sheetMeta && this.props.sheetMeta.following;
      return following ? (
        <View style={[dayStyles.row, dayStyles.following]}>
          {this.renderDayButton('following', () => this.props.openSheetDay(following.ref), `${following.he} ›`, false)}
        </View>
      ) : null;
    }
    if (this.props.next) { return <LoadingView category={Sefaria.primaryCategoryForTitle(this.props.textTitle)}/>; }
    // the end of a day read as one unit (Chok LeYisrael): "Today's Chok LeYisrael - done"
    if (this.props.scheduleEnd) { return <ScheduleEndMarker schedule={this.props.scheduleEnd} />; }
    // the end of a sefer: "Finished Beitzah? Add it to My Learning" (tracker/SeferEnd.js)
    const sections = this.props.sectionArray || [];
    return <SeferEnd title={this.props.textTitle} sectionRef={sections[sections.length - 1]} />;
  };

  getItemLayout = (data, index) => {
    if (this.state.itemLayoutList) {
      if (index >= this.state.itemLayoutList.length) {
        let itemHeight = 100;
        //console.log("too big", index);
        return {length: itemHeight, offset: itemHeight * index, index};
      } else {
        const yo = this.state.itemLayoutList[index];
        if (!yo) {
          console.log("yo non existant", index, this.state.itemLayoutList);
        }
        return yo;
      }
    } else {
      const yo = this.backupItemLayoutList[index];
      if (!yo) {
        let itemHeight = 100;
        console.log("race condition");
        return {length: itemHeight, offset: itemHeight * index, index};
      }
      return yo;

    }
  }

  updateJumpInfoMap = (dataSource) => {
    let jumpInfoMap = new Map();
    let sectionItemMap = new Map();
    let currIndex = 0;
    for (let sIdx = 0; sIdx < dataSource.length; sIdx++) {
      let section = dataSource[sIdx];
      jumpInfoMap.set(section.ref, currIndex);
      currIndex++; //sections are counted in the index count
      for (let iIdx = 0; iIdx < section.data.length; iIdx++) {
        let segment = section.data[iIdx];
        jumpInfoMap.set(segment.ref, currIndex);
        sectionItemMap.set(segment.ref, { sectionIndex: sIdx, itemIndex: iIdx });
        currIndex++;
      }
      currIndex++;
    }
    this.sectionItemMap = sectionItemMap;
    return jumpInfoMap;
  }

  waitForScrollToLocation = (i, offset, animated, shouldJump=true) => {
    if (!this._isMounted) { return; }

    if (shouldJump) {
      this.sectionListRef._wrapperListRef._listRef.scrollToOffset({
        offset,
        animated,
      });
    }
    let viewableIndices;
    try {
      viewableIndices = this.sectionListRef._wrapperListRef._listRef._viewabilityTuples[0].viewabilityHelper._viewableIndices;
    } catch (e) {
      this.waitForScrollToLocationFail(i, offset, animated);
      return;
    }

    if (viewableIndices[0] === this.targetScrollIndex) {
      this.onScrollToLocation();
    } else {
      this.waitForScrollToLocationFail(i, offset, animated);
    }
  }

  waitForScrollToLocationFail = (i, offset, animated) => {
    if (i < 50) {
      const partialTimeout = i >= 10 && i % 10 === 0;
      setTimeout(()=>{this.waitForScrollToLocation(i+1, offset, animated, partialTimeout)}, 5);
    } else {
      // full timeout
      this.onScrollToLocation();
    }
  };

  onScrollToLocation = () => {
    this.onTopReaching = false;
    this.setState({itemLayoutList: null}, this._scheduleReanchor);
  }

  callOnEndReachedWhenContentIsShort = (itemLayoutList) => {
    const lastLayout = itemLayoutList[itemLayoutList.length-1];
    if (lastLayout.offset + lastLayout.length < ViewPort.height) {
      this.onEndReached();
    }
  };

  allHeightsMeasured = (componentsToMeasure, textToHeightMap) => {
    if (!this.measuringHeights) { return; } //sometimes allHeightsMeasured() gets called but we don't care
    let currOffset = 0;
    let itemLayoutList = [];
    let jumpInfoMap = new Map();
    let sectionItemMap = new Map();
    let currIndex = 0;
    for (let sIdx = 0; sIdx < this.state.nextDataSource.length; sIdx++) {
      let section = this.state.nextDataSource[sIdx];
      let currHeight = textToHeightMap.get(section.ref);
      itemLayoutList[currIndex] = {index: currIndex, length: currHeight, offset: currOffset};
      jumpInfoMap.set(section.ref, currIndex);
      currOffset += currHeight;
      currIndex++; //sections are counted in the index count
      for (let iIdx = 0; iIdx < section.data.length; iIdx++) {
        let segment = section.data[iIdx];
        let currHeight = textToHeightMap.get(segment.ref);
        itemLayoutList[currIndex] = {index: currIndex, length: currHeight, offset: currOffset};
        jumpInfoMap.set(segment.ref, currIndex);
        sectionItemMap.set(segment.ref, { sectionIndex: sIdx, itemIndex: iIdx });
        currOffset += currHeight;
        currIndex++;
      }
      itemLayoutList[currIndex] = {index: currIndex, length: 0, offset: currOffset};
      currIndex++;
    }
    this.sectionItemMap = sectionItemMap;
    this.callOnEndReachedWhenContentIsShort(itemLayoutList);
    this.backupItemLayoutList = itemLayoutList;
    this.measuringHeights = false;

    // dont update dataSource if its already been updated while measuring heights
    const nextState = {itemLayoutList, jumpInfoMap};
    if (!this.raceCondition) { nextState.dataSource = this.state.nextDataSource}
    this.raceCondition = false;
    this.setState(nextState,
      ()=>{
        const { jumping, animated, viewPosition, targetRef } = this.state.jumpState;
        if (jumping) {
          const targetIndex = jumpInfoMap.get(targetRef);
          if (targetIndex === undefined || targetIndex === null || targetIndex >= itemLayoutList.length) {
            console.log("FAILED to find targetIndex", targetRef, targetIndex, jumpInfoMap, this.state.itemLayoutList);
            this.onScrollToLocation();
          } else {
            // opening at a passage (not loading the previous section above the reader): keep it in place
            // (at the very place it was on screen, when reopening a tab or going back to a page)
            const inset = this._jumpInset(targetRef);
            this._anchor = this.onTopReaching ? null : createAnchor(targetRef, Date.now(), inset);
            this.targetScrollIndex = targetIndex-1;
            this.waitForScrollToLocation(0, Math.max(0, this.getItemLayout(null, targetIndex).offset - inset), animated);
          }
          this.setState({jumpState: { jumping: false }});
        }
      }
    );
  }

  onScrollToIndexFailed = ({ index, highestMeasuredFrameIndex, averageItemLength }) => {
    console.log("scroll to", index, "FAILED! highest is", highestMeasuredFrameIndex);
  }

  _getSectionListRef = (ref) => {
    this.sectionListRef = ref;
  }

  _getMacColumnRef = (ref) => {
    this._macColumnRef = ref;
  }

  _getTextHeightMeasurerRef = (ref) => {
    this.textHeightMeasurerRef = ref;
  }

  _keyExtractor = (item, index) => {
    return item.ref;
  }

  _onSegmentLayout = (ref, y) => {
    this.rowYHash[ref] = y;
    this._cellY[ref] = y.y;
    // a cell moved or changed size (measured for real, inline commentary arrived...): keep the passage put
    this._scheduleReanchor();
  }
  _onCellMount = ref => { if (ref) { this._mountedCells.add(ref); } };
  _onCellUnmount = ref => { this._mountedCells.delete(ref); delete this._cellY[ref]; };
  _renderCell = props => {
    const ref = props.item?.ref;
    const onLayoutOuter = useCallback(event => {
      const { height, width, y, x } = event.nativeEvent.layout;
      this._onSegmentLayout(ref, {y, height});
      props.onLayout(event);
    }, [props.onLayout, ref]);
    useEffect(() => {
      this._onCellMount(ref);
      return () => this._onCellUnmount(ref);
    }, [ref]);
    return (
      <View style={props.style} onLayout={onLayoutOuter}>
        { props.children }
      </View>
    );
  };

  _textErrorBoundaryAlert = () => {
    this.props.textUnavailableAlert(this.props.textTitle);
  };

  render() {
    if (isMac() && !this.props.isSheet) {
      const canHaveAliyot = Sefaria.canHaveAliyot(this.props.textTitle);
      const nodes = this.props.textToc?.alts?.Parasha?.nodes;
      const parashaDict = (canHaveAliyot && Array.isArray(nodes)) ? this._getParashaDict(nodes) : {};
      return (
        <View style={styles.textColumn}>
          <ErrorBoundary FallbackComponent={ErrorBoundaryFallbackComponent} onError={this._textErrorBoundaryAlert}>
            <MacTextColumn
              ref={this._getMacColumnRef}
              fontSize={this.props.fontSize}
              themeStr={this.props.themeStr}
              data={this.props.data}
              relatedBySectionRef={this.props.relatedBySectionRef}
              sectionArray={this.props.sectionArray}
              sectionHeArray={this.props.sectionHeArray}
              offsetRef={this.props.offsetRef}
              offsetPlace={this.props.offsetPlace}
              segmentRef={this.props.segmentRef}
              textTitle={this.props.textTitle}
              textReference={this.props.textReference}
              textFlow={this.props.textFlow}
              textLanguage={this.props.textLanguage}
              interfaceLanguage={this.props.interfaceLanguage}
              textListVisible={this.props.textListVisible}
              next={this.props.next}
              prev={this.props.prev}
              loadingTextTail={this.props.loadingTextTail}
              loadingTextHead={this.props.loadingTextHead}
              showAliyot={this.props.showAliyot}
              biLayout={this.props.biLayout}
              vowelToggleAvailable={this.props.vowelToggleAvailable}
              inlineCommentary={this.props.inlineCommentary}
              noteSource={this.props.noteSource}
              inlineNotes={!!this.props.inlineNotes}
              onNotePress={this.props.onNotePress}
              showToast={this.props.showToast}
              nakdan={!!this.props.nakdan}
              commentaryNakdan={!!this.props.commentaryNakdan}
              readingEditions={this.props.readingEditions}
              textToc={this.props.textToc}
              scheduleEnd={this.props.scheduleEnd}
              isCommentary={this.isCommentary()}
              parashaDict={parashaDict}
              inlineSectionHeader={this.inlineSectionHeader}
              updateData={this.props.updateData}
              updateTitle={this.props.updateTitle}
              textSegmentPressed={this.props.textSegmentPressed}
              handleOpenURL={this.props.handleOpenURL}
              textUnavailableAlert={this.props.textUnavailableAlert}
            />
          </ErrorBoundary>
        </View>
      );
    }
    return (
        <View style={styles.textColumn}>
          <ErrorBoundary FallbackComponent={ErrorBoundaryFallbackComponent} onError={this._textErrorBoundaryAlert}>
            <SectionList
              contentContainerStyle={{ paddingBottom: this.state.scrollViewHeight * SCROLL_PADDING_BOTTOM_FRACTION }}
              onLayout={this._onScrollViewLayout}
              style={styles.scrollViewPaddingInOrderToScroll}
              ref={this._getSectionListRef}
              sections={this.state.dataSource}
              renderItem={this.renderRow}
              renderSectionHeader={this.renderSectionHeader}
              ListHeaderComponent={this.renderListHeader}
              ListFooterComponent={this.renderListFooter}
              onEndReached={this.onEndReached}
              onEndReachedThreshold={1.0}
              windowSize={7}
              maxToRenderPerBatch={8}
              initialNumToRender={this._initialRows()}
              updateCellsBatchingPeriod={50}
              removeClippedSubviews={Platform.OS === 'android'}
              onScroll={this.handleScroll}
              onScrollBeginDrag={this._onScrollBeginDrag}
              onScrollEndDrag={this.handleScrollEnd}
              onMomentumScrollEnd={this.handleScrollEnd}
              onContentSizeChange={this._scheduleReanchor}
              extraData={`${this.props.fontSize}|${this.props.noteSource ? this.props.noteSource.id : ''}|${!!this.props.inlineNotes}|${this.props.inlineCommentary}|${!!this.props.nakdan}|${this.context && this.context.hebrewFont}|${this.context && this.context.commentaryFont}`}
              scrollEventThrottle={100}
              onViewableItemsChanged={this.onViewableItemsChanged}
              onScrollToIndexFailed={this.onScrollToIndexFailed}
              keyExtractor={this._keyExtractor}
              stickySectionHeadersEnabled={false}
              CellRendererComponent={this._renderCell}
              refreshControl={
                <RefreshControl
                  refreshing={this.props.loadingTextHead || this.onTopReaching}
                  onRefresh={this.onTopReached}
                  tintColor="#CCCCCC"
                  style={{ backgroundColor: 'transparent' }} />
              }/>
            { this.state.jumpState.jumping ?
              <TextHeightMeasurer
                ref={this._getTextHeightMeasurerRef}
                componentsToMeasure={this.state.componentsToMeasure}
                allHeightsMeasuredCallback={this.allHeightsMeasured}/> : null
            }
          </ErrorBoundary>
        </View>
    );
  }

}

class TextHeader extends React.PureComponent {
  static whyDidYouRender = true;
  static propTypes = {
    title:      PropTypes.string.isRequired,
    isHebrew:   PropTypes.bool.isRequired,
    theme:      PropTypes.object.isRequired,
    outerStyle: PropTypes.oneOfType([ViewPropTypes.style, PropTypes.array]),
    itemType:   PropTypes.oneOf(Object.values(ROW_TYPES)),
    withExtraTextStyle: PropTypes.bool,
  };
  constructor(props) {
    super(props);
    this.enAliyaStyle = [this.props.theme.quaternaryText, styles.enInt, styles.aliyaHeaderText];
    this.heAliyaStyle = [this.props.theme.quaternaryText, styles.heInt, styles.aliyaHeaderText];
  }

  render() {
    const { itemType, withExtraTextStyle, isHebrew } = this.props;
    const extraTextStyle = withExtraTextStyle ? (itemType === ROW_TYPES.ALIYA ? (isHebrew ? this.heAliyaStyle : this.enAliyaStyle) : (isHebrew ? styles.heInt : styles.enInt)) : null;
    return <View style={styles.sectionHeaderBox}>
            <View style={[styles.sectionHeader, this.props.theme.sectionHeader].concat(this.props.outerStyle)}>
              <Text style={[styles.sectionHeaderText, this.props.isHebrew ? styles.hebrewSectionHeaderText : null, this.props.theme.sectionHeaderText].concat(extraTextStyle)}>{this.props.title}</Text>
            </View>
          </View>;
  }
}

class SheetMedia extends React.PureComponent {
  state = {
    appState: AppState.currentState
  }

  componentDidMount() {
    this.appStateSubscription = AppState.addEventListener('change', this._handleAppStateChange);
  }

  componentWillUnmount() {
    this.appStateSubscription.remove();
  }

  _handleAppStateChange = (nextAppState) => {
    this.setState({appState: nextAppState});
  }

  onShouldStartLoadWithRequest = (navigator) => {
    if (navigator.url.indexOf('embed') !== -1) { return true; }
    this.webview.stopLoading(); //Some reference to your WebView to make it stop loading that URL
    return false;
  }

  _getWebViewRef = ref => { this.webview = ref; }

  makeMediaEmbedLink(mediaURL) {
    let mediaLink;
    if (mediaURL.match(/\.(jpeg|jpg|gif|png)$/i) != null) {
      mediaLink = (
        <Image
          style={{
            flex: 1,
            width: null,
            height: null,
            resizeMode: 'contain'
          }}
          source={{uri: mediaURL}}
        />
      );
    } else if (mediaURL.toLowerCase().indexOf('youtube') > 0) {
      mediaLink = (
        <WebView
          ref={this._getWebViewRef}
          scrollEnabled={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          style={{  }}
          source={{uri: mediaURL}}
          onShouldStartLoadWithRequest={this.onShouldStartLoadWithRequest} //for iOS
          onNavigationStateChange ={this.onShouldStartLoadWithRequest} //for Android
        />
      );
    } else if (mediaURL.toLowerCase().indexOf('vimeo') > 0) {
      mediaLink =  (
        <WebView
          originWhitelist={['*']}
          source={{ html: `<iframe width="320" height="230" scrolling="no" frameborder="no" src="${mediaURL}"></iframe>` }}
        />
      );
    } else if (mediaURL.toLowerCase().indexOf('soundcloud') > 0) {
      mediaLink =  (
        <WebView
          originWhitelist={['*']}
          source={{ html: `<iframe width="100%" height="166" scrolling="no" frameborder="no" src="${mediaURL}"></iframe>` }}
         />
      );
    } else if (mediaURL.match(/\.(mp3)$/i) != null) {
      mediaLink =  (
        <WebView
          originWhitelist={['*']}
          style={styles.sheetMediaWebView}
          source={{ html: `<div style="text-align:center;"><audio preload="auto" name="media" style="width:700px" controls><source src="${mediaURL}" type="audio/mpeg" />Your browser does not support the audio element.</audio></div>` }}
         />
      );
    } else {
      mediaLink = (<Text>{'Error loading media'}</Text>);
    }

    return mediaLink
  }

  getStyle(mediaUrl) {
    if (mediaUrl.match(/\.(mp3)$/i) != null) {
      return styles.sheetMediaMp3;
    } else {
      return styles.sheetMediaVideo;
     } 
  }

  render() {
    return (
      <View style={this.getStyle(this.props.url)}>
        {this.makeMediaEmbedLink(this.props.url)}
      </View>
    );
  }
}

module.exports = TextColumn;

const dayStyles = {
  row: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', marginHorizontal: 12, marginBottom: 14 },
  day: { margin: 4 },
  following: { marginTop: 18, marginBottom: 90 },
  more: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 6, marginHorizontal: 24, marginVertical: 8, paddingHorizontal: 14, paddingVertical: 10 },
  moreText: { fontFamily: 'FrankSofer', fontSize: 17, flexShrink: 1, textAlign: 'right', writingDirection: 'rtl' },
  moreMark: { fontSize: 22, lineHeight: 24, marginRight: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginHorizontal: 8 },
  title: { flexShrink: 1 },
  arrow: { borderWidth: 1, borderRadius: 18, width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginHorizontal: 6 },
  arrowText: { fontSize: 24, lineHeight: 28 },
  off: { opacity: 0.25 },
  label: { fontFamily: 'FrankSofer', fontSize: 16 },
  activeLabel: { color: '#FFFFFF' },
};
