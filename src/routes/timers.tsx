import { useEffect, useState } from 'preact/hooks';
import { startTimer, timerActions, useApp } from '../state/store';
import { useNow, useTitle } from '../ui/hooks';
import { href } from '../ui/router';
import { Icon } from '../ui/icons';
import { onSoundChange, soundOn } from '../ui/alarm';
import {
  formatClock,
  isRinging,
  MAX_MS,
  nextDefaultLabel,
  overdueMs,
  remainingMs,
} from '../lib/timers';
import type { TimerState } from '../lib/schema';

const PRESETS = [1, 5, 10, 15, 30];

export function useSound(): boolean {
  const [on, setOn] = useState(soundOn());
  useEffect(() => onSoundChange(() => setOn(soundOn())), []);
  return on;
}

export function SoundState() {
  const on = useSound();
  return (
    <p class="sound meta" aria-live="polite">
      {on ? 'Sound on' : 'Sound off until you tap a timer button'}
    </p>
  );
}

export function TimersScreen() {
  useTitle('Timers · Simmer');
  const timers = useApp((s) => s.timers);
  const notify = useApp((s) => s.notify);

  return (
    <>
      <header class="page-head">
        <h1 tabIndex={-1}>Timers</h1>
        <SoundState />
      </header>
      {notify === 'denied' && (
        <p class="warn-line" role="status">
          Notifications are off, so a locked phone will not ring. Turn them on in the iPhone
          Settings app under Apps, Simmer, Notifications.
        </p>
      )}
      <NewTimer />
      <section aria-labelledby="board-h">
        <h2 id="board-h" class="section">
          On the board
          <span class="meta">{timers.length > 0 ? timers.length : ''}</span>
        </h2>
        {timers.length === 0 ? (
          <p class="empty">No timers running.</p>
        ) : (
          <ul class="board">
            {timers.map((t) => (
              <li key={t.id}>
                <TimerCard timer={t} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function NewTimer() {
  const timers = useApp((s) => s.timers);
  const [label, setLabel] = useState('');
  const [min, setMin] = useState('');
  const [sec, setSec] = useState('');
  const [error, setError] = useState('');
  const fallback = nextDefaultLabel(timers);

  const start = (ms: number) => {
    const r = startTimer(label.trim() || fallback, ms);
    if (!r.ok) {
      setError(r.message);
      return;
    }
    setError('');
    setLabel('');
    setMin('');
    setSec('');
  };

  const submit = (e: Event) => {
    e.preventDefault();
    const m = min.trim() === '' ? 0 : Number(min);
    const s = sec.trim() === '' ? 0 : Number(sec);
    if (!Number.isInteger(m) || !Number.isInteger(s) || m < 0 || s < 0 || s > 59) {
      setError('Minutes must be a whole number, seconds 0 to 59.');
      return;
    }
    const ms = (m * 60 + s) * 1000;
    if (ms > MAX_MS) {
      setError('The longest timer is 99:59:59.');
      return;
    }
    start(ms);
  };

  return (
    <form class="new-timer" onSubmit={submit} noValidate aria-labelledby="new-timer-h">
      <h2 id="new-timer-h" class="sr-only">
        New timer
      </h2>
      <label class="field">
        <span>Label</span>
        <input
          type="text"
          value={label}
          placeholder={fallback}
          maxLength={120}
          onInput={(e) => setLabel(e.currentTarget.value)}
          autocomplete="off"
        />
      </label>
      <div class="time-inputs">
        <label class="field">
          <span>Minutes</span>
          <input
            class="big-num"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={min}
            placeholder="0"
            onInput={(e) => setMin(e.currentTarget.value.replace(/\D/g, '').slice(0, 4))}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'timer-error' : undefined}
          />
        </label>
        <span class="colon" aria-hidden="true">
          :
        </span>
        <label class="field">
          <span>Seconds</span>
          <input
            class="big-num"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={sec}
            placeholder="00"
            onInput={(e) => setSec(e.currentTarget.value.replace(/\D/g, '').slice(0, 2))}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'timer-error' : undefined}
          />
        </label>
        <button type="submit" class="btn primary big start">
          Start
        </button>
      </div>
      {error && (
        <p class="field-error" id="timer-error" role="alert">
          {error}
        </p>
      )}
      <div class="presets" role="group" aria-label="Start a preset timer">
        {PRESETS.map((p) => (
          <button key={p} type="button" class="btn" onClick={() => start(p * 60000)}>
            {`${p}\u00a0min`}
          </button>
        ))}
      </div>
    </form>
  );
}

function Linked({ timer }: { timer: TimerState }) {
  const recipe = useApp((s) =>
    timer.recipeId ? s.recipes.find((r) => r.id === timer.recipeId) : undefined,
  );
  if (!recipe) return null;
  const n = timer.stepId ? recipe.steps.findIndex((s) => s.id === timer.stepId) : -1;
  return (
    <a class="timer-link meta" href={href.recipe(recipe.id)}>
      {recipe.title}
      {n >= 0 ? `, step ${n + 1}` : ''}
    </a>
  );
}

export function TimerCard({ timer, compact }: { timer: TimerState; compact?: boolean }) {
  const now = useNow();
  const done = timer.status === 'done';
  const ringing = isRinging(timer);
  const shown = done
    ? `+${formatClock(overdueMs(timer, now), false)}`
    : formatClock(remainingMs(timer, now));
  const name = timer.label;
  return (
    <article
      class={`timer is-${timer.status}${ringing ? ' is-ringing' : ''}${compact ? ' compact' : ''}`}
      aria-label={`Timer ${name}`}
    >
      <div class="timer-top">
        <p class="timer-label">{name}</p>
        <p class="timer-status label">
          {done ? (
            <>
              <Icon name="check" />
              Done
            </>
          ) : timer.status === 'paused' ? (
            'Paused'
          ) : (
            'Running'
          )}
        </p>
      </div>
      <p
        class="timer-clock clock"
        role="timer"
        aria-label={done ? `${name} done, ${shown} over` : `${name}, ${shown} left`}
      >
        {shown}
        {done && <span class="over"> over</span>}
      </p>
      {!compact && <Linked timer={timer} />}
      <div class="timer-controls">
        {ringing && (
          <button type="button" class="btn primary" onClick={() => timerActions.silence(timer.id)}>
            Stop alarm
          </button>
        )}
        {timer.status === 'running' && (
          <button type="button" class="btn" onClick={() => timerActions.pause(timer.id)}>
            Pause<span class="sr-only"> {name}</span>
          </button>
        )}
        {timer.status === 'paused' && (
          <button type="button" class="btn" onClick={() => timerActions.resume(timer.id)}>
            Resume<span class="sr-only"> {name}</span>
          </button>
        )}
        <button type="button" class="btn" onClick={() => timerActions.add(timer.id, 60000)}>
          +1 min<span class="sr-only"> to {name}</span>
        </button>
        <button type="button" class="btn" onClick={() => timerActions.add(timer.id, 300000)}>
          +5 min<span class="sr-only"> to {name}</span>
        </button>
        <button type="button" class="btn" onClick={() => timerActions.restart(timer.id)}>
          Restart<span class="sr-only"> {name}</span>
        </button>
        <button type="button" class="btn quiet" onClick={() => timerActions.remove(timer.id)}>
          {done ? 'Dismiss' : 'Delete'}
          <span class="sr-only"> {name}</span>
        </button>
      </div>
    </article>
  );
}
