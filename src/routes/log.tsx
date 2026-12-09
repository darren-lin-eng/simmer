import { useEffect, useState } from 'preact/hooks';
import { deleteLog, store, useApp } from '../state/store';
import { useTitle } from '../ui/hooks';
import { href, navigate } from '../ui/router';
import { Dialog } from '../ui/dialog';
import { Icon } from '../ui/icons';
import { groupByMonth, VERDICT_LABEL } from '../lib/log';
import { formatDate, isoDate, plural } from '../lib/format';
import type { LogEntry } from '../lib/schema';

const EXCERPT = 90;

function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= EXCERPT) return flat;
  const cut = flat.slice(0, EXCERPT);
  const space = cut.lastIndexOf(' ');
  return `${(space > EXCERPT / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

function verdictText(e: LogEntry): string {
  return e.verdict ? VERDICT_LABEL[e.verdict] : 'No verdict';
}

export function LogScreen() {
  useTitle('Log · Kitchen Card');
  const log = useApp((s) => s.log);
  const groups = groupByMonth(log);

  return (
    <>
      <header class="page-head">
        <h1 tabIndex={-1}>Log</h1>
        {log.length > 0 && <p class="meta">{plural(log.length, 'entry', 'entries')}</p>}
      </header>
      {groups.length === 0 ? (
        <p class="empty">Nothing logged. Finish cooking a recipe and it appears here.</p>
      ) : (
        groups.map((g) => (
          <section key={g.key} aria-labelledby={`month-${g.key}`} class="log-month">
            <h2 id={`month-${g.key}`} class="section">
              {g.label}
              <span class="meta">{g.entries.length}</span>
            </h2>
            <ul class="log-list">
              {g.entries.map((e) => (
                <li key={e.id}>
                  <a href={href.logEntry(e.id)} class="log-row">
                    <time class="log-date mono" dateTime={isoDate(e.madeAt)}>
                      {formatDate(e.madeAt)}
                    </time>
                    <span class="log-main">
                      <span class="log-title">{e.recipeTitleAtTime}</span>
                      <span class="log-facts meta">
                        {verdictText(e)} · {plural(e.servingsMade, 'serving')}
                        {e.photoId ? ' · photo' : ''}
                      </span>
                      {e.note && <span class="log-note">{excerpt(e.note)}</span>}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

function LogPhoto({ photoId, alt }: { photoId: string; alt: string }) {
  const [url, setUrl] = useState<string | undefined>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    let made: string | undefined;
    setUrl(undefined);
    setFailed(false);
    (async () => {
      try {
        const blob = await store().photo(photoId);
        if (!live) return;
        if (!blob) {
          setFailed(true);
          return;
        }
        made = URL.createObjectURL(blob);
        setUrl(made);
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [photoId]);

  if (failed) return <p class="muted">The photo for this entry could not be loaded.</p>;
  if (!url) return <div class="entry-photo is-loading" />;
  return <img class="entry-photo" src={url} alt={alt} />;
}

export function LogEntryView({ id }: { id: string }) {
  const log = useApp((s) => s.log);
  const recipes = useApp((s) => s.recipes);
  const entry = log.find((e) => e.id === id);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  const [error, setError] = useState('');
  const date = entry ? formatDate(entry.madeAt) : '';
  useTitle(
    entry ? `${entry.recipeTitleAtTime}, ${date} · Kitchen Card` : 'Not found · Kitchen Card',
  );

  if (!entry) {
    if (gone) return null;
    return (
      <div class="not-found">
        <h1 tabIndex={-1}>No log entry at this address</h1>
        <p>
          <a href={href.log()}>Go to the Log</a>
        </p>
      </div>
    );
  }

  const recipe = recipes.find((r) => r.id === entry.recipeId);
  const title = entry.recipeTitleAtTime;

  const remove = async () => {
    setBusy(true);
    setError('');
    setGone(true);
    const r = await deleteLog(entry.id);
    if (r.ok) {
      navigate(href.log(), true);
    } else {
      setGone(false);
      setBusy(false);
      setError(r.message);
    }
  };

  return (
    <article class="log-entry">
      <a class="back-link" href={href.log()}>
        <Icon name="back" />
        Log
      </a>
      <h1 tabIndex={-1} class="entry-h1">
        {title}
      </h1>
      <p class="meta entry-meta">
        <time dateTime={isoDate(entry.madeAt)}>{date}</time>
        {` · ${verdictText(entry)} · ${plural(entry.servingsMade, 'serving')}`}
      </p>

      {entry.photoId && <LogPhoto photoId={entry.photoId} alt={`Photo of ${title}, ${date}`} />}

      {entry.note ? <p class="entry-note">{entry.note}</p> : <p class="muted">No note.</p>}

      <div class="entry-actions row-actions">
        {recipe ? (
          <a class="btn" href={href.recipe(recipe.id)}>
            Open {recipe.title}
          </a>
        ) : (
          <p class="muted">The recipe has been deleted. This entry stays in the Log.</p>
        )}
      </div>

      <section class="danger-zone" aria-label="Delete log entry">
        <button type="button" class="btn danger" onClick={() => setConfirming(true)}>
          Delete entry
        </button>
      </section>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Delete the log entry for ${title} on ${date}?`}
      >
        <p>
          {entry.photoId ? 'The note and photo are removed.' : 'The entry is removed.'} The recipe
          is not changed.
        </p>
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
            onClick={() => void remove()}
          >
            Delete entry
          </button>
          <button type="button" class="btn" onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </div>
      </Dialog>
    </article>
  );
}
