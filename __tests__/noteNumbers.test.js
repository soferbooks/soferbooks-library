/**
 * The open commentary's numbers in the main text (reader/noteNumbers.js, reader/glossPlace.js,
 * reader/noteMarks.js; owner, 2026-12-15).
 */
import { editionOffsets, noteLabels, noteTags, pairNotes, withNoteNumbers } from '../reader/noteNumbers';
import { insertAfterWords, isPrintedGloss, placeGloss, readGloss } from '../reader/glossPlace';
import { labelText, withLabel } from '../reader/noteMarks';
import { markAtPoint, markPlaces, marksOf } from '../reader/markAtPoint';
import { onlineText } from '../reader/onlineMarks';
import { key, tokens } from '../extras/wordmatch';

const encode = n => ['', 'א', 'ב', 'ג', 'ד', 'ה'][n] || String(n);
const src = (collectiveTitle, textTitle = null, heTitle = null) => ({ collectiveTitle, textTitle, heTitle });
const shown = html => html.replace(/<sup class="noteNumber"[^>]*>([^<]*)<\/sup>/g, '[$1]').replace(/<[^>]*>/g, '');

// (as stored on the phone: no </i>; the Mishnah Berurah's tag without its first quotation mark)
const SA = '<i data-commentator="Be\'er HaGolah" data-label="א" data-order="1"><i data-commentator="Turei Zahav" data-order="1">יתגבר '
  + '<i data-commentator=Mishnah Berurah" data-label="א">לעבודת בוראו <i data-commentator="Turei Zahav" data-order="2"></i>שיהא';

describe('the marks drawn', () => {
  it('only the open commentary\'s, stored with </i> or without', () => {
    expect(shown(withNoteNumbers(SA, src('Turei Zahav'), { encode }))).toBe('יתגבר[א] לעבודת בוראו שיהא[ב]');
    expect(shown(withNoteNumbers(SA, src('Mishnah Berurah'), { encode }))).toBe('יתגבר לעבודת[א] בוראו שיהא');
    expect(shown(withNoteNumbers(SA, src('Turei Zahav'), { hebrew: false }))).toContain('יתגבר[1]');
  });
  it('a commentary without marks, and no commentary, leave the text as it is', () => {
    expect(withNoteNumbers(SA, src('Rashi'), { encode })).toBe(SA);
    expect(withNoteNumbers(SA, null)).toBe(SA);
    expect(withNoteNumbers('בראשית ברא', src('Rashi'))).toBe('בראשית ברא');
  });
  it('the Tur\'s Bach by its first number; R\' Hartman\'s by his own', () => {
    const tur = '<i data-commentator="Bach" data-order="1.1">וימהר <i data-commentator="Bach" data-order="2.1">ולא';
    expect(shown(withNoteNumbers(tur, src('Bach'), { encode }))).toBe('וימהר[א] ולא[ב]');
    const maharal = 'כבוד<i data-commentator="Notes by Rabbi Yehoshua Hartman" data-label="8"></i> אלקים';
    expect(shown(withNoteNumbers(maharal, src('Notes by Rabbi Yehoshua Hartman'), { encode }))).toBe('כבוד[8] אלקים');
  });
  it('after the word it stands before, as a footnote, its stop left out; left where it is already after one', () => {
    const t = n => `<i data-commentator="Magen Avraham" data-order="${n}">`;
    const at = html => shown(withNoteNumbers(html, src('Magen Avraham'), { encode }));
    expect(at(`מיושב (${t(1)}טור) אלא ${t(2)}ד\' אמות: ${t(3)}<b>הגה.</b> ויכסה`)).toBe('מיושב (טור[א]) אלא ד\'[ב] אמות: הגה[ג]. ויכסה');
    expect(at(`סעיפים:${t(1)}<br>יתגבר כארי`)).toBe('סעיפים:יתגבר[א] כארי');
    expect(at(`דבר${t(1)}. במדרש${t(2)} ארץ`)).toBe('דבר[א]. במדרש[ב] ארץ');
    expect(at(`${t(1)}${t(2)}לא&nbsp;ילבש`)).toBe('לא[א][ב]&nbsp;ילבש');
    expect(at(`סוף ${t(1)}`)).toBe('סוף [א]');
  });
  it('names the tags spell otherwise', () => {
    for (const [tag, title] of [['Pithei Teshuva', 'Pitchei Teshuva'], ['Shiltei HaGiborim on', 'Shiltei HaGiborim'],
      ['Darchei Moshe', 'Darkhei Moshe'], ['Beit_Yosef', 'Beit Yosef'], ['Urim VeTumim, Tumim', 'Urim VeTumim']]) {
      expect(noteTags(`<i data-commentator="${tag}" data-order="1">`, src(title))).toHaveLength(1);
    }
    expect(noteTags('<i data-commentator="Beit Yosef" data-order="1">', src('Beit Shmuel'))).toHaveLength(0);
  });
  it('an edition\'s notes run on through the section', () => {
    const note = n => `<i data-commentator="הערות" data-order="${n}"></i>`;
    const rows = [{ he: `א${note(1)} ב${note(2)}` }, { he: 'ג' }, { he: `ד${note(1)}` }];
    const s = src("Editor's Notes", null, 'הערות המהדיר');
    expect(editionOffsets(rows, s)).toEqual([0, 2, 2]);
    expect(shown(withNoteNumbers(rows[2].he, s, { offset: 2, encode }))).toBe('ד[3]');
    expect(noteLabels(rows[0].he, s, ['הערות המהדיר על שובו לכם לאהליכם, S2, S6 1'], {})).toEqual({ 'הערות המהדיר על שובו לכם לאהליכם, S2, S6 1': ['1', '2'] });
    expect(editionOffsets(rows, src('Rashi'))).toBeNull();
  });
});

describe('which note has which number', () => {
  const tags = (...orders) => orders.map(o => ({ order: String(o), label: '', name: 'x' }));
  it('by the number in its ref: the last, or before the note\'s own paragraphs', () => {
    expect(pairNotes(["Turei Zahav on Shulchan Arukh, Yoreh De'ah 87:4"], tags(3, 4), "Shulchan Arukh, Yoreh De'ah 87:3"))
      .toEqual({ "Turei Zahav on Shulchan Arukh, Yoreh De'ah 87:4": 1 });
    expect(pairNotes(['Bach, Orach Chayim 2:3:1', 'Bach, Orach Chayim 2:2:1'], tags('1.1', '2.1', '3.1'), 'Tur, Orach Chayim 2:1'))
      .toEqual({ 'Bach, Orach Chayim 2:3:1': 2, 'Bach, Orach Chayim 2:2:1': 1 });
    expect(pairNotes(['Mishnah Berurah 2:10'], [{ order: '', label: 'ט', name: 'x' }, { order: '', label: 'י', name: 'x' }], 'Shulchan Arukh, Orach Chayim 2:6'))
      .toEqual({ 'Mishnah Berurah 2:10': 1 });
  });
  it('not a note of another siman or another part that is linked here too', () => {
    expect(pairNotes(['Magen Avraham 91:3'], tags(3, 4), 'Shulchan Arukh, Orach Chayim 2:6')).toEqual({});
    expect(pairNotes(["Siftei Kohen on Shulchan Arukh, Yoreh De'ah 1:5:1"], tags(5), 'Shulchan Arukh, Choshen Mishpat 1:5')).toEqual({});
  });
  it('on the Rif\'s page, where the numbers are another count, in their order or not at all', () => {
    expect(pairNotes(['Shiltei HaGiborim on Berakhot 2a:3', 'Shiltei HaGiborim on Berakhot 2a:2'], tags(1, 2), 'Rif Berakhot 2a:4'))
      .toEqual({ 'Shiltei HaGiborim on Berakhot 2a:2': 0, 'Shiltei HaGiborim on Berakhot 2a:3': 1 });
    expect(pairNotes(['Shiltei HaGiborim on Berakhot 2a:2', 'Shiltei HaGiborim on Berakhot 2a:3'], tags(2), 'Rif Berakhot 2a:4')).toEqual({});
  });
});

describe('the Bach and Gilyon HaShas on the Gemara', () => {
  const at = (gloss, text) => {
    const words = tokens(text);
    const p = placeGloss(readGloss(gloss), words.map(key));
    return p < 0 ? null : words[p];
  };
  it('only these glosses; not Rashi or Tosafos', () => {
    expect(isPrintedGloss(src(null, 'הגהות הב״ח על מסכת ברכות'))).toBe(true);
    expect(isPrintedGloss(src('Gilyon HaShas'))).toBe(true);
    for (const t of ['Rashi', 'Tosafot', 'Rashba', 'Ritva', 'Chiddushei Rabbi Akiva Eiger', 'Bach']) { expect(isPrintedGloss(src(t))).toBe(false); }
  });
  it('on the corrected word, or after the words quoted', () => {
    expect(at('<b>(א)</b> <b>גמ\'</b> מהו שיפסיק <b>מי</b> אמרינן:', 'בְּהַלֵּל וּבַמְּגִילָּה מַהוּ שֶׁיַּפְסִיק אָמְרִינַן קַל וָחוֹמֶר')).toBe('אָמְרִינַן');
    expect(at('<b>שם וכן הוא אומר ועצת אחיתופל כו\'.</b> עיין תשובת רשב"א', 'וְכֵן הוּא אוֹמֵר ״וַעֲצַת אֲחִיתֹפֶל אֲשֶׁר יָעַץ')).toBe('אֲחִיתֹפֶל');
  });
  it('nowhere when it is on Rashi or Tosafos, is not found, or is found twice', () => {
    expect(readGloss('<b>(ב)</b> <b>רש"י</b> ד"ה מברייתא וכו\' שהכהנים')).toBeNull();
    expect(readGloss('<b>(ג)</b> <b>תוס\'</b> ד"ה דילמא')).toBeNull();
    expect(at('<b>גמ\' טהר יומא.</b>', 'מאימתי קורין את שמע')).toBeNull();
    expect(at('<b>גמ\' אמר רבא.</b>', 'אמר רבא הלכה אמר רבא')).toBeNull();
  });
  it('the mark goes after its word, the text otherwise the same', () => {
    expect(insertAfterWords('<b>תנא</b> היכא, קאי', [{ word: 1, html: '^' }])).toBe('<b>תנא</b> היכא,^ קאי');
    expect(insertAfterWords('א ב', [])).toBe('א ב');
  });
});

describe('the number on the note', () => {
  it('before it; several notes of one paragraph each with its own', () => {
    expect(withLabel('ט"ז', 'א')).toBe('<span class="noteLabel">א</span> ט"ז');
    expect(withLabel('א ב', ['3', '4'], ['א', 'ב'])).toBe('<div class="notePart" data-part="0"><span class="noteLabel">3</span> א</div><div class="notePart" data-part="1"><span class="noteLabel">4</span> ב</div>');
    expect(withLabel('א ב', null)).toBe('א ב');
    expect(labelText(['3', '4', '5'])).toBe('3–5');
  });
  it('not twice, where the note opens with it', () => {
    expect(withLabel('<b>(1)</b> יעמוד', '1')).toBe('<b>(1)</b> יעמוד');
    expect(withLabel('א. יתגבר', 'א')).toBe('א. יתגבר');
    expect(withLabel('(2) יעמוד', '1')).toContain('noteLabel');
    expect(withLabel('א יתגבר', 'א')).toContain('noteLabel');
  });
});

describe('a text read online', () => {
  it('keeps the commentaries\' marks; its footnotes and page overlays are taken out, with all that is in them', () => {
    const mark = '<i data-commentator="Turei Zahav" data-order="1"></i>';
    expect(onlineText([`לא${mark} ילבש`, 'When God<sup class="footnote-marker">a</sup><i class="footnote">Or <i>In the</i> <b>beginning</b></i> began <i>to</i> create']))
      .toEqual([`לא${mark} ילבש`, 'When God began <i>to</i> create']);
    expect(onlineText('א<i data-overlay="Vilna Pages" data-value="2a"></i>ב')).toBe('אב');
  });
  it('one left open is not cut short', () => {
    expect(onlineText('a<i class="footnote">b c')).toBe('a<i class="footnote">b c');
    expect(onlineText(undefined)).toBeUndefined();
  });
});

describe('which number was tapped', () => {
  const m = t => `\u202F${t}\u202F`;
  // (10 points a letter; the first line stretched from 125 to 165, the second not)
  const lines = [
    { text: `אאאא ${m('א')}בבב גגג `, x: 40, y: 0, width: 125, height: 30 },
    { text: `דדד${m('ב')}`, x: 120, y: 30, width: 45, height: 30 },
  ];
  const box = { width: 165, hebrew: true, justified: true, count: 2 };
  it('each number\'s place on its line, from the right in Hebrew, with the line stretched', () => {
    const [a, b] = markPlaces(lines, box);
    expect(Math.round(a.x)).toBe(99);
    expect(Math.round(b.x)).toBe(129);
  });
  it('the nearest within reach, on its own line; else none', () => {
    expect(markAtPoint(lines, { x: 100, y: 15 }, box)).toBe(0);
    expect(markAtPoint(lines, { x: 120, y: 45 }, box)).toBe(1);
    expect(markAtPoint(lines, { x: 20, y: 15 }, box)).toBe(-1);
    expect(markAtPoint(lines, { x: 93, y: 15 }, { ...box, count: 3 })).toBe(-1);
  });
  it('what each is of', () => {
    expect(marksOf('א<sup class="noteNumber" data-note="0">א</sup> ב<sup class="noteNumber" data-ref="Bach &amp; x 2a:1">ב</sup>'))
      .toEqual([{ note: 0 }, { ref: 'Bach & x 2a:1' }]);
    expect(marksOf('בראשית')).toEqual([]);
  });
});
