/** The editor's form model: text fields as typed, converted to a Recipe only on save. */
import { parseQty, qtyToInput } from './fractions';
import { defaultScaling } from './scale';
import { fromEditorText, toEditorText } from './steptext';
import { LIMITS, type Recipe, type Scaling } from './schema';
import { newId } from './ids';

export type EdIngredient = {
  id: string;
  qty: string;
  unit: string;
  name: string;
  prep: string;
  group: string;
  scaling: Scaling;
  /** True once the person picked a scaling rule, so renaming no longer changes it. */
  scalingSet: boolean;
};

export type EdTimer = { label: string; min: string; sec: string };
export type EdStep = { id: string; text: string; timers: EdTimer[] };

export type EdRecipe = {
  title: string;
  source: string;
  servings: string;
  prepMin: string;
  cookMin: string;
  tags: string;
  ingredients: EdIngredient[];
  steps: EdStep[];
};

export function blankIngredient(): EdIngredient {
  return {
    id: newId(),
    qty: '',
    unit: '',
    name: '',
    prep: '',
    group: '',
    scaling: 'linear',
    scalingSet: false,
  };
}

export function blankStep(): EdStep {
  return { id: newId(), text: '', timers: [] };
}

export function toEditor(r?: Recipe): EdRecipe {
  if (!r) {
    return {
      title: '',
      source: '',
      servings: '4',
      prepMin: '',
      cookMin: '',
      tags: '',
      ingredients: [blankIngredient()],
      steps: [blankStep()],
    };
  }
  return {
    title: r.title,
    source: r.source ?? '',
    servings: String(r.servings),
    prepMin: r.prepMin === undefined ? '' : String(r.prepMin),
    cookMin: r.cookMin === undefined ? '' : String(r.cookMin),
    tags: r.tags.join(', '),
    ingredients: r.ingredients.map((i) => ({
      id: i.id,
      qty: qtyToInput(i.qty),
      unit: i.unit ?? '',
      name: i.name,
      prep: i.prep ?? '',
      group: i.group ?? '',
      scaling: i.scaling,
      scalingSet: i.scaling !== defaultScaling(i.name, i.unit),
    })),
    steps: r.steps.map((s) => ({
      id: s.id,
      text: toEditorText(s.text, r.ingredients),
      timers: s.timers.map((t) => ({
        label: t.label,
        min: String(Math.floor(t.seconds / 60)),
        sec: t.seconds % 60 ? String(t.seconds % 60) : '',
      })),
    })),
  };
}

export type FieldError = { field: string; message: string };

export type SaveResult = { ok: true; recipe: Recipe } | { ok: false; errors: FieldError[] };

export function fieldId(...parts: (string | number)[]): string {
  return `f-${parts.join('-')}`;
}

function wholeNumber(text: string, min: number, max: number): number | undefined | 'bad' {
  const t = text.trim();
  if (t === '') return undefined;
  if (!/^\d+$/.test(t)) return 'bad';
  const n = Number(t);
  return n < min || n > max ? 'bad' : n;
}

/** Validates the form and builds a Recipe. Notes, sample flag and creation time come from the stored recipe. */
export function fromEditor(ed: EdRecipe, base: Recipe | undefined, now: number): SaveResult {
  const errors: FieldError[] = [];
  const title = ed.title.trim();
  if (!title) errors.push({ field: fieldId('title'), message: 'Give the recipe a title.' });
  if (title.length > LIMITS.shortText)
    errors.push({ field: fieldId('title'), message: 'Title is too long.' });

  const servings = wholeNumber(ed.servings, 1, 99);
  if (servings === undefined || servings === 'bad') {
    errors.push({
      field: fieldId('servings'),
      message: 'Servings must be a whole number from 1 to 99.',
    });
  }
  const prepMin = wholeNumber(ed.prepMin, 0, 10000);
  if (prepMin === 'bad')
    errors.push({ field: fieldId('prep'), message: 'Prep time is whole minutes.' });
  const cookMin = wholeNumber(ed.cookMin, 0, 10000);
  if (cookMin === 'bad')
    errors.push({ field: fieldId('cook'), message: 'Cook time is whole minutes.' });

  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of ed.tags.split(',')) {
    const t = raw.trim().replace(/\s+/g, ' ');
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    tags.push(t.slice(0, 60));
  }

  const ingredients: Recipe['ingredients'] = [];
  const names = new Set<string>();
  ed.ingredients.forEach((i, n) => {
    const name = i.name.trim();
    const empty = !name && !i.qty.trim() && !i.unit.trim() && !i.prep.trim();
    if (empty) return;
    if (!name) {
      errors.push({
        field: fieldId('ing', i.id, 'name'),
        message: `Ingredient ${n + 1} needs a name.`,
      });
      return;
    }
    if (names.has(name.toLowerCase())) {
      errors.push({
        field: fieldId('ing', i.id, 'name'),
        message: `“${name}” is listed twice. Give the second one a different name, such as “${name}, for the sauce”.`,
      });
    }
    names.add(name.toLowerCase());
    const q = parseQty(i.qty);
    if (!q.ok) {
      errors.push({ field: fieldId('ing', i.id, 'qty'), message: `${name}: ${q.message}` });
      return;
    }
    const ing: Recipe['ingredients'][number] = { id: i.id, name, scaling: i.scaling };
    if (q.value !== undefined) ing.qty = q.value;
    if (i.unit.trim()) ing.unit = i.unit.trim();
    if (i.prep.trim()) ing.prep = i.prep.trim();
    if (i.group.trim()) ing.group = i.group.trim();
    ingredients.push(ing);
  });

  const steps: Recipe['steps'] = [];
  ed.steps.forEach((s, n) => {
    const text = s.text.trim();
    if (!text && s.timers.length === 0) return;
    if (!text) {
      errors.push({
        field: fieldId('step', s.id, 'text'),
        message: `Step ${n + 1} has a timer but no text.`,
      });
      return;
    }
    const conv = fromEditorText(text, ingredients);
    if (!conv.ok) {
      errors.push({
        field: fieldId('step', s.id, 'text'),
        message: `Step ${n + 1} mentions ${conv.missing.map((m) => `[[${m}]]`).join(', ')}, which ${conv.missing.length === 1 ? 'is' : 'are'} not in the ingredients.`,
      });
      return;
    }
    const timers: Recipe['steps'][number]['timers'] = [];
    s.timers.forEach((t, k) => {
      const min = wholeNumber(t.min, 0, 5999);
      const sec = wholeNumber(t.sec, 0, 59);
      const field = fieldId('step', s.id, 'timer', k, 'min');
      if (min === 'bad' || sec === 'bad') {
        errors.push({
          field,
          message: `Step ${n + 1}, timer ${k + 1}: minutes 0–5999 and seconds 0–59.`,
        });
        return;
      }
      const seconds = (min ?? 0) * 60 + (sec ?? 0);
      if (seconds < 1) {
        errors.push({ field, message: `Step ${n + 1}, timer ${k + 1}: set at least 1 second.` });
        return;
      }
      if (seconds > LIMITS.maxTimerSeconds) {
        errors.push({
          field,
          message: `Step ${n + 1}, timer ${k + 1}: the longest timer is 99:59:59.`,
        });
        return;
      }
      timers.push({ label: t.label.trim() || `Step ${n + 1}`, seconds });
    });
    steps.push({ id: s.id, text: conv.text, timers });
  });

  if (errors.length > 0) return { ok: false, errors };

  // Pinned notes whose step was deleted become general notes.
  const stepIds = new Set(steps.map((s) => s.id));
  const notes = (base?.notes ?? []).map((note) => {
    if (note.stepId && !stepIds.has(note.stepId)) {
      const { stepId: _s, ...rest } = note;
      return rest;
    }
    return note;
  });

  const recipe: Recipe = {
    id: base?.id ?? newId(),
    title,
    servings: servings as number,
    tags,
    ingredients,
    steps,
    notes,
    createdAt: base?.createdAt ?? now,
    updatedAt: now,
  };
  if (ed.source.trim()) recipe.source = ed.source.trim();
  if (typeof prepMin === 'number') recipe.prepMin = prepMin;
  if (typeof cookMin === 'number') recipe.cookMin = cookMin;
  if (base?.isSample) recipe.isSample = true;
  return { ok: true, recipe };
}

export function move<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item as T);
  return next;
}
