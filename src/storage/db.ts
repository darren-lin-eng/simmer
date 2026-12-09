/**
 * The only module that talks to IndexedDB. Every failure becomes a StorageError
 * with a message that can be shown to a person.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  validateLogEntry,
  validateRecipe,
  validateTimer,
  type LogEntry,
  type Recipe,
  type TimerState,
} from '../lib/schema';

export type StorageErrorKind = 'quota' | 'unavailable' | 'blocked' | 'unknown';

export class StorageError extends Error {
  constructor(
    public kind: StorageErrorKind,
    message: string,
    public override cause?: unknown,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

const MESSAGES: Record<StorageErrorKind, string> = {
  quota:
    'The phone is out of storage space for this app. Delete some photos or free up space, then try again.',
  unavailable:
    'This browser is not letting the app store data. Private browsing can cause this. Open the app normally.',
  blocked: 'An older copy of the app is open in another tab. Close it, then reload.',
  unknown: 'Could not save. Your edits are still on this screen. Try again.',
};

export function toStorageError(e: unknown): StorageError {
  if (e instanceof StorageError) return e;
  const name = e instanceof DOMException || e instanceof Error ? e.name : '';
  if (name === 'QuotaExceededError') return new StorageError('quota', MESSAGES.quota, e);
  if (name === 'InvalidStateError' || name === 'SecurityError' || name === 'UnknownError') {
    return new StorageError('unavailable', MESSAGES.unavailable, e);
  }
  return new StorageError('unknown', MESSAGES.unknown, e);
}

export type PhotoRecord = { id: string; blob: Blob };

/**
 * Photos are stored as bytes plus a MIME type, not as Blob objects: some WebKit builds
 * (and older iOS versions) abort IndexedDB transactions that hold Blobs.
 */
type StoredPhoto = { id: string; type: string; data: ArrayBuffer };

async function toStored(p: PhotoRecord): Promise<StoredPhoto> {
  return { id: p.id, type: p.blob.type || 'image/jpeg', data: await p.blob.arrayBuffer() };
}

function fromStored(p: StoredPhoto): PhotoRecord {
  return { id: p.id, blob: new Blob([p.data], { type: p.type }) };
}
export type MetaValue = string | number | boolean | null | Record<string, unknown>;

interface KitchenDB extends DBSchema {
  recipes: { key: string; value: Recipe };
  log: { key: string; value: LogEntry; indexes: { recipeId: string } };
  photos: { key: string; value: StoredPhoto };
  timers: { key: string; value: TimerState };
  meta: { key: string; value: { key: string; value: unknown } };
  drafts: { key: string; value: { key: string; value: unknown; savedAt: number } };
}

export type Draft<T> = { value: T; savedAt: number };

export type AllData = { recipes: Recipe[]; log: LogEntry[]; photos: PhotoRecord[] };

export interface Store {
  recipes(): Promise<{ items: Recipe[]; skipped: number }>;
  putRecipe(r: Recipe): Promise<void>;
  deleteRecipe(id: string): Promise<void>;
  log(): Promise<{ items: LogEntry[]; skipped: number }>;
  putLog(e: LogEntry, photo?: Blob): Promise<void>;
  deleteLog(id: string): Promise<void>;
  photo(id: string): Promise<Blob | undefined>;
  photos(): Promise<PhotoRecord[]>;
  timers(): Promise<TimerState[]>;
  putTimers(timers: TimerState[]): Promise<void>;
  meta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
  deleteMeta(key: string): Promise<void>;
  draft<T>(key: string): Promise<Draft<T> | undefined>;
  putDraft(key: string, value: unknown, now: number): Promise<void>;
  deleteDraft(key: string): Promise<void>;
  /** Writes everything in one transaction. When replace is true, existing recipes, log and photos are cleared first. */
  writeAll(data: AllData, replace: boolean): Promise<void>;
  /** Deletes every record in every store. */
  clearAll(): Promise<void>;
  close(): void;
}

export const DB_NAME = 'kitchen-card';
export const DB_VERSION = 1;

export async function openStore(name = DB_NAME): Promise<Store> {
  if (typeof indexedDB === 'undefined') {
    throw new StorageError('unavailable', MESSAGES.unavailable);
  }
  let db: IDBPDatabase<KitchenDB>;
  try {
    db = await withTimeout(
      openDB<KitchenDB>(name, DB_VERSION, {
        upgrade(d, oldVersion) {
          if (oldVersion < 1) {
            d.createObjectStore('recipes', { keyPath: 'id' });
            const log = d.createObjectStore('log', { keyPath: 'id' });
            log.createIndex('recipeId', 'recipeId');
            d.createObjectStore('photos', { keyPath: 'id' });
            d.createObjectStore('timers', { keyPath: 'id' });
            d.createObjectStore('meta', { keyPath: 'key' });
            d.createObjectStore('drafts', { keyPath: 'key' });
          }
        },
        blocked() {
          // An older connection in another tab holds the database open.
        },
        blocking() {
          db.close();
        },
      }),
      8000,
    );
  } catch (e) {
    if (e instanceof TimeoutError) throw new StorageError('blocked', MESSAGES.blocked, e);
    throw toStorageError(e);
  }

  async function run<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      throw toStorageError(e);
    }
  }

  function validated<T>(
    items: unknown[],
    check: (v: unknown) => T,
  ): { items: T[]; skipped: number } {
    const out: T[] = [];
    let skipped = 0;
    for (const it of items) {
      try {
        out.push(check(it));
      } catch {
        skipped++;
      }
    }
    return { items: out, skipped };
  }

  return {
    recipes: () => run(async () => validated(await db.getAll('recipes'), (v) => validateRecipe(v))),
    putRecipe: (r) => run(async () => void (await db.put('recipes', r))),
    deleteRecipe: (id) => run(() => db.delete('recipes', id)),
    log: () => run(async () => validated(await db.getAll('log'), (v) => validateLogEntry(v))),
    putLog: (e, photo) =>
      run(async () => {
        // Read the bytes before the transaction opens: awaiting anything else inside it would commit it early.
        const stored =
          photo && e.photoId ? await toStored({ id: e.photoId, blob: photo }) : undefined;
        const tx = db.transaction(['log', 'photos'], 'readwrite');
        const prev = await tx.objectStore('log').get(e.id);
        if (stored) await tx.objectStore('photos').put(stored);
        if (prev?.photoId && prev.photoId !== e.photoId) {
          await tx.objectStore('photos').delete(prev.photoId);
        }
        await tx.objectStore('log').put(e);
        await tx.done;
      }),
    deleteLog: (id) =>
      run(async () => {
        const tx = db.transaction(['log', 'photos'], 'readwrite');
        const prev = await tx.objectStore('log').get(id);
        if (prev?.photoId) await tx.objectStore('photos').delete(prev.photoId);
        await tx.objectStore('log').delete(id);
        await tx.done;
      }),
    photo: (id) =>
      run(async () => {
        const p = await db.get('photos', id);
        return p ? fromStored(p).blob : undefined;
      }),
    photos: () => run(async () => (await db.getAll('photos')).map(fromStored)),
    timers: () =>
      run(async () => validated(await db.getAll('timers'), (v) => validateTimer(v)).items),
    putTimers: (timers) =>
      run(async () => {
        const tx = db.transaction('timers', 'readwrite');
        await tx.store.clear();
        for (const t of timers) await tx.store.put(t);
        await tx.done;
      }),
    meta: <T>(key: string) => run(async () => (await db.get('meta', key))?.value as T | undefined),
    setMeta: (key, value) => run(async () => void (await db.put('meta', { key, value }))),
    deleteMeta: (key) => run(() => db.delete('meta', key)),
    draft: <T>(key: string) =>
      run(async () => {
        const d = await db.get('drafts', key);
        return d ? { value: d.value as T, savedAt: d.savedAt } : undefined;
      }),
    putDraft: (key, value, now) =>
      run(async () => void (await db.put('drafts', { key, value, savedAt: now }))),
    deleteDraft: (key) => run(() => db.delete('drafts', key)),
    writeAll: (data, replace) =>
      run(async () => {
        const photos = await Promise.all(data.photos.map(toStored));
        const tx = db.transaction(['recipes', 'log', 'photos'], 'readwrite');
        if (replace) {
          await Promise.all([
            tx.objectStore('recipes').clear(),
            tx.objectStore('log').clear(),
            tx.objectStore('photos').clear(),
          ]);
        }
        for (const r of data.recipes) await tx.objectStore('recipes').put(r);
        for (const l of data.log) await tx.objectStore('log').put(l);
        for (const p of photos) await tx.objectStore('photos').put(p);
        await tx.done;
      }),
    clearAll: () =>
      run(async () => {
        const names = ['recipes', 'log', 'photos', 'timers', 'meta', 'drafts'] as const;
        const tx = db.transaction([...names], 'readwrite');
        await Promise.all(names.map((n) => tx.objectStore(n).clear()));
        await tx.done;
      }),
    close: () => db.close(),
  };
}

class TimeoutError extends Error {}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new TimeoutError('timed out')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(t);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}
