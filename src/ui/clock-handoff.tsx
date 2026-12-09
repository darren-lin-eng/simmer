import { useState } from 'preact/hooks';
import { answerClockPrompt, updateSettings, useApp } from '../state/store';
import { clockShortcutUrl, isAppleMobile, openExternal } from '../lib/handoff';
import { Dialog } from './dialog';
import { isNative } from '../native/platform';

/** The one-time Shortcut recipe, shared by the first-timer question and Settings. */
export function ClockSetupSteps({ name }: { name: string }) {
  return (
    <ol class="clock-steps">
      <li>Open the Shortcuts app and tap + to make a new shortcut.</li>
      <li>
        Tap <strong>Add Action</strong>, search for <strong>Start Timer</strong> and add it.
      </li>
      <li>
        In “Start timer for 30 minutes”, tap the number and choose <strong>Shortcut Input</strong>.
        Then tap “minutes” and change it to <strong>seconds</strong>.
      </li>
      <li>
        If Shortcut Input is not offered, open the shortcut’s details (the ⓘ or the arrow by its
        name), turn on <strong>Show in Share Sheet</strong>, set it to receive <strong>Text</strong>
        , then try step 3 again.
      </li>
      <li>
        Rename the shortcut to exactly <strong>{name}</strong> and tap Done.
      </li>
    </ol>
  );
}

/** Asked the first time a timer starts on an iPhone, until the Shortcut is confirmed or turned off. */
export function ClockPrompt() {
  const prompt = useApp((s) => s.clockPrompt);
  const name = useApp((s) => s.settings.shortcutName);
  return (
    <Dialog
      open={Boolean(prompt)}
      onClose={() => answerClockPrompt('later')}
      title="Ring on a locked phone too?"
    >
      <p>
        iPhone only lets this app sound its alarm while it is open. Simmer can also start the same
        timer in the iPhone Clock app, which rings even when the phone is locked.
      </p>
      <p>It needs a shortcut called “{name}”, made once.</p>
      <details class="clock-how">
        <summary>How to make it</summary>
        <ClockSetupSteps name={name} />
      </details>
      <div class="row-actions sheet-actions">
        <button
          type="button"
          class="btn primary"
          data-autofocus
          onClick={() => answerClockPrompt('ready')}
        >
          It’s set up, start the Clock timer
        </button>
        <button type="button" class="btn" onClick={() => answerClockPrompt('later')}>
          Not now
        </button>
        <button type="button" class="btn quiet" onClick={() => answerClockPrompt('off')}>
          Don’t use the Clock
        </button>
      </div>
    </Dialog>
  );
}

/** The Settings section: on by default, the Shortcut name, set-up steps and a test. */
export function ClockSection() {
  const s = useApp((st) => st.settings);
  // The installed app rings through its own notifications, so the Clock hand-off is web-only.
  if (isNative()) return null;
  const [error, setError] = useState('');
  const apple = isAppleMobile(navigator);
  const save = async (patch: Parameters<typeof updateSettings>[0]) => {
    const r = await updateSettings(patch);
    setError(r.ok ? '' : r.message);
  };
  return (
    <section aria-labelledby="set-clock-h">
      <h2 id="set-clock-h" class="section">
        iPhone Clock
      </h2>
      <fieldset class="set-group">
        <legend class="sr-only">iPhone Clock timers</legend>
        <label class="check">
          <input
            type="checkbox"
            checked={s.clockHandoff}
            onChange={(e) => void save({ clockHandoff: e.currentTarget.checked })}
          />
          Also start an iPhone Clock timer for every new timer
        </label>
        <p class="field-hint">
          The Clock timer rings even when the phone is locked. Starting one leaves this app for a
          moment; tap “◀ Simmer” at the top left to come back. It is a separate timer: pausing,
          adding time or deleting here does not change it.
        </p>
        {!apple && <p class="field-hint">This works on an iPhone or iPad only.</p>}
        <label class="field">
          <span>Shortcut name</span>
          <input
            type="text"
            value={s.shortcutName}
            autocomplete="off"
            autocapitalize="words"
            onChange={(e) =>
              void save({
                shortcutName: e.currentTarget.value.trim() || 'Simmer Timer',
                shortcutReady: false,
              })
            }
          />
        </label>
        <p class="set-status">
          {s.shortcutReady
            ? 'Shortcut set up. New timers start a Clock timer too.'
            : 'Shortcut not confirmed yet. The first timer you start will ask about it.'}
        </p>
        <details class="clock-how">
          <summary>How to make the shortcut</summary>
          <ClockSetupSteps name={s.shortcutName} />
        </details>
        <div class="row-actions">
          {!s.shortcutReady && (
            <button
              type="button"
              class="btn"
              onClick={() => void save({ shortcutReady: true, clockHandoff: true })}
            >
              I’ve made the shortcut
            </button>
          )}
          <button
            type="button"
            class="btn"
            disabled={!apple}
            onClick={() => openExternal(clockShortcutUrl(s.shortcutName, 60))}
          >
            Test with a 1-minute Clock timer
          </button>
        </div>
        {error && (
          <p class="field-error" role="alert">
            {error}
          </p>
        )}
      </fieldset>
    </section>
  );
}
