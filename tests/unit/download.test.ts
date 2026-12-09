import { afterEach, describe, expect, it, vi } from 'vitest';
import { backupFileName, saveFile, type SaveEnv } from '../../src/lib/download';

function env(over: Partial<SaveEnv> = {}) {
  const calls: string[] = [];
  const e: SaveEnv = {
    createObjectURL: () => {
      calls.push('create');
      return 'blob:test';
    },
    revokeObjectURL: (u) => calls.push(`revoke ${u}`),
    clickDownload: (u, name) => calls.push(`download ${u} ${name}`),
    ...over,
  };
  return { e, calls };
}

const file = () =>
  new File(['{}'], 'kitchen-card-backup-2026-11-03.json', { type: 'application/json' });

afterEach(() => {
  vi.useRealTimers();
});

describe('backupFileName', () => {
  it('uses the local date, zero padded', () => {
    expect(backupFileName(new Date(2026, 10, 3, 23, 59).getTime())).toBe(
      'kitchen-card-backup-2026-11-03.json',
    );
    expect(backupFileName(new Date(2027, 0, 9, 0, 1).getTime())).toBe(
      'kitchen-card-backup-2027-01-09.json',
    );
  });
});

describe('saveFile', () => {
  it('downloads and revokes the URL when sharing is not available', async () => {
    vi.useFakeTimers();
    const { e, calls } = env();
    expect(await saveFile(file(), 'Backup', e)).toBe('downloaded');
    expect(calls).toEqual(['create', 'download blob:test kitchen-card-backup-2026-11-03.json']);
    vi.runAllTimers();
    expect(calls).toContain('revoke blob:test');
  });

  it('downloads when the browser cannot share files', async () => {
    vi.useFakeTimers();
    const share = vi.fn(async () => {});
    const { e } = env({ canShare: () => false, share });
    expect(await saveFile(file(), 'Backup', e)).toBe('downloaded');
    expect(share).not.toHaveBeenCalled();
  });

  it('shares when files can be shared', async () => {
    const share = vi.fn(async (_d: ShareData) => {});
    const { e, calls } = env({ canShare: () => true, share });
    expect(await saveFile(file(), 'Kitchen Card backup', e)).toBe('shared');
    expect(share.mock.calls[0]?.[0].title).toBe('Kitchen Card backup');
    expect(calls).toEqual([]);
  });

  it('treats closing the share sheet as cancelled', async () => {
    const abort = Object.assign(new Error('closed'), { name: 'AbortError' });
    const { e } = env({ canShare: () => true, share: () => Promise.reject(abort) });
    expect(await saveFile(file(), 'Backup', e)).toBe('cancelled');
  });

  it('passes other share failures on', async () => {
    const err = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    const { e } = env({ canShare: () => true, share: () => Promise.reject(err) });
    await expect(saveFile(file(), 'Backup', e)).rejects.toThrow('denied');
  });
});
