import { describe, expect, it } from 'vitest';
import {
  filterRecipes,
  filterToParams,
  matchesQuery,
  normalize,
  paramsToFilter,
  searchableText,
} from '../../src/lib/search';
import { groupByMonth, historyFor } from '../../src/lib/log';
import {
  fromEditorText,
  plainStepText,
  renameReference,
  segments,
  stepIngredients,
  toEditorText,
} from '../../src/lib/steptext';
import type { LogEntry, Recipe } from '../../src/lib/schema';

const recipe = (p: Partial<Recipe>): Recipe => ({
  id: 'r',
  title: 'Recipe',
  servings: 2,
  tags: [],
  ingredients: [],
  steps: [],
  notes: [],
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

describe('search', () => {
  it('normalizes case, accents and spacing', () => {
    expect(normalize('  Crème   BRÛLÉE ')).toBe('creme brulee');
    expect(normalize('Jalapeño')).toBe('jalapeno');
  });
  it('matches title, tags, source and ingredient names', () => {
    const r = recipe({
      title: 'Pâte brisée',
      source: 'Mum',
      tags: ['Baking'],
      ingredients: [{ id: 'i', name: 'Cold butter', scaling: 'linear' }],
    });
    const h = searchableText(r);
    for (const q of ['pate', 'BRISEE', 'mum', 'baking', 'butter', 'pate butter']) {
      expect(matchesQuery(h, q), q).toBe(true);
    }
    expect(matchesQuery(h, 'pate sugar')).toBe(false);
  });
  it('filters by tag, quick and keepers', () => {
    const a = recipe({ id: 'a', tags: ['Dinner'], prepMin: 10, cookMin: 15 });
    const b = recipe({ id: 'b', tags: ['dinner', 'slow'], cookMin: 120 });
    const c = recipe({ id: 'c' });
    const log: LogEntry[] = [
      {
        id: 'l',
        recipeId: 'b',
        recipeTitleAtTime: 'b',
        madeAt: 0,
        servingsMade: 2,
        verdict: 'again',
      },
    ];
    const f = (p: Partial<Parameters<typeof filterRecipes>[1]>) =>
      filterRecipes([a, b, c], { q: '', tags: [], quick: false, keepers: false, ...p }, log).map(
        (r) => r.id,
      );
    expect(f({ tags: ['dinner'] })).toEqual(['a', 'b']);
    expect(f({ quick: true })).toEqual(['a']);
    expect(f({ keepers: true })).toEqual(['b']);
    expect(f({ tags: ['slow'], keepers: true })).toEqual(['b']);
  });
  it('round-trips filter state through URL params', () => {
    const f = { q: 'rice pot', tags: ['a b', 'c'], quick: true, keepers: false };
    expect(paramsToFilter(new URLSearchParams(filterToParams(f).toString()))).toEqual(f);
  });
});

describe('log', () => {
  const e = (id: string, iso: string, recipeId = 'r', verdict?: LogEntry['verdict']): LogEntry => ({
    id,
    recipeId,
    recipeTitleAtTime: 't',
    madeAt: new Date(iso).getTime(),
    servingsMade: 2,
    ...(verdict ? { verdict } : {}),
  });
  it('groups newest first by month', () => {
    const g = groupByMonth([
      e('1', '2026-10-03T12:00'),
      e('2', '2026-11-20T12:00'),
      e('3', '2026-11-02T12:00'),
    ]);
    expect(g.map((x) => x.label)).toEqual(['November 2026', 'October 2026']);
    expect(g[0]!.entries.map((x) => x.id)).toEqual(['2', '3']);
  });
  it('summarizes history for one recipe', () => {
    const h = historyFor('r', [
      e('1', '2026-10-03T12:00', 'r', 'again'),
      e('2', '2026-11-20T12:00', 'r', 'again'),
      e('3', '2026-11-21T12:00', 'other', 'never'),
      e('4', '2026-09-01T12:00', 'r'),
    ]);
    expect(h.count).toBe(3);
    expect(h.lastMadeAt).toBe(new Date('2026-11-20T12:00').getTime());
    expect(h.verdicts).toEqual({ again: 2, maybe: 0, never: 0 });
  });
});

describe('step text references', () => {
  const ings = [
    { id: 'f1', name: 'Plain flour', scaling: 'linear' as const },
    { id: 'm1', name: 'milk', scaling: 'linear' as const },
  ];
  it('splits segments and lists used ingredients in recipe order', () => {
    const text = 'Whisk {ing:m1} into {ing:f1}.';
    expect(segments(text, ings).map((s) => s.kind)).toEqual(['text', 'ing', 'text', 'ing', 'text']);
    expect(stepIngredients({ id: 's', text, timers: [] }, ings).map((i) => i.id)).toEqual([
      'f1',
      'm1',
    ]);
    expect(plainStepText(text, ings)).toBe('Whisk milk into Plain flour.');
  });
  it('round-trips through editor text', () => {
    const text = 'Whisk {ing:m1} into {ing:f1}.';
    const ed = toEditorText(text, ings);
    expect(ed).toBe('Whisk [[milk]] into [[Plain flour]].');
    expect(fromEditorText(ed, ings)).toEqual({ ok: true, text });
    expect(fromEditorText('Add [[plain FLOUR]]', ings)).toEqual({ ok: true, text: 'Add {ing:f1}' });
  });
  it('reports unknown names', () => {
    expect(fromEditorText('Add [[sugar]]', ings)).toEqual({ ok: false, missing: ['sugar'] });
  });
  it('follows renames', () => {
    expect(renameReference('Add [[milk]] and [[ Milk ]].', 'milk', 'whole milk')).toBe(
      'Add [[whole milk]] and [[whole milk]].',
    );
  });
});
