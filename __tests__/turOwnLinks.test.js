/**
 * The Tur by se'if (Sofer Library): its own links - the Beit Yosef, Bach ... moved onto the piece holding their
 * words - replace Sefaria's links into it, which count Sefaria's paragraphs (owner via Sofer, 2026-12-09:
 * "the commentary goes on the actual word").
 */
import {ownLinks, entryFor} from '../extras/sofer';
import {withExtraLinks} from '../extras/links';

describe("the Tur's own links", () => {
  it('a link the build marks "commentary" explains the passage it is on', () => {
    const files = {'Tur, Orach Chayim 25.metadata.json': {ref: 'Tur, Orach Chayim 25', links: [[
      {sourceRef: 'Beit Yosef, Orach Chayim 25:2:1', sourceHeRef: 'בית יוסף', type: 'commentary'},
      {sourceRef: 'Shulchan Arukh, Orach Chayim 25:1', sourceHeRef: 'שולחן ערוך'}]]}};
    const got = ownLinks({title: 'Tur'}, files);
    expect(got.map(l => l.r)).toEqual(['commentary', 'cite']);
    expect(got[0].a).toBe('Tur, Orach Chayim 25:1');
  });

  it('the catalogue entry keeps ownLinksOnly', () => {
    const e = entryFor({title: 'Tur', heTitle: 'טור', file: 'Tur.zip', categories: ['Halakhah'], ownLinksOnly: true});
    expect(e.ownLinksOnly).toBe(true);
  });

  it("Sefaria's links into such a book are dropped, its own kept", () => {
    const sefaria = {links: [
      {anchorRef: 'Beit Yosef, Orach Chayim 25:2:1', sourceRef: 'Tur, Orach Chayim 25:1'},
      {anchorRef: 'Beit Yosef, Orach Chayim 25:2:1', sourceRef: 'Turei Zahav on Shulchan Arukh, Orach Chayim 25:1'},
      {anchorRef: 'Beit Yosef, Orach Chayim 25:2:1', sourceRef: 'Berakhot 14a:1'}]};
    const own = [{anchorRef: 'Beit Yosef, Orach Chayim 25:2:1', sourceRef: 'Tur, Orach Chayim 25:2'}];
    const got = withExtraLinks(sefaria, own, ['Tur']).links.map(l => l.sourceRef);
    expect(got).toEqual(['Turei Zahav on Shulchan Arukh, Orach Chayim 25:1', 'Berakhot 14a:1', 'Tur, Orach Chayim 25:2']);
    // (none named: as before)
    expect(withExtraLinks(sefaria, own).links).toHaveLength(4);
  });
});
