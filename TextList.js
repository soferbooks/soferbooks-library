import React, { useContext, useMemo } from 'react';
import PropTypes from 'prop-types';
import {
  View,
  FlatList,
  TouchableOpacity,
  Text,
  Platform,
  useWindowDimensions,
} from 'react-native';
import ActionSheet from 'react-native-action-sheet';
import Clipboard from '@react-native-clipboard/clipboard';

import {
  openActionSheet,
  openLinkActionSheet,
  SYSTEM_FONTS,
} from './Misc.js';
import { GlobalStateContext, getTheme, commentaryFontSize } from './StateManager';
import { boldDibbur, stripLeadingVerseMarker, isCommentaryBook, isCommentaryCategory, booksUsingOwnBold } from './reader/dibbur';
import { withQuotesBold } from './reader/quoteBold';
import { useQuotesBold, useQuoteBasesVersion } from './reader/quoteBoldPrefs';
import { commentaryTitles } from './extras/links';
import { isBeta } from './extras';
import BetaNote from './reader/BetaNote';
import { RenderHTML } from 'react-native-render-html';
import strings from './LocalizedStrings';
import styles, { SCROLL_PADDING_BOTTOM_FRACTION, makeScrollViewLayoutHandler } from './Styles.js';
import { useHTMLViewStyles } from './useHTMLViewStyles';
import isMac from './isMac';
import MacTextList from './reader/MacTextList';
import { useNakdan } from './reader/nakdan';
import { imageRenderers } from './reader/htmlImages';
import { withLabel } from './reader/noteMarks';
import { NoteMark, isNoteMark } from './reader/NoteMark';


/*
 * The placeholder rows shown while a link's text loads, when the fetch failed, and when the
 * source turned out to be empty.
 *
 * These are functions rather than constants on purpose. `strings.common.loading` resolves to
 * whatever language is active at the moment it is read, and the interface language can change
 * while the app is running (SettingsPage dispatches setInterfaceLanguage, which calls
 * strings.setLanguage). Read once at import time, all three would stay stuck in the language
 * the app happened to start in.
 */
const defaultLinkContent = () => ({en: strings.common.loading, he: "", sectionRef: ""});
const noContentLinkContent = () => ({en: strings.errors.no_content, he: "", sectionRef: ""});
const errorLinkContent = () => ({en: strings.errors.failed_to_load_text, he: "", sectionRef: ""});

/**
 * Which sources of the panel's list to ask for again after the list's contents changed: those that
 * just went back to "not loaded" (or all of a list emptied anew), of the ones on screen - or, before
 * the list has said what is on screen, of all of them. Positions that were already waiting are not
 * asked for twice.
 */
export const reloadPositions = (prevContents, contents, visiblePositions) => {
  if (!Array.isArray(contents) || !contents.length) { return []; }
  const prev = Array.isArray(prevContents) ? prevContents : [];
  const allEmptiedAnew = contents.every(c => c === null) && prev !== contents;
  const wantsLoad = pos => contents[pos] === null && (allEmptiedAnew || (prev[pos] != null));
  const candidates = (visiblePositions && visiblePositions.length) ? visiblePositions : contents.map((c, i) => i);
  return [...new Set(candidates)].filter(pos => pos >= 0 && pos < contents.length && wantsLoad(pos));
};

class TextList extends React.Component {
  static whyDidYouRender = true;
  static propTypes = {
    recentFilters:   PropTypes.array.isRequired,
    filterIndex:     PropTypes.number,
    listContents:    PropTypes.array,
    openRef:         PropTypes.func.isRequired,
    // a source tapped: "Open here" / "Open in new tab" / "Show underneath" (ConnectionsPanel.js)
    openRefHere:     PropTypes.func,
    openRefInNewTab: PropTypes.func,
    showInline:      PropTypes.func,
    inlineCommentary: PropTypes.string,
    inlineKeyFor:    PropTypes.func,
    loadContent:     PropTypes.func.isRequired,
    textLanguage:    PropTypes.oneOf(['english', 'bilingual', 'hebrew']).isRequired,
    themeStr:        PropTypes.string.isRequired,
    fontSize:        PropTypes.number.isRequired,
  };
  static contextType = GlobalStateContext;

  constructor(props) {
    super(props);
    const dataSource = this.generateDataSource(props);
    this._savedHistorySegments = new Set();
    this._visibleSegments = [];
    this.state = {
      dataSource,
      updateScrollPosKey: true,
      // Height of the list's own viewport, measured via onLayout. Used to size the
      // bottom padding relative to the ConnectionsPanel rather than the full window.
      scrollViewHeight: 0,
    };
    this._onScrollViewLayout = makeScrollViewLayoutHandler(this);
    this._focusSeen = props.noteFocus ? props.noteFocus.at : 0;
  }

  componentWillUnmount() { clearTimeout(this._focusTimer); }

  /* A number tapped in the text (reader/noteMarks.js): its note brought to the top of the list. The notes
     above it may still be loading, so it is brought there again as they come, for a few seconds - unless
     the reader scrolls. */
  _getList = ref => { this._list = ref; };
  _partTops = {};   // {ref: [where each of its notes begins in its item]}
  _onPartLayout = (ref, part, y) => { (this._partTops[ref] = this._partTops[ref] || [])[part] = y; };
  _goToNote = () => {
    clearTimeout(this._focusTimer);
    const focus = this._focus;
    if (!focus || Date.now() > focus.until) { this._focus = null; return; }
    const index = this.state.dataSource.findIndex(item => item.ref === focus.ref);
    if (index >= 0 && this._list) {
      // (several notes of one paragraph are one item: down to the one tapped)
      const y = (this._partTops[focus.ref] || [])[focus.part] || 0;
      this._list.scrollToIndex({ index, viewPosition: 0, viewOffset: -y, animated: false });
    }
    this._focusTimer = setTimeout(this._goToNote, 350);
  };
  _onScrollToIndexFailed = ({ index, averageItemLength }) => {
    if (this._list) { this._list.scrollToOffset({ offset: averageItemLength * index, animated: false }); }
  };
  _dropFocus = () => { this._focus = null; };


  componentDidUpdate(prevProps, prevState) {
    const focus = this.props.noteFocus;
    if (focus && focus.at !== this._focusSeen) {
      this._focusSeen = focus.at;
      this._focus = { ref: focus.ref, part: focus.part, until: Date.now() + 2500 };
      this._focusTimer = setTimeout(this._goToNote, 50);
    }
    if (this.props.segmentRef !== prevProps.segmentRef ||
        this.props.recentFilters !== prevProps.recentFilters ||
        this.props.connectionsMode !== prevProps.connectionsMode ||
        this.props.filterIndex !== prevProps.filterIndex ||
        this.props.listContents !== prevProps.listContents) {
      let updateScrollPosKey = this.state.updateScrollPosKey;
      if (this.props.segmentRef !== prevProps.segmentRef) {
        // changed segments
        updateScrollPosKey = !this.state.updateScrollPosKey;
        this._visibleSegments = [];
        this._savedHistorySegments = new Set();
      }
      this.setState({dataSource: this.generateDataSource(this.props), updateScrollPosKey});
    }
    if (this.props.filterIndex !== prevProps.filterIndex) {
      const curFilter = this.props.recentFilters[this.props.filterIndex]
      curFilter.refList.forEach((ref, i) => {
        this.props.loadContent(ref, i)
      })
    } else if (this.props.listContents !== prevProps.listContents &&
               this.props.segmentRef === prevProps.segmentRef) {
      // The same list emptied again (its links arrived once more, e.g. after Back brought the panel
      // back): the sources on screen do not change, so onViewableItemsChanged never asks for them
      // and they said "Loading..." for good. Ask for them here. (A new segment remounts the list.)
      const filter = this.props.recentFilters[this.props.filterIndex];
      const prevFilter = prevProps.recentFilters && prevProps.recentFilters[prevProps.filterIndex];
      const sameSources = !!filter && !!prevFilter && this.props.connectionsMode === prevProps.connectionsMode &&
        filter.refList.length === prevFilter.refList.length && filter.refList.every((r, i) => r === prevFilter.refList[i]);
      // (another list - a new filter - is new rows: the FlatList asks for those itself)
      if (!sameSources) { return; }
      for (const pos of reloadPositions(prevProps.listContents, this.props.listContents, this._visibleSegments.map(s => s.item.pos))) {
        if (filter && filter.refList[pos] !== undefined) {
          this.props.loadContent(filter.refList[pos], pos, filter.versionTitle, filter.versionLanguage);
        }
      }
    }
  }

  generateDataSource = (props) => {
    const filter = props.recentFilters[props.filterIndex];
    if (!filter) {
      return [];
    }
    const displayRef = filter.displayRef();
    // (the books in the list that bold their own dibburim: counted book by book - reader/dibbur.js)
    const titleOf = ref => (ref && Sefaria.textTitleForRef ? Sefaria.textTitleForRef(ref) : ref);
    const ownBoldBooks = booksUsingOwnBold(filter.refList.map((ref, i) => ({ ref, he: (props.listContents || [])[i]?.he })), titleOf);
    return filter.refList.map((ref, index) => {
      const key = filter.listKey(index);
      const hasExplicitBold = ownBoldBooks.has(titleOf(ref));
      const loading = props.listContents[index] === null;
      return {
        key,
        ref,
        heRef: filter.heRefList[index],
        //changeString: [ref, loading, props.fontSize, props.textLanguage].join("|"),
        versionTitle: filter.versionTitle,
        versionLanguage: filter.versionLanguage,
        pos: index,
        displayRef,
        noAutoDibbur: hasExplicitBold,
        category: filter.category,
        content: props.listContents[index],
      };
    });
  };

  renderItem = ({ item }) => {
    const loading = item.content == null;  // == b/c seems content is sometimes undefined
    const noContent = !loading && item.content.he.length === 0 && item.content.en.length === 0;
    const linkContentObj = loading ? defaultLinkContent() : (item.content.error ? errorLinkContent() : (noContent ? noContentLinkContent() : item.content));
    const visibleSeg = this._visibleSegments.find(seg => seg.item.ref === item.ref);
    if (!!visibleSeg && !loading) {
      visibleSeg.loaded = !loading;
      Sefaria.history.saveHistoryItem(this.getHistoryObject.bind(this, visibleSeg), true, this.onHistorySave);
    }
    return (
      <ListItem
        openRef={this.props.openRef}
        openRefHere={this.props.openRefHere}
        openRefInNewTab={this.props.openRefInNewTab}
        showInline={this.props.showInline}
        inlineCommentary={this.props.inlineCommentary}
        inlineKeyFor={this.props.inlineKeyFor}
        refStr={item.ref}
        heRefStr={item.heRef}
        category={item.category}
        versionTitle={item.versionTitle}
        versionLanguage={item.versionLanguage}
        linkContentObj={linkContentObj}
        loading={loading}
        displayRef={item.displayRef}
        noAutoDibbur={item.noAutoDibbur}
        anchorRef={this.props.segmentRef}
        nakdan={!!this.props.nakdan}
        reportError={this.props.reportError}
        noteLabel={this.props.noteLabels ? this.props.noteLabels[item.ref] : null}
        onPartLayout={this._onPartLayout}
      />
    );
  };

  onViewableItemsChanged = ({viewableItems, changed}) => {
    for (let vItem of viewableItems) {
      const { item } = vItem;
      if (item.content === null) {
        this.props.loadContent(item.ref, item.pos, item.versionTitle, item.versionLanguage);
      }
    }
    for (let cItem of changed) {
      const ind = this._visibleSegments.findIndex(i => cItem.item.ref === i.item.ref);
      if (!cItem.isViewable) {
        if (ind !== -1) { this._visibleSegments.splice(ind, 1); }
        continue;
      }
      const loaded = cItem.item.content !== null;
      let visibleSeg = this._visibleSegments[ind];
      if (!visibleSeg) {
        visibleSeg = { item: cItem.item, loaded };
        this._visibleSegments.push(visibleSeg);
      } else {
        visibleSeg.loaded = loaded;
      }
      if (loaded) {
        Sefaria.history.saveHistoryItem(this.getHistoryObject.bind(this, visibleSeg), true, this.onHistorySave);
      }
    }
  };

  getHistoryObject = visibleSeg => {
    const { item, loaded } = visibleSeg;
    const { readingHistory } = this.context;
    if (!readingHistory || !loaded) { return {}; }
    if (this._savedHistorySegments.has(item.ref)) { return {}; }
    if (!this._visibleSegments.find(seg => seg.item.ref === item.ref)) { return {}; }
    return {
      book: Sefaria.textTitleForRef(item.ref),
      ref: item.ref,
      he_ref: item.heRef,
      versions: { [item.versionLanguage]: item.versionTitle },
      language: this.props.textLanguage,
      secondary: true,
    };
  };

  onHistorySave = history_item => {
    this._savedHistorySegments.add(history_item.ref);
  };

  handleMacVisiblePositions = (positions) => {
    if (!Array.isArray(positions)) { return; }
    const posSet = new Set(positions);
    this._visibleSegments = this.state.dataSource
      .filter(item => posSet.has(item.pos))
      .map(item => {
        const visibleSeg = { item, loaded: item.content !== null };
        if (visibleSeg.loaded) {
          Sefaria.history.saveHistoryItem(this.getHistoryObject.bind(this, visibleSeg), true, this.onHistorySave);
        }
        return visibleSeg;
      });
  };

  render() {
    if (isMac()) {
      return (
        <MacTextList
          dataSource={this.state.dataSource}
          loadContent={this.props.loadContent}
          openRef={this.props.openRef}
          openRefHere={this.props.openRefHere}
          openRefInNewTab={this.props.openRefInNewTab}
          showInline={this.props.showInline}
          inlineCommentary={this.props.inlineCommentary}
          inlineKeyFor={this.props.inlineKeyFor}
          fontSize={this.props.fontSize}
          themeStr={this.props.themeStr}
          textLanguage={this.props.textLanguage}
          interfaceLanguage={this.props.interfaceLanguage}
          noteLabels={this.props.noteLabels}
          noteFocus={this.props.noteFocus}
          onVisiblePositions={this.handleMacVisiblePositions}
        />
      );
    }
    return (
      <FlatList
        key={this.state.updateScrollPosKey}
        ref={this._getList}
        onScrollToIndexFailed={this._onScrollToIndexFailed}
        onScrollBeginDrag={this._dropFocus}
        style={styles.scrollViewPaddingInOrderToScroll}
        data={this.state.dataSource}
        extraData={`${this.props.fontSize}|${this.props.themeStr}|${this.context && this.context.commentaryFontScale}|${this.context && this.context.hebrewFont}|${this.context && this.context.commentaryFont}|${this.props.inlineCommentary}|${!!this.props.nakdan}|${this.props.noteLabels ? JSON.stringify(this.props.noteLabels) : ''}`}
        renderItem={this.renderItem}
        contentContainerStyle={[{justifyContent: "center"}, { paddingBottom: this.state.scrollViewHeight * SCROLL_PADDING_BOTTOM_FRACTION }]}
        onLayout={this._onScrollViewLayout}
        onViewableItemsChanged={this.onViewableItemsChanged}
        ListEmptyComponent={
          <View style={styles.noLinks}>
            <EmptyListMessage />
          </View>
        }
      />
    );
  }
}

const EmptyListMessage = () => (
  <GlobalStateContext.Consumer>
    {({ themeStr }) => (
      <Text
        style={[styles.emptyLinksMessage, getTheme(themeStr).secondaryText]}
      >
        {strings.connections.no_connections_message}
      </Text>
    )}
  </GlobalStateContext.Consumer>
);


/** Is a source in the panel a commentary's comment (its dibbur hamaschil made bold: reader/dibbur.js)? */
export const isCommentaryItem = (category, refStr) => isCommentaryCategory(category)
  || isCommentaryBook(Sefaria.textTitleForRef(refStr), commentaryTitles());

const ListItem = ({
  openRef,
  openRefHere,
  openRefInNewTab,
  showInline,
  inlineCommentary,
  inlineKeyFor,
  refStr,
  heRefStr,
  versionTitle,
  category,
  versionLanguage,
  linkContentObj,
  loading,
  displayRef,
  noAutoDibbur,
  anchorRef,
  nakdan,
  reportError,
  noteLabel,
  onPartLayout,
}) => {
  const { themeStr, fontSize: readerFontSize, commentaryFontScale, interfaceLanguage, textLanguage, hebrewFont, commentaryFont } = useContext(GlobalStateContext);
  // (the commentary's own text size: the Aa menu's "Commentary Size")
  const fontSize = commentaryFontSize(readerFontSize, commentaryFontScale);
  const theme = getTheme(themeStr);
  const { width } = useWindowDimensions();
  const quotesBold = useQuotesBold();
  useQuoteBasesVersion();   // (a supercommentary's: drawn again when its commentary has come)
  const lco = linkContentObj;
  const lang = Sefaria.util.getTextLanguageWithContent(textLanguage,lco.en,lco.he);
  const bilingual = lang === 'bilingual';
  const isComm = isCommentaryItem(category, refStr);
  const hebFont = isComm ? commentaryFont : hebrewFont;
  const { classesStyles:enClasses, textStyle:enStyle, tagsStyles:enTags } = useHTMLViewStyles(bilingual, 'english', fontSize);
  const { classesStyles:heClasses, textStyle:heStyle, tagsStyles:heTags } = useHTMLViewStyles(bilingual, 'hebrew', fontSize, hebFont);

  const versions = (versionLanguage) ? {[versionLanguage]: versionTitle} : null;
  // a translation (the versions list) is opened as before; a connection offers three ways to read it + copy
  const asLink = !versions && !!openRefHere;
  // (the source's text as shown: copied, or sent with a report of an error in it)
  const itemPlainText = () => {
    const hePlain = Sefaria.util.htmlToTextCanonical(typeof lco.he === 'string' ? lco.he : '') || '';
    const enPlain = Sefaria.util.htmlToTextCanonical(typeof lco.en === 'string' ? lco.en : '') || '';
    const parts = [];
    if ((lang === 'hebrew' || lang === 'bilingual') && hePlain) { parts.push(hePlain); }
    if ((lang === 'english' || lang === 'bilingual') && enPlain) { parts.push(enPlain); }
    return parts.join('\n');
  };
  const copyItemText = !loading ? () => Clipboard.setString(itemPlainText()) : null;
  const onPress = !loading && lco.readMore ? lco.readMore : asLink ? () => openLinkActionSheet({
    refStr, heRefStr, interfaceLanguage,
    openHere: () => openRefHere(refStr),
    openInNewTab: openRefInNewTab ? () => openRefInNewTab(refStr) : null,
    showUnderneath: showInline ? () => showInline(refStr) : null,
    shownUnderneath: !!showInline && !!inlineCommentary && !!inlineKeyFor && inlineKeyFor(refStr) === inlineCommentary,
    copyText: copyItemText,
    reportError: reportError && !loading ? () => reportError(refStr, itemPlainText()) : null,
  }) : () => openActionSheet(refStr, versions, openRef, interfaceLanguage, heRefStr, category);
  // (a long press: straight to a new tab, what a tap did before)
  const onLongPress = asLink && openRefInNewTab ? () => openRefInNewTab(refStr) : undefined;
  let textViews = [];
  // a commentary's comment: its dibbur hamaschil in bold, as SoferBooks prints it (reader/dibbur.js)
  let heHtml = lco.he;
  if (!loading && isCommentaryItem(category, refStr)) {
    const cleaned = stripLeadingVerseMarker(lco.he);
    heHtml = noAutoDibbur ? cleaned : boldDibbur(cleaned);
    // (and the words it quotes from the passage: Settings' "Words quoted from the text", plain until
    //  turned on - reader/quoteBold.js, worked out now from the text the reader has; after the dibbur,
    //  which is then left as it is)
    if (quotesBold && anchorRef) { heHtml = withQuotesBold(heHtml, anchorRef, refStr, lco.he); }
  }
  // (the Aa menu's "Commentary Vowels (Dicta)": nikud by computer for a source without its own)
  const vowelledHe = useNakdan(typeof heHtml === 'string' ? heHtml : '', !!nakdan && !loading);
  // (its number, as in the text: reader/noteMarks.js. Several notes of one paragraph, each with its own;
  //  with nikud added, or a long one cut short, the first and last before them all)
  const parts = !vowelledHe && lco.heParts && String(lco.he).length <= 3500 ? lco.heParts : null;
  const numberedHe = withLabel(vowelledHe || heHtml, noteLabel, parts);
  const he = Sefaria.util.getDisplayableHTML(numberedHe, "hebrew");
  const en = Sefaria.util.getDisplayableHTML(lang === 'english' ? withLabel(lco.en, noteLabel) : lco.en, "english");
  const lineHeightMultiplierHe = Platform.OS === 'android' ? 1.3 : 1.2;
  const smallEnSheet = {
    small: {
      fontSize: fontSize * 0.8 * 0.8
    }
  };
  const smallHeSheet = {
    small: {
      fontSize: fontSize * 0.8
    }
  };

  const noteRenderers = useMemo(() => ({ ...imageRenderers, span: ({ TDefaultRenderer, ...props }) => (isNoteMark(props.tnode)
    ? <NoteMark tnode={props.tnode} size={fontSize} /> : <TDefaultRenderer {...props} />),
  div: ({ TDefaultRenderer, ...props }) => {
    const part = props.tnode.attributes && props.tnode.attributes['data-part'];
    return part === undefined || !onPartLayout ? <TDefaultRenderer {...props} /> : (
      <View onLayout={e => onPartLayout(refStr, Number(part), e.nativeEvent.layout.y)}>
        <TDefaultRenderer {...props} />
      </View>
    );
  } }), [fontSize, refStr, onPartLayout]);

  const hebrewElem = (
    <RenderHTML
      key={"he"}
      source={{html: he}}
      contentWidth={width}
      defaultTextProps={heStyle}
      classesStyles={heClasses}
      tagsStyles={heTags}
      systemFonts={SYSTEM_FONTS}
      bypassAnonymousTPhrasingNodes={false}
      renderers={noteRenderers}
    />
  );
  const englishElem = (
    <RenderHTML
      key={"en"}
      source={{html: en}}
      contentWidth={width}
      defaultTextProps={enStyle}
      classesStyles={enClasses}
      tagsStyles={enTags}
      systemFonts={SYSTEM_FONTS}
      bypassAnonymousTPhrasingNodes={false}
      renderers={noteRenderers}
    />
  );

  if (lang == "bilingual") {
    textViews = [hebrewElem, englishElem];
  } else if (lang == "hebrew") {
    textViews = [hebrewElem];
  } else if (lang == "english") {
    textViews = [englishElem];
  }
  const isHeb = Sefaria.util.get_menu_language(interfaceLanguage, textLanguage) == "hebrew";
  const refTitleStyle = isHeb ? styles.he : styles.en;
  const tempRefStr = isHeb ? heRefStr : refStr;
  // (SoferBooks' own OCR editions: reader/BetaNote.js)
  const beta = !loading && isBeta(Sefaria.textTitleForRef(refStr));
  return (
    <TouchableOpacity style={[styles.textListItem, theme.searchTextResult]} onPress={onPress} onLongPress={onLongPress} delayPressIn={200}>
      {displayRef ? null : <Text style={[refTitleStyle, styles.textListCitation, theme.textListCitation]}>{tempRefStr}</Text>}
      {textViews}
      {beta ? <BetaNote short theme={theme} interfaceLanguage={interfaceLanguage} style={isHeb ? { alignSelf: 'flex-end' } : null}
        onReport={reportError ? () => reportError(refStr, itemPlainText()) : null} /> : null}
    </TouchableOpacity>
  );
}
ListItem.propTypes = {
  openRef:           PropTypes.func.isRequired,
  openRefHere:       PropTypes.func,
  openRefInNewTab:   PropTypes.func,
  anchorRef:         PropTypes.string,   // the passage the comment is on: its quotes made bold (reader/quoteBold.js)
  showInline:        PropTypes.func,
  inlineCommentary:  PropTypes.string,
  inlineKeyFor:      PropTypes.func,
  refStr:            PropTypes.string,
  heRefStr:          PropTypes.string,
  versionTitle:      PropTypes.string,
  category:          PropTypes.string,
  versionLanguage:   PropTypes.oneOf(["en", "he"]),
  linkContentObj:    PropTypes.object, /* of the form {en,he} */
  loading:           PropTypes.bool,
  displayRef:        PropTypes.bool,
  noteLabel:         PropTypes.oneOfType([PropTypes.string, PropTypes.array]),   // its number in the text
  onPartLayout:      PropTypes.func,
};

export default TextList;
