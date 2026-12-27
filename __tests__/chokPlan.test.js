import fs from 'fs';
import path from 'path';
import { chokPlan } from '../learningSchedules/chokPlan';
import { chokOutline, chokRows, chokItemRefs, weekKeys } from '../learningSchedules/chokSheet';
import { PARSHIOT_HE } from '../learningSchedules/chokDay';
import HAFTAROT from '../learningSchedules/data/haftarot.json';
import ALIYOT from '../learningSchedules/data/aliyot.json';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'thu_night', 'fri'];
const PAIRS = ['ויקהל+פקודי', 'תזריע+מצורע', 'אחרי מות+קדושים', 'בהר+בחוקותי', 'חוקת+בלק', 'מטות+מסעי', 'נצבים+וילך'];
const plan = (parsha, day, custom = 'ashkenazi') => chokPlan(chokOutline().days, parsha.split('+').map(p => `${p}|${day}`), { custom });
const refs = part => (part ? part.items.map(i => i.r).filter(Boolean) : null);
const open = (parts, h) => parts.find(p => p.h && p.h.startsWith(h));
const closed = (parts, name) => parts.find(p => p.closed && p.closed.startsWith(name));

describe('the haftarah by custom', () => {
  test('Shemos: the weekday Nevi\'im and the haftarah follow the custom, the other\'s closed', () => {
    const s = plan('שמות', 'sun', 'sephardi');
    expect(refs(open(s, 'נביאים'))).toEqual(['Jeremiah 1:1-6']);
    expect(refs(closed(s, 'נביאים'))).toEqual(['Isaiah 27:6-11']);
    const a = plan('שמות', 'sun', 'ashkenazi');
    expect(refs(open(a, 'נביאים'))).toEqual(['Isaiah 27:6-11']);
    expect(refs(closed(a, 'נביאים'))).toEqual(['Jeremiah 1:1-6']);
    expect(refs(open(plan('שמות', 'fri', 'sephardi'), 'הפטרה'))).toEqual(['Jeremiah 1:1-2:3']);
    expect(refs(open(plan('שמות', 'fri', 'ashkenazi'), 'הפטרה'))).toEqual(['Isaiah 27:6-28:13', 'Isaiah 29:22-23']);
  });
  test('where the custom is one, the day is the sheet\'s own', () => {
    for (const parsha of PARSHIOT_HE.filter(p => !HAFTAROT[p])) {
      for (const day of DAYS) { expect(plan(parsha, day)).toEqual(chokOutline().days[`${parsha}|${day}`].parts); }
    }
  });
  test('every parsha that differs: both are there, one open; the rest of the day is as it was', () => {
    for (const parsha of Object.keys(HAFTAROT).filter(p => !p.includes('+'))) {
      for (const custom of ['ashkenazi', 'sephardi']) {
        const day = refs(chokOutline().days[`${parsha}|fri`].parts.find(p => p.h === 'הפטרה')) ? 'fri' : 'thu_night';
        const parts = plan(parsha, day, custom);
        const [mine, other] = custom === 'ashkenazi' ? ['a', 's'] : ['s', 'a'];
        expect(refs(open(parts, 'הפטרה'))).toEqual(HAFTAROT[parsha][mine].haftarah.map(x => x.r));
        expect(refs(closed(parts, 'הפטרה'))).toEqual(HAFTAROT[parsha][other].haftarah.map(x => x.r));
        const rest = ps => ps.filter(p => !/הפטרה/.test(p.h || p.closed || 'הפטרה'));
        expect(rest(parts)).toEqual(rest(chokOutline().days[`${parsha}|${day}`].parts));
      }
    }
  });
});

describe('two parshiyos in one week (owner, 2026-12-27)', () => {
  test('Sunday to Thursday night: only the first\'s Torah; Friday: its end and all of the second\'s', () => {
    for (const pair of PAIRS) {
      const [a, b] = pair.split('+');
      for (const day of DAYS.slice(0, 6)) {
        const torah = plan(pair, day).filter(p => (p.h || '').startsWith('תורה'));
        expect(torah).toHaveLength(1);
        expect(torah[0].h).toContain(a);
      }
      const second = plan(pair, 'fri').find(p => (p.h || '').startsWith('תורה') && p.h.includes(b));
      // from the parsha's first pasuk to its last (data/aliyot.json), one passage beginning after the other
      const at = r => { const m = /^(\w+) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/.exec(r); return [[+m[2], +m[3]], [+(m[4] || m[2]), +(m[5] || m[3])]]; };
      const all = refs(second).map(at);
      const aliyot = ALIYOT[String(PARSHIOT_HE.indexOf(b))].map(at);
      expect(all[0][0]).toEqual(aliyot[0][0]);
      expect(all[all.length - 1][1]).toEqual(aliyot[6][1]);
      for (let i = 1; i < all.length; i++) {
        const [end, next] = [all[i - 1][1], all[i][0]];
        expect(next[0] === end[0] ? next[1] === end[1] + 1 : next[0] === end[0] + 1 && next[1] === 1).toBe(true);
      }
    }
  });
  test('the second\'s Mishnah and Gemara are closed under each day\'s', () => {
    for (const pair of PAIRS) {
      for (const day of DAYS.filter(d => d !== 'thu_night')) {
        const parts = plan(pair, day);
        for (const h of ['משנה', 'גמרא']) {
          const next = parts[parts.findIndex(p => p.h === h) + 1];
          expect(next.closed.startsWith(h)).toBe(true);
          expect(refs(next)).toEqual(refs(chokOutline().days[`${pair.split('+')[1]}|${day}`].parts.find(p => p.h === h)));
        }
      }
    }
  });
  test('Mishlei goes on from day to day: after Thursday\'s; Tehillim from week to week: under each day\'s', () => {
    expect(closed(plan('ויקהל+פקודי', 'mon'), 'כתובים')).toBeUndefined();
    expect(refs(closed(plan('ויקהל+פקודי', 'thu'), 'כתובים'))).toEqual(['Proverbs 20:19-24', 'Proverbs 20:25-28', 'Proverbs 20:29-21:3', 'Proverbs 21:4-9', 'Proverbs 21:10-14']);
    expect(refs(open(plan('מטות+מסעי', 'mon'), 'כתובים'))).toEqual(['Psalms 44:8-11']);
    expect(refs(closed(plan('מטות+מסעי', 'mon'), 'כתובים'))).toEqual(['Psalms 44:12-15']);
  });
  test('Halachah and Zohar after Thursday\'s, Friday\'s own on Friday, Mussar after Friday\'s', () => {
    for (const pair of PAIRS) {
      for (const h of ['הלכה', 'זוהר']) {
        for (const day of ['sun', 'mon', 'tue', 'wed']) { expect(closed(plan(pair, day), h)).toBeUndefined(); }
        expect(closed(plan(pair, 'thu'), h).items.filter(i => i.t && /יום/.test(i.t) && /<small><b>/.test(i.t))).toHaveLength(5);
        expect(closed(plan(pair, 'fri'), h).closed).not.toMatch(/כל השבוע/);
      }
      expect(closed(plan(pair, 'thu'), 'מוסר')).toBeUndefined();
      expect(closed(plan(pair, 'fri'), 'מוסר').items.filter(i => /^<small><b>יום/.test(i.t || ''))).toHaveLength(6);
    }
  });
  test('nothing of either parsha is lost in the week', () => {
    for (const pair of PAIRS) {
      const shown = new Set(DAYS.flatMap(d => plan(pair, d)).flatMap(p => p.items).map(i => i.r));
      for (const p of pair.split('+')) {
        for (const day of DAYS) {
          for (const part of chokOutline().days[`${p}|${day}`].parts.filter(x => x.h !== 'הפטרה')) {
            for (const i of part.items) { if (i.r) { expect([pair, i.r, shown.has(i.r)]).toEqual([pair, i.r, true]); } }
          }
        }
      }
    }
  });
  test('the haftarah and Nevi\'im are the one read: the second\'s, Nitzavim\'s, and Amos or Yechezkel by custom', () => {
    expect(refs(open(plan('מטות+מסעי', 'sun'), 'נביאים'))).toEqual(['Jeremiah 2:4-9']);
    expect(refs(open(plan('חוקת+בלק', 'fri'), 'הפטרה'))).toEqual(['Micah 5:6-6:8']);
    expect(refs(open(plan('נצבים+וילך', 'fri'), 'הפטרה'))).toEqual(['Isaiah 61:10-63:9']);
    expect(refs(open(plan('נצבים+וילך', 'sun'), 'נביאים'))[0]).toMatch(/^Isaiah 61:10/);
    expect(refs(open(plan('אחרי מות+קדושים', 'fri', 'ashkenazi'), 'הפטרה'))).toEqual(['Amos 9:7-15']);
    expect(refs(open(plan('אחרי מות+קדושים', 'fri', 'sephardi'), 'הפטרה'))).toEqual(['Ezekiel 20:2-20']);
    expect(refs(open(plan('אחרי מות+קדושים', 'sun', 'ashkenazi'), 'נביאים'))).toEqual(['Amos 9:7-12']);
  });
});

test('every day of 20 years has its page, in Israel and outside, by both customs', () => {
  for (const israel of [false, true]) {
    const seen = new Set();
    for (let d = 0; d < 7305; d += 7) {
      const keys = weekKeys(new Date(2026, 8, 6 + d), { israel });
      const parshiyos = [...new Set(keys.map(k => k.parsha.he))];
      expect(parshiyos.length).toBeLessThan(3);
      seen.add(parshiyos.join('+'));
    }
    for (const week of seen) {
      for (const day of DAYS) {
        for (const custom of ['ashkenazi', 'sephardi']) {
          const parts = plan(week, day, custom);
          // (Friday of a week that ends on Thursday night has no Torah left: it begins with the Mishnah)
          expect(parts.length).toBeGreaterThan(0);
          expect(parts[0].closed).toBeUndefined();
          for (const p of parts) { expect(p.items.length).toBeGreaterThan(0); }
        }
      }
    }
  }
});

test('the page: a closed part is a row to tap, its rows after it and marked; the open passages are read first', async () => {
  const read = [];
  const rows = await chokRows(['שמות|fri'], { custom: 'sephardi', readAtOnce: 1, titleOf: r => r.replace(/ [\d:ab-]+$/, ''),
    loadSection: async ref => { read.push(ref); return { sectionRef: ref.replace(/:\d+$/, ''), isSectionLevel: !/:\d+$/.test(ref), requestedRef: ref, next: null,
      content: Array.from({ length: 40 }, (_, i) => ({ segmentNumber: i + 1, he: `x${i + 1}`, text: '' })) }; } });
  const i = rows.findIndex(r => r.type === 'more');
  expect(rows[i].he).toBe('הפטרה כמנהג האשכנזים');
  expect(rows[i + 1]).toMatchObject({ under: rows[i].id, sourceRef: 'Isaiah 27:6' });
  expect(rows.filter(r => /^Jeremiah/.test(r.sourceRef || '')).every(r => !r.under)).toBe(true);
  expect(read.findIndex(r => /^Isaiah/.test(r))).toBeGreaterThan(read.findIndex(r => /^Niddah/.test(r)));
  expect(chokItemRefs(['שמות|fri'], { custom: 'sephardi' })).not.toContain('Isaiah 29:22-23');
});
