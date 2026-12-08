/**
 * Owner, 2026-12-08: Kitzur Hadar Zekenim "does not load chapters on toc". A book in parts whose index on
 * the phone lists no chapters (content_counts: only Sefaria's server adds them) has them worked out from
 * its section files (contentCounts.js, offline.js loadTextIndexOffline). SYNTHETIC: made-up books.
 */
import * as FS from 'expo-file-system/legacy';
import Sefaria from '../sefaria';
import {partsWithoutCounts, addressIndex, sectionStemOf, withCountsFromRefs} from '../contentCounts';

const T = 'Test Commentary on Torah';
const part = (title, depth, extra = {}) => ({nodeType: 'JaggedArrayNode', depth, addressTypes: Array(depth).fill('Integer'),
  sectionNames: ['Chapter', 'Verse', 'Paragraph'].slice(0, depth), title, key: title, ...extra});
const schema = {nodeType: 'SchemaNode', title: T, key: T, nodes: [
  part('Genesis', 3, {toc_zoom: 2}), part('Exodus', 3, {toc_zoom: 2}), part('Introduction', 1),
]};

describe("a book's chapters from its files", () => {
  test('the parts that need them: numbered, of two levels or more, with none listed', () => {
    expect(partsWithoutCounts(schema, T).map(p => p.path)).toEqual([`${T}, Genesis`, `${T}, Exodus`]);
    const counted = {...schema, nodes: [part('Genesis', 3, {content_counts: [[1]]})]};
    expect(partsWithoutCounts(counted, T)).toEqual([]);
    // (a book of one part: the book itself)
    expect(partsWithoutCounts(part(T, 2), T).map(p => p.path)).toEqual([T]);
  });

  test('addresses: numbers, dafs and folios', () => {
    expect(addressIndex('15', 'Integer')).toBe(14);
    expect(addressIndex('2a', 'Talmud')).toBe(2);
    expect(addressIndex('2b', 'Talmud')).toBe(3);
    expect(addressIndex('1c', 'Folio')).toBe(2);
    expect(addressIndex('Rabbah 1', 'Integer')).toBe(null);
  });

  test("a section file's name, and not another book's", () => {
    expect(sectionStemOf(`${T}, Genesis 15.metadata.json`, T)).toBe(`${T}, Genesis 15`);
    expect(sectionStemOf(`${T}, Genesis 15.1a2b3c4d.he.json`, T)).toBe(null);
    expect(sectionStemOf(`${T} Extra, Genesis 1.metadata.json`, T)).toBe(null);
  });

  test("each part's chapters, with the first verse each opens at; missing chapters left out", () => {
    const out = withCountsFromRefs(schema, T, [`${T}, Genesis 1:1`, `${T}, Genesis 1:3`, `${T}, Genesis 3:2`, `${T}, Exodus 2:5`,
      'Another Book, Genesis 1:1']);
    expect(out.nodes[0].content_counts).toEqual([[1, 0, 1], 0, [0, 1]]);
    expect(out.nodes[1].content_counts).toEqual([0, [0, 0, 0, 0, 1]]);
    expect(out.nodes[2].content_counts).toBeUndefined();
    expect(schema.nodes[0].content_counts).toBeUndefined();      // (the schema given is not changed)
  });

  test("the downloaded book's index has them when read", async () => {
    const {loadTextIndexOffline, _forgetCountedSchemas} = require('../offline');
    FS.clear();
    _forgetCountedSchemas();
    const savedIndex = Sefaria._index;
    const savedBooks = Sefaria.booksDict;
    Sefaria._index = {...savedIndex, [T]: {title: T, schema}};
    Sefaria.booksDict = {...savedBooks, [T]: 1};
    // (as on Android: the test's iOS addresses its files encoded, which the made-up listing does not)
    const {Platform} = require('react-native');
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      await FS.writeAsStringAsync(`${FS.documentDirectory}/${T}_index.json`, JSON.stringify({title: T, schema}));
      // (sections kept a chapter to a file, as Sefaria's export and the Sofer Library have them)
      await FS.writeAsStringAsync(`${FS.documentDirectory}/${T}, Genesis 2.metadata.json`, JSON.stringify({
        ref: `${T}, Genesis 2`, sections: {[`${T}, Genesis 2:4`]: {ref: `${T}, Genesis 2:4`}, [`${T}, Genesis 2:7`]: {ref: `${T}, Genesis 2:7`}}}));
      await FS.writeAsStringAsync(`${FS.documentDirectory}/${T}, Exodus 1.metadata.json`, JSON.stringify({
        ref: `${T}, Exodus 1`, sections: {[`${T}, Exodus 1:1`]: {ref: `${T}, Exodus 1:1`}}}));
      const index = await loadTextIndexOffline(T);
      expect(index.schema.nodes[0].content_counts).toEqual([0, [0, 0, 0, 1, 0, 0, 1]]);
      expect(index.schema.nodes[1].content_counts).toEqual([[1]]);
    } finally {
      Platform.OS = os;
      Sefaria._index = savedIndex;
      Sefaria.booksDict = savedBooks;
    }
  });
});
