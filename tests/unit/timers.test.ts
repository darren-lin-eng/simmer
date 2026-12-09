import { describe, expect, it } from 'vitest';
import {
  addTime,
  createTimer,
  formatClock,
  isRinging,
  MAX_MS,
  nextDefaultLabel,
  overdueMs,
  pause,
  remainingMs,
  restart,
  resume,
  silence,
  tick,
  validateDuration,
} from '../../src/lib/timers';

const T0 = 1_700_000_000_000;

describe('timer engine', () => {
  it('runs from an absolute end time', () => {
    const t = createTimer('a', 'Rice', 60_000, T0);
    expect(t).toMatchObject({ status: 'running', endsAt: T0 + 60_000 });
    expect(remainingMs(t, T0 + 15_000)).toBe(45_000);
  });

  it('pauses and resumes without losing time', () => {
    let t = createTimer('a', 'Rice', 60_000, T0);
    t = pause(t, T0 + 20_000);
    expect(t.status).toBe('paused');
    expect(t.endsAt).toBeUndefined();
    expect(remainingMs(t, T0 + 999_999)).toBe(40_000);
    t = resume(t, T0 + 100_000);
    expect(t.endsAt).toBe(T0 + 140_000);
    expect(remainingMs(t, T0 + 110_000)).toBe(30_000);
  });

  it('adds time to running, paused and done timers', () => {
    let t = createTimer('a', 'x', 60_000, T0);
    t = addTime(t, 60_000, T0 + 30_000);
    expect(remainingMs(t, T0 + 30_000)).toBe(90_000);
    t = pause(t, T0 + 30_000);
    t = addTime(t, 300_000, T0 + 40_000);
    expect(remainingMs(t, T0)).toBe(390_000);
    const done = tick([createTimer('b', 'y', 1000, T0)], T0 + 5000).timers[0]!;
    const again = addTime(done, 60_000, T0 + 5000);
    expect(again).toMatchObject({ status: 'running', endsAt: T0 + 65_000, durationMs: 60_000 });
  });

  it('caps at 99:59:59', () => {
    let t = createTimer('a', 'x', MAX_MS - 10_000, T0);
    t = addTime(t, 300_000, T0);
    expect(remainingMs(t, T0)).toBe(MAX_MS);
  });

  it('restarts with its full length and clears the alarm state', () => {
    let t = createTimer('a', 'x', 5000, T0);
    t = tick([t], T0 + 6000).timers[0]!;
    t = silence(t, T0 + 7000);
    t = restart(t, T0 + 8000);
    expect(t).toMatchObject({ status: 'running', endsAt: T0 + 13_000 });
    expect(t.silencedAt).toBeUndefined();
  });

  it('finishes timers and reports which finished, two in the same tick', () => {
    const a = createTimer('a', 'A', 10_000, T0);
    const b = createTimer('b', 'B', 10_000, T0);
    const c = createTimer('c', 'C', 20_000, T0);
    const r = tick([a, b, c], T0 + 10_000);
    expect(r.finished.map((t) => t.id)).toEqual(['a', 'b']);
    expect(r.timers[2]!.status).toBe('running');
    const same = tick(r.timers, T0 + 10_001);
    expect(same.timers).toBe(r.timers);
    expect(same.finished).toEqual([]);
  });

  it('counts up after finishing, and silencing does not dismiss', () => {
    let t = createTimer('a', 'x', 10_000, T0);
    t = tick([t], T0 + 52_000).timers[0]!;
    expect(overdueMs(t, T0 + 52_000)).toBe(42_000);
    expect(isRinging(t)).toBe(true);
    t = silence(t, T0 + 53_000);
    expect(isRinging(t)).toBe(false);
    expect(overdueMs(t, T0 + 60_000)).toBe(50_000);
  });

  it('expired while away shows the true overdue time', () => {
    const t = createTimer('a', 'x', 60_000, T0);
    const later = T0 + 60_000 + 3_600_000;
    const done = tick([t], later).timers[0]!;
    expect(done.status).toBe('done');
    expect(formatClock(overdueMs(done, later), false)).toBe('1:00:00');
  });

  it('clamps when the device clock changes', () => {
    const t = createTimer('a', 'x', 60_000, T0);
    // Clock moved back an hour: never more than the timer's length.
    expect(remainingMs(t, T0 - 3_600_000)).toBe(60_000);
    // Clock moved forward past the end: never negative.
    expect(remainingMs(t, T0 + 3_600_000)).toBe(0);
    const done = tick([t], T0 + 60_000).timers[0]!;
    expect(overdueMs(done, T0 - 1000)).toBe(0);
  });

  it('rejects zero and too-long durations', () => {
    expect(validateDuration(0).ok).toBe(false);
    expect(validateDuration(999).ok).toBe(false);
    expect(validateDuration(1000).ok).toBe(true);
    expect(validateDuration(MAX_MS).ok).toBe(true);
    expect(validateDuration(MAX_MS + 1000).ok).toBe(false);
    expect(() => createTimer('a', 'x', 0, T0)).toThrow();
  });

  it('handles many timers', () => {
    const ts = Array.from({ length: 25 }, (_, i) =>
      createTimer(String(i), `T${i}`, (i + 1) * 1000, T0),
    );
    const r = tick(ts, T0 + 10_000);
    expect(r.finished).toHaveLength(10);
  });

  it('labels and clocks', () => {
    expect(nextDefaultLabel([])).toBe('Timer 1');
    expect(
      nextDefaultLabel([
        createTimer('a', 'Timer 1', 1000, T0),
        createTimer('b', 'Timer 3', 1000, T0),
      ]),
    ).toBe('Timer 2');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(1)).toBe('0:01');
    expect(formatClock(59_001)).toBe('1:00');
    expect(formatClock(3_723_000)).toBe('1:02:03');
    expect(formatClock(MAX_MS)).toBe('99:59:59');
  });
});
