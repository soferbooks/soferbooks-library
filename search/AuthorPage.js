'use strict';
/**
 * An author's page (owner, 2026-12-09: "can u build author data and profiles for them based of public
 * info"): his name in both languages, when and where he lived, a short life (Sefaria's, credited; or
 * SoferBooks' own, in its manner - 2026-12-09: "dont use wiki links. write out author profiles similar
 * to the short sefaria ones"), and his books in the library, which open.
 * Opened from the search box (an author's name typed, or searched in full).
 */
import PropTypes from 'prop-types';
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BackButtonRow } from '../Misc';
import { useGlobalState } from '../Hooks';
import strings from '../LocalizedStrings';
import { authorByKey, authorName, profileOf, yearsOf } from './authors';

// (Sefaria's lives mark a book's name *so*: shown plain)
const plainText = s => String(s || '').replace(/\*([^*]+)\*/g, '$1').replace(/<[^>]*>/g, '').trim();

const bookName = (title, isHeb) => {
  let index = null;
  try { index = Sefaria.index(title); } catch (e) { index = null; }
  return isHeb && index && index.heTitle ? index.heTitle : title;
};

export const AuthorPage = ({ authorKey, close, openBook }) => {
  const { theme, interfaceLanguage } = useGlobalState();
  const isHeb = interfaceLanguage === 'hebrew';
  const align = isHeb ? local.right : null;
  const a = authorByKey(authorKey);
  const p = profileOf(authorKey) || {};
  if (!a) {
    return (
      <View style={[local.page, theme.mainTextPanel]} testID="author-page">
        <View style={local.inner}><BackButtonRow onPress={close} /></View>
      </View>
    );
  }
  const name = authorName(a, isHeb);
  const other = authorName(a, !isHeb);
  const born = p.born || (a.born != null ? { year: a.born } : null);
  const died = p.died || (a.died != null ? { year: a.died } : null);
  const years = yearsOf({ born: born && born.year, died: died && died.year });
  const period = p.period ? (isHeb ? p.period.he || p.period.en : p.period.en || p.period.he) : '';
  const about = p.about ? plainText(isHeb ? p.about.he || p.about.en : p.about.en || p.about.he) : '';
  const place = (label, x) => (x && x.place ? (
    <Text style={[local.fact, theme.secondaryText, align]}>{`${label}: ${x.place}${x.year != null ? ` (${yearsOf({ born: x.year }).replace('b. ', '')})` : ''}`}</Text>
  ) : null);
  return (
    <View style={[local.page, theme.mainTextPanel]} testID="author-page">
      <ScrollView contentContainerStyle={local.inner}>
        <BackButtonRow onPress={close} />
        <Text style={[local.name, theme.text, align]} testID="author-name">{name}</Text>
        {other && other !== name ? <Text style={[local.other, theme.secondaryText, align]}>{other}</Text> : null}
        {years || period ? (
          <Text style={[local.fact, theme.secondaryText, align]}>{[years, period].filter(Boolean).join(' · ')}</Text>
        ) : null}
        {place(strings.author.born, born)}
        {place(strings.author.died, died)}
        {about ? <Text style={[local.about, theme.text, align]} testID="author-about">{about}</Text> : null}
        {about && p.source === 'sefaria' ? (
          <Text style={[local.credit, theme.tertiaryText, align]}>{strings.author.from_sefaria}</Text>
        ) : null}
        <Text style={[local.head, theme.tertiaryText, align]}>{strings.author.books}</Text>
        {a.books.map(t => (
          <TouchableOpacity key={t} onPress={() => openBook(t)} accessibilityRole="button"
            style={[local.book, theme.lighterGreyBorder]} testID={`author-book-${t}`}>
            <Text style={[local.bookText, theme.text, align]}>{bookName(t, isHeb)}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
};
AuthorPage.propTypes = {
  authorKey: PropTypes.string.isRequired,
  close: PropTypes.func.isRequired,
  openBook: PropTypes.func.isRequired,
};

const local = StyleSheet.create({
  page: { alignSelf: 'stretch', flex: 1 },
  inner: { paddingHorizontal: 20, paddingBottom: 60 },
  right: { textAlign: 'right', writingDirection: 'rtl' },
  name: { fontSize: 26, fontWeight: 'bold' },
  other: { fontSize: 18, marginTop: 4 },
  fact: { fontSize: 15, marginTop: 6 },
  about: { fontSize: 16, lineHeight: 24, marginTop: 16 },
  credit: { fontSize: 13, marginTop: 8 },
  head: { fontSize: 14, fontWeight: 'bold', marginTop: 24, marginBottom: 6, textTransform: 'uppercase' },
  book: { paddingVertical: 12, borderBottomWidth: 1 },
  bookText: { fontSize: 17 },
});

export default AuthorPage;
