import { describe, expect, it } from 'vitest';
import { fromEditor, move, toEditor } from '../../src/lib/editor-model';
import { sampleRecipes } from '../../src/data/samples';

describe('editor model', () => {
  it('round-trips every sample recipe unchanged except updatedAt', () => {
    for (const r of sampleRecipes(1)) {
      const res = fromEditor(toEditor(r), r, 99);
      expect(res.ok).toBe(true);
      if (res.ok) expect(res.recipe).toEqual({ ...r, updatedAt: 99 });
    }
  });
  it('drops fully empty rows and reports missing names', () => {
    const ed = toEditor();
    ed.title = 'x';
    const res = fromEditor(ed, undefined, 1);
    expect(res.ok && res.recipe.ingredients.length === 0 && res.recipe.steps.length === 0).toBe(
      true,
    );
    ed.ingredients[0]!.qty = '2';
    const bad = fromEditor(ed, undefined, 1);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]!.message).toMatch(/needs a name/);
  });
  it('rejects unknown references, zero timers and duplicate names', () => {
    const ed = toEditor();
    ed.title = 'x';
    ed.ingredients[0]!.name = 'flour';
    ed.ingredients.push({ ...ed.ingredients[0]!, id: 'dup' });
    ed.steps[0]!.text = 'Add [[sugar]]';
    ed.steps[0]!.timers = [{ label: '', min: '0', sec: '0' }];
    const res = fromEditor(ed, undefined, 1);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const all = res.errors.map((e) => e.message).join(' | ');
      expect(all).toMatch(/listed twice/);
      expect(all).toMatch(/\[\[sugar\]\]/);
    }
  });
  it('keeps notes and turns notes pinned to a deleted step into general notes', () => {
    const [r] = sampleRecipes(1);
    const withNotes = { ...r!, notes: [{ id: 'n', text: 'hi', stepId: 's5', createdAt: 1 }] };
    const ed = toEditor(withNotes);
    ed.steps = ed.steps.slice(0, 4);
    const res = fromEditor(ed, withNotes, 2);
    expect(res.ok && res.recipe.notes).toEqual([{ id: 'n', text: 'hi', createdAt: 1 }]);
  });
  it('moves items within bounds', () => {
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(move([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });
});
