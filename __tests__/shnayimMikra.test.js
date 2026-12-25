import {
  shnayimRef, parseShnayimRef, shnayimCalendarItem, shnayimNav, shnayimRows, shnayimContents, shnayimTitles, isShnayimRef,
} from '../learningSchedules/shnayimMikra';
import { PARSHIOT_EN, weekParshiot } from '../learningSchedules/chokDay';
import ALIYOT from '../learningSchedules/data/aliyot.json';

const day = (y, m, d) => new Date(y, m - 1, d, 12);
const titleOf = ref => ref.replace(/ \d.*$/, '');

describe('Shnayim Mikra: an aliyah a day', () => {
  test('Sunday the first aliyah, Shabbat the seventh', () => {
    const sunday = shnayimCalendarItem(day(2026, 12, 20));
    expect(sunday.refs).toEqual(['Sheet shnayim:ויחי|1']);
    expect(sunday.summary).toEqual({ en: 'Vayechi, First', he: 'ויחי, ראשון' });
    expect(shnayimCalendarItem(day(2026, 12, 25)).refs).toEqual(['Sheet shnayim:ויחי|6']);
    expect(shnayimCalendarItem(day(2026, 12, 26)).refs).toEqual(['Sheet shnayim:ויחי|7']);
  });

  test('two parshiot read together are one, with their own aliyot', () => {
    const { refs } = shnayimCalendarItem(day(2026, 3, 9));    // Monday, Vayakhel-Pekudei
    expect(refs).toEqual(['Sheet shnayim:ויקהל+פקודי|2']);
    expect(parseShnayimRef(refs[0]).range).toBe('Exodus 35:30-37:16');
    const { nav } = shnayimNav(refs[0], day(2026, 3, 9));
    expect(nav).toEqual({ prev: 'Sheet shnayim:כי תשא|2', next: 'Sheet shnayim:ויקרא|2', today: null });
  });

  test('every day of 20 years has an aliyah, in Israel and outside it', () => {
    for (const israel of [false, true]) {
      for (let d = day(2026, 1, 1); d < day(2046, 1, 1); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)) {
        const item = shnayimCalendarItem(d, { israel });
        if (!item || !parseShnayimRef(item.refs[0])) { throw new Error(`${d} ${JSON.stringify(weekParshiot(d, israel))}`); }
      }
    }
  });

  test('the table: each parsha\'s seven aliyot follow each other', () => {
    expect(Object.keys(ALIYOT)).toHaveLength(PARSHIOT_EN.length + 7);
    for (const ranges of Object.values(ALIYOT)) {
      expect(ranges).toHaveLength(7);
      ranges.slice(1).forEach((r, i) => {
        const [, c, v] = /-(\d+):(\d+)$/.exec(ranges[i]).map(Number);
        const [, c2, v2] = / (\d+):(\d+)-/.exec(r).map(Number);
        expect((c2 === c && v2 === v + 1) || (c2 === c + 1 && v2 === 1)).toBe(true);
      });
    }
  });

  test('a ref that is not one', () => {
    expect(isShnayimRef('Genesis 1')).toBe(false);
    expect(parseShnayimRef('Sheet shnayim:ויחי|8')).toBeNull();
    expect(parseShnayimRef('Sheet shnayim:בראשית+ויחי|1')).toBeNull();
  });
});

describe('Shnayim Mikra: the page', () => {
  test('each pasuk twice, then its Onkelos once', async () => {
    const sections = {
      'Genesis 47': { sectionRef: 'Genesis 47', isSectionLevel: false, next: 'Genesis 48',
        content: [27, 28, 29, 30, 31].map(n => ({ segmentNumber: String(n), he: `מז ${n}`, text: `en ${n}` })) },
      'Genesis 48': { sectionRef: 'Genesis 48', isSectionLevel: true, next: 'Genesis 49',
        content: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ segmentNumber: String(n), he: `מח ${n} {פ}<br>`, text: '' })) },
    };
    const loadSection = async r => ({ ...sections[r.split(':')[0]], requestedRef: r });
    const rows = await shnayimRows(shnayimRef('ויחי', 1), { loadSection, titleOf });
    expect(rows).toHaveLength(2 * (4 + 9));
    expect(rows[0]).toMatchObject({ type: 'ref', sourceRef: 'Genesis 47:28', he: 'מז 28', text: 'en 28', segmentNumber: '28' });
    expect(rows[0].targum).toBeUndefined();
    expect(rows[1]).toMatchObject({ sourceRef: 'Genesis 47:28', he: 'מז 28', text: '', again: true, segmentIndex: 1 });
    expect(rows[1].targum).toEqual([{ sourceRef: 'Onkelos Genesis 47:28', collectiveTitle: 'Onkelos', category: 'Targum' }]);
    expect(rows[25]).toMatchObject({ sourceRef: 'Genesis 48:9', he: 'מח 9 {פ}' });
  });

  test('null when the Chumash cannot be read', async () => {
    expect(await shnayimRows(shnayimRef('ויחי', 1), { loadSection: async () => null, titleOf })).toBeNull();
  });

  test('the seven aliyot on top, the weeks either side, today\'s, and the next aliyah at the end', () => {
    const { days, nav, following } = shnayimNav(shnayimRef('ויחי', 2), day(2026, 12, 25));
    expect(days.map(d => d.he)).toEqual(['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי']);
    expect(days.filter(d => d.active).map(d => d.key)).toEqual(['2']);
    expect(nav).toEqual({ prev: 'Sheet shnayim:ויגש|2', next: 'Sheet shnayim:שמות|2', today: 'Sheet shnayim:ויחי|6' });
    expect(following.ref).toBe('Sheet shnayim:ויחי|3');
    expect(shnayimNav(shnayimRef('ויחי', 7)).following).toBeNull();
    expect(shnayimNav(shnayimRef('בראשית', 1)).nav.prev).toBeNull();
  });

  test('its name, and the contents', () => {
    expect(shnayimTitles(shnayimRef('ויחי', 2)).he).toBe('שניים מקרא ואחד תרגום · פרשת ויחי, שני');
    const list = shnayimContents(shnayimRef(['ויקהל', 'פקודי'], 3));
    expect(list).toHaveLength(61);
    expect(list.slice(21, 25).map(p => p.he)).toEqual(['ויקהל', 'פקודי', 'ויקהל-פקודי', 'ויקרא']);
    expect(list.filter(p => p.current).map(p => p.he)).toEqual(['ויקהל-פקודי']);
  });
});
