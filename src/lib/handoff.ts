/**
 * Hand-off to the iPhone Clock. iOS gives web apps no way to ring while the phone is
 * locked, so each new timer also runs a Shortcut the person made once, which starts a
 * Clock timer of the same length. The Shortcut receives the length in seconds as text.
 */

export const DEFAULT_SHORTCUT_NAME = 'Kitchen Timer';

/** The URL that runs a Shortcut by name with text input. */
export function clockShortcutUrl(shortcutName: string, seconds: number): string {
  const name = encodeURIComponent(shortcutName.trim() || DEFAULT_SHORTCUT_NAME);
  const s = Math.max(1, Math.round(seconds));
  return `shortcuts://run-shortcut?name=${name}&input=text&text=${s}`;
}

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with touch). */
export function isAppleMobile(nav: { userAgent: string; maxTouchPoints?: number }): boolean {
  if (/iPhone|iPad|iPod/.test(nav.userAgent)) return true;
  return /Macintosh/.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1;
}

export type HandoffSettings = { clockHandoff: boolean; shortcutReady: boolean };

/** What to do when a timer starts: nothing, ask once how to set up, or open the Shortcut. */
export function handoffAction(s: HandoffSettings, apple: boolean): 'none' | 'ask' | 'open' {
  if (!apple || !s.clockHandoff) return 'none';
  return s.shortcutReady ? 'open' : 'ask';
}

declare global {
  interface Window {
    /** Test hook: when set (only by the end-to-end tests), receives the URL instead of leaving the page. */
    __kcOpenExternal?: (url: string) => void;
  }
}

/** Leaves the app for Shortcuts. Must run inside a tap handler. */
export function openExternal(url: string): void {
  if (window.__kcOpenExternal) {
    window.__kcOpenExternal(url);
    return;
  }
  window.location.href = url;
}
