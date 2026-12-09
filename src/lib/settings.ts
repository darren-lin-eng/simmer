/** Settings: their shape, defaults, and a check for anything read back from storage. */
import type { UnitSystem } from './units';
import { DEFAULT_SHORTCUT_NAME } from './handoff';

export type ThemePref = 'light' | 'dark' | 'auto';
export type TextSize = 's' | 'm' | 'l';

export type Settings = {
  units: UnitSystem;
  theme: ThemePref;
  textSize: TextSize;
  firstLaunchAt: number;
  lastBackupAt?: number;
  lastChangeAt?: number;
  /** Also start an iPhone Clock timer, through a Shortcut, whenever a timer starts. */
  clockHandoff: boolean;
  /** Set once the person says the Shortcut exists; until then the app asks first. */
  shortcutReady: boolean;
  shortcutName: string;
};

export const DEFAULT_SETTINGS: Settings = {
  units: 'metric',
  theme: 'light',
  textSize: 'm',
  firstLaunchAt: 0,
  clockHandoff: true,
  shortcutReady: false,
  shortcutName: DEFAULT_SHORTCUT_NAME,
};

/** Stored settings are checked field by field; anything unknown falls back to the default. */
export function sanitizeSettings(stored: unknown): Settings {
  const o = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<
    string,
    unknown
  >;
  const pick = <T>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
  const time = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
  const out: Settings = {
    units: pick(o.units, ['metric', 'us'] as const, DEFAULT_SETTINGS.units),
    theme: pick(o.theme, ['light', 'dark', 'auto'] as const, DEFAULT_SETTINGS.theme),
    textSize: pick(o.textSize, ['s', 'm', 'l'] as const, DEFAULT_SETTINGS.textSize),
    firstLaunchAt: time(o.firstLaunchAt) ?? 0,
    clockHandoff:
      typeof o.clockHandoff === 'boolean' ? o.clockHandoff : DEFAULT_SETTINGS.clockHandoff,
    shortcutReady: typeof o.shortcutReady === 'boolean' ? o.shortcutReady : false,
    shortcutName:
      typeof o.shortcutName === 'string' && o.shortcutName.trim() && o.shortcutName.length <= 100
        ? o.shortcutName
        : DEFAULT_SETTINGS.shortcutName,
  };
  const lastBackupAt = time(o.lastBackupAt);
  if (lastBackupAt !== undefined) out.lastBackupAt = lastBackupAt;
  const lastChangeAt = time(o.lastChangeAt);
  if (lastChangeAt !== undefined) out.lastChangeAt = lastChangeAt;
  return out;
}
