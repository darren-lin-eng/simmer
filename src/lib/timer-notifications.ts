/** Which timer notifications should exist right now. Pure, so it is tested without a phone. */
import type { TimerState } from './schema';
import { formatClock, isRinging } from './timers';

export type PlannedNotification = {
  id: number;
  timerId: string;
  title: string;
  body: string;
  at: number;
};

/** A stable positive 31-bit id for a timer, as iOS notification ids must be numbers here. */
export function notificationId(timerId: string): number {
  let h = 2166136261;
  for (let i = 0; i < timerId.length; i++) {
    h ^= timerId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483647 || 1;
}

/** Running timers that end in the future each get one notification at their end time. */
export function planTimerNotifications(timers: TimerState[], now: number): PlannedNotification[] {
  return timers
    .filter((t) => t.status === 'running' && t.endsAt !== undefined && t.endsAt > now + 250)
    .map((t) => ({
      id: notificationId(t.id),
      timerId: t.id,
      title: `Done: ${t.label}`,
      body: `${formatClock(t.durationMs)} timer finished.`,
      at: t.endsAt as number,
    }));
}

/** Delivered notifications that should stay on screen: only timers still ringing. */
export function keepDeliveredIds(timers: TimerState[]): Set<number> {
  return new Set(timers.filter(isRinging).map((t) => notificationId(t.id)));
}
