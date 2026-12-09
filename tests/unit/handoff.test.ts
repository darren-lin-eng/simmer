import { describe, expect, it } from 'vitest';
import { clockShortcutUrl, handoffAction, isAppleMobile } from '../../src/lib/handoff';

describe('iPhone Clock hand-off', () => {
  it('builds the Shortcut URL with seconds as text', () => {
    expect(clockShortcutUrl('Kitchen Timer', 1200)).toBe(
      'shortcuts://run-shortcut?name=Kitchen%20Timer&input=text&text=1200',
    );
    expect(clockShortcutUrl('  ', 59.6)).toBe(
      'shortcuts://run-shortcut?name=Kitchen%20Timer&input=text&text=60',
    );
    expect(clockShortcutUrl('Tea & toast', 0)).toContain(
      'name=Tea%20%26%20toast&input=text&text=1',
    );
  });
  it('recognises iPhone and iPad, including iPadOS posing as a Mac', () => {
    expect(
      isAppleMobile({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }),
    ).toBe(true);
    expect(
      isAppleMobile({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        maxTouchPoints: 5,
      }),
    ).toBe(true);
    expect(
      isAppleMobile({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        maxTouchPoints: 0,
      }),
    ).toBe(false);
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Linux; Android 15)' })).toBe(false);
  });
  it('asks until the Shortcut is confirmed, then opens; never off iPhone or when turned off', () => {
    expect(handoffAction({ clockHandoff: true, shortcutReady: false }, true)).toBe('ask');
    expect(handoffAction({ clockHandoff: true, shortcutReady: true }, true)).toBe('open');
    expect(handoffAction({ clockHandoff: false, shortcutReady: true }, true)).toBe('none');
    expect(handoffAction({ clockHandoff: true, shortcutReady: true }, false)).toBe('none');
  });
});
