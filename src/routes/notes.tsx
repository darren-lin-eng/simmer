import { useRef, useState } from 'preact/hooks';
import { saveRecipe } from '../state/store';
import { Dialog } from '../ui/dialog';
import { newId } from '../lib/ids';
import { formatDate, isoDate } from '../lib/format';
import { plainStepText } from '../lib/steptext';
import { LIMITS, type Note, type Recipe } from '../lib/schema';

/** The first few words of a text, with an ellipsis when it was cut. */
export function firstWords(text: string, n = 6): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= n) return words.join(' ');
  return `${words.slice(0, n).join(' ')}…`;
}

type Draft = { text: string; stepId: string };

function NoteForm({
  idPrefix,
  recipe,
  initial,
  submitLabel,
  busy,
  error,
  onSave,
  onCancel,
}: {
  idPrefix: string;
  recipe: Recipe;
  initial: Draft;
  submitLabel: string;
  busy: boolean;
  error: string;
  onSave: (d: Draft) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial.text);
  const [stepId, setStepId] = useState(initial.stepId);
  const [empty, setEmpty] = useState(false);

  return (
    <form
      class="note-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) {
          setEmpty(true);
          return;
        }
        onSave({ text: text.trim(), stepId });
      }}
    >
      <label class="field">
        <span>Note</span>
        <textarea
          id={`${idPrefix}-text`}
          value={text}
          maxLength={LIMITS.longText}
          rows={3}
          autoFocus
          aria-invalid={empty ? 'true' : undefined}
          aria-describedby={empty ? `${idPrefix}-err` : undefined}
          onInput={(e) => {
            setText(e.currentTarget.value);
            if (empty) setEmpty(false);
          }}
        />
      </label>
      {empty && (
        <p class="field-error" id={`${idPrefix}-err`}>
          Write something first, or cancel.
        </p>
      )}
      <label class="field">
        <span>Pin to step</span>
        <select value={stepId} onChange={(e) => setStepId(e.currentTarget.value)}>
          <option value="">None</option>
          {recipe.steps.map((s, i) => (
            <option key={s.id} value={s.id}>
              {`Step ${i + 1}: ${firstWords(plainStepText(s.text, recipe.ingredients), 5)}`}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p class="field-error" role="alert">
          {error}
        </p>
      )}
      <div class="row-actions">
        <button type="submit" class="btn primary" disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" class="btn quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function RecipeNotes({ recipe }: { recipe: Recipe }) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [deleting, setDeleting] = useState<Note | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const addBtn = useRef<HTMLButtonElement>(null);

  const stepIndex = new Map(recipe.steps.map((s, i) => [s.id, i]));
  const isPinned = (n: Note) => n.stepId !== undefined && stepIndex.has(n.stepId);
  const general = recipe.notes
    .filter((n) => !isPinned(n))
    .sort((a, b) => b.createdAt - a.createdAt);
  const pinned = recipe.notes
    .filter(isPinned)
    .sort(
      (a, b) =>
        (stepIndex.get(a.stepId ?? '') ?? 0) - (stepIndex.get(b.stepId ?? '') ?? 0) ||
        b.createdAt - a.createdAt,
    );

  const write = async (notes: Note[]): Promise<boolean> => {
    setBusy(true);
    setError('');
    const r = await saveRecipe({ ...recipe, notes, updatedAt: Date.now() });
    setBusy(false);
    if (!r.ok) setError(r.message);
    return r.ok;
  };

  const add = async (d: Draft) => {
    const note: Note = { id: newId(), text: d.text, createdAt: Date.now() };
    if (d.stepId) note.stepId = d.stepId;
    if (await write([...recipe.notes, note])) {
      setAdding(false);
      requestAnimationFrame(() => addBtn.current?.focus());
    }
  };

  const update = async (orig: Note, d: Draft) => {
    const next: Note = { id: orig.id, text: d.text, createdAt: orig.createdAt };
    if (d.stepId) next.stepId = d.stepId;
    if (await write(recipe.notes.map((n) => (n.id === orig.id ? next : n)))) {
      setEditingId(undefined);
      requestAnimationFrame(() => addBtn.current?.focus());
    }
  };

  const remove = async (note: Note) => {
    if (await write(recipe.notes.filter((n) => n.id !== note.id))) setDeleting(undefined);
  };

  const row = (n: Note) => {
    if (editingId === n.id) {
      return (
        <li key={n.id} class="note is-editing">
          <NoteForm
            idPrefix={`note-${n.id}`}
            recipe={recipe}
            initial={{ text: n.text, stepId: isPinned(n) ? (n.stepId ?? '') : '' }}
            submitLabel="Save note"
            busy={busy}
            error={error}
            onSave={(d) => void update(n, d)}
            onCancel={() => {
              setEditingId(undefined);
              setError('');
            }}
          />
        </li>
      );
    }
    const words = firstWords(n.text, 4);
    return (
      <li key={n.id} class="note">
        <p class="note-meta meta">
          {isPinned(n) && (
            <span class="note-step">Step {(stepIndex.get(n.stepId ?? '') ?? 0) + 1}</span>
          )}
          <time dateTime={isoDate(n.createdAt)}>{formatDate(n.createdAt)}</time>
        </p>
        <p class="note-text">{n.text}</p>
        <div class="note-actions">
          <button
            type="button"
            class="btn quiet"
            onClick={() => {
              setAdding(false);
              setError('');
              setEditingId(n.id);
            }}
          >
            Edit<span class="sr-only"> note “{words}”</span>
          </button>
          <button
            type="button"
            class="btn quiet"
            onClick={() => {
              setError('');
              setDeleting(n);
            }}
          >
            Delete<span class="sr-only"> note “{words}”</span>
          </button>
        </div>
      </li>
    );
  };

  return (
    <section aria-labelledby="notes-h" class="recipe-notes">
      <h2 id="notes-h" class="section">
        Notes
        {recipe.notes.length > 0 && <span class="meta">{recipe.notes.length}</span>}
      </h2>

      {recipe.notes.length === 0 && !adding && <p class="muted notes-empty">No notes yet.</p>}

      {general.length > 0 && <ul class="note-list">{general.map(row)}</ul>}

      {pinned.length > 0 && (
        <>
          <h3 class="label notes-sub">Pinned to steps</h3>
          <ul class="note-list">{pinned.map(row)}</ul>
        </>
      )}

      <div class="notes-add no-print">
        {adding ? (
          <NoteForm
            idPrefix="note-new"
            recipe={recipe}
            initial={{ text: '', stepId: '' }}
            submitLabel="Save note"
            busy={busy}
            error={error}
            onSave={(d) => void add(d)}
            onCancel={() => {
              setAdding(false);
              setError('');
            }}
          />
        ) : (
          <button
            ref={addBtn}
            type="button"
            class="btn"
            onClick={() => {
              setEditingId(undefined);
              setError('');
              setAdding(true);
            }}
          >
            Add note
          </button>
        )}
      </div>

      <Dialog
        open={deleting !== undefined}
        onClose={() => setDeleting(undefined)}
        title={`Delete the note “${deleting ? firstWords(deleting.text, 6) : ''}”?`}
      >
        <p>The note is removed from this recipe. The recipe itself is unchanged.</p>
        {error && (
          <p class="field-error" role="alert">
            {error}
          </p>
        )}
        <div class="row-actions sheet-actions">
          <button
            type="button"
            class="btn danger"
            disabled={busy}
            data-autofocus
            onClick={() => deleting && void remove(deleting)}
          >
            Delete note
          </button>
          <button type="button" class="btn" onClick={() => setDeleting(undefined)}>
            Keep it
          </button>
        </div>
      </Dialog>
    </section>
  );
}
