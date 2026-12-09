import { useEffect, useRef, useState } from 'preact/hooks';
import {
  announce,
  askPersistence,
  importBackup,
  markBackedUp,
  resetEverything,
  store,
  updateSettings,
  useApp,
  type Persisted,
  type Settings,
  type TextSize,
  type ThemePref,
} from '../state/store';
import { buildBackup, MAX_IMPORT_BYTES, parseBackup, summarize } from '../lib/backup';
import type { Backup } from '../lib/schema';
import { backupFileName, saveFile } from '../lib/download';
import { formatBytes, formatDate, isoDate } from '../lib/format';
import type { UnitSystem } from '../lib/units';
import { useTitle } from '../ui/hooks';
import { href, navigate } from '../ui/router';
import { Icon } from '../ui/icons';
import { Dialog } from '../ui/dialog';
import { APP_VERSION } from '../ui/shell';
import { onSoundChange, playBurst, soundOn, unlockAudio } from '../ui/alarm';
import { SoundState } from './timers';
import { ClockSection } from '../ui/clock-handoff';
import { isNative } from '../native/platform';
import { nativeSaveFile } from '../native/save';

export function SettingsScreen() {
  useTitle('Settings · Simmer');
  return (
    <div class="settings">
      <a class="back-link" href={href.recipes()}>
        <Icon name="back" />
        Recipes
      </a>
      <header class="page-head">
        <h1 tabIndex={-1}>Settings</h1>
      </header>
      <BackupSection />
      <StorageSection />
      <DisplaySection />
      <ClockSection />
      <SoundSection />
      <section aria-labelledby="set-version-h">
        <h2 id="set-version-h" class="section">
          App version
        </h2>
        <p class="mono">{APP_VERSION}</p>
      </section>
      <ResetSection />
    </div>
  );
}

/* ---------- Backup ---------- */

function errorText(e: unknown): string {
  return e instanceof Error && e.message ? ` Details: ${e.message}` : '';
}

function BackupSection() {
  const recipes = useApp((s) => s.recipes);
  const log = useApp((s) => s.log);
  const lastBackupAt = useApp((s) => s.settings.lastBackupAt);

  const [busy, setBusy] = useState(false);
  const [exportMsg, setExportMsg] = useState('');
  const [exportErr, setExportErr] = useState('');
  /** A built file waiting for a fresh tap, when the share sheet refused to open after the wait. */
  const [ready, setReady] = useState<File | undefined>();

  const [importErr, setImportErr] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const [pending, setPending] = useState<{ backup: Backup; name: string } | undefined>();
  const [importing, setImporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const finishSave = async (file: File) => {
    try {
      const outcome = isNative()
        ? await nativeSaveFile(file, 'Simmer backup')
        : await saveFile(file, 'Simmer backup');
      setReady(undefined);
      if (outcome === 'cancelled') {
        setExportMsg('Backup not saved. The share sheet was closed.');
        return;
      }
      const r = await markBackedUp();
      if (!r.ok) {
        setExportErr(`The backup file was made, but the date could not be recorded. ${r.message}`);
        return;
      }
      setExportMsg(outcome === 'shared' ? 'Backup shared.' : 'Backup downloaded.');
    } catch (e) {
      if (e instanceof Error && e.name === 'NotAllowedError') {
        // The share sheet needs a fresh tap after the backup took a while to build.
        setReady(file);
        setExportMsg('The backup is ready. Tap Save backup file to choose where it goes.');
        return;
      }
      setExportErr(`Could not save the backup. Nothing was changed. Try again.${errorText(e)}`);
    }
  };

  const exportBackup = async () => {
    setBusy(true);
    setExportMsg('');
    setExportErr('');
    setReady(undefined);
    try {
      const now = Date.now();
      const backup = await buildBackup(recipes, log, await store().photos(), now);
      const file = new File([JSON.stringify(backup)], backupFileName(now), {
        type: 'application/json',
      });
      await finishSave(file);
    } catch (e) {
      setExportErr(`Could not make the backup. Nothing was changed. Try again.${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const chooseFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    setImportErr('');
    setImportMsg('');
    if (!file) return;
    const clear = () => {
      input.value = '';
    };
    if (file.size > MAX_IMPORT_BYTES) {
      setImportErr('This file is too large to be a Simmer backup. Nothing was changed.');
      clear();
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setImportErr('This file could not be read. Nothing was changed.');
      clear();
      return;
    }
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      setImportErr(
        parsed.message.includes('Nothing was changed')
          ? parsed.message
          : `${parsed.message} Nothing was changed.`,
      );
      clear();
      return;
    }
    setPending({ backup: parsed.backup, name: file.name });
  };

  const closeImport = () => {
    if (importing) return;
    setPending(undefined);
    if (fileInput.current) fileInput.current.value = '';
  };

  const runImport = async (mode: 'merge' | 'replace') => {
    if (!pending) return;
    setImporting(true);
    const r = await importBackup(pending.backup, mode);
    setImporting(false);
    if (!r.ok) {
      setImportErr(`The backup was not imported. ${r.message}`);
    } else {
      const what = summarize(pending.backup);
      const msg =
        mode === 'merge'
          ? `Merged from the backup: ${what}. Anything already here was kept.`
          : `Replaced everything with the backup: ${what}.`;
      setImportMsg(msg);
      announce(msg);
    }
    setPending(undefined);
    if (fileInput.current) fileInput.current.value = '';
  };

  return (
    <section aria-labelledby="set-backup-h">
      <h2 id="set-backup-h" class="section">
        Backup
      </h2>
      <p class="last-backup">
        {lastBackupAt ? (
          <>
            Last backed up: <time dateTime={isoDate(lastBackupAt)}>{formatDate(lastBackupAt)}</time>
          </>
        ) : (
          'Never backed up'
        )}
      </p>

      <fieldset class="set-group">
        <legend>Export</legend>
        <p class="field-hint">
          One file with every recipe, log entry and photo. Keep it in Files or iCloud Drive.
        </p>
        <div class="row-actions">
          <button
            type="button"
            class="btn primary"
            disabled={busy}
            onClick={() => void exportBackup()}
          >
            {busy ? 'Making backup…' : 'Export backup'}
          </button>
          {ready && (
            <button type="button" class="btn" onClick={() => void finishSave(ready)}>
              Save backup file
            </button>
          )}
        </div>
        <p class="set-status" role="status">
          {exportMsg}
        </p>
        {exportErr && (
          <p class="field-error" role="alert">
            {exportErr}
          </p>
        )}
      </fieldset>

      <fieldset class="set-group">
        <legend>Import</legend>
        <label class="field">
          <span>Choose a backup file</span>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            aria-describedby="import-hint"
            onChange={(e) => void chooseFile(e)}
          />
        </label>
        <p class="field-hint" id="import-hint">
          The file is checked first. You see what it holds before anything changes.
        </p>
        <p class="set-status" role="status">
          {importMsg}
        </p>
        {importErr && (
          <p class="field-error" role="alert">
            {importErr}
          </p>
        )}
      </fieldset>

      <Dialog open={pending !== undefined} onClose={closeImport} title="Import this backup">
        {pending && (
          <ImportChoices
            backup={pending.backup}
            name={pending.name}
            here={{ recipes: recipes.length, log: log.length }}
            busy={importing}
            onChoose={(m) => void runImport(m)}
            onCancel={closeImport}
          />
        )}
      </Dialog>
    </section>
  );
}

function ImportChoices({
  backup,
  name,
  here,
  busy,
  onChoose,
  onCancel,
}: {
  backup: Backup;
  name: string;
  here: { recipes: number; log: number };
  busy: boolean;
  onChoose: (mode: 'merge' | 'replace') => void;
  onCancel: () => void;
}) {
  const summary = summarize(backup);
  const hereText = `${here.recipes} ${here.recipes === 1 ? 'recipe' : 'recipes'} and ${here.log} ${
    here.log === 1 ? 'log entry' : 'log entries'
  }`;
  return (
    <>
      <p class="import-file meta">{name}</p>
      <p class="import-summary" id="import-summary">
        {summary}
      </p>
      <ul class="import-choices">
        <li>
          <button
            type="button"
            class="btn primary"
            data-autofocus
            disabled={busy}
            aria-describedby="merge-desc"
            onClick={() => onChoose('merge')}
          >
            Merge
          </button>
          <p id="merge-desc">
            Keeps everything here and adds what is new. When the same recipe is in both, the one
            edited most recently wins.
          </p>
        </li>
        <li>
          <button
            type="button"
            class="btn danger"
            disabled={busy}
            aria-describedby="replace-desc import-summary"
            onClick={() => onChoose('replace')}
          >
            Replace
          </button>
          <p id="replace-desc">
            Deletes everything here first ({hereText}), then loads only what is in this file.
          </p>
        </li>
      </ul>
      <div class="sheet-actions">
        <button type="button" class="btn quiet" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  );
}

/* ---------- Storage ---------- */

const PERSISTED_TEXT: Record<Persisted, string> = {
  yes: 'Stored permanently',
  no: 'The browser may clear this data if the phone runs low on space',
  unsupported: 'Not supported here',
  unknown: 'Could not be checked',
};

function StorageSection() {
  const persisted = useApp((s) => s.persisted);
  const native = isNative();
  const [usage, setUsage] = useState<number | undefined>();
  const [asked, setAsked] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let live = true;
    if (typeof navigator.storage?.estimate !== 'function') return;
    navigator.storage.estimate().then(
      (e) => {
        if (live && typeof e.usage === 'number') setUsage(e.usage);
      },
      () => {
        // Usage is optional; the line stays hidden.
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const ask = async () => {
    setAsking(true);
    await askPersistence();
    setAsking(false);
    setAsked(true);
  };

  return (
    <section aria-labelledby="set-storage-h">
      <h2 id="set-storage-h" class="section">
        Storage
      </h2>
      <dl class="set-facts">
        <div>
          <dt>Kept on this phone</dt>
          <dd>{native ? 'Inside the app until you delete Simmer' : PERSISTED_TEXT[persisted]}</dd>
        </div>
        {usage !== undefined && (
          <div>
            <dt>Space used</dt>
            <dd class="mono">About {formatBytes(usage)}</dd>
          </div>
        )}
      </dl>
      {!native && persisted === 'no' && (
        <div class="row-actions">
          <button type="button" class="btn" disabled={asking} onClick={() => void ask()}>
            Ask to keep data
          </button>
        </div>
      )}
      <p class="set-status" role="status">
        {asked && persisted === 'no'
          ? 'The browser did not agree. Export a backup regularly.'
          : asked && persisted === 'yes'
            ? 'The browser agreed to keep the data.'
            : ''}
      </p>
      <p class="field-hint">
        {native
          ? 'Deleting the app deletes its recipes, log and photos. When you reinstall or re-sign Simmer, install it over the existing app, and export a backup first.'
          : 'On iPhone, installing Simmer to the Home Screen and opening it regularly is what keeps the data.'}
      </p>
    </section>
  );
}

/* ---------- Units, theme, text size ---------- */

function Choice<T extends string>({
  legend,
  name,
  value,
  options,
  onPick,
  hint,
  error,
}: {
  legend: string;
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onPick: (v: T) => void;
  hint?: string;
  error?: string;
}) {
  const hintId = `${name}-hint`;
  return (
    <fieldset class="set-group" aria-describedby={hint ? hintId : undefined}>
      <legend>{legend}</legend>
      <div class="segmented">
        {options.map((o) => (
          <label key={o.value}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onPick(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
      {hint && (
        <p class="field-hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p class="field-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function DisplaySection() {
  const settings = useApp((s) => s.settings);
  const [errors, setErrors] = useState<Partial<Record<keyof Settings, string>>>({});

  const save = async <K extends 'units' | 'theme' | 'textSize'>(key: K, value: Settings[K]) => {
    const r = await updateSettings({ [key]: value } as Partial<Settings>);
    setErrors((e) => ({
      ...e,
      [key]: r.ok ? undefined : `Could not save this choice. ${r.message}`,
    }));
  };

  return (
    <section aria-labelledby="set-display-h">
      <h2 id="set-display-h" class="section">
        Units and display
      </h2>
      <Choice<UnitSystem>
        legend="Units"
        name="set-units"
        value={settings.units}
        options={[
          { value: 'metric', label: 'Metric' },
          { value: 'us', label: 'US' },
        ]}
        onPick={(v) => void save('units', v)}
        hint={'1 cup is 240\u00a0ml. Only g/oz, ml/fl\u00a0oz, cups/ml and °C/°F are converted.'}
        error={errors.units}
      />
      <Choice<ThemePref>
        legend="Theme"
        name="set-theme"
        value={settings.theme}
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
          { value: 'auto', label: 'Auto, follows the phone' },
        ]}
        onPick={(v) => void save('theme', v)}
        error={errors.theme}
      />
      <Choice<TextSize>
        legend="Cooking text size"
        name="set-text-size"
        value={settings.textSize}
        options={[
          { value: 's', label: 'Small' },
          { value: 'm', label: 'Medium' },
          { value: 'l', label: 'Large' },
        ]}
        onPick={(v) => void save('textSize', v)}
        error={errors.textSize}
      />
    </section>
  );
}

/* ---------- Sound ---------- */

function SoundSection() {
  const [msg, setMsg] = useState('');

  const test = () => {
    setMsg('');
    unlockAudio();
    if (soundOn()) {
      playBurst();
      return;
    }
    // Resuming audio finishes a moment after the tap; play as soon as it does.
    let done = false;
    const off = onSoundChange(() => {
      if (done || !soundOn()) return;
      done = true;
      off();
      playBurst();
    });
    setTimeout(() => {
      if (done) return;
      done = true;
      off();
      setMsg(
        'Sound could not be turned on. Check that the phone is not on silent, then try again.',
      );
    }, 1500);
  };

  return (
    <section aria-labelledby="set-sound-h">
      <h2 id="set-sound-h" class="section">
        Sound
      </h2>
      <SoundState />
      <div class="row-actions">
        <button type="button" class="btn" onClick={test}>
          Test sound
        </button>
      </div>
      {msg && (
        <p class="field-error" role="alert">
          {msg}
        </p>
      )}
      {isNative() ? (
        <NotificationState />
      ) : (
        <p class="set-note">
          Timers keep exact time, but iOS may not play the alarm while the phone is locked or the
          app is in the background. Keep the app open while cooking.
        </p>
      )}
    </section>
  );
}

/** Installed app: whether timer notifications can ring on a locked phone. */
function NotificationState() {
  const notify = useApp((s) => s.notify);
  return (
    <>
      <p class="set-note">
        While Simmer is open, the alarm plays here. When the phone is locked or Simmer is in the
        background, a timer notification rings with the same alarm instead. With the ring switch on
        silent or a Focus on, iOS may keep it quiet.
      </p>
      <p class="set-status" role="status">
        {notify === 'granted'
          ? 'Notifications are on.'
          : notify === 'denied'
            ? 'Notifications are off, so a locked phone will not ring. Turn them on in the iPhone Settings app under Apps, Simmer, Notifications.'
            : 'Simmer asks to send notifications the first time you start a timer.'}
      </p>
    </>
  );
}

/* ---------- Reset ---------- */

function ResetSection() {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const armed = typed === 'RESET';

  const reset = async () => {
    if (!armed) return;
    setBusy(true);
    setError('');
    const r = await resetEverything();
    setBusy(false);
    if (!r.ok) {
      setError(`Nothing was deleted. ${r.message}`);
      return;
    }
    announce('Everything was deleted.');
    navigate(href.recipes());
  };

  return (
    <details class="reset">
      <summary>Reset everything</summary>
      <div class="reset-body">
        <p>
          This deletes all recipes, the cooking log, photos, timers and settings on this phone. It
          cannot be undone. Export a backup first if you might want any of it.
        </p>
        <label class="field">
          <span>Type RESET to confirm</span>
          <input
            type="text"
            value={typed}
            autocomplete="off"
            autocapitalize="characters"
            spellcheck={false}
            onInput={(e) => setTyped(e.currentTarget.value)}
          />
        </label>
        <div class="row-actions">
          <button
            type="button"
            class="btn danger"
            disabled={!armed || busy}
            onClick={() => void reset()}
          >
            Delete everything
          </button>
        </div>
        {error && (
          <p class="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
