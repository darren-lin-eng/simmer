/** Data types, runtime validation and schema migration. */

export const SCHEMA_VERSION = 1;

export type Scaling = 'linear' | 'sublinear' | 'fixed';
export type Verdict = 'again' | 'maybe' | 'never';

export type Ingredient = {
  id: string;
  qty?: number;
  unit?: string;
  name: string;
  prep?: string;
  group?: string;
  scaling: Scaling;
};

export type StepTimer = { label: string; seconds: number };

export type Step = {
  id: string;
  text: string;
  timers: StepTimer[];
};

export type Note = {
  id: string;
  text: string;
  stepId?: string;
  createdAt: number;
};

export type Recipe = {
  id: string;
  title: string;
  source?: string;
  servings: number;
  prepMin?: number;
  cookMin?: number;
  tags: string[];
  ingredients: Ingredient[];
  steps: Step[];
  notes: Note[];
  isSample?: boolean;
  createdAt: number;
  updatedAt: number;
};

export type LogEntry = {
  id: string;
  recipeId: string;
  recipeTitleAtTime: string;
  madeAt: number;
  servingsMade: number;
  verdict?: Verdict;
  note?: string;
  photoId?: string;
};

export type TimerState = {
  id: string;
  label: string;
  durationMs: number;
  endsAt?: number;
  remainingMs?: number;
  status: 'running' | 'paused' | 'done';
  recipeId?: string;
  stepId?: string;
  /** Set when the alarm for a finished timer was stopped. The timer keeps counting up until dismissed. */
  silencedAt?: number;
};

/** Limits applied to anything read from storage or a backup file. */
export const LIMITS = {
  shortText: 300,
  longText: 10000,
  tags: 30,
  ingredients: 200,
  steps: 200,
  notes: 500,
  timersPerStep: 10,
  recipes: 5000,
  log: 50000,
  photoBytes: 8 * 1024 * 1024,
  maxTimerSeconds: 99 * 3600 + 59 * 60 + 59,
};

export class ValidationError extends Error {
  constructor(
    public path: string,
    message: string,
  ) {
    super(`${path}: ${message}`);
    this.name = 'ValidationError';
  }
}

type Obj = Record<string, unknown>;

function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    throw new ValidationError(path, 'expected an object');
  }
  return v as Obj;
}

function str(v: unknown, path: string, max = LIMITS.shortText): string {
  if (typeof v !== 'string') throw new ValidationError(path, 'expected text');
  if (v.length > max) throw new ValidationError(path, `text longer than ${max} characters`);
  return v;
}

function optStr(v: unknown, path: string, max = LIMITS.shortText): string | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  return str(v, path, max);
}

function num(v: unknown, path: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v))
    throw new ValidationError(path, 'expected a number');
  if (v < min || v > max) throw new ValidationError(path, `number outside ${min}–${max}`);
  return v;
}

function optNum(v: unknown, path: string, min: number, max: number): number | undefined {
  if (v === undefined || v === null) return undefined;
  return num(v, path, min, max);
}

function arr(v: unknown, path: string, max: number): unknown[] {
  if (!Array.isArray(v)) throw new ValidationError(path, 'expected a list');
  if (v.length > max) throw new ValidationError(path, `more than ${max} items`);
  return v;
}

function oneOf<T extends string>(v: unknown, path: string, options: readonly T[]): T {
  if (typeof v !== 'string' || !(options as readonly string[]).includes(v)) {
    throw new ValidationError(path, `expected one of ${options.join(', ')}`);
  }
  return v as T;
}

const TIME_MAX = 8.64e15;

export function validateIngredient(v: unknown, path = 'ingredient'): Ingredient {
  const o = obj(v, path);
  const out: Ingredient = {
    id: str(o.id, `${path}.id`, 100),
    name: str(o.name, `${path}.name`),
    scaling: oneOf(o.scaling ?? 'linear', `${path}.scaling`, [
      'linear',
      'sublinear',
      'fixed',
    ] as const),
  };
  const qty = optNum(o.qty, `${path}.qty`, 0, 100000);
  if (qty !== undefined) out.qty = qty;
  const unit = optStr(o.unit, `${path}.unit`, 40);
  if (unit !== undefined) out.unit = unit;
  const prep = optStr(o.prep, `${path}.prep`);
  if (prep !== undefined) out.prep = prep;
  const group = optStr(o.group, `${path}.group`);
  if (group !== undefined) out.group = group;
  return out;
}

export function validateStep(v: unknown, path = 'step'): Step {
  const o = obj(v, path);
  return {
    id: str(o.id, `${path}.id`, 100),
    text: str(o.text, `${path}.text`, LIMITS.longText),
    timers: arr(o.timers ?? [], `${path}.timers`, LIMITS.timersPerStep).map((t, i) => {
      const to = obj(t, `${path}.timers[${i}]`);
      return {
        label: str(to.label, `${path}.timers[${i}].label`),
        seconds: num(to.seconds, `${path}.timers[${i}].seconds`, 1, LIMITS.maxTimerSeconds),
      };
    }),
  };
}

export function validateNote(v: unknown, path = 'note'): Note {
  const o = obj(v, path);
  const out: Note = {
    id: str(o.id, `${path}.id`, 100),
    text: str(o.text, `${path}.text`, LIMITS.longText),
    createdAt: num(o.createdAt, `${path}.createdAt`, 0, TIME_MAX),
  };
  const stepId = optStr(o.stepId, `${path}.stepId`, 100);
  if (stepId !== undefined) out.stepId = stepId;
  return out;
}

export function validateRecipe(v: unknown, path = 'recipe'): Recipe {
  const o = obj(v, path);
  const out: Recipe = {
    id: str(o.id, `${path}.id`, 100),
    title: str(o.title, `${path}.title`),
    servings: num(o.servings, `${path}.servings`, 1, 1000),
    tags: arr(o.tags ?? [], `${path}.tags`, LIMITS.tags).map((t, i) =>
      str(t, `${path}.tags[${i}]`, 60),
    ),
    ingredients: arr(o.ingredients ?? [], `${path}.ingredients`, LIMITS.ingredients).map((x, i) =>
      validateIngredient(x, `${path}.ingredients[${i}]`),
    ),
    steps: arr(o.steps ?? [], `${path}.steps`, LIMITS.steps).map((x, i) =>
      validateStep(x, `${path}.steps[${i}]`),
    ),
    notes: arr(o.notes ?? [], `${path}.notes`, LIMITS.notes).map((x, i) =>
      validateNote(x, `${path}.notes[${i}]`),
    ),
    createdAt: num(o.createdAt, `${path}.createdAt`, 0, TIME_MAX),
    updatedAt: num(o.updatedAt, `${path}.updatedAt`, 0, TIME_MAX),
  };
  if (out.title.trim() === '') throw new ValidationError(`${path}.title`, 'empty title');
  const source = optStr(o.source, `${path}.source`, 1000);
  if (source !== undefined) out.source = source;
  const prepMin = optNum(o.prepMin, `${path}.prepMin`, 0, 100000);
  if (prepMin !== undefined) out.prepMin = prepMin;
  const cookMin = optNum(o.cookMin, `${path}.cookMin`, 0, 100000);
  if (cookMin !== undefined) out.cookMin = cookMin;
  if (o.isSample === true) out.isSample = true;
  return out;
}

export function validateLogEntry(v: unknown, path = 'log'): LogEntry {
  const o = obj(v, path);
  const out: LogEntry = {
    id: str(o.id, `${path}.id`, 100),
    recipeId: str(o.recipeId, `${path}.recipeId`, 100),
    recipeTitleAtTime: str(o.recipeTitleAtTime, `${path}.recipeTitleAtTime`),
    madeAt: num(o.madeAt, `${path}.madeAt`, 0, TIME_MAX),
    servingsMade: num(o.servingsMade, `${path}.servingsMade`, 1, 1000),
  };
  if (o.verdict !== undefined && o.verdict !== null) {
    out.verdict = oneOf(o.verdict, `${path}.verdict`, ['again', 'maybe', 'never'] as const);
  }
  const note = optStr(o.note, `${path}.note`, LIMITS.longText);
  if (note !== undefined) out.note = note;
  const photoId = optStr(o.photoId, `${path}.photoId`, 100);
  if (photoId !== undefined) out.photoId = photoId;
  return out;
}

export function validateTimer(v: unknown, path = 'timer'): TimerState {
  const o = obj(v, path);
  const out: TimerState = {
    id: str(o.id, `${path}.id`, 100),
    label: str(o.label, `${path}.label`),
    durationMs: num(o.durationMs, `${path}.durationMs`, 1, LIMITS.maxTimerSeconds * 1000),
    status: oneOf(o.status, `${path}.status`, ['running', 'paused', 'done'] as const),
  };
  const endsAt = optNum(o.endsAt, `${path}.endsAt`, 0, TIME_MAX);
  if (endsAt !== undefined) out.endsAt = endsAt;
  const remainingMs = optNum(
    o.remainingMs,
    `${path}.remainingMs`,
    0,
    LIMITS.maxTimerSeconds * 1000,
  );
  if (remainingMs !== undefined) out.remainingMs = remainingMs;
  const recipeId = optStr(o.recipeId, `${path}.recipeId`, 100);
  if (recipeId !== undefined) out.recipeId = recipeId;
  const stepId = optStr(o.stepId, `${path}.stepId`, 100);
  if (stepId !== undefined) out.stepId = stepId;
  const silencedAt = optNum(o.silencedAt, `${path}.silencedAt`, 0, TIME_MAX);
  if (silencedAt !== undefined) out.silencedAt = silencedAt;
  if (out.status === 'running' && out.endsAt === undefined) {
    throw new ValidationError(path, 'running timer without an end time');
  }
  if (out.status === 'paused' && out.remainingMs === undefined) {
    throw new ValidationError(path, 'paused timer without remaining time');
  }
  return out;
}

/** The shape of an exported backup file. Photos are base64 data. */
export type BackupPhoto = { id: string; type: string; data: string };

export type Backup = {
  app: 'simmer';
  schemaVersion: number;
  exportedAt: number;
  recipes: Recipe[];
  log: LogEntry[];
  photos: BackupPhoto[];
};

/**
 * Brings data written by any earlier schema version up to the current one.
 * Version 1 is the first version, so this only checks the version number today.
 */
export function migrate(data: unknown): Obj {
  const o = obj(data, 'file');
  const version = o.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new ValidationError('file.schemaVersion', 'missing or not a version number');
  }
  if (version > SCHEMA_VERSION) {
    throw new ValidationError(
      'file.schemaVersion',
      `made by a newer version of Simmer (schema ${version}). Update the app first.`,
    );
  }
  // Future migrations go here, one version step at a time:
  // if (version === 1) { o = migrate1to2(o); }
  return o;
}

export function validateBackup(data: unknown): Backup {
  const o = migrate(data);
  // "kitchen-card" is the app's earlier name; its backups still import.
  if (o.app !== 'simmer' && o.app !== 'kitchen-card') {
    throw new ValidationError('file.app', 'not a Simmer backup');
  }
  const photos = arr(o.photos ?? [], 'file.photos', LIMITS.log).map((p, i) => {
    const po = obj(p, `photos[${i}]`);
    const type = str(po.type, `photos[${i}].type`, 50);
    if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) {
      throw new ValidationError(`photos[${i}].type`, 'not an image type');
    }
    const data = str(po.data, `photos[${i}].data`, Math.ceil((LIMITS.photoBytes * 4) / 3) + 4);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) {
      throw new ValidationError(`photos[${i}].data`, 'not base64 data');
    }
    return { id: str(po.id, `photos[${i}].id`, 100), type, data };
  });
  const recipes = arr(o.recipes, 'file.recipes', LIMITS.recipes).map((r, i) =>
    validateRecipe(r, `recipes[${i}]`),
  );
  const log = arr(o.log ?? [], 'file.log', LIMITS.log).map((l, i) =>
    validateLogEntry(l, `log[${i}]`),
  );
  assertUnique(
    recipes.map((r) => r.id),
    'recipes',
  );
  assertUnique(
    log.map((l) => l.id),
    'log',
  );
  assertUnique(
    photos.map((p) => p.id),
    'photos',
  );
  return {
    app: 'simmer',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: num(o.exportedAt, 'file.exportedAt', 0, TIME_MAX),
    recipes,
    log,
    photos,
  };
}

function assertUnique(ids: string[], what: string): void {
  if (new Set(ids).size !== ids.length) throw new ValidationError(what, 'duplicate ids');
}
