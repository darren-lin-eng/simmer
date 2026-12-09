import { useApp } from '../state/store';
import { href } from '../ui/router';
import { historyFor, VERDICT_LABEL } from '../lib/log';
import { formatDate, isoDate, timesMade } from '../lib/format';
import type { Verdict } from '../lib/schema';

const VERDICTS: Verdict[] = ['again', 'maybe', 'never'];
const RECENT = 5;

export function RecipeHistory({ recipeId }: { recipeId: string }) {
  // Select the whole log and derive here, so a change of recipe id is always picked up.
  const log = useApp((s) => s.log);
  const h = historyFor(recipeId, log);
  const recent = log
    .filter((e) => e.recipeId === recipeId)
    .sort((a, b) => b.madeAt - a.madeAt)
    .slice(0, RECENT);

  return (
    <section aria-labelledby="history-h" class="recipe-history">
      <h2 id="history-h" class="section">
        History
      </h2>
      {h.count === 0 || h.lastMadeAt === undefined ? (
        <p class="muted">{timesMade(0)}</p>
      ) : (
        <>
          <p class="hist-summary">
            <span class="hist-count">{timesMade(h.count)}</span>
            <span class="meta">
              {' · last made '}
              <time dateTime={isoDate(h.lastMadeAt)}>{formatDate(h.lastMadeAt)}</time>
              {VERDICTS.map((v) => ` · ${VERDICT_LABEL[v]}\u00a0${h.verdicts[v]}`).join('')}
            </span>
          </p>
          <ul class="hist-list">
            {recent.map((e) => (
              <li key={e.id}>
                <a href={href.logEntry(e.id)}>
                  <time class="mono" dateTime={isoDate(e.madeAt)}>
                    {formatDate(e.madeAt)}
                  </time>
                  <span>{e.verdict ? VERDICT_LABEL[e.verdict] : 'No verdict'}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
