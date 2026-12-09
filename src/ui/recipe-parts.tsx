import type { Ingredient, Recipe } from '../lib/schema';
import { displayIngredient, isScaledLess } from '../lib/scale';
import { convertTemperatures, unitText, type UnitSystem } from '../lib/units';
import { segments } from '../lib/steptext';
import { updateSettings } from '../state/store';
import { Num } from './qty';

/** Groups ingredients in the order they were written. Ungrouped ones form a group with no heading. */
export function groupIngredients(list: Ingredient[]): { name?: string; items: Ingredient[] }[] {
  const groups: { name?: string; items: Ingredient[] }[] = [];
  for (const ing of list) {
    const name = ing.group?.trim() || undefined;
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.items.push(ing);
    else groups.push({ name, items: [ing] });
  }
  return groups;
}

export function IngredientRow({
  ing,
  factor,
  units,
}: {
  ing: Ingredient;
  factor: number;
  units: UnitSystem;
}) {
  const d = displayIngredient(ing, factor, units);
  return (
    <li class="ing">
      <span class="ing-qty qty">{d.qty ? <Num value={d.qty} /> : null}</span>
      <span class="ing-unit qty">{d.unit ? (d.qty ? unitText(d.unit, d.qty) : d.unit) : ''}</span>
      <span class="ing-name">
        {ing.name}
        {ing.prep && <span class="ing-prep">, {ing.prep}</span>}
        {d.convertedFrom && <span class="ing-note">written as {d.convertedFrom}</span>}
        {d.scaledLess && (
          <span class="ing-note">Scaled less than the rest. Taste before adding more.</span>
        )}
      </span>
    </li>
  );
}

export function IngredientList({
  ingredients,
  factor,
  units,
  headingLevel = 3,
}: {
  ingredients: Ingredient[];
  factor: number;
  units: UnitSystem;
  headingLevel?: 3 | 4;
}) {
  const H = headingLevel === 3 ? 'h3' : 'h4';
  return (
    <div class="ingredients">
      {groupIngredients(ingredients).map((g, i) => (
        <div key={i} class="ing-group">
          {g.name && <H class="ing-group-name">{g.name}</H>}
          <ul class="ing-list">
            {g.items.map((ing) => (
              <IngredientRow key={ing.id} ing={ing} factor={factor} units={units} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Lines that say what scaling and conversion did, shown above the ingredient list. */
export function ScaleNotes({
  recipe,
  factor,
  units,
}: {
  recipe: Recipe;
  factor: number;
  units: UnitSystem;
}) {
  const converted = recipe.ingredients.filter(
    (i) => i.qty !== undefined && displayIngredient(i, factor, units).convertedFrom,
  ).length;
  const temps = recipe.steps.reduce((n, s) => n + convertTemperatures(s.text, units).count, 0);
  const less = recipe.ingredients.some(
    (i) => i.qty !== undefined && isScaledLess(factor, i.scaling),
  );
  const lines: string[] = [];
  if (converted > 0 || temps > 0) {
    const parts = [];
    if (converted > 0) parts.push(`${converted} ${converted === 1 ? 'amount' : 'amounts'}`);
    if (temps > 0) parts.push(`${temps} oven ${temps === 1 ? 'temperature' : 'temperatures'}`);
    lines.push(
      `Converted ${parts.join(' and ')} to ${units === 'us' ? 'US' : 'metric'} units. 1\u00a0cup is 240\u00a0ml.`,
    );
  }
  if (less) lines.push('Salt, raising agents and strong spices grow more slowly than the rest.');
  if (lines.length === 0) return null;
  return (
    <div class="scale-notes">
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
    </div>
  );
}

export function UnitToggle({ units }: { units: UnitSystem }) {
  return (
    <fieldset class="unit-toggle">
      <legend class="sr-only">Units</legend>
      <div class="segmented">
        {(['metric', 'us'] as const).map((u) => (
          <label key={u}>
            <input
              type="radio"
              name="units"
              value={u}
              checked={units === u}
              onChange={() => void updateSettings({ units: u })}
            />
            {u === 'metric' ? 'Metric' : 'US'}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Step text with ingredient references set apart and oven temperatures converted. */
export function StepText({
  text,
  ingredients,
  units,
}: {
  text: string;
  ingredients: Ingredient[];
  units: UnitSystem;
}) {
  return (
    <>
      {segments(text, ingredients).map((s, i) =>
        s.kind === 'text' ? (
          <span key={i}>{convertTemperatures(s.text, units).text}</span>
        ) : (
          <span key={i} class="ref">
            {s.ingredient?.name ?? 'an ingredient that was removed'}
          </span>
        ),
      )}
    </>
  );
}
