import { useContext, useCallback } from 'react';
import {Platform} from "react-native";
import { GlobalStateContext, getTheme } from './StateManager';
import { CSS_CLASS_STYLES } from './Misc';
import styles from './Styles.js';
import { insideFont, RASHI_FONT, RASHI_SIZE } from './reader/rashiInside';

export function useHTMLViewStyles(bilingual, textType, fontSizeOverride = null, fontFamilyOverride = null) {
    // (fontSizeOverride: the commentary's own size, in the connections panel - commentaryFontScale)
    const { themeStr, fontSize: readerFontSize, biLayout, hebrewFont } = useContext(GlobalStateContext);
    const fontSize = fontSizeOverride || readerFontSize;
    const theme = getTheme(themeStr);
    const isStacked = biLayout === 'stacked';
    const activeHebFont = fontFamilyOverride || hebrewFont || CSS_CLASS_STYLES.hebrew.fontFamily;

    const getHTMLViewStyles = useCallback((bilingual, textType) => {
      const isHeb = textType === "hebrew";
      const lineHeightMultiplier = isHeb ? (Platform.OS === 'android' ? 1.333 : 1.25) : 1.15;
      const fontSizeMultiplier = isHeb ? (activeHebFont === 'MekorotRashi' ? 1.03 : 1) : 0.8;
      // Removed justification for iOS since RN 0.77 no longer justifies Hebrew text to the right. The decision was made that no justification is better than incorrect justification.
      const justifyStyle = {textAlign: (isStacked && Platform.OS === 'android') ? 'justify' : (isHeb ? 'right' : 'left'), direction: (isHeb && Platform.OS === 'android' && isStacked) ? 'rtl' : 'ltr', writingDirection: isHeb ? 'rtl' : 'ltr'};
      const lineHeight = fontSize * lineHeightMultiplier;
      const fontSizeScaled = fontSize * fontSizeMultiplier;
      const textStyle = [
        theme.text,
        justifyStyle,
        {
          lineHeight,
        },
      ];
      if (bilingual && textType == "english") {
        if (isStacked) {
          textStyle.push(styles.bilingualEnglishText);
        }
        textStyle.push(theme.bilingualEnglishText);
      }
      const tagsStyles = {
        small: {
          fontSize: fontSize * 0.8 * (textType === "hebrew" ? 1 : 0.8)
        },
        // (big letters shown big again - owner, 2026-11-22: the siddur's big letters "didn't carry
        //  over"; Sefaria's app had them at the text's size, as they were cut off at the line's top)
        big: {
          fontSize: fontSize * 1.2 * (textType === "hebrew" ? 1 : 0.8),
        },
        sup : {
          fontSize: fontSize * 0.6 * (textType === "hebrew" ? 1 : 0.8)
        },
        sub : {
          fontSize: fontSize * 0.6 * (textType === "hebrew" ? 1 : 0.8)
        },
        b: {
          fontWeight: 'bold'
        },
        strong: {
          fontWeight: 'bold'
        },
        // Hebrew has no italic: the reader's Hebrew fonts have no italic face, so Android drew <i>
        // in another font - larger than the text around it, its slant cut off at the right edge of
        // a line (QA round 16: the Rokeach on Shir HaShirim). It is drawn upright, in the text's font.
        i: {
          fontStyle: isHeb ? 'normal' : 'italic'
        },
        em: {
          fontStyle: isHeb ? 'normal' : 'italic'
        },
        u: {
          textDecorationLine: 'underline'
        }
      };

      // fontSize used to be in textStyle but apparently that overrides styles in tagsStyles so small tags wouldn't render with smaller fontSize
      const classesStyles = {
        hebrew: {
          ...CSS_CLASS_STYLES.hebrew,
          fontFamily: activeHebFont,
          fontSize: fontSizeScaled,
        },
        english: {
          ...CSS_CLASS_STYLES.english,
          fontSize: fontSizeScaled,
        },
        // (the Gemara with Rashi's words inside it: reader/rashiInside.js)
        rashiInside: { fontFamily: insideFont(activeHebFont) },
        rashiWords: { fontFamily: RASHI_FONT, fontSize: fontSizeScaled * RASHI_SIZE },
        'info-text': {
          ...CSS_CLASS_STYLES.infoText,
          ...(isHeb && {fontSize: fontSizeScaled * 0.9}),  // like the web's .info-text. not '90%': RenderHTML resolves % against a fixed root size, not the parent
        }
      }
    
      return {
        classesStyles,
        tagsStyles,
        // Android's selectable TextView switches from StaticLayout to DynamicLayout/Editor,
        // which breaks textAlign: 'justify', clips Hebrew end-of-line glyphs with custom fonts,
        // and allocates native Editor instances per segment (OOM on 32-bit tablets).
        // Android uses the Copy Text modal (CopyTextBox) for partial/multi-passage selection.
        textStyle: {style: textStyle, ...(Platform.OS !== 'android' ? { selectable: true } : {})},
      }
    }, [isStacked, bilingual, textType, fontSize, theme, activeHebFont]);
    return getHTMLViewStyles(bilingual, textType);
  };