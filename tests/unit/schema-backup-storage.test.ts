import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  migrate,
  SCHEMA_VERSION,
  validateRecipe,
  validateTimer,
  ValidationError,
  type LogEntry,
  type Recipe,
} from '../../src/lib/schema';
import {
  base64ToBlob,
  blobToBase64,
  buildBackup,
  parseBackup,
  planMerge,
  summarize,
} from '../../src/lib/backup';
import { openStore, StorageError, toStorageError } from '../../src/storage/db';

const recipe = (id: string, p: Partial<Recipe> = {}): Recipe => ({
  id,
  title: `Recipe ${id}`,
  servings: 4,
  tags: ['a'],
  ingredients: [{ id: 'i1', name: 'flour', qty: 200, unit: 'g', scaling: 'linear' }],
  steps: [{ id: 's1', text: 'Mix {ing:i1}.', timers: [{ label: 'Rest', seconds: 600 }] }],
  notes: [{ id: 'n1', text: 'Good', createdAt: 1, stepId: 's1' }],
  createdAt: 1,
  updatedAt: 1,
  ...p,
});

const entry = (id: string, p: Partial<LogEntry> = {}): LogEntry => ({
  id,
  recipeId: 'r1',
  recipeTitleAtTime: 'Recipe r1',
  madeAt: 10,
  servingsMade: 4,
  ...p,
});

describe('schema', () => {
  it('accepts a valid recipe and strips unknown fields', () => {
    const r = validateRecipe({ ...recipe('x'), evil: '<script>' });
    expect(r).toEqual(recipe('x'));
  });
  it('rejects bad shapes with a path', () => {
    expect(() => validateRecipe({ ...recipe('x'), servings: 0 })).toThrow(/servings/);
    expect(() => validateRecipe({ ...recipe('x'), title: '  ' })).toThrow(/title/);
    expect(() => validateRecipe({ ...recipe('x'), title: 'x'.repeat(400) })).toThrow(
      ValidationError,
    );
    expect(() =>
      validateRecipe({ ...recipe('x'), ingredients: [{ id: 'i', name: 'a', scaling: 'lots' }] }),
    ).toThrow(/scaling/);
    expect(() => validateRecipe(null)).toThrow();
  });
  it('checks timers are consistent', () => {
    expect(() =>
      validateTimer({ id: 't', label: 'x', durationMs: 1000, status: 'running' }),
    ).toThrow();
    expect(
      validateTimer({ id: 't', label: 'x', durationMs: 1000, status: 'paused', remainingMs: 5 }),
    ).toBeTruthy();
  });
  it('migrates version 1 and refuses newer or missing versions', () => {
    expect(migrate({ schemaVersion: 1 })).toEqual({ schemaVersion: 1 });
    expect(() => migrate({ schemaVersion: SCHEMA_VERSION + 1 })).toThrow(/newer/);
    expect(() => migrate({})).toThrow(/schemaVersion/);
  });
});

describe('backup', () => {
  it('round-trips recipes, log and photos', async () => {
    const photo = new Blob([new Uint8Array([255, 216, 255, 0, 1, 2, 3])], { type: 'image/jpeg' });
    const b = await buildBackup(
      [recipe('r1')],
      [entry('l1', { photoId: 'p1' }), entry('l2')],
      [
        { id: 'p1', blob: photo },
        { id: 'orphan', blob: photo },
      ],
      99,
    );
    expect(b.photos.map((p) => p.id)).toEqual(['p1']);
    const parsed = parseBackup(JSON.stringify(b));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.recipes).toEqual([recipe('r1')]);
    expect(parsed.backup.log).toHaveLength(2);
    expect(summarize(parsed.backup)).toBe('1 recipe, 2 log entries, 1 photo');
    const back = base64ToBlob(parsed.backup.photos[0]!.data, 'image/jpeg');
    expect(await blobToBase64(back)).toBe(parsed.backup.photos[0]!.data);
    expect(new Uint8Array(await back.arrayBuffer())).toEqual(
      new Uint8Array(await photo.arrayBuffer()),
    );
  });
  it('rejects bad files with a human message', () => {
    for (const text of [
      'not json',
      '{}',
      '[]',
      JSON.stringify({ app: 'other', schemaVersion: 1 }),
    ]) {
      const r = parseBackup(text);
      expect(r.ok, text).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/backup/i);
    }
    const missingPhoto = {
      app: 'kitchen-card',
      schemaVersion: 1,
      exportedAt: 1,
      recipes: [],
      log: [entry('l', { photoId: 'p' })],
      photos: [],
    };
    expect(parseBackup(JSON.stringify(missingPhoto)).ok).toBe(false);
    const dup = {
      app: 'kitchen-card',
      schemaVersion: 1,
      exportedAt: 1,
      recipes: [recipe('a'), recipe('a')],
      log: [],
      photos: [],
    };
    expect(parseBackup(JSON.stringify(dup)).ok).toBe(false);
    const badPhoto = {
      app: 'kitchen-card',
      schemaVersion: 1,
      exportedAt: 1,
      recipes: [],
      log: [],
      photos: [{ id: 'p', type: 'text/html', data: 'AA==' }],
    };
    expect(parseBackup(JSON.stringify(badPhoto)).ok).toBe(false);
  });
  it('merge keeps newer recipes and existing log entries', async () => {
    const b = await buildBackup(
      [recipe('old', { updatedAt: 1 }), recipe('newer', { updatedAt: 9 }), recipe('fresh')],
      [entry('have'), entry('new', { photoId: 'p' })],
      [],
      1,
    );
    const plan = planMerge(
      [recipe('old', { updatedAt: 5 }), recipe('newer', { updatedAt: 5 })],
      [entry('have')],
      b,
    );
    expect(plan.recipes.map((r) => r.id)).toEqual(['newer', 'fresh']);
    expect(plan.log.map((l) => l.id)).toEqual(['new']);
    expect([...plan.photoIds]).toEqual(['p']);
  });
});

describe('storage', () => {
  const fresh = async () => {
    globalThis.indexedDB = new IDBFactory();
    return openStore('test');
  };

  it('stores and reads recipes, skipping corrupt records', async () => {
    const s = await fresh();
    await s.putRecipe(recipe('a'));
    await s.putRecipe({ ...recipe('b'), servings: -1 } as Recipe);
    const r = await s.recipes();
    expect(r.items.map((x) => x.id)).toEqual(['a']);
    expect(r.skipped).toBe(1);
    await s.deleteRecipe('a');
    expect((await s.recipes()).items).toEqual([]);
    s.close();
  });

  it('log entries own their photo', async () => {
    const s = await fresh();
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    await s.putLog(entry('l1', { photoId: 'p1' }), blob);
    expect(await s.photo('p1')).toBeTruthy();
    await s.putLog(entry('l1', { photoId: 'p2' }), blob);
    expect(await s.photo('p1')).toBeUndefined();
    await s.deleteLog('l1');
    expect(await s.photo('p2')).toBeUndefined();
    expect((await s.log()).items).toEqual([]);
    s.close();
  });

  it('timers, meta and drafts', async () => {
    const s = await fresh();
    await s.putTimers([{ id: 't', label: 'x', durationMs: 1000, status: 'running', endsAt: 5 }]);
    expect(await s.timers()).toHaveLength(1);
    await s.putTimers([]);
    expect(await s.timers()).toHaveLength(0);
    await s.setMeta('units', 'us');
    expect(await s.meta('units')).toBe('us');
    await s.putDraft('recipe:new', { title: 'x' }, 42);
    expect(await s.draft('recipe:new')).toEqual({ value: { title: 'x' }, savedAt: 42 });
    await s.deleteDraft('recipe:new');
    expect(await s.draft('recipe:new')).toBeUndefined();
    s.close();
  });

  it('writeAll replace clears first, merge does not, clearAll wipes', async () => {
    const s = await fresh();
    await s.putRecipe(recipe('keep'));
    await s.writeAll({ recipes: [recipe('a')], log: [entry('l')], photos: [] }, false);
    expect((await s.recipes()).items).toHaveLength(2);
    await s.writeAll({ recipes: [recipe('b')], log: [], photos: [] }, true);
    expect((await s.recipes()).items.map((r) => r.id)).toEqual(['b']);
    expect((await s.log()).items).toEqual([]);
    await s.setMeta('x', 1);
    await s.clearAll();
    expect((await s.recipes()).items).toEqual([]);
    expect(await s.meta('x')).toBeUndefined();
    s.close();
  });

  it('maps browser errors to human messages', () => {
    expect(toStorageError(new DOMException('full', 'QuotaExceededError')).kind).toBe('quota');
    expect(toStorageError(new DOMException('x', 'InvalidStateError')).kind).toBe('unavailable');
    const e = toStorageError(new Error('boom'));
    expect(e).toBeInstanceOf(StorageError);
    expect(e.message).toMatch(/Could not save/);
  });

  it('reports a missing IndexedDB as unavailable', async () => {
    const saved = globalThis.indexedDB;
    // @ts-expect-error -- simulating a browser without IndexedDB
    delete globalThis.indexedDB;
    await expect(openStore('x')).rejects.toMatchObject({ kind: 'unavailable' });
    globalThis.indexedDB = saved;
  });
});

describe('backups from the earlier app name', () => {
  it('imports files tagged kitchen-card and exports as simmer', async () => {
    const legacy = {
      app: 'kitchen-card',
      schemaVersion: 1,
      exportedAt: 1,
      recipes: [recipe('old')],
      log: [],
      photos: [],
    };
    const r = parseBackup(JSON.stringify(legacy));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.backup.app).toBe('simmer');
    expect((await buildBackup([], [], [], 1)).app).toBe('simmer');
  });
});
