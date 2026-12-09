import { useState } from 'preact/hooks';
import { timerActions, useApp } from '../state/store';
import { formatClock, isRinging, overdueMs, remainingMs } from '../lib/timers';
import { href } from './router';
import { useNow } from './hooks';
import type { TimerState } from '../lib/schema';

function stripText(t: TimerState, now: number): string {
  if (t.status === 'done') return `+${formatClock(overdueMs(t, now), false)}`;
  return formatClock(remainingMs(t, now));
}

/** The big one-tap control that silences every ringing timer. Shown wherever the strip is. */
export function AlarmBar() {
  const ringing = useApp((s) => s.timers.filter(isRinging));
  if (ringing.length === 0) return null;
  const names = ringing.map((t) => t.label).join(', ');
  return (
    <div class="alarm-bar">
      <button type="button" class="btn primary big" onClick={() => timerActions.silenceAll()}>
        Stop alarm · {names}
      </button>
    </div>
  );
}

/** One line showing every timer on the board. Collapsible to a count. */
export function TimerStrip() {
  const timers = useApp((s) => s.timers);
  const now = useNow();
  const [open, setOpen] = useState(() => localStorage.getItem('kc-strip') !== 'closed');
  if (timers.length === 0) return null;
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem('kc-strip', next ? 'open' : 'closed');
    } catch {
      // Only a display preference.
    }
  };
  const done = timers.filter((t) => t.status === 'done').length;
  return (
    <div class="strip" role="region" aria-label="Running timers">
      <div class="strip-row">
        <a class="strip-list" href={href.timers()}>
          {open ? (
            timers.map((t) => (
              <span key={t.id} class={`strip-item is-${t.status}`}>
                <span class="strip-label">{t.label}</span>
                <span class="clock">
                  {t.status === 'done' ? `Done ${stripText(t, now)}` : stripText(t, now)}
                </span>
                {t.status === 'paused' && <span class="muted">paused</span>}
              </span>
            ))
          ) : (
            <span>
              {timers.length} {timers.length === 1 ? 'timer' : 'timers'}
              {done > 0 ? `, ${done} done` : ''}
            </span>
          )}
        </a>
        <button type="button" class="strip-toggle" aria-expanded={open} onClick={toggle}>
          {open ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  );
}
