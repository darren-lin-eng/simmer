import { useEffect, useState } from 'preact/hooks';

export type Route =
  | { name: 'recipes'; params: URLSearchParams }
  | { name: 'recipe'; id: string; params: URLSearchParams }
  | { name: 'edit'; id: string }
  | { name: 'new' }
  | { name: 'cook'; id: string }
  | { name: 'finish'; id: string; params: URLSearchParams }
  | { name: 'timers' }
  | { name: 'log' }
  | { name: 'logEntry'; id: string }
  | { name: 'settings' }
  | { name: 'notFound' };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [pathPart = '/', query = ''] = raw.split('?');
  const params = new URLSearchParams(query);
  const parts = pathPart.split('/').filter(Boolean).map(safeDecode);
  if (parts.some((p) => p === undefined)) return { name: 'notFound' };
  const [a, b, c, d] = parts as string[];
  if (!a) return { name: 'recipes', params };
  if (a === 'recipes') {
    if (!b) return { name: 'recipes', params };
    if (b === 'new' && !c) return { name: 'new' };
    if (!c) return { name: 'recipe', id: b, params };
    if (c === 'edit' && !d) return { name: 'edit', id: b };
    if (c === 'cook' && !d) return { name: 'cook', id: b };
    if (c === 'finish' && !d) return { name: 'finish', id: b, params };
    return { name: 'notFound' };
  }
  if (a === 'timers' && !b) return { name: 'timers' };
  if (a === 'log' && !b) return { name: 'log' };
  if (a === 'log' && b && !c) return { name: 'logEntry', id: b };
  if (a === 'settings' && !b) return { name: 'settings' };
  return { name: 'notFound' };
}

function safeDecode(s: string): string | undefined {
  try {
    return decodeURIComponent(s);
  } catch {
    return undefined;
  }
}

export const href = {
  recipes: (params?: URLSearchParams) => {
    const q = params?.toString();
    return q ? `#/?${q}` : '#/';
  },
  recipe: (id: string, servings?: number) =>
    `#/recipes/${encodeURIComponent(id)}${servings ? `?s=${servings}` : ''}`,
  edit: (id: string) => `#/recipes/${encodeURIComponent(id)}/edit`,
  newRecipe: () => '#/recipes/new',
  cook: (id: string) => `#/recipes/${encodeURIComponent(id)}/cook`,
  finish: (id: string, servings: number) =>
    `#/recipes/${encodeURIComponent(id)}/finish?s=${servings}`,
  timers: () => '#/timers',
  log: () => '#/log',
  logEntry: (id: string) => `#/log/${encodeURIComponent(id)}`,
  settings: () => '#/settings',
};

export function navigate(to: string, replace = false): void {
  if (replace) {
    history.replaceState(history.state, '', to);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = to.replace(/^#/, '');
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
