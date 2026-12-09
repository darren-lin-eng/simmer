import {
  SCHEMA_VERSION,
  ValidationError,
  validateBackup,
  type Backup,
  type LogEntry,
  type Recipe,
} from './schema';

export type PhotoBlob = { id: string; blob: Blob };

/** Largest backup file the app will read, to keep a bad file from freezing the phone. */
export const MAX_IMPORT_BYTES = 500 * 1024 * 1024;

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBlob(data: string, type: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function buildBackup(
  recipes: Recipe[],
  log: LogEntry[],
  photos: PhotoBlob[],
  now: number,
): Promise<Backup> {
  const used = new Set(log.map((l) => l.photoId).filter(Boolean));
  const out: Backup = {
    app: 'kitchen-card',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now,
    recipes,
    log,
    photos: [],
  };
  for (const p of photos) {
    if (!used.has(p.id)) continue;
    out.photos.push({
      id: p.id,
      type: p.blob.type || 'image/jpeg',
      data: await blobToBase64(p.blob),
    });
  }
  return out;
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; message: string };

/** Never throws. A file that fails any check is rejected as a whole. */
export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_IMPORT_BYTES) {
    return { ok: false, message: 'This file is too large to be a Kitchen Card backup.' };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return {
      ok: false,
      message: 'This file is not a Kitchen Card backup. It could not be read as JSON.',
    };
  }
  try {
    const backup = validateBackup(json);
    const photoIds = new Set(backup.photos.map((p) => p.id));
    for (const l of backup.log) {
      if (l.photoId && !photoIds.has(l.photoId)) {
        throw new ValidationError(
          `log entry “${l.recipeTitleAtTime}”`,
          'photo missing from the file',
        );
      }
    }
    return { ok: true, backup };
  } catch (e) {
    if (e instanceof ValidationError) {
      return {
        ok: false,
        message: `This backup has a problem and was not imported. Details: ${e.message}.`,
      };
    }
    return { ok: false, message: 'This backup could not be read. Nothing was changed.' };
  }
}

export function summarize(b: Backup): string {
  const n = new Intl.NumberFormat('en');
  const part = (count: number, one: string, many: string) =>
    `${n.format(count)} ${count === 1 ? one : many}`;
  return [
    part(b.recipes.length, 'recipe', 'recipes'),
    part(b.log.length, 'log entry', 'log entries'),
    part(b.photos.length, 'photo', 'photos'),
  ].join(', ');
}

export type MergeResult = { recipes: Recipe[]; log: LogEntry[]; photoIds: Set<string> };

/**
 * Merge keeps everything already stored and adds what is new.
 * When the same recipe exists in both, the one edited most recently wins.
 * Log entries already present are kept as they are.
 */
export function planMerge(
  existingRecipes: Recipe[],
  existingLog: LogEntry[],
  incoming: Backup,
): MergeResult {
  const byId = new Map(existingRecipes.map((r) => [r.id, r]));
  const recipes: Recipe[] = [];
  for (const r of incoming.recipes) {
    const cur = byId.get(r.id);
    if (!cur || r.updatedAt > cur.updatedAt) recipes.push(r);
  }
  const haveLog = new Set(existingLog.map((l) => l.id));
  const log = incoming.log.filter((l) => !haveLog.has(l.id));
  const photoIds = new Set(log.map((l) => l.photoId).filter((p): p is string => Boolean(p)));
  return { recipes, log, photoIds };
}
