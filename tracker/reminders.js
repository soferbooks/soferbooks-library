// The tracker's reminders (owner, 2026-12-15: "send reminders to learn thing ... add auto reminders for limmud
// yomi and mark as complete for people"): notifications the phone itself shows at their times, nothing sent
// from anywhere (react-native-notify-kit, Apache-2.0, without Firebase). The next ones are set whenever the
// app is opened or something is marked, so one for what was learned already does not come. None on Shabbos or
// Yom Tov. Not exact to the minute: that needs a permission meant for alarm clocks.
import { Alert, AppState, Platform } from 'react-native';
import strings from '../LocalizedStrings';
import Sefaria from '../sefaria';
import * as store from './store';
import { addDays, fromIso, iso, reminderTime } from './dates';
import { isDone, limudDay, markYomi, pace, progress, reviewDue, catchUpToday, itemsOf, marksOf } from './model';
import { limudOn, inIsrael } from './limud';
import { trackName, unitWord, lang } from './text';

export const PREFIX = 'tracker-';
const CHANNEL = 'tracker';
const CATEGORY = 'limud';
const DONE = 'done';
const DAYS_AHEAD = 30;
// (iOS keeps 64 at most)
const MOST = 50;
const pad = n => String(n).padStart(2, '0');

let kit;
const notifee = () => {
  if (kit === undefined) {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') { kit = null; } else { try { kit = require('react-native-notify-kit'); } catch (e) { kit = null; } }
  }
  return kit;
};

/** What a track's reminder says on `day`; null when nothing is left to say */
function lineFor(track, day, today) {
  if (track.kind === 'yomi') {
    const of = limudDay(track, day);
    const makeUp = day === today ? catchUpToday(track, today).length : 0;
    if (isDone(track, of) && !makeUp) { return null; }
    const limud = limudOn(track.yomi, day);
    const more = makeUp ? ` (+${makeUp})` : '';
    return { text: `${trackName(track)}${limud ? `: ${lang(limud)}` : ''}${more}`, limud: isDone(track, of) ? null : { id: track.id, day: of, refs: (limud && limud.refs) || [] } };
  }
  const p = progress(track);
  const due = reviewDue(track, day).length;
  const review = due ? strings.formatString(strings.tracker.to_review, { n: due }) : '';
  const learnedToday = day === today && itemsOf(track).some(i => marksOf(track, i.id).some(m => m.d === today));
  if (!p.left || learnedToday) { return review ? { text: `${trackName(track)}: ${review}` } : null; }
  const g = pace(track, day);
  const n = g && !g.late ? Math.max(1, Math.round(g.perDay)) : 0;
  const unit = g && (g.measure || track.unit);
  const amount = n && g.perDay >= 0.75 ? `${n} ${unitWord(unit, n)}` : '';
  const says = [amount, review].filter(Boolean).join(' · ');
  return { text: says ? `${trackName(track)}: ${says}` : trackName(track) };
}

const LATE = 3600000;
/** The reminders to set: [{id, at: Date, title, body, limudim: [{id, day, refs}], onlyLimud}], the soonest first */
export function planReminders(state, now, { israel = false } = {}) {
  const today = iso(now);
  const groups = new Map();
  for (let i = 0; i < DAYS_AHEAD && groups.size < MOST; i++) {
    const day = addDays(today, i);
    for (const t of state.tracks) {
      const r = t.remind;
      if (!r || t.archived || (r.days && r.days.length && !r.days.includes(fromIso(day).getDay()))) { continue; }
      const at = reminderTime(day, r, israel);
      if (!at || at <= now) { continue; }
      const line = lineFor(t, day, today);
      if (!line) { continue; }
      const id = `${PREFIX}${day}-${pad(at.getHours())}${pad(at.getMinutes())}`;
      if (!groups.has(id)) { groups.set(id, { id, at, lines: [] }); }
      groups.get(id).lines.push(line);
    }
  }
  return [...groups.values()].sort((a, b) => a.at - b.at).slice(0, MOST).map(({ id, at, lines }) => ({
    id, at, title: strings.tracker.reminder_title, body: lines.map(l => l.text).join('\n'),
    limudim: lines.map(l => l.limud).filter(Boolean), onlyLimud: lines.every(l => !!l.limud),
  }));
}

async function set() {
  const k = notifee();
  if (!k) { return; }
  const n = k.default;
  const state = store.getState();
  const wanted = state.tracks.some(t => t.remind && !t.archived);
  const old = (await n.getTriggerNotificationIds()).filter(id => id.startsWith(PREFIX));
  if (!wanted) { if (old.length) { await n.cancelTriggerNotifications(old); } return; }
  // (what the day's limud is, is in the calendar file)
  if (!Sefaria.calendar && state.tracks.some(t => t.remind && t.kind === 'yomi')) { try { await Sefaria._loadCalendar(); } catch (e) { /* the names alone */ } }
  // (Android may show one up to an hour late, to save battery: one whose time has come and is not shown yet stays)
  const now = Date.now();
  const plan = planReminders(state, new Date(now - LATE), { israel: inIsrael() }).filter(p => p.at.getTime() > now || old.includes(p.id));
  if (Platform.OS === 'android') {
    await n.createChannel({ id: CHANNEL, name: strings.tracker.reminders_channel, importance: k.AndroidImportance.DEFAULT });
  } else {
    await n.setNotificationCategories([{ id: CATEGORY, actions: [{ id: DONE, title: strings.tracker.mark_done }] }]);
  }
  const ids = new Set(plan.map(p => p.id));
  const gone = old.filter(id => !ids.has(id));
  if (gone.length) { await n.cancelTriggerNotifications(gone); }
  for (const p of plan.filter(x => x.at.getTime() > now)) {
    const withAction = p.onlyLimud && p.limudim.length > 0;
    await n.createTriggerNotification({
      id: p.id, title: p.title, body: p.body, data: { limudim: JSON.stringify(p.limudim) },
      android: {
        channelId: CHANNEL, smallIcon: 'ic_notification_learn', color: '#18345D', pressAction: { id: 'default', launchActivity: 'default' },
        style: { type: k.AndroidStyle.BIGTEXT, text: p.body },
        actions: withAction ? [{ title: strings.tracker.mark_done, pressAction: { id: DONE } }] : undefined,
      },
      ios: withAction ? { categoryId: CATEGORY } : {},
    }, { type: k.TriggerType.TIMESTAMP, timestamp: p.at.getTime(), alarmManager: { type: k.AlarmType.SET_AND_ALLOW_WHILE_IDLE } });
  }
}

let running = Promise.resolve();
let timer = null;
/** Set the reminders anew, a moment after the last change */
export function schedule(wait = 1500) {
  clearTimeout(timer);
  timer = setTimeout(() => { running = running.then(set).catch(e => console.log('tracker: reminders not set', e && e.message)); }, wait);
}

// ---------- what is pressed ----------

let wantsOpen = false;
const openers = new Set();
/** `fn` is called when a reminder was tapped, also one that opened the app */
export function onOpenTracker(fn) {
  openers.add(fn);
  if (wantsOpen) { wantsOpen = false; fn(); }
  return () => openers.delete(fn);
}
const open = () => { if (openers.size) { for (const fn of openers) { fn(); } } else { wantsOpen = true; } };

/** A notification's press, here or with the app off the screen */
export async function onNotificationEvent({ type, detail }) {
  const k = notifee();
  const n = detail && detail.notification;
  if (!k || !n || !String(n.id).startsWith(PREFIX)) { return; }
  if (type === k.EventType.ACTION_PRESS && detail.pressAction && detail.pressAction.id === DONE) {
    let limudim = [];
    try { limudim = JSON.parse((n.data && n.data.limudim) || '[]'); } catch (e) { /* an old one */ }
    await store.update(s => limudim.reduce((x, l) => markYomi(x, l.id, [{ day: l.day, refs: l.refs }], store.today()), s));
    await k.default.cancelDisplayedNotification(n.id).catch(() => {});
  } else if (type === k.EventType.PRESS) { open(); }
}

/** Before the app's screen is made (index.js): a press while the app is closed comes here */
export function registerBackground() {
  const k = notifee();
  if (k) { k.default.onBackgroundEvent(onNotificationEvent); }
}

let started = false;
/** Once, with the app's screen */
export function startReminders() {
  if (started) { return; }
  started = true;
  store.load().then(() => schedule());
  store.subscribe(() => schedule());
  AppState.addEventListener('change', s => { if (s === 'active') { store.refreshDay(); schedule(); } });
  const k = notifee();
  if (k) {
    k.default.onForegroundEvent(e => { onNotificationEvent(e); });
    k.default.getInitialNotification().then(first => {
      if (first && first.notification && String(first.notification.id).startsWith(PREFIX)) { open(); }
    }).catch(() => {});
  }
}

/** Asked only when a reminder is put on, and first saying why. Resolves to whether they can be shown */
export async function askForReminders() {
  const k = notifee();
  if (!k) { return false; }
  const { AUTHORIZED, NOT_DETERMINED } = k.AuthorizationStatus;
  const allowed = s => s.authorizationStatus >= AUTHORIZED;
  const now = await k.default.getNotificationSettings();
  if (allowed(now)) { return true; }
  const yes = await new Promise(resolve => Alert.alert(strings.tracker.reminder_why_title, strings.tracker.reminder_why, [
    { text: strings.common.not_now, style: 'cancel', onPress: () => resolve(false) },
    { text: strings.tracker.allow, onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) }));
  if (!yes) { return false; }
  const asked = await k.default.requestPermission();
  if (allowed(asked)) { return true; }
  // (refused before: the phone does not ask again, only its settings can)
  if (Platform.OS === 'android' || now.authorizationStatus !== NOT_DETERMINED) { await k.default.openNotificationSettings().catch(() => {}); }
  return false;
}

export function _reset() { kit = undefined; started = false; wantsOpen = false; openers.clear(); clearTimeout(timer); running = Promise.resolve(); }
export const _set = set;
