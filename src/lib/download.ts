/** Saving a file from the app: the share sheet where the browser offers it, otherwise a download. */

export type SaveOutcome = 'shared' | 'downloaded' | 'cancelled';

/** "kitchen-card-backup-2026-11-03.json", using the phone's local date. */
export function backupFileName(now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `kitchen-card-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

export type SaveEnv = {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
  /** Clicks a temporary link with a download attribute. */
  clickDownload: (url: string, name: string) => void;
};

export function browserEnv(): SaveEnv {
  const nav = navigator as Navigator & Partial<Pick<Navigator, 'canShare' | 'share'>>;
  return {
    canShare: typeof nav.canShare === 'function' ? (d) => nav.canShare(d) : undefined,
    share: typeof nav.share === 'function' ? (d) => nav.share(d) : undefined,
    createObjectURL: (b) => URL.createObjectURL(b),
    revokeObjectURL: (u) => URL.revokeObjectURL(u),
    clickDownload: (url, name) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.hidden = true;
      document.body.append(a);
      a.click();
      a.remove();
    },
  };
}

function isAbort(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError';
}

/**
 * Offers the file through the share sheet when the browser can share files,
 * otherwise downloads it. Closing the share sheet counts as cancelled, not an error.
 * Other failures throw.
 */
export async function saveFile(
  file: File,
  title: string,
  env: SaveEnv = browserEnv(),
): Promise<SaveOutcome> {
  let canShareFile: boolean;
  try {
    canShareFile = Boolean(env.share && env.canShare?.({ files: [file] }));
  } catch {
    canShareFile = false;
  }
  if (canShareFile && env.share) {
    try {
      await env.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if (isAbort(e)) return 'cancelled';
      throw e;
    }
  }
  const url = env.createObjectURL(file);
  try {
    env.clickDownload(url, file.name);
  } finally {
    // Give the browser a moment to start reading the file before the URL goes away.
    setTimeout(() => env.revokeObjectURL(url), 1000);
  }
  return 'downloaded';
}
