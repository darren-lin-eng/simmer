import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { deleteRecipe, useApp } from '../state/store';
import { useTitle } from '../ui/hooks';
import { href, navigate } from '../ui/router';
import { Dialog } from '../ui/dialog';
import { Icon } from '../ui/icons';
import { IngredientList, ScaleNotes, StepText, UnitToggle } from '../ui/recipe-parts';
import { isExtremeFactor, scaleFactor } from '../lib/scale';
import { formatClock } from '../lib/timers';
import { formatMinutes } from '../lib/format';
import { totalMinutes } from '../lib/search';
import { NotFound } from './notfound';
import { RecipeNotes } from './notes';
import { RecipeHistory } from './history';
import type { Recipe } from '../lib/schema';

export const MAX_SERVINGS = 99;

export function servingsFromParams(params: URLSearchParams, recipe: Recipe): number {
  const s = Number(params.get('s'));
  return Number.isInteger(s) && s >= 1 && s <= MAX_SERVINGS ? s : recipe.servings;
}

export function ServingsStepper({
  value,
  onChange,
  label = 'Servings',
}: {
  value: number;
  onChange: (n: number) => void;
  label?: string;
}) {
  return (
    <div class="servings">
      <span class="label" id="servings-label">
        {label}
      </span>
      <div class="stepper" role="group" aria-labelledby="servings-label">
        <button
          type="button"
          aria-label="Fewer servings"
          disabled={value <= 1}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <output aria-live="polite">{value}</output>
        <button
          type="button"
          aria-label="More servings"
          disabled={value >= MAX_SERVINGS}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}

export function RecipeView({ id, params }: { id: string; params: URLSearchParams }) {
  const recipe = useApp((s) => s.recipes.find((r) => r.id === id));
  const units = useApp((s) => s.settings.units);
  const logCount = useApp((s) => s.log.filter((l) => l.recipeId === id).length);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  useTitle(recipe ? `${recipe.title} · Kitchen Card` : 'Not found · Kitchen Card');
  if (!recipe) return <NotFound />;

  const servings = servingsFromParams(params, recipe);
  const factor = scaleFactor(recipe.servings, servings);
  const total = totalMinutes(recipe);
  const setServings = (n: number) =>
    navigate(href.recipe(recipe.id, n === recipe.servings ? undefined : n), true);

  const remove = async () => {
    const r = await deleteRecipe(recipe.id);
    if (r.ok) navigate(href.recipes(), true);
    else setError(r.message);
  };

  const meta = [
    recipe.prepMin !== undefined ? `prep ${formatMinutes(recipe.prepMin)}` : undefined,
    recipe.cookMin !== undefined ? `cook ${formatMinutes(recipe.cookMin)}` : undefined,
    total !== undefined && recipe.prepMin !== undefined && recipe.cookMin !== undefined
      ? `total ${formatMinutes(total)}`
      : undefined,
    `serves\u00a0${recipe.servings}`,
  ].filter(Boolean);

  return (
    <article class="recipe">
      <a class="back-link no-print" href={href.recipes()}>
        <Icon name="back" />
        Recipes
      </a>
      <header class="recipe-head">
        <h1 class="recipe-h1" tabIndex={-1}>
          {recipe.title}
        </h1>
        <p class="meta recipe-meta">
          {meta.map((m, i) => (
            <Fragment key={m}>
              {i > 0 ? ' · ' : ''}
              <span class="nowrap">{m}</span>
            </Fragment>
          ))}
          {recipe.isSample && <span class="label sample">Sample</span>}
        </p>
        {recipe.source && <p class="source">From {recipe.source}</p>}
        {recipe.tags.length > 0 && <p class="tags">{recipe.tags.join('  ')}</p>}
      </header>

      <div class="recipe-actions no-print">
        <a class="btn primary big" href={`${href.cook(recipe.id)}?s=${servings}`}>
          Cook this
        </a>
        <a class="btn" href={href.edit(recipe.id)}>
          Edit
        </a>
      </div>

      <section aria-labelledby="ing-h" class="recipe-ingredients">
        <h2 id="ing-h" class="section">
          Ingredients
          <span class="meta print-only">for {servings}</span>
        </h2>
        <div class="scale-bar no-print">
          <ServingsStepper value={servings} onChange={setServings} />
          <UnitToggle units={units} />
        </div>
        {isExtremeFactor(factor) && (
          <p class="warn-line">
            Cooking times and pan size will not scale evenly. Step timers are unchanged; edit them
            if they need it.
          </p>
        )}
        <ScaleNotes recipe={recipe} factor={factor} units={units} />
        {recipe.ingredients.length === 0 ? (
          <p class="muted">No ingredients written yet.</p>
        ) : (
          <IngredientList ingredients={recipe.ingredients} factor={factor} units={units} />
        )}
      </section>

      <RecipeNotes recipe={recipe} />

      <section aria-labelledby="method-h" class="recipe-method">
        <h2 id="method-h" class="section">
          Method
        </h2>
        {recipe.steps.length === 0 ? (
          <p class="muted">No steps written yet.</p>
        ) : (
          <ol class="steps">
            {recipe.steps.map((s, i) => (
              <li key={s.id} class="step">
                <span class="step-n mono" aria-hidden="true">
                  {i + 1}
                </span>
                <div class="step-body">
                  <p>
                    <span class="sr-only">Step {i + 1}. </span>
                    <StepText text={s.text} ingredients={recipe.ingredients} units={units} />
                  </p>
                  {s.timers.length > 0 && (
                    <p class="step-timers meta">
                      {s.timers
                        .map((t) => `${t.label} ${formatClock(t.seconds * 1000)}`)
                        .join(' · ')}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <RecipeHistory recipeId={recipe.id} />

      <section class="danger-zone no-print" aria-label="Delete recipe">
        <button type="button" class="btn danger" onClick={() => setConfirming(true)}>
          Delete recipe
        </button>
      </section>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Delete “${recipe.title}”?`}
      >
        <p>
          The recipe, its notes and its scale are removed.{' '}
          {logCount > 0
            ? `The ${logCount === 1 ? 'log entry stays' : `${logCount} log entries stay`} in the Log.`
            : 'Log entries for it would stay in the Log; it has none.'}
        </p>
        {error && (
          <p class="field-error" role="alert">
            {error}
          </p>
        )}
        <div class="row-actions sheet-actions">
          <button type="button" class="btn danger" onClick={() => void remove()} data-autofocus>
            Delete recipe
          </button>
          <button type="button" class="btn" onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </div>
      </Dialog>
    </article>
  );
}
