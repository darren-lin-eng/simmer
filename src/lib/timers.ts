/**
 * Timer engine. Pure functions over TimerState with the current time passed in.
 * Running timers store an absolute end time; nothing counts down by decrementing.
 */
import { LIMITS, type TimerState } from './schema';

export const MAX_MS = LIMITS.maxTimerSeconds * 1000;

export type TimerError = { ok: false; message: string };

export function validateDuration(ms: number): TimerError | { ok: true } {
  if (!Number.isFinite(ms) || ms < 1000) {
    return { ok: false, message: 'Set at least 1 second.' };
  }
  if (ms > MAX_MS) return { ok: false, message: 'The longest timer is 99:59:59.' };
  return { ok: true };
}

export function createTimer(
  id: string,
  label: string,
  durationMs: number,
  now: number,
  link?: { recipeId?: string; stepId?: string },
): TimerState {
  const v = validateDuration(durationMs);
  if (!v.ok) throw new RangeError(v.message);
  const t: TimerState = {
    id,
    label,
    durationMs: Math.round(durationMs),
    endsAt: now + Math.round(durationMs),
    status: 'running',
  };
  if (link?.recipeId) t.recipeId = link.recipeId;
  if (link?.stepId) t.stepId = link.stepId;
  return t;
}

/** Remaining time, never negative and never more than the timer's length, even if the clock moved. */
export function remainingMs(t: TimerState, now: number): number {
  if (t.status === 'done') return 0;
  if (t.status === 'paused') return clamp(t.remainingMs ?? 0, 0, t.durationMs);
  return clamp((t.endsAt ?? now) - now, 0, t.durationMs);
}

/** How long a finished timer has been over. Never negative. */
export function overdueMs(t: TimerState, now: number): number {
  if (t.status !== 'done' || t.endsAt === undefined) return 0;
  return Math.max(0, now - t.endsAt);
}

export function pause(t: TimerState, now: number): TimerState {
  if (t.status !== 'running') return t;
  const { endsAt: _e, ...rest } = t;
  return { ...rest, status: 'paused', remainingMs: remainingMs(t, now) };
}

export function resume(t: TimerState, now: number): TimerState {
  if (t.status !== 'paused') return t;
  const { remainingMs: r, ...rest } = t;
  return { ...rest, status: 'running', endsAt: now + (r ?? 0) };
}

export function restart(t: TimerState, now: number): TimerState {
  const { remainingMs: _r, silencedAt: _s, ...rest } = t;
  return { ...rest, status: 'running', endsAt: now + t.durationMs };
}

/**
 * Adds time. The timer's length grows by the same amount, capped at 99:59:59.
 * A finished timer starts again with just the added time.
 */
export function addTime(t: TimerState, ms: number, now: number): TimerState {
  if (t.status === 'done') {
    const { remainingMs: _r, silencedAt: _s, ...rest } = t;
    const d = Math.min(ms, MAX_MS);
    return { ...rest, status: 'running', durationMs: d, endsAt: now + d };
  }
  const left = remainingMs(t, now);
  const add = Math.max(0, Math.min(ms, MAX_MS - left));
  const durationMs = Math.min(MAX_MS, Math.max(t.durationMs, left) + add);
  if (t.status === 'paused') return { ...t, durationMs, remainingMs: left + add };
  return { ...t, durationMs, endsAt: now + left + add };
}

export function silence(t: TimerState, now: number): TimerState {
  if (t.status !== 'done' || t.silencedAt !== undefined) return t;
  return { ...t, silencedAt: now };
}

export function isRinging(t: TimerState): boolean {
  return t.status === 'done' && t.silencedAt === undefined;
}

/**
 * Moves every running timer whose end time has passed to "done".
 * Returns the same array object when nothing changed.
 */
export function tick(
  timers: TimerState[],
  now: number,
): { timers: TimerState[]; finished: TimerState[] } {
  const finished: TimerState[] = [];
  let changed = false;
  const next = timers.map((t) => {
    if (t.status === 'running' && t.endsAt !== undefined && t.endsAt <= now) {
      changed = true;
      const done: TimerState = { ...t, status: 'done' };
      finished.push(done);
      return done;
    }
    return t;
  });
  return { timers: changed ? next : timers, finished };
}

/** "Timer 1", "Timer 2"… using the lowest number not already on the board. */
export function nextDefaultLabel(timers: TimerState[]): string {
  const used = new Set(timers.map((t) => t.label));
  for (let i = 1; ; i++) {
    const label = `Timer ${i}`;
    if (!used.has(label)) return label;
  }
}

/** 9:05, 1:02:03. Seconds are rounded up while counting down so 0:00 only shows at the end. */
export function formatClock(ms: number, roundUp = true): string {
  const total = roundUp ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
  const s = Math.max(0, total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const ss = String(sec).padStart(2, '0');
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  return `${m}:${ss}`;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
