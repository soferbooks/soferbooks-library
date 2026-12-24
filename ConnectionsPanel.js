'use strict';
import PropTypes from 'prop-types';
import React, {useState} from 'react';
import {
  View,
  ScrollView,
  Text,
  Image,
} from 'react-native';
import styles, { SCROLL_PADDING_BOTTOM_FRACTION, makeScrollViewLayoutHandler } from './Styles';
import { hasGemaraLabels, isShowingLabels, useGemaraLabels } from './reader/gemaraLabelsPrefs';
import strings from './LocalizedStrings';
import ConnectionsPanelHeader from './ConnectionsPanelHeader';
import TextList from './TextList';
import { LinkFilter } from './Filter';
import TranslationsBox from './TranslationsBox';
import AboutBox from './AboutBox';
import LexiconBox from './LexiconBox';
import { ShiurCard, MeasurementsBox } from './shiurim/ShiurCard';
import { measureForWord, parseMeasureQuery } from './shiurim/shiurim';
import {iconData} from "./IconData";
import {useGlobalState} from "./Hooks";


const {
  CategoryColorLine,
  LoadingView,
  LibraryNavButton,
  SefariaPressable,
} = require('./Misc.js');

class ConnectionsPanel extends React.PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      showAllRelated: false,
      // Height of the link-summary scroll view's own viewport, measured via onLayout.
      // Used to size the bottom padding relative to this panel rather than the window.
      scrollViewHeight: 0,
    };
    this._onScrollViewLayout = makeScrollViewLayoutHandler(this);
  }
  static whyDidYouRender = true;
  static propTypes = {
    textToc:              PropTypes.object,
    theme:                PropTypes.object.isRequired,
    themeStr:             PropTypes.oneOf(["white", "cream", "black"]).isRequired,
    interfaceLanguage:        PropTypes.oneOf(["english", "hebrew"]).isRequired,
    fontSize:             PropTypes.number.isRequired,
    openRef:              PropTypes.func.isRequired,
    // a source tapped: "Open here" / "Open in new tab" / "Show underneath" (TextList.js)
    openRefHere:          PropTypes.func,
    openRefInNewTab:      PropTypes.func,
    showInline:           PropTypes.func,
    canShowInline:        PropTypes.bool,
    inlineCommentary:     PropTypes.string,
    inlineKeyFor:         PropTypes.func,
    setConnectionsMode:   PropTypes.func.isRequired,
    openFilter:           PropTypes.func.isRequired,
    closeCat:             PropTypes.func.isRequired,
    updateLinkCat:        PropTypes.func.isRequired,
    updateVersionCat:     PropTypes.func.isRequired,
    loadLinkContent:      PropTypes.func.isRequired,
    loadVersionContent:   PropTypes.func.isRequired,
    linkSummary:          PropTypes.array,
    linkContents:         PropTypes.array,
    versionContents:      PropTypes.array,
    loading:              PropTypes.bool,
    relatedHasError:      PropTypes.bool,
    sectionRef:           PropTypes.string.isRequired,
    segmentRef:           PropTypes.string.isRequired,
    heSegmentRef:         PropTypes.string.isRequired,
    connectionsMode:      PropTypes.string,
    filterIndex:          PropTypes.number,
    recentFilters:        PropTypes.array.isRequired, /* of the form [{title,heTitle,refList}...] */
    versionRecentFilters: PropTypes.array.isRequired,
    versionFilterIndex:   PropTypes.number,
    currVersionObjects:   PropTypes.object.isRequired,
    versions:             PropTypes.array.isRequired,
    versionsApiError:     PropTypes.bool.isRequired,
    textLanguage:         PropTypes.oneOf(["english","hebrew","bilingual"]),
    onDragStart:          PropTypes.func.isRequired,
    onDragMove:           PropTypes.func.isRequired,
    onDragEnd:            PropTypes.func.isRequired,
    textTitle:            PropTypes.string.isRequired,
    categories:           PropTypes.array.isRequired,
    openUri:              PropTypes.func.isRequired,
    handleOpenURL:         PropTypes.func.isRequired,
    textListFlex:         PropTypes.number.isRequired,
    onStartShouldSetResponderCapture: PropTypes.func.isRequired,
    dictLookup:           PropTypes.string,
    copyCurrentSegment:   PropTypes.func,
    shareCurrentSegment:  PropTypes.func.isRequired,
    viewOnSite:           PropTypes.func.isRequired,
    reportError:          PropTypes.func.isRequired,
    reportMarkupError:    PropTypes.func,   // (absent: no markup can show - a sheet, or English only)
    loadRelated:          PropTypes.func.isRequired,
    translations:         PropTypes.object,
    measurements:         PropTypes.array,   // the measures in the passage (shiurim/shiurim.js findMeasures)
    openShiurim:          PropTypes.func,
  };

  reloadRelated = () => this.props.loadRelated(this.props.sectionRef);
  toggleShowAllRelated = () => this.setState((prevState) => ({showAllRelated: !prevState.showAllRelated}));

  render() {
    let recentFilters, filterIndex, listContents, loadContent, updateCat;
    const isMainMenu= this.props.connectionsMode === null;
    switch (this.props.connectionsMode) {
      case 'filter':
        recentFilters = this.props.recentFilters;
        filterIndex = this.props.filterIndex;
        listContents = this.props.linkContents;
        loadContent = this.props.loadLinkContent;
        updateCat    = this.props.updateLinkCat;
        break;
      case 'version open':
        recentFilters = this.props.versionRecentFilters;
        filterIndex = this.props.versionFilterIndex;
        listContents = this.props.versionContents;
        loadContent = this.props.loadVersionContent;
        updateCat    = this.props.updateVersionCat;
        break;
    }
    const connectionsPanelHeader = (
      <View
        onStartShouldSetResponder={this.props.onDragStart}
        onResponderMove={this.props.onDragMove}
        onResponderRelease={this.props.onDragEnd}
        onResponderTerminate={this.props.onDragEnd}
        onResponderTerminationRequest={() => false}>
        {/* the header is the divider: drag it to resize the panel. The grip makes that discoverable. */}
        <View pointerEvents="none" style={{position: 'absolute', top: 3, left: 0, right: 0, alignItems: 'center', zIndex: 1}}>
          <View style={[{width: 36, height: 4, borderRadius: 2, opacity: 0.6}, this.props.theme.lightGreyBackground]} />
        </View>
        <ConnectionsPanelHeader
          theme={this.props.theme}
          themeStr={this.props.themeStr}
          textLanguage={this.props.textLanguage}
          interfaceLanguage={this.props.interfaceLanguage}
          setConnectionsMode={this.props.setConnectionsMode}
          closeCat={this.props.closeCat}
          updateCat={updateCat}
          category={!recentFilters ? null : recentFilters[filterIndex].category}
          filterIndex={filterIndex}
          recentFilters={recentFilters}
          connectionsMode={this.props.connectionsMode} />
      </View>
    );
    switch (this.props.connectionsMode) {
      case 'filter': // fall-through
      case 'version open':
        return (
          <View style={[styles.mainTextPanel, styles.textColumn, this.props.theme.textListContentOuter, {maxWidth: null, flex: this.props.textListFlex}]}>
            {connectionsPanelHeader}
            <TextList
              theme={this.props.theme}
              themeStr={this.props.themeStr}
              fontSize={this.props.fontSize}
              textLanguage={this.props.textLanguage}
              interfaceLanguage={this.props.interfaceLanguage}
              segmentRef={this.props.segmentRef}
              openRef={this.props.openRef}
              openRefHere={this.props.openRefHere}
              openRefInNewTab={this.props.openRefInNewTab}
              showInline={this.props.canShowInline ? this.props.showInline : null}
              inlineCommentary={this.props.inlineCommentary}
              inlineKeyFor={this.props.inlineKeyFor}
              nakdan={!!this.props.commentaryNakdan}
              noteLabels={this.props.connectionsMode === 'filter' ? this.props.noteLabels : null}
              noteFocus={this.props.connectionsMode === 'filter' ? this.props.noteFocus : null}
              reportError={this.props.reportCommentaryError}
              connectionsMode={this.props.connectionsMode}
              loadContent={loadContent}
              recentFilters={recentFilters}
              filterIndex={filterIndex}
              listContents={listContents}
            />
          </View>
        );
      case 'measurements':
        return (
          <View style={[styles.mainTextPanel, styles.textColumn, this.props.theme.textListContentOuter, {maxWidth: null, flex: this.props.textListFlex}]}>
            {connectionsPanelHeader}
            <MeasurementsBox measurements={this.props.measurements} onOpenConverter={this.props.openShiurim} />
          </View>
        );
      case 'dictionary':
        const ref = (this.props.sheet && this.props.segmentRefOnSheet) ? this.props.segmentRefOnSheet : this.props.segmentRef;
        const categories = Sefaria.categoriesForTitle(Sefaria.textTitleForRef(ref));
        // a measure looked up in the dictionary (a word of the passage, or typed: "ד' אמות"): its size
        // by the poskim above the definitions (owner, 2026-12-04)
        const measureCard = words => {
          const measure = measureForWord(words, this.props.measurements) || parseMeasureQuery(words);
          return measure ? (
            <View style={{paddingTop: 10}}>
              <ShiurCard id={measure.id} amount={measure.amount} text={measure.text} onOpenConverter={this.props.openShiurim} testID="dictionary-shiur" />
            </View>
          ) : null;
        };
        return (
          <View style={[styles.mainTextPanel, styles.textColumn, this.props.theme.textListContentOuter, {maxWidth: null, flex: this.props.textListFlex}]}>
            {connectionsPanelHeader}
            <LexiconBox
              openRef={this.props.openRef}
              handleOpenURL={this.props.handleOpenURL}
              selectedWords={this.props.dictLookup}
              renderAbove={measureCard}
              oref={{ref, categories}}
            />
          </View>
        );
      case 'versions':
        return (
          <View style={[styles.mainTextPanel, styles.textColumn, this.props.theme.textListContentOuter, {maxWidth: null, flex: this.props.textListFlex}]}>
            {connectionsPanelHeader}
            <TranslationsBox
              currVersionObjects={this.props.currVersionObjects}
              segmentRef={this.props.segmentRef}
              openFilter={this.props.openFilter}
              openUri={this.props.openUri}
              openRef={this.props.openRef}
              translations={this.props.translations}
            />
          </View>
        );
      case 'about':
        return (
          <View style={[styles.mainTextPanel, styles.textColumn, this.props.theme.textListContentOuter, {maxWidth: null, flex: this.props.textListFlex}]}>
            {connectionsPanelHeader}
            <AboutBox
              sheet={this.props.sheet}
              textToc={this.props.textToc}
              currVersionObjects={this.props.currVersionObjects}
              openFilter={this.props.openFilter}
              openUri={this.props.openUri}
              segmentRef={this.props.segmentRef}
              versions={this.props.versions}
            />
          </View>
        );
      default:
        // either `null` or equal to a top-level category
        let content;
        if (this.props.loading) {
          content = (<LoadingView />);
        } else {
          // if you're in Modern Commentary, switch to Commentary
          let buttons;
          if (isMainMenu) {
            buttons = (<MainMenuButtons
                relatedHasError={this.props.relatedHasError}
                sheet={this.props.sheet}
                themeStr={this.props.themeStr}
                translations={this.props.translations}
                setConnectionsMode={this.props.setConnectionsMode}
                reloadRelated={this.reloadRelated}
                relatedData={this.props.relatedData}
                copyCurrentSegment={this.props.copyCurrentSegment}
                shareCurrentSegment={this.props.shareCurrentSegment}
                viewOnSite={this.props.viewOnSite}
                reportError={this.props.reportError}
                reportMarkupError={this.props.reportMarkupError}
                textTitle={this.props.textTitle}
                measurementsCount={(this.props.measurements || []).length}
                linkSummary={this.props.linkSummary}
                connectionsMode={this.props.connectionsMode}
                openFilter={this.props.openFilter}
            />);
          } else {
            let navButtonPropsList= getLibraryNavButtonPropsList(this.props.linkSummary, this.props.connectionsMode, this.props.openFilter, this.props.setConnectionsMode);
            buttons = navButtonPropsList.map(props => makeLibraryNavButton(props));
          }
          content = (
            <ScrollView
              style={styles.scrollViewPaddingInOrderToScroll}
              key={""+this.props.connectionsMode}
              onLayout={this._onScrollViewLayout}
              contentContainerStyle={[styles.textListSummaryScrollView, { paddingBottom: this.state.scrollViewHeight * SCROLL_PADDING_BOTTOM_FRACTION }]}>
                {buttons}
            </ScrollView>
          );
        }
        return (
          <View
            style={[
              styles.mainTextPanel,
              styles.textListSummary,
              this.props.theme.commentaryTextPanel,
              {flex: this.props.textListFlex}]}
            onStartShouldSetResponderCapture={this.props.onStartShouldSetResponderCapture}>
            {connectionsPanelHeader}
            {content}
          </View>);
    }
  }
}


const OTHER_COMMENTARY_CATS = ["Quoting Commentary", "Modern Commentary"];

const getLibraryNavButtonCatProps = (cat, connectionsMode, catFilterSelected, openFilter, setConnectionsMode, linkSummary = []) => {
  const isMainMenu = connectionsMode === null;
  const enText = (isMainMenu) ? cat.category : cat.category.toUpperCase();
  const heText = Sefaria.hebrewCategory(cat.category);
  // "Commentary" stands for the quoting and modern commentaries too: the main menu counts them
  // (totalCount) and the opened list shows them under it. Its header counted only its own items
  // ("Commentary (26)" opened to "COMMENTARY (15)" on Niddah 2a:1, QA 2026-11-11), so it now
  // counts, and its tap opens, every item listed under it.
  let refList = cat.refList, heRefList = cat.heRefList;
  if (cat.category === "Commentary") {
    for (const other of linkSummary) {
      if (OTHER_COMMENTARY_CATS.indexOf(other.category) !== -1) {
        refList = refList.concat(other.refList || []);
        heRefList = heRefList.concat(other.heRefList || []);
      }
    }
  }
  const filter = new LinkFilter(cat.category, heText, cat.category, heText, refList, heRefList, cat.category);
  const catColor = Sefaria.palette.categoryColor(cat.category);
  const count = cat.category === "Commentary" && cat.totalCount ? cat.totalCount : cat.count;
  const hasEn = cat.hasEn;
  const onPress = (catFilterSelected) ? () => openFilter(filter, "link") : () => setConnectionsMode(cat.category);
  const buttonStyle = {margin: 0, padding: 0};
  const key = cat.category;
  return {enText, heText, catColor, count, hasEn, onPress, buttonStyle, key, isMainMenu};
}

const getLibraryNavButtonBookProps = (book, cat, connectionsMode, catFilterSelected, openFilter) => {
  const enText = book.collectiveTitle ? book.collectiveTitle : book.title;
  const heText = book.heCollectiveTitle ? book.heCollectiveTitle : book.heTitle;
  const filter = new LinkFilter(book.title, book.heTitle, book.collectiveTitle, book.heCollectiveTitle, book.refList, book.heRefList, cat.category);
  const count = book.count;
  const hasEn = book.hasEn;
  const onPress = () => openFilter(filter, "link");
  const buttonStyle = {margin: 0, padding: 0};
  const key = `${book.title}|${cat.category}`;
  return {enText, heText, count, hasEn, onPress, buttonStyle, key};
}

const getLibraryNavButtonPropsList = (linkSummary, connectionsMode, openFilter, setConnectionsMode) => {
  connectionsMode = connectionsMode && connectionsMode.indexOf(" Commentary") !== -1 ? "Commentary" : connectionsMode;
  const isMainMenu = connectionsMode === null;
  let navButtonPropsList = [];
  if (!isMainMenu && !linkSummary.find(cat => cat.category === connectionsMode)) {
    linkSummary = linkSummary.concat([{category: connectionsMode, count: 0, refList: [], heRefList: [], books: []}]);
  }
  for (let i = 0; i < linkSummary.length; i++) {
    const cat = linkSummary[i];
    const catFilterSelected = (cat.category === connectionsMode || (connectionsMode === "Commentary" && cat.category.indexOf(" Commentary") !== -1));
    if (!catFilterSelected && (cat.category === "Quoting Commentary" || cat.category === "Modern Commentary")) {
      continue;   // skip these categories in the main link summary and only include them under Commentary
    }
    if (!isMainMenu && !catFilterSelected) {
      continue;
    }
    navButtonPropsList.push(getLibraryNavButtonCatProps(cat, connectionsMode, catFilterSelected, openFilter, setConnectionsMode, linkSummary));
    if (catFilterSelected) {
      //if true, means we have a category filter selected
      navButtonPropsList = navButtonPropsList.concat(cat.books.map((book) =>
        getLibraryNavButtonBookProps(book, cat, connectionsMode, catFilterSelected, openFilter)
      ));
   }
  }
  return navButtonPropsList;
}

const makeLibraryNavButton = (props) => {
  /**
   * Must pass `key` prop explicitly
   */
  const key = props.key;
  delete props.key;
  return (
      <LibraryNavButton
          key={key}
          {...props}
      />
  );
};

const MainMenuButtons = ({linkSummary,
                           connectionsMode,
                           openFilter,
                           relatedHasError,
                           sheet,
                           themeStr,
                           translations,
                           setConnectionsMode,
                           reloadRelated,
                           relatedData,
                           copyCurrentSegment,
                           shareCurrentSegment,
                           viewOnSite,
                           reportError,
                           reportMarkupError,
                           textTitle,
                           measurementsCount}) => {
  const [showAllRelated, setShowAllRelated] = useState(false);
  const toggleShowAllRelated = () => setShowAllRelated(!showAllRelated);
  let navButtonPropsList = getLibraryNavButtonPropsList(linkSummary, connectionsMode, openFilter, setConnectionsMode, showAllRelated);
  const collapsedTopLevelLimit = 3;
  const buttonsOverload = navButtonPropsList.length > collapsedTopLevelLimit;
  let string, icon;
  if (buttonsOverload && !showAllRelated) {
    navButtonPropsList = navButtonPropsList.slice(0, collapsedTopLevelLimit);
    string = 'common.more';
    icon = 'more';
  } else if (buttonsOverload) {
    string = 'common.less';
    icon = 'up'
  }
  const navButtons = navButtonPropsList.map(props => makeLibraryNavButton(props));
  if (buttonsOverload) {navButtons.push(<ToolsButton
        onPress={toggleShowAllRelated}
        text={strings.getString(string)}
        icon={iconData.get(icon, themeStr)}
        key='showMreLessButton'
    />)}
  return (<>
    <TopButtons
      relatedHasError={relatedHasError}
      sheet={sheet}
      themeStr={themeStr}
      versionsCount={translations.versions.length}
      setConnectionsMode={setConnectionsMode}
      reloadRelated={reloadRelated}
      measurementsCount={measurementsCount}
    />
    <ConnectionsPanelSection title={strings.connections.related_texts}>{navButtons}</ConnectionsPanelSection>
    <ToolsList
      themeStr={themeStr}
      sheet={sheet}
      copyCurrentSegment={copyCurrentSegment}
      shareCurrentSegment={shareCurrentSegment}
      viewOnSite={viewOnSite}
      reportError={reportError}
      reportMarkupError={reportMarkupError}
      textTitle={textTitle}
    />
  </>);
}
MainMenuButtons.propTypes = {
  linkSummary: PropTypes.array.isRequired,
  connectionsMode: PropTypes.string,
  openFilter: PropTypes.func.isRequired,
  relatedHasError: PropTypes.bool.isRequired,
  sheet: PropTypes.object,
  themeStr: PropTypes.string.isRequired,
  translations: PropTypes.object.isRequired,
  setConnectionsMode: PropTypes.func.isRequired,
  reloadRelated: PropTypes.func.isRequired,
  relatedData: PropTypes.object.isRequired,
  copyCurrentSegment: PropTypes.func,
  shareCurrentSegment: PropTypes.func.isRequired,
  viewOnSite: PropTypes.func.isRequired,
  reportError: PropTypes.func.isRequired,
}

const ToolsButton = ({ text, onPress, icon, count }) => {
  const { theme, themeStr, interfaceLanguage } = useGlobalState();
  const textStyle = interfaceLanguage === "english" ? styles.enInt : styles.heInt;
  const flexDir = interfaceLanguage === "english" ? null : styles.rtlRow;
  const hasIcon = !!icon;
  icon = icon || iconData.get('sheet', themeStr);  // default to arbitrary icon that will be invisible if icon wasn't passed
  const iconComp = (<View style={[styles.toolsButtonIcon, flexDir, hasIcon ? null : styles.readerNavSectionMoreInvisible]}><Image source={icon} style={styles.menuButton} resizeMode={'contain'}></Image></View>);
  const countComp = !!count || count === 0 ? <Text style={[styles.enInt, theme.secondaryText, styles.spacedText]}>{` (${count}) `}</Text> : null
  return (
    <SefariaPressable
      extraStyles={[styles.searchFilterCat, styles.toolsButton, flexDir, theme.bordered, {height: 36}]}
      onPress={onPress}
    >
      { iconComp }
      <Text style={[textStyle, styles.spacedText, styles.toolsButtonText, theme.tertiaryText]}>{text}</Text>
      { countComp }
    </SefariaPressable>
  );
};
ToolsButton.propTypes = {
  text:          PropTypes.string.isRequired,
  onPress:       PropTypes.func.isRequired,
  icon:          PropTypes.number,
  count:         PropTypes.number,
};

const ConnectionsPanelSection = ({ title, children }) => {
  const { theme, interfaceLanguage } = useGlobalState();
  return (
    <View style={styles.connectionPanelSection} >
      {!!title &&
        <View style={[styles.connectionPanelTitle, theme.lightGreyBorder]}>
          <Text style={[interfaceLanguage === "hebrew" ? styles.heInt : styles.enInt, theme.tertiaryText]}>
            {title}
          </Text>
        </View>
      }
      <View style={styles.connectionPanelSectionFirstButton}>
        {children}
      </View>
    </View>
  );
};
ConnectionsPanelSection.propTypes = {
  title: PropTypes.string,
  children: PropTypes.node.isRequired,
};

const TopButtons = ({relatedHasError, reloadRelated, themeStr, setConnectionsMode, sheet, versionsCount, measurementsCount}) => {
  return (
    <ConnectionsPanelSection>
      {relatedHasError && <ToolsButton
        text={strings.connections.resources_failed_to_load}
        onPress={reloadRelated}
      /> }
      <ToolsButton
        text={strings.versions.about_this_text}
        icon={iconData.get('info', themeStr)}
        onPress={()=> {setConnectionsMode("about"); }}
      />
      {sheet ? null : <ToolsButton
        text={strings.versions.translations}
        icon={iconData.get('translations', themeStr)}
        count={versionsCount}
        onPress={()=> {setConnectionsMode("versions"); }}
      /> }
      <ToolsButton
        text={strings.connections.dictionary}
        icon={iconData.get('search', themeStr)}
        onPress={()=> {setConnectionsMode("dictionary"); }}
      />
      {/* the measures written in this passage, in modern units by the poskim (owner, 2026-12-04) */}
      {measurementsCount ? <ToolsButton
        text={strings.shiurim.measurements}
        icon={iconData.get('hashtag', themeStr)}
        count={measurementsCount}
        onPress={()=> {setConnectionsMode("measurements"); }}
      /> : null}
    </ConnectionsPanelSection>
  )
};
TopButtons.propTypes = {
    themeStr:           PropTypes.string.isRequired,
    setConnectionsMode: PropTypes.func.isRequired,
    versionsCount:      PropTypes.number.isRequired,
    relatedHasError:    PropTypes.bool,
    reloadRelated:      PropTypes.func.isRequired,
    sheet:              PropTypes.object,
};

const ToolsList = ({themeStr, copyCurrentSegment, shareCurrentSegment, sheet, reportError, reportMarkupError, textTitle, viewOnSite}) => {
  // (the Gemara's labels, when the Aa menu has any on: owner, 2026-12-24)
  const canHaveMarkup = !sheet && !!reportMarkupError && hasGemaraLabels(textTitle);
  const markupShown = isShowingLabels(useGemaraLabels(canHaveMarkup));
  return (
      <ConnectionsPanelSection title={strings.connections.tools}>
        <ToolsButton
          text={strings.common.copy}
          icon={iconData.get('sheet', themeStr)}
          onPress={() => copyCurrentSegment && copyCurrentSegment()}
        />
        <ToolsButton
          text={strings.common.share}
          icon={iconData.get('share-full', themeStr)}
          onPress={() => shareCurrentSegment()}
        />
        {sheet ? null : <ToolsButton
          text={strings.connections.report_error}
          icon={iconData.get('bubble', themeStr)}
          onPress={reportError}
        />}
        {markupShown ? <ToolsButton
          text={strings.connections.report_markup_error}
          icon={iconData.get('bubble', themeStr)}
          onPress={reportMarkupError}
        /> : null}
        <ToolsButton
          text={strings.connections.view_on_site}
          icon={iconData.get('externalLink', themeStr)}
          onPress={viewOnSite}
        />
      </ConnectionsPanelSection>
  )
};
ToolsList.propTypes = {
  themeStr:           PropTypes.string.isRequired,
  copyCurrentSegment: PropTypes.func,
  shareCurrentSegment:PropTypes.func.isRequired,
  viewOnSite:         PropTypes.func.isRequired,
  reportError:        PropTypes.func.isRequired,
  reportMarkupError:  PropTypes.func,
  textTitle:          PropTypes.string,
  sheet:              PropTypes.object,
};

export { getLibraryNavButtonPropsList };
export default ConnectionsPanel;
