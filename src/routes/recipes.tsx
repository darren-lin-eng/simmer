import { useMemo, useState } from 'preact/hooks';
import { saveRecipe, useApp } from '../state/store';
import { useTitle } from '../ui/hooks';
import { href, navigate } from '../ui/router';
import {
  filterRecipes,
  filterToParams,
  paramsToFilter,
  searchableText,
  sortByTitle,
  totalMinutes,
  EMPTY_FILTER,
  type RecipeFilter,
} from '../lib/search';
import { countsByRecipe } from '../lib/log';
import { formatMinutes, timesMade } from '../lib/format';
import { sampleRecipes } from '../data/samples';
import { BackupReminder } from './backup-reminder';

export function RecipesIndex({ params }: { params: URLSearchParams }) {
  useTitle('Recipes · Kitchen Card');
  const recipes = useApp((s) => s.recipes);
  const log = useApp((s) => s.log);
  const filter = paramsToFilter(params);
  const [q, setQ] = useState(filter.q);

  const index = useMemo(() => new Map(recipes.map((r) => [r.id, searchableText(r)])), [recipes]);
  const sorted = useMemo(() => sortByTitle(recipes), [recipes]);
  const made = useMemo(() => countsByRecipe(log), [log]);
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of recipes)
      for (const t of r.tags) counts.set(t.toLowerCase(), (counts.get(t.toLowerCase()) ?? 0) + 1);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([t]) => t);
  }, [recipes]);

  const live: RecipeFilter = { ...filter, q };
  const results = filterRecipes(sorted, live, log, index);
  const filtering = live.q.trim() !== '' || live.tags.length > 0 || live.quick || live.keepers;

  const go = (f: RecipeFilter, replace = false) =>
    navigate(href.recipes(filterToParams(f)), replace);
  const onSearch = (value: string) => {
    setQ(value);
    // Typing replaces the history entry so Back leaves the search instead of undoing letters.
    go({ ...filter, q: value }, true);
  };
  const toggleTag = (t: string) =>
    go({
      ...live,
      tags: live.tags.includes(t) ? live.tags.filter((x) => x !== t) : [...live.tags, t],
    });
  const clear = () => {
    setQ('');
    go(EMPTY_FILTER);
  };

  return (
    <>
      <header class="page-head">
        <h1 tabIndex={-1}>Recipes</h1>
        <div class="head-links">
          <a href={href.settings()}>Settings</a>
          <a class="btn primary" href={href.newRecipe()}>
            Add recipe
          </a>
        </div>
      </header>

      <BackupReminder />

      {recipes.length === 0 ? (
        <EmptyArchive />
      ) : (
        <>
          <div class="search" role="search">
            <label class="field">
              <span>Search</span>
              <input
                type="search"
                value={q}
                onInput={(e) => onSearch(e.currentTarget.value)}
                autocomplete="off"
                autocapitalize="off"
                enterkeyhint="search"
                placeholder="Title, tag, source or ingredient"
              />
            </label>
          </div>

          <div class="filters" role="group" aria-label="Filters">
            <button
              type="button"
              class="toggle"
              aria-pressed={live.quick}
              onClick={() => go({ ...live, quick: !live.quick })}
            >
              Quick, 30 min or less
            </button>
            <button
              type="button"
              class="toggle"
              aria-pressed={live.keepers}
              onClick={() => go({ ...live, keepers: !live.keepers })}
            >
              Keepers
            </button>
          </div>
          <div class="tag-row" role="group" aria-label="Tags">
            {[...live.tags, ...allTags.filter((t) => !live.tags.includes(t))].map((t) => {
              const on = live.tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  class="toggle tag"
                  aria-pressed={on}
                  aria-label={on ? `Remove tag filter ${t}` : `Filter by tag ${t}`}
                  onClick={() => toggleTag(t)}
                >
                  {t}
                </button>
              );
            })}
          </div>

          <p class="count meta" aria-live="polite">
            {filtering
              ? `${results.length} of ${recipes.length} recipes`
              : `${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'}`}
            {filtering && (
              <>
                {' · '}
                <button type="button" class="link-btn" onClick={clear}>
                  Clear
                </button>
              </>
            )}
          </p>

          {results.length === 0 ? (
            <div class="empty">
              <p>
                {live.q.trim()
                  ? `Nothing matches “${live.q.trim()}”.`
                  : 'No recipes match these filters.'}
              </p>
              <p>
                <button type="button" class="btn" onClick={clear}>
                  Clear search and filters
                </button>
              </p>
            </div>
          ) : (
            <ul class="recipe-list">
              {results.map((r) => {
                const total = totalMinutes(r);
                const count = made.get(r.id) ?? 0;
                return (
                  <li key={r.id}>
                    <a href={href.recipe(r.id)}>
                      <TimeLeaf minutes={total} />
                      <span class="recipe-title">
                        {r.title}
                        {r.isSample && <span class="label sample">Sample</span>}
                      </span>
                      <span class="meta">
                        {[
                          total !== undefined ? formatMinutes(total) : undefined,
                          `serves\u00a0${r.servings}`,
                          timesMade(count),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {r.tags.length > 0 && <span class="tags">{r.tags.join('  ')}</span>}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/** Total time in a leaf in the left gutter. Hidden from screen readers: the meta line says it too. */
function TimeLeaf({ minutes }: { minutes: number | undefined }) {
  if (minutes === undefined) {
    return (
      <span class="recipe-time is-empty" aria-hidden="true">
        –
      </span>
    );
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return (
    <span class="recipe-time" aria-hidden="true">
      {h > 0 ? `${h}h${m ? String(m).padStart(2, '0') : ''}` : m}
      {h === 0 && <small>min</small>}
    </span>
  );
}

function EmptyArchive() {
  const [error, setError] = useState('');
  const restore = async () => {
    for (const r of sampleRecipes(Date.now())) {
      const res = await saveRecipe(r);
      if (!res.ok) {
        setError(res.message);
        return;
      }
    }
  };
  return (
    <div class="empty">
      <p>No recipes yet. Add one, or open a sample.</p>
      <p class="row-actions">
        <a class="btn primary" href={href.newRecipe()}>
          Add recipe
        </a>
        <button type="button" class="btn" onClick={() => void restore()}>
          Add the three samples
        </button>
      </p>
      {error && (
        <p class="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
