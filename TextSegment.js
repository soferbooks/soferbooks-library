'use strict';

import PropTypes from 'prop-types';

import React, { useState, useEffect, useCallback, useMemo, useRef, useContext } from 'react';
import {
  Platform,
  Share,
  Text,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import ActionSheet from 'react-native-action-sheet';
import { RenderHTML, useInternalRenderer } from 'react-native-render-html';
import ReaderAppContext from './context';
import Clipboard from "@react-native-clipboard/clipboard";
import ReactNativeHapticFeedback from "react-native-haptic-feedback";
import strings from './LocalizedStrings';
import { SYSTEM_FONTS } from './Misc';
import { NoteMark, isNoteMark } from './reader/NoteMark';
import { GemaraStep, GemaraSage, GemaraSource, labelOf } from './reader/gemaraLabelsView';
import { markAtPoint, marksOf } from './reader/markAtPoint';
import { useHTMLViewStyles } from './useHTMLViewStyles';
import { ImgRenderer } from './reader/htmlImages';
import { useGlobalState, useRenderersProps } from './Hooks';
import { getTheme } from './StateManager';

const useSource = (data) => {
  const [ source, setSource ] = useState({html: data});
  useEffect(() => {
    setSource({html: data});
    return () => {};
  }, [data]);
  return source;
};

// pass correct functions to TextSegment for sheet renderers. probably combine renderers and make it simpler
const TextSegment = React.memo(({
  segmentRef,
  segmentKey,
  data,
  textType,
  bilingual,
  setDictionaryLookup,
  showToast,
  handleOpenURL,
  onTextPress,
  shareCurrentSegment,
  getDisplayedText,
  setHighlightedWord,
  highlightedWordID,
  onNotePress,
}) => {
  const source = useSource(data);
  const renderersProps = useRenderersProps(handleOpenURL);
  const { width } = useWindowDimensions();
  const { fontSize, biLayout } = useGlobalState();
  const { textStyle, classesStyles, tagsStyles } = useHTMLViewStyles(bilingual, textType);
  const getTextWithUrl = useCallback((text, withUrl) => {
    return withUrl ? `${text}\n\n${Sefaria.refToFullUrl(segmentRef)}` : text;
  }, [segmentRef]);
  const shareText = useCallback((text) => {
    Share.share({
      message: getTextWithUrl(text, Platform.OS === 'android'),  // android for some reason doesn't share text with a url attached at the bottom
      title: segmentRef,
      url: Sefaria.refToFullUrl(segmentRef)
    })
  }, [segmentRef]);
  const copyToClipboard = useCallback((text) => {
    Clipboard.setString(text);
    showToast(strings.common.copied_to_clipboard);
  }, []);
  let menuItems = ['Copy', 'Define', 'Share'];
  if (textType === 'english') {
    menuItems.splice(1, 1);
  }

  const onLongPress = useCallback(() => {
    if (Platform.OS === 'ios') { return; /* no actionsheet for ios, this is handled by text selection */ }
    ActionSheet.showActionSheetWithOptions({
      options: [
        strings.common.copy,
        strings.common.share,
        strings.common.cancel,
      ],
      cancelButtonIndex: 2,
    },
    (buttonIndex) => {
      const section = parseInt(segmentKey.split(":")[0]);
      const segment = parseInt(segmentKey.split(":")[1]);
      if (buttonIndex === 0) { copyToClipboard(getDisplayedText(true, section, segment, segmentRef)); }
      else if (buttonIndex === 1) { shareCurrentSegment(section, segment, segmentRef); }
    })
  }, [segmentRef]);
  // (the open commentary's numbers in the passage: a tap on one, or a finger's breadth from it, goes to
  //  its note - reader/markAtPoint.js)
  const boxWidth = useRef(0);
  const lines = useRef(null);
  const marks = useMemo(() => (onNotePress ? marksOf(data) : []), [onNotePress, data]);
  const textProps = useMemo(() => (marks.length
    ? { ...textStyle, onTextLayout: e => { lines.current = e.nativeEvent.lines; } } : textStyle), [marks, textStyle]);
  const onPress = useCallback((e, onlyOpen) => {
    // (the touch's place in the text itself: the passage's place on the screen, measured, was off after a scroll)
    const { locationX: x, locationY: y } = (e && e.nativeEvent) || {};
    const at = marks.length && lines.current && !onlyOpen && Number.isFinite(x)
      ? markAtPoint(lines.current, { x, y }, { width: boxWidth.current, hebrew: textType === 'hebrew',
        justified: Platform.OS === 'android' && biLayout === 'stacked', count: marks.length }) : -1;
    if (at >= 0) { onNotePress(marks[at]); } else { onTextPress(onlyOpen); }
  }, [onTextPress, onNotePress, marks, textType, biLayout]);

  return (
    <TouchableOpacity
      onLayout={marks.length ? e => { boxWidth.current = e.nativeEvent.layout.width; } : undefined}
      onPress={onPress}
      delayPressIn={200}
    >
      <RenderHTML
        source={source}
        contentWidth={width}
        defaultTextProps={textProps}
        classesStyles={classesStyles}
        tagsStyles={tagsStyles}
        systemFonts={SYSTEM_FONTS}
        renderersProps={renderersProps}
        bypassAnonymousTPhrasingNodes={false}
        dangerouslyDisableWhitespaceCollapsing
        renderers={{span: ({ TDefaultRenderer, ...props }) => {
          const label = labelOf(props.tnode);
          if (label) {
            return label.step ? <GemaraStep code={label.step}><TDefaultRenderer {...props} /></GemaraStep>
              : (label.sage ? <GemaraSage tnode={props.tnode} code={label.sage} showToast={showToast} /> : <GemaraSource tnode={props.tnode} size={fontSize} />);
          }
          if (props.tnode.classes.indexOf('clickableWord') > -1) {
            return (
              <ClickableWord
                onPress={onPress}
                setDictionaryLookup={setDictionaryLookup}
                setHighlightedWord={setHighlightedWord}
                highlightedWordID={highlightedWordID}
                segmentRef={segmentRef}
                TDefaultRenderer={TDefaultRenderer}
                { ...props }
              />
            );
          }
          return (
            <TDefaultRenderer {...props} />
          );
        }, sup: ({ TDefaultRenderer, ...props }) => (isNoteMark(props.tnode)
          ? <NoteMark tnode={props.tnode} size={fontSize * (textType === 'hebrew' ? 1 : 0.8)} />
          : <TDefaultRenderer {...props} />), a: LinkRenderer, img: ImgRenderer}}
      />
    </TouchableOpacity>
  );
});
TextSegment.whyDidYouRender = {customName: 'TextSegment'};
TextSegment.propTypes = {
  segmentRef:         PropTypes.string.isRequired, /* this ref keys into TextColumn.rowRefs */
  segmentKey:         PropTypes.string,
  data:               PropTypes.string,
  textType:           PropTypes.oneOf(["english","hebrew"]),
  bilingual:          PropTypes.bool,
  onTextPress:        PropTypes.func.isRequired,
  showToast:          PropTypes.func.isRequired,
  onNotePress:        PropTypes.func,   // a commentary's number in the text tapped: ({note} | {ref})
};

/**
 * In-text link: tap follows it (renderersProps.a.onPress, as before); long-press opens it in a
 * new reader tab.
 */
const LinkRenderer = (props) => {
  const { Renderer, rendererProps } = useInternalRenderer('a', props);
  const { openURLInNewTab } = useContext(ReaderAppContext);
  const href = props.tnode?.attributes?.href;
  if (!openURLInNewTab || !href) {
    return <Renderer {...rendererProps} />;
  }
  const onLongPress = () => {
    ReactNativeHapticFeedback.trigger("impactMedium");
    openURLInNewTab(href);
  };
  return <Renderer {...rendererProps} textProps={{ ...(rendererProps.textProps || {}), onLongPress }} />;
};

const ClickableWord = ({ onPress, setDictionaryLookup, setHighlightedWord, highlightedWordID, segmentRef, TDefaultRenderer, ...props }) => {
  const { themeStr } = useGlobalState();
  const theme = getTheme(themeStr);
  const word = props.tnode.init.textNode.data;
  const wordID = `${props.tnode.__nodeIndex}|${word}`;  // not guaranteed to be unique but hopefully good enough. these components are recycled by flatlist (i believe) so can't use a random number here
  const isHighlighted = wordID === highlightedWordID;
  const onLongPress = useCallback(() => {
    onPress(null, true);  // open resources
    ReactNativeHapticFeedback.trigger("impactMedium");
    setHighlightedWord(wordID, segmentRef);
    setDictionaryLookup({ dictLookup: word });
  }, [segmentRef]);  // not sure if I need wordID here also. Doesn't seem so.
  return (
    <Text onPress={onPress} style={isHighlighted ? theme.wordHighlight : null} onLongPress={onLongPress}>
      <TDefaultRenderer {...props} />
    </Text>
  );
};

export default TextSegment;
