import { useEffect, useRef } from 'preact/hooks';
import { useApp } from './state/store';
import { Shell } from './ui/shell';
import { useRoute, type Route } from './ui/router';
import { RecipesIndex } from './routes/recipes';
import { NotFound } from './routes/notfound';
import { RecipeView } from './routes/recipe';
import { RecipeEditor } from './routes/editor';
import { TimersScreen } from './routes/timers';
import { CookMode } from './routes/cook';
import { FinishLog } from './routes/finish';
import { LogEntryView, LogScreen } from './routes/log';
import { SettingsScreen } from './routes/settings';

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'recipes':
      return <RecipesIndex params={route.params} />;
    case 'recipe':
      return <RecipeView id={route.id} params={route.params} />;
    case 'edit':
      return <RecipeEditor key={route.id} id={route.id} />;
    case 'cook':
      return (
        <CookMode
          key={route.id}
          id={route.id}
          params={new URLSearchParams(location.hash.split('?')[1] ?? '')}
        />
      );
    case 'finish':
      return <FinishLog key={route.id} id={route.id} params={route.params} />;
    case 'log':
      return <LogScreen />;
    case 'logEntry':
      return <LogEntryView key={route.id} id={route.id} />;
    case 'settings':
      return <SettingsScreen />;
    case 'timers':
      return <TimersScreen />;
    case 'new':
      return <RecipeEditor key="new" />;
    default:
      return <NotFound />;
  }
}

export function App() {
  const route = useRoute();
  const status = useApp((s) => s.status);
  const fatal = useApp((s) => s.fatal);
  const first = useRef(true);
  const key = `${route.name}:${'id' in route ? route.id : ''}`;

  // Move focus to the new screen's heading after navigation, not on first load.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true }),
    );
  }, [key]);

  if (status === 'error') {
    return (
      <main class="loading" id="main">
        <h1 class="page-title-plain">Kitchen Card cannot open its storage</h1>
        <p>{fatal}</p>
        <p>
          <button type="button" class="btn" onClick={() => location.reload()}>
            Reload
          </button>
        </p>
      </main>
    );
  }
  if (status === 'loading') {
    return <div class="loading" aria-busy="true" />;
  }
  return (
    <Shell route={route}>
      <Screen route={route} />
    </Shell>
  );
}
