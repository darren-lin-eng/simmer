import { useEffect, useRef, useState } from 'preact/hooks';
import { saveLog, useApp } from '../state/store';
import { useTitle } from '../ui/hooks';
import { href, navigate } from '../ui/router';
import { Icon } from '../ui/icons';
import { downscaleImage, PHOTO_ERROR } from '../lib/image';
import { VERDICT_LABEL } from '../lib/log';
import { newId } from '../lib/ids';
import { LIMITS, type LogEntry, type Verdict } from '../lib/schema';
import { NotFound } from './notfound';
import { ServingsStepper, servingsFromParams } from './recipe';

type Choice = Verdict | 'none';

const CHOICES: { value: Choice; label: string }[] = [
  { value: 'again', label: VERDICT_LABEL.again },
  { value: 'maybe', label: VERDICT_LABEL.maybe },
  { value: 'never', label: VERDICT_LABEL.never },
  { value: 'none', label: 'No verdict' },
];

type Photo = { blob: Blob; url: string };

export function FinishLog({ id, params }: { id: string; params: URLSearchParams }) {
  const recipes = useApp((s) => s.recipes);
  const recipe = recipes.find((r) => r.id === id);
  useTitle(recipe ? `Log this cook, ${recipe.title} · Kitchen Card` : 'Not found · Kitchen Card');

  const [verdict, setVerdict] = useState<Choice>('none');
  const [servings, setServings] = useState(() => (recipe ? servingsFromParams(params, recipe) : 1));
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<Photo | undefined>();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const photoRef = useRef<Photo | undefined>();
  photoRef.current = photo;

  // Release the preview URL when the screen goes away.
  useEffect(() => () => photoRef.current && URL.revokeObjectURL(photoRef.current.url), []);

  if (!recipe) return <NotFound />;

  const replacePhoto = (next: Photo | undefined) => {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(next);
  };

  const pick = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    setPhotoError('');
    setPhotoBusy(true);
    try {
      const blob = await downscaleImage(file);
      replacePhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setPhotoError(e instanceof Error && e.message ? e.message : PHOTO_ERROR);
    } finally {
      setPhotoBusy(false);
      input.value = '';
    }
  };

  const removePhoto = () => {
    replacePhoto(undefined);
    setPhotoError('');
    fileInput.current?.focus();
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (saving || photoBusy) return;
    setSaving(true);
    setError('');
    const entry: LogEntry = {
      id: newId(),
      recipeId: recipe.id,
      recipeTitleAtTime: recipe.title,
      madeAt: Date.now(),
      servingsMade: servings,
    };
    if (verdict !== 'none') entry.verdict = verdict;
    if (note.trim()) entry.note = note.trim();
    if (photo) entry.photoId = newId();
    const r = await saveLog(entry, photo?.blob);
    if (r.ok) {
      navigate(href.logEntry(entry.id), true);
    } else {
      setSaving(false);
      setError(`Could not save the log entry. ${r.message}`);
    }
  };

  return (
    <div class="finish">
      <a class="back-link" href={href.recipe(recipe.id)}>
        <Icon name="back" />
        {recipe.title}
      </a>
      <h1 tabIndex={-1} class="finish-h1">
        Log this cook
        <span class="finish-recipe">{recipe.title}</span>
      </h1>

      <form class="finish-form" onSubmit={(e) => void submit(e)}>
        <fieldset class="finish-verdict">
          <legend>Verdict</legend>
          <div class="segmented">
            {CHOICES.map((c) => (
              <label key={c.value}>
                <input
                  type="radio"
                  name="verdict"
                  value={c.value}
                  checked={verdict === c.value}
                  onChange={() => setVerdict(c.value)}
                />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>

        <ServingsStepper value={servings} onChange={setServings} label="Servings made" />

        <label class="field">
          <span>Note</span>
          <textarea
            value={note}
            rows={4}
            maxLength={LIMITS.longText}
            onInput={(e) => setNote(e.currentTarget.value)}
          />
        </label>

        <div class="finish-photo">
          <span class="label">Photo, optional</span>
          {photo && (
            <img class="finish-preview" src={photo.url} alt={`Photo to log with ${recipe.title}`} />
          )}
          <div class="row-actions">
            <label class="btn file-btn">
              <input
                ref={fileInput}
                class="file-input"
                type="file"
                accept="image/*"
                aria-describedby={photoError ? 'photo-error' : undefined}
                onChange={(e) => void pick(e.currentTarget)}
              />
              {photo ? 'Choose another photo' : 'Add photo'}
            </label>
            {photo && (
              <button type="button" class="btn quiet" onClick={removePhoto}>
                Remove photo
              </button>
            )}
          </div>
          <p class="meta" aria-live="polite">
            {photoBusy ? 'Preparing photo…' : ''}
          </p>
          {photoError && (
            <p class="field-error" id="photo-error" role="alert">
              {photoError}
            </p>
          )}
        </div>

        {error && (
          <p class="field-error" role="alert">
            {error}
          </p>
        )}

        <div class="finish-actions row-actions">
          <button type="submit" class="btn primary big" disabled={saving || photoBusy}>
            Finish and log
          </button>
          <a class="btn big quiet" href={href.recipe(recipe.id)}>
            Skip
          </a>
        </div>
      </form>
    </div>
  );
}
