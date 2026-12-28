'use strict';
/**
 * The Gemara's labels on the screen: the pieces reader/gemaraLabels.js puts in the text, as they are drawn
 * (each a Text of its own, as NoteMark: the HTML renderer puts the reader's text colour over a tag's), and
 * their part of the Aa menu, with the key to the colours.
 */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import strings from '../LocalizedStrings';
import styles from '../Styles';
import { useGlobalState } from '../Hooks';
import { STEPS } from './gemaraLabels';
import { sageColor, stepColor } from './gemaraLabelsColors';
import { hasGemaraLabels, labelsMissing, sageOf, setGemaraLabel, useGemaraLabels } from './gemaraLabelsPrefs';

const stepName = step => ({
  statement: strings.reader.gemara_labels_step_statement,
  question: strings.reader.gemara_labels_step_question,
  answer: strings.reader.gemara_labels_step_answer,
  kushya: strings.reader.gemara_labels_step_kushya,
  terutz: strings.reader.gemara_labels_step_terutz,
  proof: strings.reader.gemara_labels_step_proof,
}[step]);

/** Which label a span is: {step: "q"} | {sage: "A2"} | {source: true} | null */
export const labelOf = tnode => {
  const c = ((tnode && tnode.classes) || []).find(x => x.startsWith('gl'));
  if (!c) { return null; }
  if (c === 'glSource') { return { source: true }; }
  if (c.startsWith('glStep_')) { return { step: c.slice(7) }; }
  return c.startsWith('glSage_') ? { sage: c.slice(7) } : null;
};

const textOf = node => (typeof node.data === 'string' ? node.data : (node.children || []).map(textOf).join(''));

export const GemaraStep = ({ code, children }) => {
  const { themeStr } = useGlobalState();
  return <Text style={{ backgroundColor: stepColor(code, themeStr) }}>{children}</Text>;
};

const GENERATION = /([ZTA])(\d)/g;
/** "רבי יוחנן", and on a line of its own (Hebrew and English in one line change places) "Amora, generation 2, Eretz Yisrael" */
export const describeSage = id => {
  const { name, generation, place } = sageOf(id);
  const found = [...generation.matchAll(GENERATION)].map(m => ({ era: m[1], n: m[2] }));
  const say = list => {
    const [{ era, n }] = list;
    if (era === 'A' && n === '0') { return strings.reader.gemara_labels_between; }
    // ("A2-A3": from one to the next; "A2 / A4": the sources differ)
    const number = !list[1] ? n : (generation.includes('/')
      ? strings.formatString(strings.reader.gemara_labels_or, { first: n, second: list[1].n }) : `${n}\u2013${list[1].n}`);
    const form = { Z: strings.reader.gemara_labels_zug, T: strings.reader.gemara_labels_tanna, A: strings.reader.gemara_labels_amora }[era];
    return strings.formatString(form, { generation: number });
  };
  const between = g => g.era === 'A' && g.n === '0';
  let when = strings.reader.gemara_labels_unknown;
  if (found.length === 1) { when = say(found); }
  else if (found.length > 1) {
    const [a, b] = found;
    // (two of one era in one phrase; a tanna or an amora: each in full)
    when = a.era === b.era && !between(a) && !between(b) ? say([a, b])
      : strings.formatString(strings.reader.gemara_labels_or, { first: say([a]), second: say([b]) });
  }
  const where = [place.includes('b') && strings.reader.gemara_labels_bavel, place.includes('e') && strings.reader.gemara_labels_eretz_yisrael].filter(Boolean).join(' / ');
  return `${name}\n${[when, where].filter(Boolean).join(', ')}`;
};

export const GemaraSage = ({ tnode, code, showToast }) => {
  const { themeStr } = useGlobalState();
  const color = sageColor(code, themeStr);
  const id = parseInt(tnode.attributes['data-sage'], 10);
  return (
    <Text style={color ? { color } : null} onPress={showToast ? () => showToast(describeSage(id), 4000) : undefined}
      suppressHighlighting>{textOf(tnode)}</Text>
  );
};

export const GemaraSource = ({ tnode, size }) => {
  const { theme } = useGlobalState();
  return <Text style={[{ fontSize: size * 0.6 }, theme.tertiaryText]}>{textOf(tnode)}</Text>;
};

/** The Aa menu's part, on a masechta of the Bavli: the three switches, the colours' key, and who made it */
export const GemaraLabelsMenu = ({ title, theme, themeStr, interfaceLanguage }) => {
  const has = hasGemaraLabels(title);
  const on = useGemaraLabels(has);
  if (!has) { return null; }
  const isHeb = interfaceLanguage === 'hebrew';
  const lang = isHeb ? styles.heInt : styles.enInt;
  const row = { flexDirection: isHeb ? 'row-reverse' : 'row', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 10, paddingTop: 6 };
  const note = text => <Text style={[lang, { textAlign: 'center', fontSize: 12, marginTop: 6, paddingHorizontal: 16 }, theme.tertiaryText]}>{text}</Text>;
  const chip = (key, text, style, textStyle) => (
    <View key={key} style={[{ borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2, margin: 3 }, style]}>
      <Text style={[lang, { fontSize: 13 }, theme.text, textStyle]}>{text}</Text>
    </View>
  );
  const eras = [[strings.reader.gemara_labels_era_z, ['Z1']], [strings.reader.gemara_labels_era_t, ['T1', 'T2', 'T3', 'T4', 'T5']],
    [strings.reader.gemara_labels_era_a, ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']]];
  return (
    <View style={{ marginTop: 4, marginBottom: 8 }} testID="gemaraLabelsMenu">
      <Text style={[lang, { textAlign: 'center' }, theme.secondaryText]}>{strings.reader.gemara_labels_title}</Text>
      <View style={row}>
        {[['steps', strings.reader.gemara_labels_steps], ['sages', strings.reader.gemara_labels_sages], ['sources', strings.reader.gemara_labels_sources]].map(([kind, text]) => (
          <TouchableOpacity
            key={kind}
            onPress={() => setGemaraLabel(kind, !on[kind])}
            accessibilityRole="switch"
            accessibilityLabel={text}
            accessibilityState={{ checked: on[kind] }}
            style={[styles.readerDisplayOptionsMenuItem, theme.readerDisplayOptionsMenuItem,
              { flex: 0, height: undefined, minHeight: 40, paddingHorizontal: 12, paddingVertical: 4, marginHorizontal: 3, marginVertical: 3, borderRadius: 5 },
              on[kind] ? theme.readerDisplayOptionsMenuItemSelected : null]}
          >
            <Text style={[lang, { fontSize: isHeb ? 16 : 14, textAlign: 'center' }, theme.secondaryText]}>{text}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {(on.steps || on.sages || on.sources) && labelsMissing(title) ? note(strings.reader.gemara_labels_missing) : null}
      {on.steps ? (
        <View style={row}>
          {Object.entries(STEPS).map(([code, name]) => chip(code, stepName(name), { backgroundColor: stepColor(code, themeStr) }))}
        </View>
      ) : null}
      {on.steps ? note(strings.reader.gemara_labels_fainter) : null}
      {on.sages ? note(strings.reader.gemara_labels_sages_note) : null}
      {on.sages ? (
        <View style={row}>
          {eras.map(([name, codes]) => (
            <Text key={name} style={[lang, { fontSize: 13, marginHorizontal: 6 }, theme.text]}>
              {`${name} `}
              {codes.map(c => <Text key={c} style={{ color: sageColor(c, themeStr), fontWeight: 'bold' }}>{codes.length > 1 ? `${c[1]} ` : '●'}</Text>)}
            </Text>
          ))}
        </View>
      ) : null}
      {on.steps || on.sages || on.sources ? note(`${strings.reader.gemara_labels_note} ${strings.reader.gemara_labels_credit}`) : null}
    </View>
  );
};
