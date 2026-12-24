'use strict';

import PropTypes from 'prop-types';

import React from 'react';
import {
  Text,
  TouchableOpacity,
  View,
  Image,
  Animated,
  ScrollView,
} from 'react-native';
import styles from './Styles.js';
import strings from './LocalizedStrings';
import { VOCALIZATION } from './VocalizationEnum';
import {iconData} from "./IconData";
import PrintCopyLink from './PrintCopyLink';
import { GemaraLabelsMenu } from './reader/gemaraLabelsView';

const menuIconNames = ['a_aleph', 'a_icon', 'a_icon_small', 'aleph', 'breaks', 'continuous', 'stacked', 'sidebyside', 'sidebysiderev']

class ReaderDisplayOptionsMenu extends React.Component {
  static whyDidYouRender = true;
  static propTypes = {
    theme:                           PropTypes.object,
    textFlow:                        PropTypes.oneOf(['segmented', 'continuous']),
    canHaveAliyot:                   PropTypes.bool.isRequired,
    canBeContinuous:                 PropTypes.bool.isRequired,
    vowelToggleAvailable:            PropTypes.oneOf([VOCALIZATION.TAAMIM_AND_NIKKUD, VOCALIZATION.NIKKUD, VOCALIZATION.NONE]),
    interfaceLanguage:               PropTypes.oneOf(['hebrew', 'english']).isRequired,
    textLanguage:                    PropTypes.oneOf(['hebrew', 'english', 'bilingual']),
    themeStr:                        PropTypes.oneOf(['white', 'cream', 'black']),
    showAliyot:                      PropTypes.bool.isRequired,
    setTextFlow:                     PropTypes.func,
    setTextLanguage:                 PropTypes.func,
    setAliyot:                       PropTypes.func,
    incrementFont:                   PropTypes.func,
    // the commentary's own text size (the connections panel, "Under each passage")
    incrementCommentaryFont:         PropTypes.func,
    hebrewFont:                      PropTypes.string,
    setHebrewFont:                   PropTypes.func,
    commentaryFont:                  PropTypes.string,
    setCommentaryFont:               PropTypes.func,
    setTheme:                        PropTypes.func,
    // "Under each passage": commentaries/targumim available for this sefer ([{key, en, he}])
    inlineSources:                   PropTypes.array,
    // ...or one kind of connection, each text under its line ([{key: "@Tanakh", en, he}])
    inlineConnections:               PropTypes.array,
    inlineCommentary:                PropTypes.string,
    setInlineCommentary:             PropTypes.func,
    // nikud by computer (Dicta) for this sefer's texts without nikud (reader/nakdanPrefs.js)
    nakdanAvailable:                 PropTypes.bool,
    commentaryNakdanAvailable:       PropTypes.bool,
    commentaryNakdan:                PropTypes.bool,
    setCommentaryNakdan:             PropTypes.func,
    nakdan:                          PropTypes.bool,
    setNakdan:                       PropTypes.func,
    splitViewAvailable:              PropTypes.bool,
    splitView:                       PropTypes.bool,
    setSplitView:                    PropTypes.func,
    topOffset:                       PropTypes.number,
    // the book being read: "Order a printed copy" when Sofer sells it (PrintCopyLink.js)
    bookTitle:                       PropTypes.string,
    bookHeTitle:                     PropTypes.string,
    bookRef:                         PropTypes.string,
  };
  constructor(props) {
    super(props);
    this._position = new Animated.Value(0);
  }

  show = () => {
    Animated.timing(this._position, {
      toValue: 1,
      duration: 250,
      useNativeDriver: false,
    }).start();
  };

  hide = (cb) => {
    Animated.timing(this._position, {
      toValue: 0,
      duration: 250,
      useNativeDriver: false,
    }).start(cb);
  };

  renderInlineChoices(choices, isHeb, langStyle) {
    return (
        <View style={{paddingHorizontal: 10, paddingTop: 6, flexDirection: isHeb ? 'row-reverse' : 'row', flexWrap: 'wrap', justifyContent: 'center'}}>
          {choices.map(src => {
            const selected = (this.props.inlineCommentary || null) === src.key;
            return (
              <TouchableOpacity
                key={src.key || '|none'}
                onPress={() => this.props.setInlineCommentary(src.key)}
                accessibilityRole="button"
                accessibilityState={{selected}}
                style={[styles.readerDisplayOptionsMenuItem, this.props.theme.readerDisplayOptionsMenuItem,
                        {flex: 0, height: undefined, minHeight: 40, maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 4, marginHorizontal: 3, marginVertical: 3, borderRadius: 5},
                        selected ? this.props.theme.readerDisplayOptionsMenuItemSelected : null]}>
                <Text numberOfLines={2} style={[isHeb ? styles.he : langStyle, {fontSize: isHeb ? 18 : 14, flexShrink: 1, textAlign: 'center'}, this.props.theme.secondaryText]}>{isHeb ? src.he : src.en}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
    );
  }

  renderInlineSources() {
    // "Under each passage": show a commentary/targum under every segment like a translation, or
    // (as the owner's extension offers) one kind of connection, each text under its line
    const sources = this.props.inlineSources || [];
    const connections = this.props.inlineConnections || [];
    if ((!sources.length && !connections.length) || !this.props.setInlineCommentary) { return null; }
    const isHeb = this.props.interfaceLanguage === "hebrew";
    const langStyle = isHeb ? styles.heInt : styles.enInt;
    const none = {key: null, en: strings.reader.inline_none, he: strings.reader.inline_none};
    const groupLabel = label => (
      <Text style={[langStyle, {textAlign: "center", fontSize: 12, marginTop: 6}, this.props.theme.tertiaryText]}>{label}</Text>
    );
    return (
      <View style={{marginTop: 4, marginBottom: 8}}>
        <Text style={[langStyle, {textAlign: "center"}, this.props.theme.secondaryText]}>{strings.reader.under_each_passage}</Text>
        {/* wraps onto more lines (a horizontal strip cut long names such as "Targum Jonathan on Genesis" off at the edge) */}
        {connections.length && sources.length ? groupLabel(strings.reader.inline_commentaries) : null}
        {this.renderInlineChoices([none, ...sources], isHeb, langStyle)}
        {connections.length ? groupLabel(strings.reader.inline_connections) : null}
        {connections.length ? this.renderInlineChoices(connections, isHeb, langStyle) : null}
      </View>
    );
  }

  render() {
    const icons = menuIconNames.reduce((accum, iconName) => {
      accum[iconName] = iconData.get(iconName, this.props.themeStr);
      return accum;
    }, {});
    const options = [
      {
        label: strings.reader.language,
        onPress: this.props.setTextLanguage,
        buttons: ["english","bilingual","hebrew"],
        icons: [icons.a_icon, icons.a_aleph, icons.aleph],
        names: [strings.languages.english, strings.settings.bilingual, strings.languages.hebrew],
        currVal: this.props.textLanguage,
        parametrized: true
      },
      {
        condition: this.props.canBeContinuous,
        label: strings.reader.layout,
        onPress: this.props.setTextFlow,
        buttons: ["segmented","continuous"],
        icons: [icons.breaks, icons.continuous],
        names: [strings.a11y.layout_segmented, strings.a11y.layout_continuous],
        currVal: this.props.textFlow,
        parametrized: true
      },
      {
        condition: this.props.textLanguage === 'bilingual',
        label: strings.reader.bilingual_layout,
        onPress: this.props.setBiLayout,
        buttons: ["stacked", "sidebyside", "sidebysiderev"],
        icons: [icons.stacked, icons.sidebyside, icons.sidebysiderev],
        names: [strings.a11y.layout_stacked, strings.a11y.layout_side_by_side, strings.a11y.layout_side_by_side_reversed],
        currVal: this.props.biLayout,
        parametrized: true,
        iconLength: 19,
      },
      {
        label: strings.reader.color,
        onPress: this.props.setTheme,
        buttons:["white", "cream", "black"],
        colors:["#ffffff", "#FBF4E4", "#444444"],   // (the cream theme's one background: ThemeCream.js)
        names: [strings.a11y.theme_light, strings.a11y.theme_cream, strings.a11y.theme_dark],
        currVal: this.props.themeStr,
        parametrized: true
      },
      {
        condition: this.props.canHaveAliyot,
        label: strings.reader.aliyot,
        onPress: this.props.setAliyot,
        buttons:[true, false],
        text: [strings.common.on, strings.common.off],
        currVal: this.props.showAliyot,
        parametrized: true,
      },
      {
        label: strings.reader.font_size,
        onPress: this.props.incrementFont,
        buttons:["smaller","larger"],
        icons: [icons.a_icon_small, icons.a_icon],
        names: [strings.a11y.font_smaller, strings.a11y.font_larger],
        currVal: null,
        parametrized: true
      },
      {
        // (Mordy, 2026-11-11: the commentary's size apart from the text's)
        condition: !!this.props.incrementCommentaryFont,
        label: strings.reader.commentary_font_size,
        onPress: this.props.incrementCommentaryFont,
        buttons:["smaller","larger"],
        icons: [icons.a_icon_small, icons.a_icon],
        names: [strings.a11y.font_smaller, strings.a11y.font_larger],
        currVal: null,
        parametrized: true
      },
      {
        condition: !!this.props.setHebrewFont,
        label: strings.reader.font,
        onPress: this.props.setHebrewFont,
        buttons: ["FrankSofer", "VilnaSofer", "Hadassah"],
        text: [strings.reader.font_frank_sofer, strings.reader.font_vilna_sofer, strings.reader.font_hadassah],
        textStyle: [{fontSize: 13, textAlign: 'center'}],
        currVal: this.props.hebrewFont || "FrankSofer",
        parametrized: true,
        fullRow: true,
      },
      {
        condition: !!this.props.setCommentaryFont,
        label: strings.reader.commentary_font,
        onPress: this.props.setCommentaryFont,
        buttons: ["FrankSofer", "MekorotRashi", "VilnaSofer", "Hadassah"],
        text: [strings.reader.font_frank_sofer, strings.reader.font_rashi, strings.reader.font_vilna_sofer, strings.reader.font_hadassah],
        textStyle: [{fontSize: 13, textAlign: 'center'}],
        currVal: this.props.commentaryFont || "FrankSofer",
        parametrized: true,
        fullRow: true,
      },
      {
        condition: this.props.vowelToggleAvailable < VOCALIZATION.NONE,
        label: this.props.vowelToggleAvailable === VOCALIZATION.TAAMIM_AND_NIKKUD ? strings.reader.vocalization : strings.reader.vowels,
        onPress: this.props.setVocalization,
        buttons:[VOCALIZATION.TAAMIM_AND_NIKKUD, VOCALIZATION.NIKKUD, VOCALIZATION.NONE].slice(this.props.vowelToggleAvailable),
        text: ["אָ֑", "אָ", "א"].slice(this.props.vowelToggleAvailable),
        names: [strings.a11y.vocalization_all, strings.a11y.vocalization_vowels, strings.a11y.vocalization_none].slice(this.props.vowelToggleAvailable),
        textStyle: [styles.he, {fontSize: 26}],
        currVal: Math.max(this.props.vocalization, this.props.vowelToggleAvailable),
        parametrized: true,
      },
      {
        // nikud by computer (Dicta), this sefer's own switch, as in the owner's extension: the text's
        // where it has none of its own
        condition: !!this.props.nakdanAvailable && !!this.props.setNakdan,
        label: strings.reader.nakdan_vowels,
        onPress: this.props.setNakdan,
        buttons: [true, false],
        text: [strings.common.on, strings.common.off],
        currVal: !!this.props.nakdan,
        parametrized: true,
      },
      {
        // ... and the commentary's under each passage, a switch of its own (owner, 2026-11-22)
        condition: !!this.props.commentaryNakdanAvailable && !!this.props.setCommentaryNakdan,
        label: strings.reader.nakdan_commentary_vowels,
        onPress: this.props.setCommentaryNakdan,
        buttons: [true, false],
        text: [strings.common.on, strings.common.off],
        currVal: !!this.props.commentaryNakdan,
        parametrized: true,
      },
      {
        condition: !!this.props.splitViewAvailable && !!this.props.setSplitView,
        label: strings.tabs.split_view,
        onPress: this.props.setSplitView,
        buttons: [true, false],
        text: [strings.common.on, strings.common.off],
        currVal: !!this.props.splitView,
        parametrized: true,
      },
    ];
    const alignments = [["left","right"],["left","center","right"]];
    let toggleSets = []; // two toggle sets per row
    const rows = [];
    for (let j = 0; j < options.length; j++) {
      let optionRow = options[j];
      const enabled = typeof optionRow.condition == 'undefined' || optionRow.condition;
      if (enabled) {
        if (optionRow.fullRow && toggleSets.length > 0) {
          rows.push(<ReaderDisplayOptionsMenuRow key={optionRow.label + "|flushRow"} content={toggleSets.slice(0)} />);
          toggleSets = [];
        }
        let row = [];
        let isColor = "colors" in optionRow;
        for (let i = 0; i < optionRow.buttons.length; i++) {
          let option = optionRow.buttons[i];
          let selected = optionRow.currVal === option;
          // what a screen reader says: "Font Size: Larger" (an icon alone says nothing)
          const name = optionRow.names ? optionRow.names[i] : (optionRow.text ? optionRow.text[i] : null);
          const a11yLabel = name ? strings.formatString(strings.a11y.setting_option, {setting: optionRow.label, option: name}) : optionRow.label;
          const align = optionRow.buttons.length <= 3
            ? alignments[optionRow.buttons.length - 2][i]
            : (i === 0 ? "left" : (i === optionRow.buttons.length - 1 ? "right" : "center"));

          if (isColor) {
            let color = optionRow.colors[i];
            row.push(
              <ReaderDisplayOptionsMenuColor
                key={option}
                theme={this.props.theme}
                option={option}
                onPress={optionRow.onPress}
                parametrized={optionRow.parametrized}
                color={color}
                accessibilityLabel={a11yLabel}
                align={align}
                selected={selected} />
            );
          } else {
            const icon = !!optionRow.icons ? optionRow.icons[i] : null;
            const text = !!optionRow.text ? optionRow.text[i] : null;
            row.push(
              <ReaderDisplayOptionsMenuItem
                key={option}
                theme={this.props.theme}
                option={option}
                onPress={optionRow.onPress}
                parametrized={optionRow.parametrized}
                icon={icon}
                iconLength={optionRow.iconLength}
                text={text}
                textStyle={optionRow.textStyle}
                accessibilityLabel={a11yLabel}
                align={align}
                selected={selected}
                interfaceLanguage={this.props.interfaceLanguage} />
            );
          }
        }
        toggleSets.push(<ReaderDisplayOptionsMenuToggleSet key={optionRow.label + "|toggleSet"} label={optionRow.label} content={row} colorRow={isColor} fullRow={optionRow.fullRow} theme={this.props.theme} interfaceLanguage={this.props.interfaceLanguage}/>);
      }
      if (toggleSets.length === 2 || (toggleSets.length > 0 && (optionRow.fullRow || j === options.length - 1))) {
        rows.push(<ReaderDisplayOptionsMenuRow key={optionRow.label + "|row"} content={toggleSets.slice(0)} />);
        toggleSets = [];
      }
    }
    const myStyles = [
      styles.readerDisplayOptionsMenu,
      this.props.theme.readerDisplayOptionsMenu,
      {
        top: this._position.interpolate({
          inputRange: [0, 1],
          outputRange: [-600, 0],
          extrapolate: 'clamp',
        }),
      },
    ];
    // The mask reaches the bottom of the reader so the menu can never run past the screen: a
    // long list of commentaries scrolls inside it (QA round 5: Rashi, the connection kinds and
    // "Order a printed copy" were cut off on a phone). The mask lets touches below the menu
    // through to the text, as before.
    return (
      <View pointerEvents="box-none" style={[styles.readerDisplayOptionsMenuMask, {bottom: 0}, this.props.topOffset ? {top: this.props.topOffset} : null]}>
        <Animated.View style={[myStyles, {flex: 0, flexShrink: 1, maxHeight: '100%'}]}>
          <ScrollView style={{flexGrow: 0}} keyboardShouldPersistTaps="handled" testID="readerDisplayOptionsScroll">
            {rows}
            <GemaraLabelsMenu title={this.props.bookTitle} theme={this.props.theme} themeStr={this.props.themeStr} interfaceLanguage={this.props.interfaceLanguage} />
            {/* before "Under each passage", whose long list pushed it out of sight */}
            {this.props.bookTitle ? <PrintCopyLink title={this.props.bookTitle} heTitle={this.props.bookHeTitle} currentRef={this.props.bookRef} /> : null}
            {this.renderInlineSources()}
          </ScrollView>
        </Animated.View>
      </View>
    );
  }
}

class ReaderDisplayOptionsMenuRow extends React.Component {
    render() {
      return (<View style={styles.readerDisplayOptionsMenuRow}>
        {this.props.content}
      </View>);
    }
}

class ReaderDisplayOptionsMenuToggleSet extends React.Component {
  render() {
    //styles.readerDisplayOptionMenuRowNotColor is a hack required to solve the problem of react native / ios display not yet properly rendering borderRadius & borderWidth w/o 'smearing'
    const tempStyles = this.props.colorRow ? [styles.readerDisplayOptionsMenuToggleSet] : [styles.readerDisplayOptionsMenuToggleSet,styles.readerDisplayOptionMenuToggleSetNotColor,this.props.theme.readerDisplayOptionsMenuDivider];
    const langStyle = this.props.interfaceLanguage === "hebrew" ? styles.heInt : styles.enInt;
    return (
      <View style={[styles.readerDisplayOptionsMenuToggleSetOuter, this.props.fullRow ? {maxWidth: '100%'} : null]}>
        <Text style={[langStyle, {textAlign: "center"}, this.props.theme.secondaryText]}>{this.props.label}</Text>
        <View style={tempStyles}>
          {this.props.content}
        </View>
      </View>
    );
  }
}

class ReaderDisplayOptionsMenuItem extends React.Component {
  static propTypes = {
    theme:        PropTypes.object,
    option:       PropTypes.oneOfType([PropTypes.string, PropTypes.bool, PropTypes.number]),
    icon:         PropTypes.number, /*PTP: why are images numbers? */
    iconLength:   PropTypes.number,
    text:         PropTypes.string,
    textStyle:    PropTypes.array,
    align:        PropTypes.string,
    onPress:      PropTypes.func.isRequired,
    parametrized: PropTypes.bool, /* should onPress() use option as a paremeter*/
    selected:     PropTypes.bool,
    accessibilityLabel: PropTypes.string,
  };

  render() {
    const langStyle = this.props.interfaceLanguage === "hebrew" ? styles.heInt : styles.enInt;
    let alignStyle;
    if (this.props.align == "right") alignStyle = styles.readerDisplayOptionsMenuItemRight;
    else if (this.props.align == "left") alignStyle = styles.readerDisplayOptionsMenuItemLeft;
    else /*if (this.props.align == "center") */ alignStyle = styles.readerDisplayOptionsMenuItemCenter;

    var onPress = this.props.parametrized ? (()=>this.props.onPress(this.props.option)) : this.props.onPress;
    var tempStyles = [styles.readerDisplayOptionsMenuItem, this.props.theme.readerDisplayOptionsMenuItem, alignStyle];
    if (this.props.selected) {
      tempStyles.push(this.props.theme.readerDisplayOptionsMenuItemSelected);
    }
    const iconStyles = [styles.readerDisplayOptionsMenuIcon];
    if (this.props.iconLength) {
      iconStyles.push({width: this.props.iconLength, height: this.props.iconLength});
    }
    return (
      <TouchableOpacity onPress={onPress} style={tempStyles} accessibilityRole="button"
        accessibilityLabel={this.props.accessibilityLabel} accessibilityState={{selected: !!this.props.selected}}>
        {this.props.icon ?
          <Image resizeMode={'contain'} style={iconStyles} source={this.props.icon}/> :
          <Text style={[langStyle, this.props.theme.secondaryText].concat(this.props.textStyle)}>{this.props.text}</Text>
        }
      </TouchableOpacity>
    );
  }
}

class ReaderDisplayOptionsMenuColor extends React.Component {
  static propTypes = {
    theme:        PropTypes.object,
    option:       PropTypes.string,
    color:        PropTypes.string,
    align:        PropTypes.string,
    onPress:      PropTypes.func.isRequired,
    parametrized: PropTypes.bool, /* should onPress() use option as a paremeter*/
    selected:     PropTypes.bool,
    accessibilityLabel: PropTypes.string,
  };

  render() {
    let alignStyle;
    if (this.props.align == "right") alignStyle = styles.readerDisplayOptionsMenuColorRight;
    else if (this.props.align == "left") alignStyle = styles.readerDisplayOptionsMenuColorLeft;
    else /*if (this.props.align == "center") */ alignStyle = styles.readerDisplayOptionsMenuColorCenter;

    var onPress = this.props.parametrized ? (()=>this.props.onPress(this.props.option)) : this.props.onPress;
    var tempStyles = [styles.readerDisplayOptionsMenuColor, this.props.theme.readerDisplayOptionsMenuColor, {"backgroundColor": this.props.color}, alignStyle];
    if (this.props.selected) {
      tempStyles.push(styles.readerDisplayOptionsMenuColorSelected);
    }
    return (
      <TouchableOpacity onPress={onPress} style={tempStyles} accessibilityRole="button"
        accessibilityLabel={this.props.accessibilityLabel} accessibilityState={{selected: !!this.props.selected}}/>
    );
  }
}


export default ReaderDisplayOptionsMenu;
