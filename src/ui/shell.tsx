import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { dismissNotice, useApp } from '../state/store';
import { isRinging } from '../lib/timers';
import { AlarmBar, TimerStrip } from './strip';
import { href, type Route } from './router';

declare const __APP_VERSION__: string;
export const APP_VERSION = __APP_VERSION__;

type UpdateFn = (reload?: boolean) => Promise<void>;
let pendingUpdate: UpdateFn | undefined;
const updateListeners = new Set<() => void>();

/** Called from main.tsx when the service worker has a new version waiting. */
export function offerUpdate(fn: UpdateFn): void {
  pendingUpdate = fn;
  for (const l of updateListeners) l();
}

function UpdateBar() {
  const [ready, setReady] = useState(Boolean(pendingUpdate));
  useEffect(() => {
    const l = () => setReady(true);
    updateListeners.add(l);
    return () => updateListeners.delete(l);
  }, []);
  if (!ready || !pendingUpdate) return null;
  const fn = pendingUpdate;
  return (
    <div class="update-bar" role="status">
      <span>New version ready.</span>
      <button type="button" class="btn" onClick={() => void fn(true)}>
        Reload
      </button>
    </div>
  );
}

/** Decorative bubbles rising behind the app. Fixed positions so every load looks the same. */
const BUBBLES: [left: number, size: number, duration: number, delay: number][] = [
  [4, 46, 19, 0],
  [14, 18, 13, -6],
  [23, 70, 24, -14],
  [35, 26, 16, -3],
  [47, 34, 21, -11],
  [58, 14, 12, -8],
  [66, 58, 26, -2],
  [76, 22, 15, -12],
  [85, 40, 20, -5],
  [93, 16, 14, -9],
  [9, 28, 22, -17],
  [53, 50, 28, -20],
];

function Bubbles() {
  return (
    <div class="bubbles" aria-hidden="true">
      {BUBBLES.map(([left, size, duration, delay], i) => (
        <span key={i} style={`--x:${left}vw;--d:${size}px;--t:${duration}s;--w:${delay}s`} />
      ))}
    </div>
  );
}

function Notice() {
  const notice = useApp((s) => s.notice);
  if (!notice) return null;
  return (
    <div class="notice is-warn" role="alert">
      <span>{notice}</span>
      <button type="button" class="btn quiet" onClick={dismissNotice}>
        Dismiss
      </button>
    </div>
  );
}

function section(route: Route): 'recipes' | 'timers' | 'log' | undefined {
  switch (route.name) {
    case 'timers':
      return 'timers';
    case 'log':
    case 'logEntry':
      return 'log';
    case 'notFound':
      return undefined;
    default:
      return 'recipes';
  }
}

export function Shell({ route, children }: { route: Route; children: ComponentChildren }) {
  const cooking = route.name === 'cook';
  const ringing = useApp((s) =>
    s.timers
      .filter(isRinging)
      .map((t) => t.label)
      .join(', '),
  );
  const routeTitle = useApp((s) => s.routeTitle);
  const announcement = useApp((s) => s.announcement);

  useEffect(() => {
    document.title = ringing ? `Done: ${ringing}` : routeTitle;
  }, [ringing, routeTitle]);

  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bottom.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--bottom-h', `${el.offsetHeight}px`);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [cooking]);

  const current = section(route);
  const link = (key: 'recipes' | 'timers' | 'log', to: string, label: string) => (
    <a href={to} aria-current={current === key ? 'page' : undefined}>
      {label}
    </a>
  );

  return (
    <div class={`app${cooking ? ' is-cooking' : ''}${ringing ? ' is-flashing' : ''}`}>
      <a
        class="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <Bubbles />
      <UpdateBar />
      <Notice />
      {cooking && <AlarmBar />}
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      {!cooking && (
        <div class="bottom" ref={bottom}>
          <AlarmBar />
          <TimerStrip />
          <nav class="nav" aria-label="Main">
            {link('recipes', href.recipes(), 'Recipes')}
            {link('timers', href.timers(), 'Timers')}
            {link('log', href.log(), 'Log')}
          </nav>
        </div>
      )}
      <div class="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
}
