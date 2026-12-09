import { useEffect, useState } from 'preact/hooks';

export type WakeStatus = 'pending' | 'on' | 'unsupported' | 'denied';

/**
 * Keeps the screen on with the Screen Wake Lock API while mounted.
 * The browser drops the lock when the page is hidden, so it is requested again on return.
 * No fallback technique is used: the usual silent-video trick could not be verified to leave
 * iOS timer audio working, so the screen shows a plain warning instead.
 */
export function useWakeLock(active: boolean): WakeStatus {
  const [status, setStatus] = useState<WakeStatus>('pending');

  useEffect(() => {
    if (!active) return;
    const wl = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
    if (!wl) {
      setStatus('unsupported');
      return;
    }
    let sentinel: WakeLockSentinel | undefined;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== 'visible' || cancelled) return;
      if (sentinel && !sentinel.released) return;
      try {
        sentinel = await wl.request('screen');
        if (cancelled) {
          void sentinel.release();
          return;
        }
        setStatus('on');
        sentinel.addEventListener('release', () => {
          if (!cancelled && document.visibilityState === 'visible') setStatus('pending');
        });
      } catch {
        if (!cancelled) setStatus('denied');
      }
    };

    void acquire();
    const onVis = () => void acquire();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', onVis);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => undefined);
    };
  }, [active]);

  return status;
}
