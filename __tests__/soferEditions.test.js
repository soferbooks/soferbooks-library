/**
 * SoferBooks' own editions in the Sofer Library (owner, 2026-12-02): Pinot HaMerkavah with its
 * translator's notes (a number to tap) and the Insights on it beside the text; Moreh BeEtzba and
 * Sefer HaHiggayon with our translations. The sample is real: __tests__/fixtures/sofer-editions/
 * own-editions.json, written by Sofer's scripts/library_app/build_sofer_library.py --app-fixture and
 * taken in by scripts/sync-shared.js.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { splitFootnotes, hasFootnotes, noteOfUrl, openNotesHtml } from '../reader/footnotes';
import { entryFor, companionLinksOf } from '../extras/sofer';
import { chooseBooks } from '../extras/catalog';
import { buildIndex } from '../extras/links';
import { GlobalStateContext, DEFAULT_STATE } from '../StateManager';

const SAMPLE = require('./fixtures/sofer-editions/own-editions.json');
const PINOT = 'ספר פנות המרכבה';
const INSIGHTS = 'Insights on Pinot HaMerkavah';
const pinot = SAMPLE.books.find(b => b.title === PINOT);

describe('footnotes: a number to tap', () => {
  test('a note\'s text leaves the passage; its number becomes a link', () => {
    const html = 'The <b>Corners</b><sup class="footnote-marker">1</sup><i class="footnote" data-sofer-note="1">'
      + '<em>Merkavah</em>, "chariot," <i>nested</i> text</i> rest';
    const {html: out, notes} = splitFootnotes(html);
    expect(out).toBe('The <b>Corners</b><sup class="footnote-marker"><a href="sofer-note:0">1</a></sup> rest');
    expect(notes).toEqual([{id: 0, label: '1', html: '<em>Merkavah</em>, "chariot," <i>nested</i> text'}]);
    expect(noteOfUrl('sofer-note:0')).toBe(0);
    expect(noteOfUrl('Genesis 1:1')).toBeNull();
    expect(openNotesHtml(notes, new Set([0]))).toContain('<b>1</b> <em>Merkavah</em>');
    expect(openNotesHtml(notes, new Set())).toBe('');
  });

  test('a note with no number gets its place; a passage with no notes is left as it is', () => {
    expect(splitFootnotes('a<i class="footnote">x</i>b<i class="footnote">y</i>').notes.map(n => n.label)).toEqual(['1', '2']);
    expect(hasFootnotes('plain <i>text</i>')).toBe(false);
    expect(splitFootnotes('plain <i>text</i>').html).toBe('plain <i>text</i>');
  });

  test('Pinot HaMerkavah\'s English: every note found, none of its words left in the passage', () => {
    const passages = SAMPLE.passages[PINOT];
    expect(passages.length).toBeGreaterThan(0);
    for (const p of passages) {
      const markers = (p.en.match(/footnote-marker/g) || []).length;
      const {html, notes} = splitFootnotes(p.en);
      expect(notes.length).toBe(markers);
      expect(html).not.toMatch(/class="footnote"/);
      notes.forEach(n => expect(n.html.length).toBeGreaterThan(0));
    }
  });

  test('the reader: tapping a number shows its note under the passage, tapping again hides it', () => {
    const TextSegment = require('../TextSegment').default;
    const handleOpenURL = jest.fn();
    const data = `<div class="english">${SAMPLE.passages[PINOT][0].en}</div>`;
    let inst;
    act(() => {
      inst = renderer.create(
        <GlobalStateContext.Provider value={{ ...DEFAULT_STATE, textLanguage: 'english' }}>
          <TextSegment segmentRef={SAMPLE.passages[PINOT][0].ref} segmentKey="0:0" data={data} textType="english"
            onTextPress={jest.fn()} showToast={jest.fn()} handleOpenURL={handleOpenURL} setDictionaryLookup={jest.fn()}
            shareCurrentSegment={jest.fn()} getDisplayedText={jest.fn()} setHighlightedWord={jest.fn()} />
        </GlobalStateContext.Provider>
      );
    });
    const htmls = () => inst.root.findAll(n => n.props && n.props.source && typeof n.props.source.html === 'string'
      && 'contentWidth' in n.props).map(n => n.props.source.html);
    const main = () => inst.root.findAll(n => n.props && n.props.source && 'bypassAnonymousTPhrasingNodes' in n.props)[0];
    expect(main().props.source.html).toContain('href="sofer-note:0"');
    expect(main().props.source.html).not.toContain('class="footnote"');
    const tap = url => act(() => { main().props.renderersProps.a.onPress({}, url); });
    tap('sofer-note:0');
    expect(htmls().some(h => h.includes('footnote-text'))).toBe(true);
    expect(handleOpenURL).not.toHaveBeenCalled();
    tap('sofer-note:0');
    expect(htmls().some(h => h.includes('footnote-text'))).toBe(false);
    tap('Genesis 1:1');
    expect(handleOpenURL).toHaveBeenCalledWith('Genesis 1:1');
    act(() => { inst.unmount(); });
  });
});

describe('our editions in the library', () => {
  test('the catalogue entry: shown instead of the other copies, the Insights with it', () => {
    const e = entryFor(pinot);
    expect(e.preferred).toBe(true);
    expect(e.replaces).toEqual(expect.arrayContaining([PINOT, 'פנות המרכבה', 'Pinot HaMerkavah']));
    expect(e.enTitle).toBe('Pinot HaMerkavah');
    expect(e.companions.map(c => c.title)).toEqual([INSIGHTS]);
    expect(e.companions[0].base_text_titles).toEqual([PINOT]);
    expect(e.companions[0].dependence).toBe('Commentary');
  });

  test('ours is used instead of Sefaria\'s and Otzaria\'s copies', () => {
    const toc = [{category: 'Halakhah', contents: [{title: 'Moreh BeEtzba', heTitle: 'מורה באצבע'}]}];
    const catalogs = {
      otzaria: [{source: 'otzaria', id: 'o1', title: PINOT, heTitle: PINOT, categories: ['Kabbalah']}],
      sofer_library: SAMPLE.books.map(entryFor).filter(Boolean),
    };
    const {books, replaced} = chooseBooks(toc, catalogs);
    expect(books[PINOT].source).toBe('sofer_library');
    expect(books['Moreh BeEtzba'].source).toBe('sofer_library');
    expect(replaced['Moreh BeEtzba']).toBe('Moreh BeEtzba');
    expect(Object.values(books).filter(b => b.heTitle === PINOT)).toHaveLength(1);
  });

  test('each insight is listed among its passage\'s commentaries', () => {
    const metas = SAMPLE.commentaryMeta[INSIGHTS];
    const files = Object.fromEntries(metas.map(m => [`${m.ref}.metadata.json`, m]));
    const entry = entryFor(pinot).companions[0];
    const where = companionLinksOf({entry, files});
    expect(where.ownLinks.length).toBeGreaterThan(0);
    expect(where.ownLinks.every(l => l.r === 'base' && l.t.startsWith(`${PINOT}, `))).toBe(true);
    const index = buildIndex([{title: INSIGHTS, links: where.ownLinks}]);
    const first = where.ownLinks[0];
    const section = first.t.slice(0, first.t.lastIndexOf(':'));
    const onPassage = index.get(section).filter(r => r.anchor === first.t);
    expect(onPassage).toEqual([expect.objectContaining({other: first.a, commentary: true})]);
    expect(index.commentaries.has(INSIGHTS)).toBe(true);
  });
});
