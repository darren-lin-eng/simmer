/**
 * App state: one small observable store. Every write goes to IndexedDB first,
 * and memory is updated only after the write succeeds.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { openStore, StorageError, toStorageError, type Store } from '../storage/db';
import type { LogEntry, Recipe, TimerState } from '../lib/schema';
import * as T from '../lib/timers';
import { newId } from '../lib/ids';
import { sampleRecipes } from '../data/samples';
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings, type ThemePref } from '../lib/settings';
export type { Settings, TextSize, ThemePref } from '../lib/settings';
import { isNative } from '../native/platform';
import {
  notifyPermission,
  onNotificationTap,
  requestNotifyPermission,
  syncTimerNotifications,
  type NotifyPermission,
} from '../native/notify';
import { href, navigate } from '../ui/router';
import { clockShortcutUrl, handoffAction, isAppleMobile, openExternal } from '../lib/handoff';
import { playBurst, startAlarm, stopAlarm, unlockAudio } from '../ui/alarm';
import { planMerge, base64ToBlob, type PhotoBlob } from '../lib/backup';
import type { Backup } from '../lib/schema';

export type Persisted = 'yes' | 'no' | 'unsupported' | 'unknown';

export type AppState = {
  status: 'loading' | 'ready' | 'error';
  fatal?: string;
  recipes: Recipe[];
  log: LogEntry[];
  timers: TimerState[];
  settings: Settings;
  persisted: Persisted;
  /** A one-line problem to show at the top of the screen, such as records that could not be read. */
  notice?: string;
  announcement: string;
  routeTitle: string;
  /** Seconds of a timer waiting on the one-time Clock set-up question, if any. */
  clockPrompt?: { seconds: number };
  /** Notification permission in the installed app; 'unsupported' in a browser. */
  notify: NotifyPermission;
};

export type Result = { ok: true } | { ok: false; message: string };

let state: AppState = {
  status: 'loading',
  recipes: [],
  log: [],
  timers: [],
  settings: DEFAULT_SETTINGS,
  persisted: 'unknown',
  announcement: '',
  routeTitle: 'Simmer',
  notify: 'unsupported',
};

const listeners = new Set<() => void>();
let db: Store | undefined;

export const clock = { now: () => Date.now() };

export function getState(): AppState {
  return state;
}

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * Reads from the store and re-renders when the selected value changes.
 * The selector is read fresh on every render, so one that uses a prop (such as a recipe id)
 * always reflects the current prop, not the one from the first render.
 */
export function useApp<T>(select: (s: AppState) => T): T {
  const selectRef = useRef(select);
  selectRef.current = select;
  const [, rerender] = useState(0);
  const last = useRef<T>(select(state));
  useEffect(() => {
    const check = () => {
      const next = selectRef.current(state);
      if (!Object.is(next, last.current)) rerender((n) => n + 1);
    };
    // The store may have changed between the first render and subscribing.
    check();
    return subscribe(check);
  }, []);
  const value = select(state);
  last.current = value;
  return value;
}

export function store(): Store {
  if (!db) throw new StorageError('unavailable', 'Storage is not ready yet.');
  return db;
}

async function attempt(fn: () => Promise<void>): Promise<Result> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    const err = toStorageError(e);
    return { ok: false, message: err.message };
  }
}

/* ---------- Start-up ---------- */

export async function init(): Promise<void> {
  try {
    db = await openStore();
    const now = clock.now();
    const [recipes, log, timers, stored] = await Promise.all([
      db.recipes(),
      db.log(),
      db.timers(),
      db.meta<Partial<Settings>>('settings'),
    ]);
    let settings: Settings = sanitizeSettings(stored);
    let recipeList = recipes.items;
    if (!stored) {
      settings = { ...settings, firstLaunchAt: now };
      await db.setMeta('settings', settings);
      if (recipeList.length === 0) {
        const samples = sampleRecipes(now);
        for (const r of samples) await db.putRecipe(r);
        recipeList = samples;
      }
    }
    const skipped = recipes.skipped + log.skipped;
    set({
      status: 'ready',
      recipes: recipeList,
      log: log.items,
      timers: [],
      settings,
      notice:
        skipped > 0
          ? `${skipped} saved ${skipped === 1 ? 'item' : 'items'} could not be read and ${skipped === 1 ? 'is' : 'are'} hidden.`
          : undefined,
    });
    applyTheme(settings.theme);
    await restoreTimers(timers, now);
    void requestPersistence(!stored);
    void startNative();
    startTickLoop();
  } catch (e) {
    const err = toStorageError(e);
    set({ status: 'error', fatal: err.message });
  }
}

/** Installed app only: read notification permission and open Timers when a notification is tapped. */
async function startNative() {
  if (!isNative()) return;
  set({ notify: await notifyPermission() });
  await onNotificationTap(() => navigate(href.timers()));
}

/** Asks for notification permission the first time a timer starts in the installed app. */
async function ensureNotifyPermission() {
  if (state.notify !== 'prompt') return;
  const result = await requestNotifyPermission();
  set({ notify: result });
  syncTimerNotifications(state.timers, clock.now());
}

async function requestPersistence(firstLaunch: boolean) {
  const sm = navigator.storage;
  if (!sm?.persisted) {
    set({ persisted: 'unsupported' });
    return;
  }
  try {
    let ok = await sm.persisted();
    if (!ok && firstLaunch && sm.persist) ok = await sm.persist();
    set({ persisted: ok ? 'yes' : 'no' });
  } catch {
    set({ persisted: 'unknown' });
  }
}

export async function askPersistence(): Promise<void> {
  try {
    const ok = await navigator.storage?.persist?.();
    set({ persisted: ok ? 'yes' : 'no' });
  } catch {
    set({ persisted: 'unknown' });
  }
}

/* ---------- Settings ---------- */

let settingsWrite: Promise<unknown> = Promise.resolve();

/**
 * Settings change in memory at once, then the latest whole object is written.
 * Writes are chained, so two quick changes can never overwrite each other.
 */
function persistSettings(): Promise<void> {
  const run = settingsWrite
    .catch(() => undefined)
    .then(() => store().setMeta('settings', state.settings));
  settingsWrite = run;
  return run;
}

export async function updateSettings(patch: Partial<Settings>): Promise<Result> {
  set({ settings: { ...state.settings, ...patch } });
  if (patch.theme) applyTheme(patch.theme);
  return attempt(persistSettings);
}

let mediaListener: ((e: MediaQueryListEvent) => void) | undefined;

export function applyTheme(pref: ThemePref): void {
  try {
    localStorage.setItem('kc-theme', pref);
  } catch {
    // Theme still applies for this visit.
  }
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    const dark = pref === 'dark' || (pref === 'auto' && mq.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#021426' : '#8fd6ff');
  };
  if (mediaListener) mq.removeEventListener('change', mediaListener);
  mediaListener = undefined;
  if (pref === 'auto') {
    mediaListener = apply;
    mq.addEventListener('change', mediaListener);
  }
  apply();
}

async function markChanged() {
  set({ settings: { ...state.settings, lastChangeAt: clock.now() } });
  await persistSettings();
}

/* ---------- Recipes ---------- */

export async function saveRecipe(r: Recipe): Promise<Result> {
  return attempt(async () => {
    await store().putRecipe(r);
    const exists = state.recipes.some((x) => x.id === r.id);
    set({
      recipes: exists ? state.recipes.map((x) => (x.id === r.id ? r : x)) : [...state.recipes, r],
    });
    await markChanged();
  });
}

export async function deleteRecipe(id: string): Promise<Result> {
  return attempt(async () => {
    await store().deleteRecipe(id);
    await store().deleteMeta(`cook:${id}`);
    set({ recipes: state.recipes.filter((r) => r.id !== id) });
    await markChanged();
  });
}

/* ---------- Log ---------- */

export async function saveLog(e: LogEntry, photo?: Blob): Promise<Result> {
  return attempt(async () => {
    await store().putLog(e, photo);
    const exists = state.log.some((x) => x.id === e.id);
    set({ log: exists ? state.log.map((x) => (x.id === e.id ? e : x)) : [...state.log, e] });
    await markChanged();
  });
}

export async function deleteLog(id: string): Promise<Result> {
  return attempt(async () => {
    await store().deleteLog(id);
    set({ log: state.log.filter((x) => x.id !== id) });
    await markChanged();
  });
}

/* ---------- Backup ---------- */

export async function importBackup(b: Backup, mode: 'merge' | 'replace'): Promise<Result> {
  return attempt(async () => {
    const toBlob = (ids?: Set<string>): PhotoBlob[] =>
      b.photos
        .filter((p) => !ids || ids.has(p.id))
        .map((p) => ({ id: p.id, blob: base64ToBlob(p.data, p.type) }));
    if (mode === 'replace') {
      await store().writeAll({ recipes: b.recipes, log: b.log, photos: toBlob() }, true);
    } else {
      const plan = planMerge(state.recipes, state.log, b);
      await store().writeAll(
        { recipes: plan.recipes, log: plan.log, photos: toBlob(plan.photoIds) },
        false,
      );
    }
    const [recipes, log] = await Promise.all([store().recipes(), store().log()]);
    set({ recipes: recipes.items, log: log.items });
    await markChanged();
  });
}

export async function markBackedUp(): Promise<Result> {
  return updateSettings({ lastBackupAt: clock.now() });
}

export async function resetEverything(): Promise<Result> {
  return attempt(async () => {
    await store().clearAll();
    stopAlarm();
    const settings = { ...DEFAULT_SETTINGS, firstLaunchAt: clock.now() };
    await store().setMeta('settings', settings);
    set({ recipes: [], log: [], timers: [], settings });
    // Cancel any timer notifications still scheduled in the installed app.
    syncTimerNotifications([], clock.now());
    applyTheme('light');
  });
}

/* ---------- Timers ---------- */

let timerWrite: Promise<unknown> = Promise.resolve();

function setTimers(timers: TimerState[]) {
  set({ timers });
  syncAlarm();
  syncTimerNotifications(timers, clock.now());
  // Writes are chained so an older list never lands after a newer one.
  timerWrite = timerWrite
    .then(() => store().putTimers(timers))
    .catch((e: unknown) => {
      set({ notice: `Timers could not be saved. ${toStorageError(e).message}` });
    });
}

async function restoreTimers(saved: TimerState[], now: number) {
  if (saved.length === 0) return;
  const { timers, finished } = T.tick(saved, now);
  // Timers that finished while the app was closed, or were ringing when it closed:
  // show them as done with the true overdue time and sound the alarm once.
  const missed = timers.filter((t) => T.isRinging(t));
  const quiet = timers.map((t) => (T.isRinging(t) ? T.silence(t, now) : t));
  setTimers(quiet);
  if (missed.length > 0 || finished.length > 0) {
    playBurst();
    announce(`Finished while you were away: ${missed.map((t) => t.label).join(', ')}.`);
  }
}

export function timerById(id: string): TimerState | undefined {
  return state.timers.find((t) => t.id === id);
}

/** Starts a timer. Call from a tap handler so iOS lets the alarm play later. */
/** Starts the matching iPhone Clock timer, or asks once how to set that up. Runs inside the tap. */
/** After "Not now", the question waits until the app is opened again. */
let askedThisVisit = false;

function handOffToClock(seconds: number) {
  // The installed app rings through its own notifications; the Clock hand-off is for the web app.
  if (isNative()) return;
  const action = handoffAction(state.settings, isAppleMobile(navigator));
  if (action === 'open') openExternal(clockShortcutUrl(state.settings.shortcutName, seconds));
  else if (action === 'ask' && !askedThisVisit) {
    askedThisVisit = true;
    set({ clockPrompt: { seconds } });
  }
}

/** Answers the one-time question. "ready" also starts the Clock timer for the waiting timer. */
export function answerClockPrompt(answer: 'ready' | 'later' | 'off'): void {
  const waiting = state.clockPrompt;
  set({ clockPrompt: undefined });
  if (answer === 'ready') {
    void updateSettings({ shortcutReady: true, clockHandoff: true });
    if (waiting) openExternal(clockShortcutUrl(state.settings.shortcutName, waiting.seconds));
  } else if (answer === 'off') {
    void updateSettings({ clockHandoff: false });
  }
}

export function startTimer(
  label: string,
  durationMs: number,
  link?: { recipeId?: string; stepId?: string },
): Result & { id?: string } {
  unlockAudio();
  const v = T.validateDuration(durationMs);
  if (!v.ok) return v;
  const id = newId();
  const t = T.createTimer(
    id,
    label.trim() || T.nextDefaultLabel(state.timers),
    durationMs,
    clock.now(),
    link,
  );
  setTimers([...state.timers, t]);
  handOffToClock(durationMs / 1000);
  void ensureNotifyPermission();
  ensureTicking();
  return { ok: true, id };
}

function update(id: string, fn: (t: TimerState, now: number) => TimerState) {
  unlockAudio();
  const now = clock.now();
  setTimers(state.timers.map((t) => (t.id === id ? fn(t, now) : t)));
  ensureTicking();
}

export const timerActions = {
  pause: (id: string) => update(id, T.pause),
  resume: (id: string) => update(id, T.resume),
  restart: (id: string) => update(id, T.restart),
  add: (id: string, ms: number) => update(id, (t, now) => T.addTime(t, ms, now)),
  silence: (id: string) => update(id, T.silence),
  remove: (id: string) => {
    setTimers(state.timers.filter((t) => t.id !== id));
  },
  silenceAll: () => {
    const now = clock.now();
    setTimers(state.timers.map((t) => T.silence(t, now)));
  },
};

/* The tick loop: ~250 ms while any timer is on the board, plus an immediate check on return. */

let tickHandle: ReturnType<typeof setInterval> | undefined;
const nowListeners = new Set<(now: number) => void>();
let lastNow = Date.now();

export function subscribeNow(l: (now: number) => void): () => void {
  nowListeners.add(l);
  return () => nowListeners.delete(l);
}

export function currentNow(): number {
  return lastNow;
}

function runTick() {
  const now = clock.now();
  lastNow = now;
  const { timers, finished } = T.tick(state.timers, now);
  if (finished.length > 0) {
    setTimers(timers);
    announce(
      finished.length === 1
        ? `Timer done: ${finished[0]?.label ?? ''}.`
        : `Timers done: ${finished.map((t) => t.label).join(', ')}.`,
    );
  }
  for (const l of nowListeners) l(now);
  if (state.timers.length === 0 && tickHandle !== undefined) {
    clearInterval(tickHandle);
    tickHandle = undefined;
  }
}

function ensureTicking() {
  runTick();
  if (tickHandle === undefined && state.timers.length > 0) tickHandle = setInterval(runTick, 250);
}

function startTickLoop() {
  const wake = () => ensureTicking();
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('focus', wake);
  ensureTicking();
}

function syncAlarm() {
  if (state.timers.some(T.isRinging)) startAlarm();
  else stopAlarm();
}

export function announce(text: string): void {
  // Clearing first makes screen readers repeat an identical message.
  set({ announcement: '' });
  setTimeout(() => set({ announcement: text }), 50);
}

export function setRouteTitle(title: string): void {
  if (state.routeTitle !== title) set({ routeTitle: title });
}

export function dismissNotice(): void {
  set({ notice: undefined });
}
