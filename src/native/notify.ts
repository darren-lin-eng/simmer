/**
 * Native timer notifications (installed iPhone app only). Every change to the timer board
 * calls syncTimerNotifications, which reschedules exactly the running timers, so pausing,
 * adding time or deleting a timer always cancels or moves its notification.
 * Local notifications need no server and no paid Apple account.
 */
import type { TimerState } from '../lib/schema';
import { keepDeliveredIds, planTimerNotifications } from '../lib/timer-notifications';
import { ALARM_FILE, alarmWav, toBase64 } from '../lib/alarm-sound';
import { isNative } from './platform';

type LN = (typeof import('@capacitor/local-notifications'))['LocalNotifications'];

let plugin: Promise<LN> | undefined;
function ln(): Promise<LN> {
  plugin ??= import('@capacitor/local-notifications').then((m) => m.LocalNotifications);
  return plugin;
}

export type NotifyPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

export async function notifyPermission(): Promise<NotifyPermission> {
  if (!isNative()) return 'unsupported';
  try {
    const p = await (await ln()).checkPermissions();
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'unsupported';
  }
}

/** Asks iOS once; after a "Don't Allow" only iPhone Settings can turn it back on. */
export async function requestNotifyPermission(): Promise<NotifyPermission> {
  if (!isNative()) return 'unsupported';
  try {
    const p = await (await ln()).requestPermissions();
    return p.display === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

let soundReady: Promise<string | undefined> | undefined;

/**
 * iOS plays a custom notification sound from the app's Library/Sounds folder.
 * The alarm is generated and written there once; if that fails, the default sound is used.
 */
function alarmSound(): Promise<string | undefined> {
  soundReady ??= (async () => {
    try {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const path = `Sounds/${ALARM_FILE}`;
      try {
        await Filesystem.stat({ path, directory: Directory.Library });
      } catch {
        await Filesystem.writeFile({
          path,
          directory: Directory.Library,
          data: toBase64(alarmWav()),
          recursive: true,
        });
      }
      return ALARM_FILE;
    } catch {
      return undefined;
    }
  })();
  return soundReady;
}

let chain: Promise<unknown> = Promise.resolve();

/** Brings scheduled and delivered notifications in line with the timer board. */
export function syncTimerNotifications(timers: TimerState[], now: number): void {
  if (!isNative()) return;
  chain = chain
    .catch(() => undefined)
    .then(async () => {
      const notifications = await ln();
      const pending = await notifications.getPending();
      if (pending.notifications.length > 0) {
        await notifications.cancel({
          notifications: pending.notifications.map((n) => ({ id: n.id })),
        });
      }
      const plan = planTimerNotifications(timers, now);
      if (plan.length > 0) {
        const sound = await alarmSound();
        await notifications.schedule({
          notifications: plan.map((p) => ({
            id: p.id,
            title: p.title,
            body: p.body,
            schedule: { at: new Date(p.at), allowWhileIdle: true },
            sound,
            threadIdentifier: 'timers',
            extra: { timerId: p.timerId },
          })),
        });
      }
      // Clear finished alerts for timers that were silenced, dismissed or deleted.
      const keep = keepDeliveredIds(timers);
      const delivered = await notifications.getDeliveredNotifications();
      const stale = delivered.notifications.filter((n) => !keep.has(n.id));
      if (stale.length > 0)
        await notifications.removeDeliveredNotifications({ notifications: stale });
    });
}

/** Tapping a timer notification opens the Timers screen. */
export async function onNotificationTap(open: () => void): Promise<void> {
  if (!isNative()) return;
  try {
    await (await ln()).addListener('localNotificationActionPerformed', () => open());
  } catch {
    // Without the listener the app still opens; it just stays on its last screen.
  }
}
