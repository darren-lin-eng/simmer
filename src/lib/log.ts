import type { LogEntry, Verdict } from './schema';
import { formatMonth } from './format';

export type MonthGroup = { key: string; label: string; entries: LogEntry[] };

/** Newest first, grouped by calendar month in local time. */
export function groupByMonth(entries: LogEntry[]): MonthGroup[] {
  const sorted = [...entries].sort((a, b) => b.madeAt - a.madeAt);
  const groups: MonthGroup[] = [];
  for (const e of sorted) {
    const d = new Date(e.madeAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      g = { key, label: formatMonth(e.madeAt), entries: [] };
      groups.push(g);
    }
    g.entries.push(e);
  }
  return groups;
}

export type History = {
  count: number;
  lastMadeAt?: number;
  verdicts: Record<Verdict, number>;
};

export function historyFor(recipeId: string, entries: LogEntry[]): History {
  const h: History = { count: 0, verdicts: { again: 0, maybe: 0, never: 0 } };
  for (const e of entries) {
    if (e.recipeId !== recipeId) continue;
    h.count++;
    if (h.lastMadeAt === undefined || e.madeAt > h.lastMadeAt) h.lastMadeAt = e.madeAt;
    if (e.verdict) h.verdicts[e.verdict]++;
  }
  return h;
}

export function countsByRecipe(entries: LogEntry[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of entries) m.set(e.recipeId, (m.get(e.recipeId) ?? 0) + 1);
  return m;
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  again: 'Make again',
  maybe: 'Maybe',
  never: 'Not again',
};
