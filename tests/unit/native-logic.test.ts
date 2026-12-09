import { describe, expect, it } from 'vitest';
import {
  keepDeliveredIds,
  notificationId,
  planTimerNotifications,
} from '../../src/lib/timer-notifications';
import { alarmWav } from '../../src/lib/alarm-sound';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../../src/lib/settings';
import { createTimer, pause, silence, tick } from '../../src/lib/timers';

const T0 = 1_800_000_000_000;

describe('timer notifications', () => {
  it('gives each timer a stable positive id', () => {
    const a = notificationId('3f2a-uuid');
    expect(a).toBe(notificationId('3f2a-uuid'));
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(2 ** 31);
    expect(notificationId('other')).not.toBe(a);
  });

  it('schedules only running timers that end in the future', () => {
    const run = createTimer('a', 'Rice', 60_000, T0);
    const paused = pause(createTimer('b', 'Stock', 60_000, T0), T0 + 1000);
    const ending = createTimer('c', 'Egg', 1000, T0);
    const plan = planTimerNotifications([run, paused, ending], T0 + 900);
    expect(plan.map((p) => p.timerId)).toEqual(['a']);
    expect(plan[0]).toMatchObject({
      title: 'Done: Rice',
      body: '1:00 timer finished.',
      at: T0 + 60_000,
    });
  });

  it('keeps delivered alerts only for timers still ringing', () => {
    const done = tick(
      [createTimer('a', 'A', 1000, T0), createTimer('b', 'B', 1000, T0)],
      T0 + 2000,
    ).timers;
    const keep = keepDeliveredIds([done[0]!, silence(done[1]!, T0 + 3000)]);
    expect([...keep]).toEqual([notificationId('a')]);
  });
});

describe('alarm sound', () => {
  it('is a valid 16-bit mono WAV under 30 seconds with sound in it', () => {
    const wav = alarmWav(2, 8000);
    const v = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.subarray(8, 12))).toBe('WAVE');
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(8000);
    expect(v.getUint32(40, true)).toBe(2 * 8000 * 2);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(v.getInt16(i, true)));
    expect(peak).toBeGreaterThan(10000);
    expect(alarmWav().length).toBeLessThan(30 * 16000 * 2 + 44);
  });
});

describe('stored settings', () => {
  it('falls back to defaults for anything missing or unknown', () => {
    expect(sanitizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(
      sanitizeSettings({
        theme: 'neon',
        units: 'imperial',
        textSize: 'xl',
        clockHandoff: 'yes',
        shortcutName: '',
      }),
    ).toEqual(DEFAULT_SETTINGS);
  });
  it('keeps valid values', () => {
    const s = sanitizeSettings({
      theme: 'dark',
      units: 'us',
      textSize: 'l',
      firstLaunchAt: 5,
      lastBackupAt: 9,
      clockHandoff: false,
      shortcutReady: true,
      shortcutName: 'Pot',
    });
    expect(s).toMatchObject({
      theme: 'dark',
      units: 'us',
      textSize: 'l',
      firstLaunchAt: 5,
      lastBackupAt: 9,
      clockHandoff: false,
      shortcutReady: true,
      shortcutName: 'Pot',
    });
  });
});
