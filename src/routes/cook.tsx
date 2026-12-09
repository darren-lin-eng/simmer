import { useEffect, useRef, useState, useLayoutEffect } from 'preact/hooks';
import { startTimer, store, updateSettings, useApp, type TextSize } from '../state/store';
import { useTitle } from '../ui/hooks';
import { href, navigate } from '../ui/router';
import { Dialog } from '../ui/dialog';
import { Icon } from '../ui/icons';
import { IngredientList, StepText } from '../ui/recipe-parts';
import { TimerStrip } from '../ui/strip';
import { useWakeLock } from '../ui/wakelock';
import { isExtremeFactor, scaleFactor } from '../lib/scale';
import { stepIngredients } from '../lib/steptext';
import { formatClock } from '../lib/timers';
import type { Recipe, Step, TimerState } from '../lib/schema';
import { NotFound } from './notfound';
import { MAX_SERVINGS, ServingsStepper, servingsFromParams } from './recipe';
import { TimerCard } from './timers';

/** Saved cooking position, kept in the meta store under `cook:<recipeId>`. */
type Position = { step: number; servings: number; at: number };

const RESUME_WINDOW_MS = 12 * 60 * 60 * 1000;
const SWIPE_PX = 60;

const metaKey = (id: string) => `cook:${id}`;

function isPosition(v: unknown): v is Position {
  if (!v || typeof v !== 'object') return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.step === 'number' &&
    Number.isInteger(p.step) &&
    typeof p.servings === 'number' &&
    Number.isInteger(p.servings) &&
    typeof p.at === 'number'
  );
}

async function readPosition(recipe: Recipe): Promise<Position | undefined> {
  try {
    const v = await store().meta<unknown>(metaKey(recipe.id));
    if (!isPosition(v)) return undefined;
    if (Date.now() - v.at > RESUME_WINDOW_MS || v.at > Date.now() + 60_000) return undefined;
    if (v.step < 0 || v.step >= recipe.steps.length) return undefined;
    if (v.servings < 1 || v.servings > MAX_SERVINGS) return undefined;
    return v;
  } catch {
    return undefined;
  }
}

/** "Simmer" reads as "simmer" after the time; an all-capitals word such as "BBQ" stays. */
function timerWord(label: string): string {
  const t = label.trim();
  if (t.length > 1 && t[1] === t[1]?.toUpperCase() && t[1] !== t[1]?.toLowerCase()) return t;
  return t.charAt(0).toLowerCase() + t.slice(1);
}

function findTimer(
  timers: TimerState[],
  recipeId: string,
  stepId: string,
  label: string,
): TimerState | undefined {
  // Timer labels start with the step's own label so the one-line strip shows what it is.
  const prefix = `${label} · `;
  return timers.find(
    (t) => t.recipeId === recipeId && t.stepId === stepId && t.label.startsWith(prefix),
  );
}

type Phase = 'loading' | 'choose' | 'cook';

export function CookMode({ id, params }: { id: string; params: URLSearchParams }) {
  const recipe = useApp((s) => s.recipes.find((r) => r.id === id));
  const units = useApp((s) => s.settings.units);
  const textSize = useApp((s) => s.settings.textSize);
  const timers = useApp((s) => s.timers);
  const wake = useWakeLock(true);

  const [phase, setPhase] = useState<Phase>('loading');
  const [step, setStepState] = useState(0);
  // The current step is also kept in a ref so two quick taps on Next move two steps,
  // not one: each tap reads the value the previous tap set, not the last render's.
  const stepRef = useRef(0);
  const setStep = (n: number) => {
    stepRef.current = n;
    setStepState(n);
  };
  const [servings, setServings] = useState(() => (recipe ? servingsFromParams(params, recipe) : 1));
  const [resumed, setResumed] = useState(false);
  const [dir, setDir] = useState<'next' | 'prev' | undefined>(undefined);
  const [allOpen, setAllOpen] = useState(false);
  const [error, setError] = useState('');
  /** Set before a step or phase change that should move focus. */
  const focusStep = useRef(false);
  const stepText = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | undefined>(undefined);

  useTitle(recipe ? `Cooking ${recipe.title} · Kitchen Card` : 'Not found · Kitchen Card');

  const recipeFound = Boolean(recipe);
  // Look for a saved position once, when the screen opens.
  useEffect(() => {
    if (!recipe) return;
    let cancelled = false;
    void readPosition(recipe).then((pos) => {
      if (cancelled) return;
      if (pos) {
        setStep(pos.step);
        setServings(pos.servings);
        setResumed(true);
        setPhase('cook');
      } else {
        setPhase('choose');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [recipeFound]); // Only on open: later recipe edits must not reset the position.

  // Remember the position on every step change. Writes are chained, and none happen once
  // finishing has started, so a late save can never bring back a cleared position.
  const posWrite = useRef<Promise<unknown>>(Promise.resolve());
  const finishing = useRef(false);
  useEffect(() => {
    if (phase !== 'cook' || !recipe || finishing.current) return;
    const pos: Position = { step, servings, at: Date.now() };
    const id = recipe.id;
    const write = posWrite.current
      .catch(() => undefined)
      .then(() => (finishing.current ? undefined : store().setMeta(metaKey(id), pos)));
    posWrite.current = write;
    write.then(
      () => setError(''),
      () => setError('Could not save your place in this recipe. Cooking still works.'),
    );
  }, [phase, step, servings]);

  // Focus follows the step so a screen reader reads the new text.
  useEffect(() => {
    if (!focusStep.current) return;
    focusStep.current = false;
    const target = phase === 'cook' ? stepText.current : title.current;
    target?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [phase, step]);

  // Keep content clear of the fixed bottom controls.
  useEffect(() => {
    const el = bottom.current;
    const host = root.current;
    if (!el || !host || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      host.style.setProperty('--cook-bottom-h', `${el.offsetHeight}px`);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  const count = recipe?.steps.length ?? 0;

  const go = (delta: 1 | -1) => {
    if (!recipe) return;
    const step = stepRef.current;
    if (delta === 1) {
      if (step >= count - 1) {
        finish();
        return;
      }
      setDir('next');
      focusStep.current = true;
      setResumed(false);
      setStep(step + 1);
    } else {
      setResumed(false);
      if (step === 0) {
        focusStep.current = true;
        setPhase('choose');
        return;
      }
      setDir('prev');
      focusStep.current = true;
      setStep(step - 1);
    }
  };

  const finish = () => {
    if (!recipe) return;
    const to = href.finish(recipe.id, servings);
    const id = recipe.id;
    finishing.current = true;
    posWrite.current = posWrite.current
      .catch(() => undefined)
      .then(() => store().deleteMeta(metaKey(id)))
      .catch(() => undefined)
      .finally(() => navigate(to));
  };

  // Arrow keys move between steps, except while typing or choosing in a control.
  const goRef = useRef(go);
  goRef.current = go;
  // A layout effect, so the listener is attached before the first step is painted.
  useLayoutEffect(() => {
    if (phase !== 'cook') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const t = e.target;
      if (
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t instanceof HTMLSelectElement ||
        (t instanceof HTMLElement && t.isContentEditable)
      )
        return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      goRef.current(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  if (!recipe) return <NotFound />;

  const factor = scaleFactor(recipe.servings, servings);
  const extreme = isExtremeFactor(factor);
  const exitHref = href.recipe(recipe.id, servings === recipe.servings ? undefined : servings);
  const current: Step | undefined = recipe.steps[Math.min(step, count - 1)];

  const setSize = async (size: TextSize) => {
    const r = await updateSettings({ textSize: size });
    if (!r.ok) setError(r.message);
  };

  const begin = () => {
    setDir(undefined);
    focusStep.current = true;
    setPhase('cook');
  };

  const restart = () => {
    setResumed(false);
    setDir('prev');
    focusStep.current = true;
    setStep(0);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest('button, a, input, label, select')) return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent) => {
    const s = swipe.current;
    swipe.current = undefined;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    go(dx < 0 ? 1 : -1);
  };

  const quietLines = (
    <>
      {(wake === 'unsupported' || wake === 'denied') && (
        <p class="cook-quiet">Screen may turn off</p>
      )}
      {extreme && (
        <p class="warn-line cook-warn">
          Cooking times may not match the new amount. Step timers are unchanged.
        </p>
      )}
      {error && (
        <p class="field-error" role="alert">
          {error}
        </p>
      )}
    </>
  );

  return (
    <div class="cook" ref={root}>
      <header class="cook-head">
        <h1 class="cook-title" tabIndex={-1} ref={title}>
          {recipe.title}
        </h1>
        <a class="back-link cook-exit" href={exitHref}>
          <Icon name="back" />
          Exit
        </a>
      </header>

      {phase === 'choose' && (
        <section class="cook-choose" aria-labelledby="choose-h">
          <h2 id="choose-h" class="cook-choose-h">
            Choose servings
          </h2>
          <p class="meta">Written for {recipe.servings}</p>
          <ServingsStepper value={servings} onChange={setServings} />
          {quietLines}
          {count === 0 ? (
            <p>This recipe has no steps yet.</p>
          ) : (
            <button type="button" class="btn primary big cook-start" onClick={begin}>
              Start cooking
            </button>
          )}
        </section>
      )}

      {phase === 'cook' && current && (
        <>
          <div class="cook-bar">
            <p class="cook-count mono">
              Step {step + 1} of {count}
            </p>
            <fieldset class="cook-size">
              <legend class="label">Text size</legend>
              <div class="segmented">
                {(
                  [
                    ['s', 'Small'],
                    ['m', 'Medium'],
                    ['l', 'Large'],
                  ] as const
                ).map(([v, name]) => (
                  <label key={v}>
                    <input
                      type="radio"
                      name="text-size"
                      value={v}
                      checked={textSize === v}
                      onChange={() => void setSize(v)}
                    />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          {resumed && step > 0 && (
            <p class="cook-resume">
              <span>Picked up where you left off.</span>
              <button type="button" class="btn quiet" onClick={restart}>
                Start from step 1
              </button>
            </p>
          )}
          {quietLines}

          <div
            class="cook-stage"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (swipe.current = undefined)}
          >
            <div key={step} class={`cook-slide${dir ? ` from-${dir}` : ''}`}>
              <div class="cook-step">
                <p class="cook-num" aria-hidden="true">
                  {step + 1}
                </p>
                <div class={`cook-text size-${textSize}`} tabIndex={-1} ref={stepText}>
                  <p>
                    <StepText text={current.text} ingredients={recipe.ingredients} units={units} />
                  </p>
                </div>
              </div>

              <StepParts recipe={recipe} step={current} factor={factor} timers={timers} />

              <button type="button" class="btn cook-all" onClick={() => setAllOpen(true)}>
                All ingredients
              </button>
            </div>
          </div>
        </>
      )}

      <div class="cook-bottom" ref={bottom}>
        <TimerStrip />
        {phase === 'cook' && current && (
          <nav class="cook-nav" aria-label="Steps">
            <button type="button" class="btn big" onClick={() => go(-1)}>
              Back
            </button>
            <button type="button" class="btn primary big" onClick={() => go(1)}>
              {step >= count - 1 ? 'Finish and log' : 'Next'}
            </button>
          </nav>
        )}
      </div>

      <Dialog open={allOpen} onClose={() => setAllOpen(false)} title="All ingredients" wide>
        <p class="meta">For {servings}</p>
        <IngredientList ingredients={recipe.ingredients} factor={factor} units={units} />
        <div class="row-actions sheet-actions">
          <button type="button" class="btn" onClick={() => setAllOpen(false)} data-autofocus>
            Close
          </button>
        </div>
      </Dialog>
    </div>
  );
}

function StepParts({
  recipe,
  step,
  factor,
  timers,
}: {
  recipe: Recipe;
  step: Step;
  factor: number;
  timers: TimerState[];
}) {
  const units = useApp((s) => s.settings.units);
  const [error, setError] = useState('');
  const used = stepIngredients(step, recipe.ingredients);
  const notes = recipe.notes.filter((n) => n.stepId === step.id);

  const start = (label: string, seconds: number) => {
    const r = startTimer(`${label} · ${recipe.title}`, seconds * 1000, {
      recipeId: recipe.id,
      stepId: step.id,
    });
    setError(r.ok ? '' : r.message);
  };

  return (
    <>
      {used.length > 0 && (
        <section class="cook-ings" aria-labelledby="cook-ings-h">
          <h2 id="cook-ings-h" class="label">
            For this step
          </h2>
          <IngredientList ingredients={used} factor={factor} units={units} />
        </section>
      )}

      {step.timers.length > 0 && (
        <section class="cook-timers" aria-label="Step timers">
          {step.timers.map((t, i) => {
            const running = findTimer(timers, recipe.id, step.id, t.label);
            return running ? (
              <TimerCard key={running.id} timer={running} compact />
            ) : (
              <button
                key={`${i}-${t.label}`}
                type="button"
                class="btn primary big cook-timer-start"
                onClick={() => start(t.label, t.seconds)}
              >
                Start <span class="clock">{formatClock(t.seconds * 1000)}</span> ·{' '}
                {timerWord(t.label)}
              </button>
            );
          })}
          {error && (
            <p class="field-error" role="alert">
              {error}
            </p>
          )}
        </section>
      )}

      {notes.length > 0 && (
        <section class="cook-notes" aria-labelledby="cook-notes-h">
          <h2 id="cook-notes-h" class="sr-only">
            Your notes for this step
          </h2>
          {notes.map((n) => (
            <p key={n.id} class="cook-note">
              {n.text}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
