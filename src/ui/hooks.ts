import { useEffect, useState } from 'preact/hooks';
import { currentNow, setRouteTitle, subscribeNow } from '../state/store';

/** The current time, updated by the timer tick (about every 250 ms while timers exist). */
export function useNow(): number {
  const [now, setNow] = useState(() => Math.max(currentNow(), Date.now()));
  useEffect(() => subscribeNow(setNow), []);
  return now;
}

export function useTitle(title: string): void {
  useEffect(() => setRouteTitle(title), [title]);
}
