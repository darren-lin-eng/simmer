import type { Ingredient, Step } from './schema';

export type Segment =
  { kind: 'text'; text: string } | { kind: 'ing'; ingredient: Ingredient | undefined; id: string };

const REF = /\{ing:([^}\s]+)\}/g;

/** Splits step text into plain text and ingredient references. */
export function segments(text: string, ingredients: Ingredient[]): Segment[] {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(REF)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ kind: 'text', text: text.slice(last, idx) });
    const id = m[1] ?? '';
    out.push({ kind: 'ing', id, ingredient: byId.get(id) });
    last = idx + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}

/** Ingredients referenced by a step, in recipe order, without duplicates. */
export function stepIngredients(step: Step, ingredients: Ingredient[]): Ingredient[] {
  const ids = new Set([...step.text.matchAll(REF)].map((m) => m[1]));
  return ingredients.filter((i) => ids.has(i.id));
}

/** Plain text for a step, with references replaced by ingredient names. */
export function plainStepText(text: string, ingredients: Ingredient[]): string {
  return segments(text, ingredients)
    .map((s) => (s.kind === 'text' ? s.text : (s.ingredient?.name ?? 'ingredient')))
    .join('');
}

/** Editor form: {ing:id} becomes [[name]] so the text stays readable while typing. */
export function toEditorText(text: string, ingredients: Ingredient[]): string {
  return segments(text, ingredients)
    .map((s) => (s.kind === 'text' ? s.text : `[[${s.ingredient?.name ?? 'missing ingredient'}]]`))
    .join('');
}

export type FromEditor = { ok: true; text: string } | { ok: false; missing: string[] };

/** Turns [[name]] back into {ing:id}, matching names without regard to case. */
export function fromEditorText(text: string, ingredients: Ingredient[]): FromEditor {
  const byName = new Map(ingredients.map((i) => [i.name.trim().toLowerCase(), i]));
  const missing: string[] = [];
  const out = text.replace(/\[\[([^\]]*)\]\]/g, (_m, name: string) => {
    const ing = byName.get(name.trim().toLowerCase());
    if (!ing) {
      missing.push(name.trim());
      return _m;
    }
    return `{ing:${ing.id}}`;
  });
  return missing.length ? { ok: false, missing } : { ok: true, text: out };
}

/** Updates [[old name]] to [[new name]] when an ingredient is renamed in the editor. */
export function renameReference(text: string, oldName: string, newName: string): string {
  if (!oldName.trim()) return text;
  const esc = oldName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`\\[\\[\\s*${esc}\\s*\\]\\]`, 'gi'), `[[${newName.trim()}]]`);
}
