// Choosing from the library's own tree, as it is browsed (owner, 2026-12-15: "the same tree as our sefarim picker so
// people can easily find and choose what's done"). A name typed in is put on the shelf that is open.
import React, { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, ScrollView, SectionList, View } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import strings from '../LocalizedStrings';
import Sefaria from '../sefaria';
import { useGlobalState } from '../Hooks';
import { BackButtonRow, CategoryButton, CategoryColorLine, ContentTextWithFallback } from '../Misc';
import { getCategoryTitle, OrderToggle, SectionHeader, SubCategoryToggle, TextCategorySeparator, useSectionsAndDisplayCategories } from '../TextCategoryPage';
import { useChronological } from '../bookOrder';
import { Button, Choice, Field, Heading, Row, T, Tick, Title, s, useLook } from './ui';
import { keyOf, meforashimOn, scopeOf, shelfOf, titleNamed } from './library';
import { lang, shelfName } from './text';

const Page = ({ onBack, onClose, onDone, count, children }) => {
  const { theme } = useGlobalState();
  return (
    <Modal visible statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={onBack}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView style={[{ flex: 1 }, theme.mainTextPanel]}>
          <Row style={{ justifyContent: 'space-between', paddingHorizontal: 15 }}>
            <BackButtonRow onPress={onBack} />
            <Button small text={strings.common.cancel} onPress={onClose} />
          </Row>
          {/* (the box to type in stays over the keyboard) */}
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>{children}</View>
          <View style={[{ paddingHorizontal: 15, paddingVertical: 8, borderTopWidth: 1 }, theme.lighterGreyBorder]}>
            <Button main disabled={!count} text={`${strings.tracker.choose_done} (${count})`} onPress={onDone} />
          </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
};

// (names in the language the library is shown in, as the library's own pages)
const useNames = () => { const { menuLanguage } = useGlobalState(); return o => (menuLanguage === 'hebrew' ? o.he || o.en : o.en || o.he); };

const BookRow = ({ title, description, on, onPress }) => {
  const { row } = useLook();
  const name = useNames();
  return (
    <View style={[row, { alignItems: 'center', gap: 12 }]}>
      <Tick state={on ? 1 : 0} label={name(title)} onPress={onPress} />
      <View style={s.grow}><CategoryButton title={title} description={description} onPress={onPress} /></View>
    </View>
  );
};

/** A sefer that is not in the library, put on this shelf or on one of those inside it */
const TypeIn = ({ shelves, onAdd }) => {
  const [name, setName] = useState('');
  const [at, setAt] = useState(0);
  const shelf = shelves[at] || [];
  const add = () => { if (name.trim()) { onAdd(name.trim(), shelf); } setName(''); };
  return (
    <View style={{ paddingTop: 22, paddingBottom: 40 }}>
      <T>{strings.tracker.type_in}</T>
      <T size={13} quiet>{shelf.length ? strings.formatString(strings.tracker.type_in_shelf, { shelf: shelfName({ cat: shelf }) }) : strings.tracker.type_in_about}</T>
      {shelves.length > 1 ? <Choice value={at} onChange={setAt} options={shelves.map((x, i) => ({ value: i, text: lang(x[x.length - 1]) }))} /> : null}
      <Row style={{ marginTop: 8 }}><Field style={s.grow} value={name} onChange={setName} placeholder={strings.tracker.sefer_name} onSubmit={add} /><Button small text="+" onPress={add} /></Row>
    </View>
  );
};

// (names only: "the picker doesnt need to have the descriptions of books there" - owner, 2026-12-15)
const Shelf = ({ path, setPath, picked, flip, typed, typeIn }) => {
  const { theme } = useGlobalState();
  const { sections, displayCategories, canOrder } = useSectionsAndDisplayCategories(path);
  // (the shelves shown on this page: its own, and those under headings of their own)
  const shelves = [displayCategories, ...sections.filter(x => x.item).map(x => x.item.categories)].map(shelfOf);
  const keys = shelves.map(x => x.map(c => c.en).join('|'));
  const here = typed.filter(x => keys.includes((x.cat || []).map(c => c.en).join('|')));
  // (a sefer by its title; its name may be in other letters)
  const titlesOf = list => list.filter(i => !i.isCategory).map(i => i.bookTitle);
  const all = titles => (titles.length < 2 ? null : (
    <View style={{ flexDirection: 'row', marginVertical: 8 }}><Button small text={strings.formatString(strings.tracker.choose_all, { n: titles.length })} onPress={() => flip(titles.map(scopeOf))} /></View>
  ));
  return (
    <SectionList
      sections={sections} stickySectionHeadersEnabled={false} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: 15 }} ItemSeparatorComponent={TextCategorySeparator}
      keyExtractor={(i, n) => `${lang(i.title)}${n}`}
      ListHeaderComponent={(
        <View style={{ marginBottom: 10 }}>
          <ContentTextWithFallback {...getCategoryTitle(displayCategories)} extraStyles={[{ fontSize: 30 }, theme.text]} />
          <SubCategoryToggle displayCategories={displayCategories} setCategories={setPath} />
          {canOrder ? <OrderToggle /> : null}
        </View>
      )}
      renderSectionHeader={({ section }) => <View>{section.item ? <SectionHeader plain displayTocItem={section.item} /> : null}{all(titlesOf(section.data))}</View>}
      renderItem={({ item }) => (item.isCategory ? <CategoryButton title={item.title} onPress={() => setPath(item.categories)} />
        : <BookRow title={item.title} on={picked.has(item.bookTitle)} onPress={() => flip([scopeOf(item.bookTitle)])} />)}
      ListFooterComponent={(
        <View>
          {here.map(x => <BookRow key={x.name} title={{ en: x.name, he: x.name }} description={{ en: shelfName(x), he: shelfName(x) }} on onPress={() => flip([x])} />)}
          <TypeIn shelves={shelves} onAdd={typeIn} />
        </View>
      )}
    />
  );
};

/** `scope`: what is chosen already; `onDone` is given all that is chosen when it is closed */
export const LibraryPicker = ({ scope = [], onDone, onClose }) => {
  const [path, setPath] = useState([]);
  const [picked, setPicked] = useState(() => new Map(scope.map(x => [keyOf(x), x])));
  // (several at once: all of them, or none when all were chosen)
  const flip = list => {
    const next = new Map(picked);
    if (list.every(x => next.has(keyOf(x)))) { list.forEach(x => next.delete(keyOf(x))); } else { list.forEach(x => { if (!next.has(keyOf(x))) { next.set(keyOf(x), x); } }); }
    setPicked(next);
  };
  const typeIn = (name, shelf) => {
    const title = titleNamed(name, shelf);
    const x = title ? scopeOf(title) : { name, parts: 0, ...(shelf.length ? { cat: shelf } : {}) };
    if (!picked.has(keyOf(x))) { flip([x]); }
  };
  const typed = [...picked.values()].filter(x => !x.b && !x.t);
  // (going back from the first page keeps what was chosen; Cancel does not)
  const back = () => (path.length ? setPath((path[0] === 'Talmud' || path[0] === 'Tosefta') && path.length === 2 ? [] : path.slice(0, -1)) : picked.size ? onDone([...picked.values()]) : onClose());
  return (
    <Page onBack={back} onClose={onClose} count={picked.size} onDone={() => onDone([...picked.values()])}>
      {path.length ? <Shelf key={path.join('|')} path={path} setPath={setPath} picked={picked} flip={flip} typed={typed} typeIn={typeIn} /> : (
        <FlatList initialNumToRender={20} data={Sefaria.getRootTocItems()} keyExtractor={i => i.category} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 15 }}
          ListHeaderComponent={<Title size={30} style={{ marginBottom: 12 }}>{strings.tracker.choose_sefarim}</Title>}
          renderItem={({ item }) => <View><CategoryColorLine category={item.category} /><CategoryButton title={{ en: item.category, he: item.heCategory }} onPress={() => setPath([item.category])} /></View>}
          ListFooterComponent={(
            <View>
              {typed.filter(x => !x.cat).map(x => <BookRow key={x.name} title={{ en: x.name, he: x.name }} on onPress={() => flip([x])} />)}
              <TypeIn shelves={[[]]} onAdd={typeIn} />
            </View>
          )} />
      )}
    </Page>
  );
};

/** The library's meforashim on what is learned, by their shelves. `chosen`: their names; `onDone` is given [{en, he}] */
export const MefareshPicker = ({ group, titles, chosen, onDone, onClose }) => {
  const chrono = useChronological();
  const name = useNames();
  const [picked, setPicked] = useState(() => new Set());
  const shelves = meforashimOn(group, titles, chrono);
  const flip = n => setPicked(old => { const next = new Set(old); if (next.has(n)) { next.delete(n); } else { next.add(n); } return next; });
  const done = () => onDone(shelves.flatMap(x => x.list).filter(x => picked.has(x.en)));
  return (
    <Page onBack={onClose} onClose={onClose} count={picked.size} onDone={done}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 15, paddingBottom: 30 }}>
        <Title size={30}>{strings.tracker.meforashim}</Title>
        <OrderToggle />
        {shelves.map(({ shelf, list }) => {
          const left = list.filter(x => !chosen(x));
          return !left.length ? null : (
            <View key={shelf.en}>
              <Heading>{name(shelf)}</Heading>
              {left.map(x => <BookRow key={x.en} title={x} on={picked.has(x.en)} onPress={() => flip(x.en)} />)}
            </View>
          );
        })}
      </ScrollView>
    </Page>
  );
};
