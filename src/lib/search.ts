import type { LogEntry, Recipe } from './schema';

/** Lower-case, accent-free, single-spaced text for matching. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchableText(r: Recipe): string {
  return normalize(
    [r.title, r.source ?? '', r.tags.join(' '), r.ingredients.map((i) => i.name).join(' ')].join(
      ' ',
    ),
  );
}

/** Every word of the query must appear in the title, tags, source or ingredient names. */
export function matchesQuery(haystack: string, query: string): boolean {
  const terms = normalize(query).split(' ').filter(Boolean);
  return terms.every((t) => haystack.includes(t));
}

export function totalMinutes(r: Recipe): number | undefined {
  if (r.prepMin === undefined && r.cookMin === undefined) return undefined;
  return (r.prepMin ?? 0) + (r.cookMin ?? 0);
}

export type RecipeFilter = {
  q: string;
  tags: string[];
  quick: boolean;
  keepers: boolean;
};

export const EMPTY_FILTER: RecipeFilter = { q: '', tags: [], quick: false, keepers: false };

export function keeperIds(log: LogEntry[]): Set<string> {
  return new Set(log.filter((l) => l.verdict === 'again').map((l) => l.recipeId));
}

export function filterRecipes(
  recipes: Recipe[],
  filter: RecipeFilter,
  log: LogEntry[],
  index?: Map<string, string>,
): Recipe[] {
  const keepers = filter.keepers ? keeperIds(log) : undefined;
  const wanted = filter.tags.map(normalize);
  return recipes.filter((r) => {
    if (filter.quick) {
      const t = totalMinutes(r);
      if (t === undefined || t > 30) return false;
    }
    if (keepers && !keepers.has(r.id)) return false;
    if (wanted.length) {
      const have = new Set(r.tags.map(normalize));
      if (!wanted.every((t) => have.has(t))) return false;
    }
    if (filter.q.trim()) {
      return matchesQuery(index?.get(r.id) ?? searchableText(r), filter.q);
    }
    return true;
  });
}

export function filterToParams(f: RecipeFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  for (const t of f.tags) p.append('tag', t);
  if (f.quick) p.set('quick', '1');
  if (f.keepers) p.set('keepers', '1');
  return p;
}

export function paramsToFilter(p: URLSearchParams): RecipeFilter {
  return {
    q: p.get('q') ?? '',
    tags: p.getAll('tag'),
    quick: p.get('quick') === '1',
    keepers: p.get('keepers') === '1',
  };
}

export function sortByTitle(recipes: Recipe[]): Recipe[] {
  const coll = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
  return [...recipes].sort((a, b) => coll.compare(a.title, b.title));
}
