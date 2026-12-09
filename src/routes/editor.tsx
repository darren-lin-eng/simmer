import { useEffect, useRef, useState } from 'preact/hooks';
import { saveRecipe, store, useApp } from '../state/store';
import { useTitle } from '../ui/hooks';
import { href, navigate } from '../ui/router';
import { Icon } from '../ui/icons';
import { formatDateTime } from '../lib/format';
import { defaultScaling } from '../lib/scale';
import { renameReference } from '../lib/steptext';
import {
  blankIngredient,
  blankStep,
  fieldId,
  fromEditor,
  move,
  toEditor,
  type EdIngredient,
  type EdRecipe,
  type EdStep,
  type FieldError,
} from '../lib/editor-model';
import type { Scaling } from '../lib/schema';
import { NotFound } from './notfound';

const SCALING_LABEL: Record<Scaling, string> = {
  linear: 'Scales with servings',
  sublinear: 'Scales less (salt, spice, raising agent)',
  fixed: 'Never scales',
};

export function RecipeEditor({ id }: { id?: string }) {
  const recipe = useApp((s) => (id ? s.recipes.find((r) => r.id === id) : undefined));
  const draftKey = `recipe:${id ?? 'new'}`;
  const [ed, setEd] = useState<EdRecipe>(() => toEditor(recipe));
  const [draftAt, setDraftAt] = useState<number | undefined>();
  const [loaded, setLoaded] = useState(false);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [saveError, setSaveError] = useState('');
  const summary = useRef<HTMLDivElement>(null);
  const textareas = useRef(new Map<string, HTMLTextAreaElement>());
  const dirty = useRef(false);

  useTitle(id ? `Edit ${recipe?.title ?? 'recipe'} · Kitchen Card` : 'New recipe · Kitchen Card');

  // Restore an autosaved draft, if there is one.
  useEffect(() => {
    let cancelled = false;
    store()
      .draft<EdRecipe>(draftKey)
      .then((d) => {
        if (cancelled) return;
        if (d && isEdRecipe(d.value)) {
          setEd(d.value);
          setDraftAt(d.savedAt);
        }
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  // Autosave a draft shortly after every change, so a phone call does not lose edits.
  // If the app is hidden first (a call, switching apps), the pending draft is written at once.
  useEffect(() => {
    if (!loaded || !dirty.current) return;
    let pending = true;
    const write = () => {
      if (!pending) return;
      pending = false;
      store()
        .putDraft(draftKey, ed, Date.now())
        .catch(() => setSaveError('Could not keep a draft. Your edits are still on this screen.'));
    };
    const t = setTimeout(write, 400);
    const onHide = () => {
      if (document.visibilityState === 'hidden') write();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', write);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', write);
    };
  }, [ed, loaded, draftKey]);

  if (id && !recipe) return <NotFound />;

  const change = (fn: (e: EdRecipe) => EdRecipe) => {
    dirty.current = true;
    setEd((prev) => fn(prev));
  };
  const setField = <K extends keyof EdRecipe>(k: K, v: EdRecipe[K]) =>
    change((e) => ({ ...e, [k]: v }));

  const setIng = (ingId: string, patch: Partial<EdIngredient>) =>
    change((e) => {
      const old = e.ingredients.find((i) => i.id === ingId);
      let steps = e.steps;
      if (old && patch.name !== undefined && old.name.trim() && old.name !== patch.name) {
        steps = steps.map((s) => ({
          ...s,
          text: renameReference(s.text, old.name, patch.name ?? ''),
        }));
      }
      return {
        ...e,
        steps,
        ingredients: e.ingredients.map((i) => {
          if (i.id !== ingId) return i;
          const next = { ...i, ...patch };
          if (!next.scalingSet && (patch.name !== undefined || patch.unit !== undefined)) {
            next.scaling = defaultScaling(next.name, next.unit);
          }
          return next;
        }),
      };
    });

  const setStep = (stepId: string, patch: Partial<EdStep>) =>
    change((e) => ({
      ...e,
      steps: e.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
    }));

  const insertRef = (stepId: string, name: string) => {
    const ta = textareas.current.get(stepId);
    const step = ed.steps.find((s) => s.id === stepId);
    if (!step) return;
    const token = `[[${name}]]`;
    // Read the box itself, not the last render: text typed a moment ago may not be in state yet.
    const current = ta?.value ?? step.text;
    const start = ta?.selectionStart ?? current.length;
    const end = ta?.selectionEnd ?? current.length;
    const before = current.slice(0, start);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    const text = before + pad + token + current.slice(end);
    setStep(stepId, { text });
    requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      const pos = start + pad.length + token.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const discardDraft = async () => {
    try {
      await store().deleteDraft(draftKey);
    } catch {
      // The draft is replaced on the next change anyway.
    }
    dirty.current = false;
    setEd(toEditor(recipe));
    setDraftAt(undefined);
    setErrors([]);
  };

  const save = async (e: Event) => {
    e.preventDefault();
    setSaveError('');
    const res = fromEditor(ed, recipe, Date.now());
    if (!res.ok) {
      setErrors(res.errors);
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setErrors([]);
    const r = await saveRecipe(res.recipe);
    if (!r.ok) {
      setSaveError(r.message);
      return;
    }
    try {
      await store().deleteDraft(draftKey);
    } catch {
      // A stale draft is harmless; it is offered again only if newer than the save.
    }
    navigate(href.recipe(res.recipe.id), true);
  };

  const errorFor = (field: string) => errors.find((x) => x.field === field)?.message;
  const ingNames = ed.ingredients.map((i) => i.name.trim()).filter(Boolean);

  return (
    <form class="editor" onSubmit={(e) => void save(e)} noValidate>
      <a class="back-link" href={recipe ? href.recipe(recipe.id) : href.recipes()}>
        <Icon name="back" />
        {recipe ? recipe.title : 'Recipes'}
      </a>
      <header class="page-head">
        <h1 tabIndex={-1}>{recipe ? 'Edit recipe' : 'New recipe'}</h1>
      </header>

      {draftAt !== undefined && (
        <div class="notice-line">
          <p>
            Unsaved edits from{' '}
            <time dateTime={new Date(draftAt).toISOString()}>{formatDateTime(draftAt)}</time>{' '}
            restored.
          </p>
          <button type="button" class="btn" onClick={() => void discardDraft()}>
            Discard draft
          </button>
        </div>
      )}

      {errors.length > 0 && (
        <div class="error-summary" role="alert" tabIndex={-1} ref={summary}>
          <h2>
            Check {errors.length === 1 ? 'this' : `these ${errors.length} things`} before saving
          </h2>
          <ul>
            {errors.map((er) => (
              <li key={er.field + er.message}>
                <a
                  href={`#${er.field}`}
                  onClick={(ev) => {
                    ev.preventDefault();
                    document.getElementById(er.field)?.focus();
                  }}
                >
                  {er.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <fieldset class="ed-section">
        <legend>About</legend>
        <Field id={fieldId('title')} label="Title" error={errorFor(fieldId('title'))}>
          <input
            id={fieldId('title')}
            type="text"
            value={ed.title}
            onInput={(e) => setField('title', e.currentTarget.value)}
            autocomplete="off"
            maxLength={300}
            required
          />
        </Field>
        <Field id={fieldId('source')} label="Source" hint="Who or where it came from. Optional.">
          <input
            id={fieldId('source')}
            type="text"
            value={ed.source}
            onInput={(e) => setField('source', e.currentTarget.value)}
            autocomplete="off"
          />
        </Field>
        <div class="ed-grid-3">
          <Field id={fieldId('servings')} label="Servings" error={errorFor(fieldId('servings'))}>
            <input
              id={fieldId('servings')}
              type="text"
              inputMode="numeric"
              value={ed.servings}
              onInput={(e) => setField('servings', e.currentTarget.value)}
            />
          </Field>
          <Field id={fieldId('prep')} label="Prep, min" error={errorFor(fieldId('prep'))}>
            <input
              id={fieldId('prep')}
              type="text"
              inputMode="numeric"
              value={ed.prepMin}
              onInput={(e) => setField('prepMin', e.currentTarget.value)}
            />
          </Field>
          <Field id={fieldId('cook')} label="Cook, min" error={errorFor(fieldId('cook'))}>
            <input
              id={fieldId('cook')}
              type="text"
              inputMode="numeric"
              value={ed.cookMin}
              onInput={(e) => setField('cookMin', e.currentTarget.value)}
            />
          </Field>
        </div>
        <Field id={fieldId('tags')} label="Tags" hint="Separate with commas: dinner, freezes">
          <input
            id={fieldId('tags')}
            type="text"
            value={ed.tags}
            onInput={(e) => setField('tags', e.currentTarget.value)}
            autocomplete="off"
            autocapitalize="off"
          />
        </Field>
      </fieldset>

      <fieldset class="ed-section">
        <legend>Ingredients</legend>
        <p class="field-hint">
          Quantity takes 2, 0.5, 1/2, 1 1/2 or ½. Leave it empty for “to taste”.
        </p>
        <ol class="ed-list">
          {ed.ingredients.map((ing, n) => {
            const label = ing.name.trim() || `ingredient ${n + 1}`;
            return (
              <li key={ing.id} class="ed-ing">
                <fieldset>
                  <legend class="ed-n">
                    <span class="sr-only">Ingredient </span>
                    {n + 1}
                  </legend>
                  <div class="ed-ing-grid">
                    <Field
                      id={fieldId('ing', ing.id, 'qty')}
                      label="Qty"
                      error={errorFor(fieldId('ing', ing.id, 'qty'))}
                      cls="f-qty"
                    >
                      <input
                        id={fieldId('ing', ing.id, 'qty')}
                        type="text"
                        inputMode="text"
                        value={ing.qty}
                        onInput={(e) => setIng(ing.id, { qty: e.currentTarget.value })}
                        autocomplete="off"
                      />
                    </Field>
                    <Field id={fieldId('ing', ing.id, 'unit')} label="Unit" cls="f-unit">
                      <input
                        id={fieldId('ing', ing.id, 'unit')}
                        type="text"
                        list="unit-list"
                        value={ing.unit}
                        onInput={(e) => setIng(ing.id, { unit: e.currentTarget.value })}
                        autocomplete="off"
                        autocapitalize="off"
                      />
                    </Field>
                    <Field
                      id={fieldId('ing', ing.id, 'name')}
                      label="Ingredient"
                      error={errorFor(fieldId('ing', ing.id, 'name'))}
                      cls="f-name"
                    >
                      <input
                        id={fieldId('ing', ing.id, 'name')}
                        type="text"
                        value={ing.name}
                        onInput={(e) => setIng(ing.id, { name: e.currentTarget.value })}
                        autocomplete="off"
                      />
                    </Field>
                    <Field id={fieldId('ing', ing.id, 'prep')} label="Prep" cls="f-prep">
                      <input
                        id={fieldId('ing', ing.id, 'prep')}
                        type="text"
                        value={ing.prep}
                        onInput={(e) => setIng(ing.id, { prep: e.currentTarget.value })}
                        autocomplete="off"
                      />
                    </Field>
                    <Field id={fieldId('ing', ing.id, 'group')} label="Group" cls="f-group">
                      <input
                        id={fieldId('ing', ing.id, 'group')}
                        type="text"
                        list="group-list"
                        value={ing.group}
                        onInput={(e) => setIng(ing.id, { group: e.currentTarget.value })}
                        autocomplete="off"
                      />
                    </Field>
                    <Field id={fieldId('ing', ing.id, 'scaling')} label="Scaling" cls="f-scaling">
                      <select
                        id={fieldId('ing', ing.id, 'scaling')}
                        value={ing.scaling}
                        onChange={(e) =>
                          setIng(ing.id, {
                            scaling: e.currentTarget.value as Scaling,
                            scalingSet: true,
                          })
                        }
                      >
                        {(Object.keys(SCALING_LABEL) as Scaling[]).map((s) => (
                          <option key={s} value={s}>
                            {SCALING_LABEL[s]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <MoveButtons
                    label={label}
                    first={n === 0}
                    last={n === ed.ingredients.length - 1}
                    onMove={(d) =>
                      change((e) => ({ ...e, ingredients: move(e.ingredients, n, d) }))
                    }
                    onRemove={() =>
                      change((e) => ({
                        ...e,
                        ingredients: e.ingredients.filter((i) => i.id !== ing.id),
                      }))
                    }
                  />
                </fieldset>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          class="btn"
          onClick={() => {
            const fresh = blankIngredient();
            change((e) => ({ ...e, ingredients: [...e.ingredients, fresh] }));
            requestAnimationFrame(() =>
              document.getElementById(fieldId('ing', fresh.id, 'qty'))?.focus(),
            );
          }}
        >
          Add ingredient
        </button>
        <datalist id="unit-list">
          {[
            'g',
            'kg',
            'ml',
            'l',
            'tsp',
            'tbsp',
            'cup',
            'oz',
            'lb',
            'fl oz',
            'clove',
            'pinch',
            'tin',
            'bunch',
          ].map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <datalist id="group-list">
          {[...new Set(ed.ingredients.map((i) => i.group.trim()).filter(Boolean))].map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </fieldset>

      <fieldset class="ed-section">
        <legend>Method</legend>
        <p class="field-hint">
          Use “Insert ingredient” to link an ingredient to a step. It shows as [[name]] here, and
          cooking mode lists it under that step.
        </p>
        <ol class="ed-list">
          {ed.steps.map((step, n) => (
            <li key={step.id} class="ed-step">
              <fieldset>
                <legend class="ed-n">
                  <span class="sr-only">Step </span>
                  {n + 1}
                </legend>
                <Field
                  id={fieldId('step', step.id, 'text')}
                  label={`Step ${n + 1}`}
                  error={errorFor(fieldId('step', step.id, 'text'))}
                >
                  <textarea
                    id={fieldId('step', step.id, 'text')}
                    ref={(el) => {
                      if (el) textareas.current.set(step.id, el);
                      else textareas.current.delete(step.id);
                    }}
                    value={step.text}
                    rows={3}
                    onInput={(e) => setStep(step.id, { text: e.currentTarget.value })}
                  />
                </Field>
                <div class="ed-step-tools">
                  <label class="field">
                    <span>Insert ingredient</span>
                    <select
                      value=""
                      disabled={ingNames.length === 0}
                      onChange={(e) => {
                        const v = e.currentTarget.value;
                        e.currentTarget.value = '';
                        if (v) insertRef(step.id, v);
                      }}
                    >
                      <option value="">
                        {ingNames.length ? 'Choose…' : 'Add ingredients first'}
                      </option>
                      {ingNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {step.timers.length > 0 && (
                  <ul class="ed-timers">
                    {step.timers.map((t, k) => {
                      const minId = fieldId('step', step.id, 'timer', k, 'min');
                      const err = errorFor(minId);
                      const upd = (patch: Partial<typeof t>) =>
                        setStep(step.id, {
                          timers: step.timers.map((x, j) => (j === k ? { ...x, ...patch } : x)),
                        });
                      return (
                        <li key={k}>
                          <fieldset class="ed-timer">
                            <legend class="sr-only">
                              Timer {k + 1} for step {n + 1}
                            </legend>
                            <Field
                              id={fieldId('step', step.id, 'timer', k, 'label')}
                              label="Timer label"
                              cls="f-tlabel"
                            >
                              <input
                                id={fieldId('step', step.id, 'timer', k, 'label')}
                                type="text"
                                value={t.label}
                                onInput={(e) => upd({ label: e.currentTarget.value })}
                              />
                            </Field>
                            <Field id={minId} label="Min" cls="f-min" error={err}>
                              <input
                                id={minId}
                                type="text"
                                inputMode="numeric"
                                value={t.min}
                                onInput={(e) => upd({ min: e.currentTarget.value })}
                              />
                            </Field>
                            <Field
                              id={fieldId('step', step.id, 'timer', k, 'sec')}
                              label="Sec"
                              cls="f-sec"
                            >
                              <input
                                id={fieldId('step', step.id, 'timer', k, 'sec')}
                                type="text"
                                inputMode="numeric"
                                value={t.sec}
                                onInput={(e) => upd({ sec: e.currentTarget.value })}
                              />
                            </Field>
                            <button
                              type="button"
                              class="btn icon f-remove"
                              aria-label={`Remove timer ${t.label || k + 1} from step ${n + 1}`}
                              onClick={() =>
                                setStep(step.id, { timers: step.timers.filter((_x, j) => j !== k) })
                              }
                            >
                              <Icon name="close" />
                            </button>
                          </fieldset>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div class="row-actions">
                  <button
                    type="button"
                    class="btn"
                    disabled={step.timers.length >= 10}
                    onClick={() =>
                      setStep(step.id, {
                        timers: [...step.timers, { label: '', min: '', sec: '' }],
                      })
                    }
                  >
                    Add timer
                  </button>
                </div>
                <MoveButtons
                  label={`step ${n + 1}`}
                  first={n === 0}
                  last={n === ed.steps.length - 1}
                  onMove={(d) => change((e) => ({ ...e, steps: move(e.steps, n, d) }))}
                  onRemove={() =>
                    change((e) => ({ ...e, steps: e.steps.filter((s) => s.id !== step.id) }))
                  }
                />
              </fieldset>
            </li>
          ))}
        </ol>
        <button
          type="button"
          class="btn"
          onClick={() => {
            const fresh = blankStep();
            change((e) => ({ ...e, steps: [...e.steps, fresh] }));
            requestAnimationFrame(() =>
              document.getElementById(fieldId('step', fresh.id, 'text'))?.focus(),
            );
          }}
        >
          Add step
        </button>
      </fieldset>

      <div class="ed-save">
        {saveError && (
          <p class="field-error" role="alert">
            {saveError}
          </p>
        )}
        <button type="submit" class="btn primary big">
          Save recipe
        </button>
        <p class="field-hint">
          Edits are kept as a draft on this phone until you save or discard them.
        </p>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  cls,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  cls?: string;
  children: preact.ComponentChildren;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-error` : undefined;
  // Labels are tied to inputs by id; hints and errors are tied with aria-describedby.
  return (
    <div class={`field${cls ? ` ${cls}` : ''}`}>
      <label for={id} class="field-label">
        {label}
      </label>
      <DescribedBy id={id} ids={[hintId, errId]} invalid={Boolean(error)} />
      {children}
      {hint && (
        <span class="field-hint" id={hintId}>
          {hint}
        </span>
      )}
      {error && (
        <span class="field-error" id={errId}>
          {error}
        </span>
      )}
    </div>
  );
}

/** Sets aria-describedby and aria-invalid on the input after render. */
function DescribedBy({
  id,
  ids,
  invalid,
}: {
  id: string;
  ids: (string | undefined)[];
  invalid: boolean;
}) {
  const value = ids.filter(Boolean).join(' ');
  useEffect(() => {
    const el = document.getElementById(id);
    if (!el) return;
    if (value) el.setAttribute('aria-describedby', value);
    else el.removeAttribute('aria-describedby');
    if (invalid) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
  });
  return null;
}

function MoveButtons({
  label,
  first,
  last,
  onMove,
  onRemove,
}: {
  label: string;
  first: boolean;
  last: boolean;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div class="ed-move">
      <button
        type="button"
        class="btn icon"
        aria-label={`Move ${label} up`}
        disabled={first}
        onClick={() => onMove(-1)}
      >
        <Icon name="up" />
      </button>
      <button
        type="button"
        class="btn icon"
        aria-label={`Move ${label} down`}
        disabled={last}
        onClick={() => onMove(1)}
      >
        <Icon name="down" />
      </button>
      <button type="button" class="btn quiet" onClick={onRemove}>
        Remove<span class="sr-only"> {label}</span>
      </button>
    </div>
  );
}

function isEdRecipe(v: unknown): v is EdRecipe {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.title === 'string' && Array.isArray(o.ingredients) && Array.isArray(o.steps);
}
