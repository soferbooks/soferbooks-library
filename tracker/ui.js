// The small pieces the tracker's pages are made of, in the look of the app's own pages (owner, 2026-12-15: "try to
// make this page adhere to the visuals of the rest of the app"): the categories' coloured lines and book-font
// titles, hairlines, the settings' buttons and switches, the choice buttons of Chok's days, the checkboxes of
// the downloads.
import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View, Switch } from 'react-native';
import { useGlobalState } from '../Hooks';
import styles, { BRAND_GOLD, BRAND_NAVY } from '../Styles';
import { ButtonToggleSet, GreyBoxFrame, Icon } from '../Misc';

export const useLook = () => {
  const { theme, themeStr, interfaceLanguage } = useGlobalState();
  const dark = themeStr === 'black';
  const heb = interfaceLanguage === 'hebrew';
  return { theme, heb, dark, accent: dark ? BRAND_GOLD : BRAND_NAVY, onAccent: dark ? '#000' : '#fff', row: { flexDirection: heb ? 'row-reverse' : 'row' }, align: { textAlign: heb ? 'right' : 'left' } };
};

export const T = ({ children, size = 16, bold, quiet, style, lines }) => {
  const { theme, heb } = useLook();
  return (
    <Text numberOfLines={lines} style={[{ fontFamily: heb ? 'Heebo' : 'Open Sans', fontSize: size, textAlign: heb ? 'right' : 'left', writingDirection: heb ? 'rtl' : 'ltr' }, bold && { fontWeight: 'bold' }, quiet ? theme.tertiaryText : theme.text, style]}>
      {children}
    </Text>
  );
};

export const Row = ({ children, style }) => { const { row } = useLook(); return <View style={[row, s.row, style]}>{children}</View>; };

/** A title in the book font: a page's (the default), a sefer's */
export const Title = ({ children, size = 26, style }) => {
  const { heb } = useLook();
  return <T size={size} style={[heb ? styles.he : styles.en, style]}>{children}</T>;
};

/** A part of the page, with a line under it */
export const Heading = ({ children }) => {
  const { theme } = useLook();
  return <View style={[s.heading, theme.lighterGreyBorder]}><T size={18} style={theme.tertiaryText}>{children}</T></View>;
};

/** One thing in a list, with a hairline after it */
export const Item = ({ children, onPress, label }) => {
  const { theme } = useLook();
  const look = [s.item, s.ruled, theme.lighterGreyBorder];
  return onPress ? <TouchableOpacity style={look} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>{children}</TouchableOpacity> : <View style={look}>{children}</View>;
};

/** The grey box of the day's learning */
export const DayBox = ({ children }) => <View style={s.dayBox}><GreyBoxFrame>{children}</GreyBoxFrame></View>;

export const Button = ({ text, onPress, main, small, disabled }) => {
  const { theme } = useLook();
  if (small) { return <Chip text={text} on={main} onPress={onPress} role="button" />; }
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={[styles.systemButton, styles.boxShadow, theme.mainTextPanel, main && styles.systemButtonBlue, disabled && { opacity: 0.4 }]}>
      <T size={15} style={[{ textAlign: 'center' }, main && { color: '#fff' }]}>{text}</T>
    </TouchableOpacity>
  );
};

/** One of several to choose, or a small box to mark. `half`: some of it */
export const Chip = ({ text, on, half, onPress, onLongPress, label, role = 'checkbox' }) => {
  const { accent, theme } = useLook();
  return (
    <TouchableOpacity onPress={onPress} onLongPress={onLongPress} accessibilityRole={role} accessibilityState={role === 'checkbox' ? { checked: half && !on ? 'mixed' : !!on } : undefined} accessibilityLabel={label || text}
      style={[styles.choiceButton, styles.boxShadow, theme.mainTextPanel, theme.lighterGreyBorder, half && { borderColor: accent, borderWidth: 2 }, on && styles.choiceButtonActive]}>
      <T size={14} style={on ? { color: '#fff' } : null}>{text}</T>
    </TouchableOpacity>
  );
};
export const Wrap = ({ children, style }) => { const { row } = useLook(); return <View style={[row, s.wrap, style]}>{children}</View>; };
/** One of a few: the settings' row of buttons, or single buttons when they are many or long */
export const Choice = ({ options, value, onChange }) => {
  const { heb } = useLook();
  if (options.length > 4 || options.some(o => o.text.length > 17)) { return <Wrap>{options.map(o => <Chip key={String(o.value)} text={o.text} on={o.value === value} onPress={() => onChange(o.value)} />)}</Wrap>; }
  const buttons = options.map(o => ({ name: String(o.value), value: o.value, text: o.text, onPress: () => onChange(o.value) }));
  return <View style={s.choice}><ButtonToggleSet active={value} options={heb ? buttons.reverse() : buttons} /></View>;
};

/** A box to tick: 0 no, 1 yes, 2 some */
export const Tick = ({ state, onPress, label, size = 20 }) => (
  <TouchableOpacity onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: state === 2 ? 'mixed' : state === 1 }} accessibilityLabel={label} hitSlop={10} style={s.tick}>
    <Icon name={`checkbox-${['unchecked', 'checked', 'partially'][state]}`} length={size} />
  </TouchableOpacity>
);

export const Bar = ({ percent, color }) => {
  const { accent, theme, heb } = useLook();
  return (
    <View style={[s.bar, theme.lighterGreyBackground, { alignItems: heb ? 'flex-end' : 'flex-start' }]}>
      <View style={{ width: `${percent}%`, height: 4, backgroundColor: color || accent }} />
    </View>
  );
};

/** How far it is, under its name: the line, with the percentage at its end (owner, 2026-12-15) */
export const Line = ({ percent, color, says }) => (
  <Row style={s.line}><View style={s.grow}><Bar percent={percent} color={color} /></View><T size={14} quiet>{says || `${percent}%`}</T></Row>
);

/** An option kept out of the way: its name and what it is set to, opened by a tap */
export const Fold = ({ title, value, children, start = false }) => {
  const { theme } = useLook();
  const [open, setOpen] = React.useState(start);
  return (
    <View style={[s.ruled, theme.lighterGreyBorder]}>
      <TouchableOpacity onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title} style={s.fold}>
        <Row>
          <T style={s.grow}>{title}</T>
          {value ? <T size={14} quiet lines={1} style={s.foldValue}>{value}</T> : null}
          <T quiet>{open ? '▴' : '▾'}</T>
        </Row>
      </TouchableOpacity>
      {open ? <View style={s.folded}>{children}</View> : null}
    </View>
  );
};

/** A quiet line to tap */
export const TextLink = ({ text, onPress }) => (
  <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={text} style={s.link}><T size={14} quiet style={s.underline}>{text}</T></TouchableOpacity>
);

export const Field = ({ value, onChange, placeholder, number, style, onSubmit }) => {
  const { theme, align } = useLook();
  return <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#999" keyboardType={number ? 'number-pad' : 'default'} onSubmitEditing={onSubmit}
    accessibilityLabel={placeholder} style={[s.field, theme.lightGreyBorder, theme.text, align, style]} />;
};

export const Toggle = ({ text, about, value, onChange }) => {
  const { accent } = useLook();
  return (
    <View style={s.toggle}>
      <Row>
        <T style={s.grow}>{text}</T>
        <Switch value={value} onValueChange={onChange} trackColor={{ true: accent, false: '#bbb' }} thumbColor="#fff" accessibilityLabel={text} />
      </Row>
      {about ? <T size={13} quiet>{about}</T> : null}
    </View>
  );
};

/** A number with - and + */
export const Stepper = ({ text, onLess, onMore, label }) => (
  <Row style={s.stepper}>
    <Button small text="−" onPress={onLess} />
    <T bold style={s.step} >{text}</T>
    <Button small text="+" onPress={onMore} />
    {label ? <T quiet>{label}</T> : null}
  </Row>
);

export const s = StyleSheet.create({
  page: { padding: 15, paddingBottom: 120 },
  row: { alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  edge: { marginHorizontal: -15, marginTop: -15 },
  heading: { marginTop: 28, marginBottom: 6, paddingBottom: 6, borderBottomWidth: 1 },
  item: { paddingVertical: 14, gap: 4 },
  line: { marginTop: -8, marginBottom: 2 },
  ruled: { borderBottomWidth: 1 },
  dayBox: { marginHorizontal: -15, marginBottom: 10 },
  choice: { marginVertical: 8 },
  fold: { paddingVertical: 14 },
  foldValue: { maxWidth: '55%' },
  folded: { paddingBottom: 14 },
  link: { paddingVertical: 12 },
  underline: { textDecorationLine: 'underline' },
  under: { marginTop: 10, marginBottom: 18 },
  wrap: { flexWrap: 'wrap', gap: 7, marginVertical: 6 },
  tick: { padding: 4 },
  bar: { height: 4 },
  field: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 10, paddingVertical: 8, fontSize: 16, minHeight: 42 },
  toggle: { paddingVertical: 8, gap: 2 },
  stepper: { marginVertical: 6 },
  step: { minWidth: 54, textAlign: 'center' },
});
