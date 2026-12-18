// The Torah tracker: what was learned, what is left, goals, review and siyumim (owner, 2026-12-15: "i want
// to add a torah tracker to the app. this should track what u have learned and what u havent").
// Pure functions over one plain object (tracker/store.js keeps it on the phone):
//
//   {v, tracks: [{
//     id, name, kind: 'books' | 'yomi',
//     unit,                      how its sefarim are counted (structure.js UNITS)
//     scope: [{b, only?}         a sefer, or only these perakim (dapim, when counted by daf or amud)
//           | {name, parts,      a sefer the tracker does not know, of so many parts (0: one whole);
//              he, t, secs, cat}],  from the library: its title there and its parts [[en, he, ref]]; the shelf it
//                                is on, [{en, he}] (library.js). Counted by 'book', each is one whole
//     finished,                  the list the end of a sefer puts it in (SeferEnd.js)
//     yomi, weekly,              the schedule's name in the calendar (kind 'yomi'), and whether it is by the week
//     layers: [{id, name}],      what is learned of each: 't' the text itself, then the meforashim; a
//                                track of a commentary alone has no 't'. The first says what is complete.
//     goal: {when: {h: {d, m}} | {g}} | {pace: n, per: 'day' | 'week'} | null,
//     yearly, start,             begins again after its day each year; the day this round began
//     past: [{start, end, done, total, marks}],   years (yearly) or cycles (a limud yomi begun again) that ended
//     rounds: {book: [{end, marks}]},   each sefer's rounds learned before this one (chazara: owner, 2026-12-18)
//     siyumAfter,                after how many times through a sefer its siyum is (1, or 4 ...; default 1)
//     memory: {name, h: {d, m}}, remind: {h, m} | null, review: [days] | null,
//     catchUp, skipped: {day: 1}, refs: {day: [ref]}, archived,
//     marks: {itemId: {layerId: [{d, via?}]}},   each time it was learned (d null: before, no date)
//   }]}
import { bookOf, unitsOf, UNITS, shortTitle, measureOf, stretchOfRef, covered, SHEKALIM } from './structure';
import { addDays, daysBetween, fromIso, goalDay } from './dates';

export const VERSION = 1;
export const TEXT = 't';
export const emptyState = () => ({ v: VERSION, tracks: [] });

let lastId = 0;
const newId = () => { lastId = Math.max(lastId + 1, Date.now()); return lastId.toString(36); };

export const newTrack = (fields, today) => ({
  id: newId(), name: '', kind: 'books', unit: 'perek', scope: [], layers: [{ id: TEXT, name: '' }], goal: null, yearly: false,
  start: today, past: [], memory: null, remind: null, review: null, catchUp: 0, skipped: {}, refs: {}, archived: false, marks: {},
  ...fields,
});

export const unitFor = (b, unit) => {
  const allowed = b.title === SHEKALIM ? [...UNITS.bavli, 'halacha'] : UNITS[b.group];
  return allowed.includes(unit) ? unit : allowed[0];
};

// ---------- what a track is made of ----------

// (the end of a sefer whose length is not known)
const ALL = 1e9;
const ITEMS = new WeakMap();
/** [{id, book, en, he, title: {en, he}, spans: [{from, to}], weight}] */
export function itemsOf(track) {
  const cached = ITEMS.get(track.scope);
  if (cached && cached.unit === track.unit) { return cached.items; }
  const items = [];
  for (const s of track.scope) {
    if (!s.b) {
      const title = { en: s.name, he: s.he || s.name };
      const book = `x:${s.name}`;
      const count = track.unit === 'book' ? 0 : s.secs ? s.secs.length : s.parts || 0;
      if (!count) { items.push({ id: `${book}|*`, book, title, ...title, spans: [{ from: 0, to: ALL }], weight: 1, unit: 'book' }); continue; }
      for (let n = 1; n <= count; n++) {
        const [en, he, ref] = (s.secs && s.secs[n - 1]) || [String(n), String(n)];
        items.push({ id: `${book}|${n}`, book, title, en, he: he || en, ...(ref ? { ref } : {}), n, spans: [{ from: n - 1, to: n === count ? ALL : n }], weight: 1 });
      }
      continue;
    }
    const b = bookOf(s.b);
    if (!b) { continue; }
    const title = shortTitle(b);
    const unit = unitFor(b, track.unit);
    const only = s.only && s.only.length ? new Set(s.only) : null;
    const item = (u, spans, weight) => ({ id: u.id, book: s.b, title, en: u.en, he: u.he, spans, weight, unit });
    const spansOf = u => (u.from === null ? [] : [{ from: u.from, to: u.to }]);
    const units = unitsOf(s.b, unit);
    if (!only) { for (const u of units) { items.push(item(u, spansOf(u), u.weight)); } continue; }
    const perakim = unitsOf(s.b, b.group === 'halacha' ? 'siman' : 'perek').filter(p => only.has(p.n));
    if (unit === 'book') {
      if (perakim.length) {
        items.push(item(units[0], perakim.map(p => ({ from: p.from, to: p.to })), perakim.reduce((w, p) => w + p.weight, 0)));
      }
      continue;
    }
    const inside = u => (unit === 'daf' ? only.has(u.n) : unit === 'amud' ? only.has(Math.floor(u.n / 2) + 1)
      : perakim.some(p => u.from >= p.from && u.to <= p.to));
    for (const u of units.filter(inside)) { items.push(item(u, spansOf(u), u.weight)); }
  }
  ITEMS.set(track.scope, { unit: track.unit, items });
  return items;
}

/** The track's sefarim, each with its items */
export function booksOfTrack(track) {
  const out = new Map();
  for (const i of itemsOf(track)) {
    if (!out.has(i.book)) { out.set(i.book, { book: i.book, title: i.title, items: [] }); }
    out.get(i.book).items.push(i);
  }
  return [...out.values()];
}

// ---------- marks ----------

export const mainLayer = track => (track.layers[0] || { id: TEXT }).id;
export const marksOf = (track, item, layer = mainLayer(track)) => ((track.marks[item] || {})[layer] || []);
export const isDone = (track, item, layer) => marksOf(track, item, layer).length > 0;
/** Every layer of it learned (the text and all its meforashim) */
export const isWhole = (track, item) => track.layers.every(l => isDone(track, item, l.id));

const put = (state, track) => ({ ...state, tracks: state.tracks.map(t => (t.id === track.id ? track : t)) });
export const trackOf = (state, id) => state.tracks.find(t => t.id === id) || null;
const withMarks = (track, item, layer, list) => {
  const layers = { ...(track.marks[item] || {}) };
  if (list.length) { layers[layer] = list; } else { delete layers[layer]; }
  const marks = { ...track.marks };
  if (Object.keys(layers).length) { marks[item] = layers; } else { delete marks[item]; }
  return { ...track, marks };
};

/** The stretches learned of `book` in every track, for a round that began at `since` (null: ever) */
function learnedOf(state, book, since) {
  const counts = m => m.some(x => !since || (x.d && x.d >= since));
  const out = [];
  for (const t of state.tracks) {
    if (mainLayer(t) !== TEXT) { continue; }
    if (t.kind === 'yomi') {
      for (const [day, refs] of Object.entries(t.refs || {})) {
        if (!counts(marksOf(t, day, TEXT))) { continue; }
        for (const r of refs) { const s = stretchOfRef(r); if (s && s.book === book) { out.push(s); } }
      }
      continue;
    }
    for (const i of itemsOf(t)) { if (i.book === book && i.spans.length && counts(marksOf(t, i.id, TEXT))) { out.push(...i.spans); } }
  }
  return out;
}

// What was just learned here counts in the other tracks of the same sefer: Daf Yomi fills the Shas track's
// perek once all of it was learned, a perek marked fills its dapim ...
function spread(state, trackId, itemId, spansByBook, day) {
  let next = state;
  const via = `${trackId}|${itemId}`;
  for (const [book, spans] of Object.entries(spansByBook)) {
    for (const { id } of state.tracks) {
      const t = trackOf(next, id);
      if (id === trackId || t.kind !== 'books' || t.archived || mainLayer(t) !== TEXT || (t.yearly && (!day || day < t.start))) { continue; }
      const open = itemsOf(t).filter(i => i.book === book && i.spans.length && !isDone(t, i.id, TEXT)
        && i.spans.some(a => spans.some(b => a.from < b.to && b.from < a.to)));
      if (!open.length) { continue; }
      const have = learnedOf(next, book, t.yearly ? t.start : null);
      let made = t;
      for (const i of open) {
        if (i.spans.every(s => covered(s, have))) { made = withMarks(made, i.id, TEXT, [{ d: day, via }]); }
      }
      if (made !== t) { next = put(next, made); }
    }
  }
  return next;
}

const byBook = list => list.reduce((o, s) => { (o[s.book] = o[s.book] || []).push(s); return o; }, {});

/** Learned (once more, with `again`): `items` of a track, on `day` (null: before, the date not known) */
export function mark(state, trackId, items, { day, layer, again = false } = {}) {
  const track = trackOf(state, trackId);
  if (!track) { return state; }
  const l = layer || mainLayer(track);
  let made = track;
  const fresh = [];
  for (const id of items) {
    const had = marksOf(made, id, l);
    if (had.length && !again) { continue; }
    made = withMarks(made, id, l, [...had, { d: day || null }]);
    fresh.push(id);
  }
  let next = put(state, made);
  if (l !== TEXT || track.kind === 'yomi') { return next; }
  const known = new Map(itemsOf(track).map(i => [i.id, i]));
  for (const id of fresh) {
    const i = known.get(id);
    if (i && i.spans.length) { next = spread(next, trackId, id, { [i.book]: i.spans }, day || null); }
  }
  return next;
}

/** Take back the last time it was marked (and what that marked in other tracks) */
export function unmark(state, trackId, items, { layer, all = false } = {}) {
  const track = trackOf(state, trackId);
  if (!track) { return state; }
  const l = layer || mainLayer(track);
  let made = track;
  const gone = new Set();
  for (const id of items) {
    const left = all ? [] : marksOf(made, id, l).slice(0, -1);
    made = withMarks(made, id, l, left);
    if (!left.length) { gone.add(`${trackId}|${id}`); }
  }
  let next = put(state, made);
  if (l !== TEXT || !gone.size) { return next; }
  for (const t of next.tracks) {
    if (t.id === trackId) { continue; }
    let u = t;
    for (const [id, layers] of Object.entries(t.marks)) {
      const list = layers[TEXT] || [];
      if (list.some(m => gone.has(m.via))) { u = withMarks(u, id, TEXT, list.filter(m => !gone.has(m.via))); }
    }
    if (u !== t) { next = put(next, u); }
  }
  return next;
}

/** Days of a limud yomi done: `refs` is what the schedule had that day, so it counts in the other tracks */
export function markYomi(state, trackId, days, day, layer) {
  let next = state;
  for (const { day: of, refs } of days) {
    const t = trackOf(next, trackId);
    if (!t) { return state; }
    const skipped = { ...t.skipped };
    delete skipped[of];
    next = put(next, { ...t, skipped, refs: refs && refs.length ? { ...t.refs, [of]: refs } : t.refs });
    next = mark(next, trackId, [of], { day, layer });
    if (!layer || layer === TEXT) {
      next = spread(next, trackId, of, byBook((refs || []).map(stretchOfRef).filter(Boolean)), day);
    }
  }
  return next;
}

// ---------- changing the tracks ----------

export function addTrack(state, track) {
  const next = { ...state, tracks: [...state.tracks, track] };
  if (track.kind !== 'books' || mainLayer(track) !== TEXT) { return next; }
  // (what other tracks have of it already; a yearly one begins from nothing, but for this round's)
  let made = track;
  for (const { book, items } of booksOfTrack(track)) {
    const have = learnedOf(state, book, track.yearly ? track.start : null);
    if (!have.length) { continue; }
    for (const i of items) {
      if (i.spans.length && !isDone(made, i.id, TEXT) && i.spans.every(s => covered(s, have))) {
        made = withMarks(made, i.id, TEXT, [{ d: track.yearly ? track.start : null }]);
      }
    }
  }
  return put(next, made);
}

/** Change a track. Counted another way, what was learned of it stays learned */
export function updateTrack(state, id, fields) {
  const old = trackOf(state, id);
  if (!old) { return state; }
  let made = { ...old, ...fields };
  if (old.kind === 'books' && fields.unit && fields.unit !== old.unit) {
    const marks = {};
    const before = itemsOf(old);
    const now = itemsOf(made);
    const ids = new Set(now.map(i => i.id));
    for (const { id: layer } of made.layers) {
      const have = {};
      const last = {};
      for (const i of before) {
        const m = marksOf(old, i.id, layer);
        if (!m.length) { continue; }
        if (ids.has(i.id)) { marks[i.id] = { ...(marks[i.id] || {}), [layer]: m }; }
        (have[i.book] = have[i.book] || []).push(...i.spans);
        const d = m[m.length - 1].d;
        if (d && !(last[i.book] > d)) { last[i.book] = d; }
      }
      for (const i of now) {
        if ((marks[i.id] || {})[layer] || !i.spans.length || !have[i.book]) { continue; }
        if (i.spans.every(s => covered(s, have[i.book]))) { marks[i.id] = { ...(marks[i.id] || {}), [layer]: [{ d: last[i.book] || null }] }; }
      }
    }
    made = { ...made, marks };
  }
  return put(state, made);
}
export const removeTrack = (state, id) => ({ ...state, tracks: state.tracks.filter(t => t.id !== id) });

/** How much learned a change would lose (counted more widely: the dapim of a perek not finished) */
export function lostBy(state, id, fields) {
  const weigh = t => itemsOf(t).reduce((w, i) => w + (isDone(t, i.id) ? i.weight : 0), 0);
  const lost = weigh(trackOf(state, id)) - weigh(trackOf(updateTrack(state, id, fields), id));
  return lost > 0.01 ? lost : 0;
}

/** A yearly track whose day has passed begins again; the year that ended is kept */
export function rollOver(state, today) {
  let next = state;
  for (const t of state.tracks) {
    let made = t;
    while (made.yearly && made.goal && made.goal.when && made.goal.when.h) {
      const end = goalDay(made.goal.when, made.start);
      if (!end || today <= end) { break; }
      const p = progress(made);
      const year = { start: made.start, end, done: p.done, total: p.total, marks: made.marks };
      made = { ...made, past: p.done || made.past.length ? [...made.past, year] : made.past, marks: {}, start: addDays(end, 1) };
    }
    if (made !== t) { next = put(next, made); }
  }
  return next;
}

// ---------- how far ----------

/** {done, total, left, weightDone, weight, measure, percent, layers: {id: done}} of a track (or of these items) */
export function progress(track, items = track.kind === 'yomi' ? [] : itemsOf(track)) {
  const layers = Object.fromEntries(track.layers.map(l => [l.id, 0]));
  let done = 0; let weight = 0; let weightDone = 0;
  const measures = new Set();
  for (const i of items) {
    weight += i.weight;
    measures.add(i.unit ? measureOf(i.book, i.unit) : '');
    for (const l of track.layers) { if (isDone(track, i.id, l.id)) { layers[l.id] += 1; } }
    if (isDone(track, i.id)) { done += 1; weightDone += i.weight; }
  }
  const measure = measures.size === 1 ? [...measures][0] : '';
  const total = items.length;
  const part = measure ? weightDone / weight : total ? done / total : 0;
  const percent = total && done === total ? 100 : Math.min(99, Math.floor(part * 100));
  return { done, total, left: total - done, weight, weightDone, measure, layers, percent };
}

const round1 = n => Math.round(n * 10) / 10;
/**
 * Where a track stands for its goal: {end, daysLeft, perDay, measure, ahead}. perDay is what is needed
 * from today on; `ahead` how much more was learned than an even pace would have (less than 0: behind).
 */
export function pace(track, today) {
  if (!track.goal || track.kind === 'yomi') { return null; }
  const p = progress(track);
  const size = p.measure ? p.weight : p.total;
  const have = p.measure ? p.weightDone : p.done;
  // (what was learned before this round began is not part of its pace)
  let before = 0;
  for (const i of itemsOf(track)) {
    const m = marksOf(track, i.id);
    if (m.length && (!m[0].d || m[0].d < track.start)) { before += p.measure ? i.weight : 1; }
  }
  const since = Math.max(0, daysBetween(track.start, today));
  if (track.goal.pace) {
    const perDay = track.goal.pace / (track.goal.per === 'week' ? 7 : 1);
    const daysLeft = Math.ceil((size - have) / perDay);
    return { end: addDays(today, Math.max(0, daysLeft - 1)), daysLeft, perDay: round1(perDay), measure: p.measure,
      ahead: round1(have - before - Math.min(size - before, perDay * since)), estimated: true, late: false };
  }
  const end = goalDay(track.goal.when, track.start);
  if (!end) { return null; }
  const daysLeft = daysBetween(today, end) + 1;      // (today and the day itself)
  const all = daysBetween(track.start, end) + 1;
  const even = (size - before) * (all > 0 ? Math.min(1, since / all) : 1);
  return { end, daysLeft: Math.max(0, daysLeft), late: daysLeft <= 0 && p.left > 0, measure: p.measure,
    perDay: round1((size - have) / Math.max(1, daysLeft)), ahead: round1(have - before - even) };
}

/** What was learned of a track lately, as a rate a day (null: nothing with a date in those days) */
export function recentRate(track, today, days = 30) {
  const from = addDays(today, -days + 1);
  const { measure } = progress(track);
  let n = 0; let first = today;
  for (const i of itemsOf(track)) {
    const d = (marksOf(track, i.id)[0] || {}).d;
    if (d && d >= from && d <= today) { n += measure ? i.weight : 1; if (d < first) { first = d; } }
  }
  // (over a week at least: one day's learning is not yet a pace)
  return n ? { rate: n / Math.max(7, daysBetween(first, today) + 1), measure } : null;
}

// ---------- the days of a limud yomi ----------

const MOST_DAYS = 400;
/** The day a limud is kept under: the day itself, or the Shabbos of the week for a weekly one (the parsha) */
export const limudDay = (track, day) => (track.weekly ? addDays(day, 6 - fromIso(day).getDay()) : day);
/** The days (weeks) before this one not learned and not skipped, the oldest first */
export function missedDays(track, today) {
  const out = [];
  const now = limudDay(track, today);
  const first = limudDay(track, daysBetween(track.start, today) > MOST_DAYS ? addDays(today, -MOST_DAYS) : track.start);
  for (let d = first; d < now; d = addDays(d, track.weekly ? 7 : 1)) { if (!isDone(track, d) && !track.skipped[d]) { out.push(d); } }
  return out;
}
export const skipDays = (state, id, days) => {
  const t = trackOf(state, id);
  return put(state, { ...t, skipped: { ...t.skipped, ...Object.fromEntries(days.map(d => [d, 1])) } });
};
/** The missed days to make up today, when they are spread out (`catchUp` a day, those made up today counted) */
export function catchUpToday(track, today) {
  if (!track.catchUp) { return []; }
  const l = mainLayer(track);
  const made = Object.keys(track.marks).filter(d => d < limudDay(track, today) && marksOf(track, d, l).some(m => m.d === today)).length;
  return missedDays(track, today).slice(0, Math.max(0, track.catchUp - made));
}

// ---------- chazara ----------

export const REVIEW_AFTER = [1, 7, 30, 90];
/** What is due for review: learned n times, and `review[n-1]` days passed since the last one */
export function reviewDue(track, today) {
  if (!track.review || track.kind === 'yomi') { return []; }
  return itemsOf(track).filter(i => {
    const m = marksOf(track, i.id);
    const last = m.length ? m[m.length - 1].d : null;
    const after = track.review[m.length - 1];
    return last && after !== undefined && addDays(last, after) <= today;
  });
}

// ---------- rounds (chazara) ----------
// Owner, 2026-12-18: "How should chazara work? Some people do the 4x schedule before making a siyum? What about
// when someone finished like me the chok cycles and is starting it again fresh?" - "Yes, build it": each time
// through a sefer is a round; its siyum after the first, or after as many as the list says; a limud yomi begun again
// keeps the cycle that ended.

export const SIYUM_AFTER = [1, 2, 3, 4, 7, 10];
export const roundsOf = (track, book) => ((track.rounds || {})[book] || []);
/** The round of the sefer being learned now (1 the first time through) */
export const roundOf = (track, book) => roundsOf(track, book).length + 1;
export const siyumAfter = track => Math.max(1, track.siyumAfter || 1);

/** The sefer learned once more from the start: this round's marks kept among its rounds, its boxes empty */
export function startRound(state, trackId, book, today) {
  const t = trackOf(state, trackId);
  if (!t || t.kind === 'yomi') { return state; }
  const ids = itemsOf(t).filter(i => i.book === book).map(i => i.id);
  const marks = {};
  let end = null;
  for (const id of ids) {
    if (!t.marks[id]) { continue; }
    marks[id] = t.marks[id];
    for (const list of Object.values(t.marks[id])) { for (const m of list) { if (m.d && !(end > m.d)) { end = m.d; } } }
  }
  if (!Object.keys(marks).length) { return state; }
  const left = { ...t.marks };
  for (const id of ids) { delete left[id]; }
  const rounds = { ...(t.rounds || {}), [book]: [...roundsOf(t, book), { end: end || today, marks }] };
  return put(state, { ...t, marks: left, rounds });
}

/** A limud yomi begun again (a new cycle of Chok LeYisrael ...): the cycle that ended kept, the new one from today */
export function startCycle(state, trackId, today) {
  const t = trackOf(state, trackId);
  if (!t || t.kind !== 'yomi') { return state; }
  const done = Object.keys(t.marks).filter(d => isDone(t, d)).length;
  const cycle = { start: t.start, end: addDays(today, -1), done, total: Math.max(done, daysBetween(t.start, today)), marks: t.marks };
  return put(state, { ...t, past: [...(t.past || []), cycle], marks: {}, skipped: {}, catchUp: 0, start: today });
}

// ---------- siyumim ----------

/** The sefarim of a track learned whole, and those near it: {finished, near: [{title, left}]} */
export function siyumim(track) {
  const finished = []; const near = [];
  if (track.kind === 'yomi') { return { finished, near }; }
  for (const b of booksOfTrack(track)) {
    const left = b.items.filter(i => !isDone(track, i.id)).length;
    if (!left) { finished.push(b); }
    else if (left < b.items.length && left <= Math.max(1, Math.floor(b.items.length / 10))) { near.push({ ...b, left }); }
  }
  return { finished, near };
}

/** The sefarim these marks have just finished (before -> after) */
export function newlyFinished(before, after, trackId) {
  const a = trackOf(before, trackId); const b = trackOf(after, trackId);
  if (!a || !b || a.kind === 'yomi') { return { books: [], track: false }; }
  const had = new Set(siyumim(a).finished.map(x => x.book));
  // (each with its round, and whether this is its siyum: the round the list's siyum is after, or a later one)
  const books = siyumim(b).finished.filter(x => !had.has(x.book))
    .map(x => ({ ...x, round: roundOf(b, x.book), siyum: roundOf(b, x.book) >= siyumAfter(b) }));
  return { books, track: progress(a).left > 0 && progress(b).left === 0 };
}

/**
 * What could be finished for a siyum on `day`: those begun first, then the least a day
 * [{track, book, title, left, measure, perDay, begun}]
 */
export function siyumPlan(state, day, today) {
  const days = Math.max(1, daysBetween(today, day) + 1);
  const out = [];
  const seen = new Set();
  for (const t of state.tracks) {
    if (t.archived || t.kind === 'yomi') { continue; }
    for (const b of booksOfTrack(t)) {
      const p = progress(t, b.items);
      const key = `${b.book}|${mainLayer(t) === TEXT ? '' : t.id}`;
      if (!p.left || seen.has(key)) { continue; }
      seen.add(key);
      const left = p.measure ? p.weight - p.weightDone : p.left;
      out.push({ track: t.id, book: b.book, title: b.title, left: round1(left), measure: p.measure || b.items[0].unit || 'part',
        perDay: round1(Math.max(0.1, left / days)), begun: p.done > 0 });
    }
  }
  return out.sort((a, b) => (b.begun - a.begun) || (a.perDay - b.perDay));
}

// ---------- in the reader ----------

/** The units of the tracks that end in this section and are not marked: [{track, item}] */
export function endingAt(state, sectionRef) {
  const s = stretchOfRef(sectionRef) || {};
  const out = [];
  for (const t of state.tracks) {
    if (t.archived || t.kind !== 'books') { continue; }
    for (const i of itemsOf(t)) {
      if (i.ref && i.ref === sectionRef && !isDone(t, i.id)) { out.push({ track: t, item: i }); continue; }
      if (i.book !== s.book || !i.spans.length || isDone(t, i.id)) { continue; }
      const end = i.spans[i.spans.length - 1].to;
      if (end > s.from && end <= s.to) { out.push({ track: t, item: i }); }
    }
  }
  return out;
}

/** Where a whole sefer of the library stands: {track, left: [items], total, last} of the list that has it, or null */
export function seferIn(state, title) {
  let best = null;
  for (const t of state.tracks) {
    if (t.archived || t.kind !== 'books' || mainLayer(t) !== TEXT) { continue; }
    const s = t.scope.find(x => (x.b || x.t) === title);
    if (!s) { continue; }
    const items = itemsOf(t).filter(i => i.book === (s.b || `x:${s.name}`));
    const left = items.filter(i => !isDone(t, i.id));
    const last = items.reduce((d, i) => { const m = marksOf(t, i.id); const x = m.length ? m[m.length - 1].d : null; return x && !(d > x) ? x : d; }, null);
    if (items.length && (!best || left.length < best.left.length)) { best = { track: t, left, total: items.length, last }; }
  }
  return best;
}
/** A sefer finished that is in no list: put in the list of those finished, not yet marked -> {state, id, item} */
export function addFinished(state, title, today) {
  const had = state.tracks.find(t => t.finished && !t.archived);
  const made = had ? { ...had, scope: [...had.scope.filter(x => x.b !== title), { b: title }] } : newTrack({ finished: true, unit: 'book', scope: [{ b: title }] }, today);
  return { state: had ? put(state, made) : { ...state, tracks: [...state.tracks, made] }, id: made.id, item: `${title}|*` };
}
