import { useApp } from '../state/store';
import { formatDate } from '../lib/format';
import { href } from '../ui/router';

const FOURTEEN_DAYS = 14 * 86400000;

export function needsBackup(
  s: { lastBackupAt?: number; lastChangeAt?: number; firstLaunchAt: number },
  now: number,
): boolean {
  if (s.lastChangeAt === undefined) return false;
  if (s.lastBackupAt !== undefined && s.lastChangeAt <= s.lastBackupAt) return false;
  const since = s.lastBackupAt ?? s.firstLaunchAt;
  return now - since > FOURTEEN_DAYS;
}

/** One quiet line on the Recipes screen, only after 14 days with unsaved changes. */
export function BackupReminder() {
  const settings = useApp((s) => s.settings);
  if (!needsBackup(settings, Date.now())) return null;
  return (
    <p class="reminder">
      {settings.lastBackupAt
        ? `Last backed up ${formatDate(settings.lastBackupAt)}.`
        : 'Never backed up.'}{' '}
      <a href={href.settings()}>Export a backup in Settings</a>
    </p>
  );
}
